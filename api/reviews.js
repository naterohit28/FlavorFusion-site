import { createStores } from '../lib/review-store.js';
import { getOwnerConfig } from '../lib/owner-auth.js';
import { activeEvent, publicReview, recordEvent, relationships, statusOf } from '../lib/review-model.js';
import { dateField, digest, field, handleFailure, ipKey, json, occasions, rate, readJson, RequestError, sameOrigin, update, validId } from '../lib/v2-http.js';

export function createReviewHandler({ env = process.env, stores = createStores(env), config = getOwnerConfig(env) } = {}) {
  return async request => {
    try {
      const url = new URL(request.url);
      if (url.searchParams.has('moderation')) return json({ error: 'Use the private owner dashboard.' }, 401);
      if (!stores || !config) throw new RequestError(503, 'Reviews are temporarily unavailable. Please try again.');
      if (request.method === 'GET') {
        if (url.searchParams.has('event')) {
          const { state } = await stores.site.read();
          const event = activeEvent(state.events, url.searchParams.get('event'));
          return json({ event: event ? { date: event.date, category: event.category } : null });
        }
        const { state } = await stores.reviews.read();
        const entries = state.reviews.filter(review => review.permission && statusOf(review) === 'published')
          .sort((first, second) => second.publishedAt.localeCompare(first.publishedAt) || first.id.localeCompare(second.id));
        const after = url.searchParams.get('after');
        const page = Math.max(0, entries.findIndex(item => item.id === after) + 1);
        const slice = entries.slice(page, page + 12);
        return json({ reviews: slice.map(publicReview), next: page + 12 < entries.length ? slice.at(-1).id : null });
      }
      if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, POST' });
      sameOrigin(request);
      const body = await readJson(request);
      if (body.action === 'withdraw') {
        return await withdraw(request, body, config, stores.reviews);
      }
      if (body.website) throw new RequestError(400, 'The review could not be accepted.');
      const record = await reviewDetails(body, config, stores.site);
      const ip = ipKey(request, config.key, 'review IP');
      await update(stores.reviews, state => {
        const existing = state.reviews.find(item => item.id === record.id);
        if (existing) {
          if (existing.withdrawalDigest === record.withdrawalDigest) return false;
          throw new RequestError(409, 'Start a new review.');
        }
        rate(state, 'review:all', 800);
        rate(state, 'review:' + ip, 40);
        if (record.eventId) rate(state, 'event:' + record.eventId, 350);
        if (state.reviews.length >= 2000) throw new RequestError(503, 'The review queue is full. Please contact Flavor Fusion.');
        state.reviews.unshift(record);
      });
      return json({ accepted: true, withdrawalCode: body.withdrawalCode }, 201);
    } catch (error) {
      return handleFailure(error);
    }
  };
}

async function reviewDetails(body, config, site) {
  if (!validId(body.submissionId) || !validId(body.withdrawalCode) || !occasions.includes(body.occasion)
      || !relationships.includes(body.relationship) || !Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) {
    throw new RequestError(400, 'Enter an event type, relationship and rating from 1 to 5.');
  }
  let event = null;
  if (body.event) {
    const { state } = await site.read();
    event = activeEvent(state.events, body.event);
    if (!event) throw new RequestError(409, 'This event link is no longer active. Open the general review form to continue.');
  }
  const permission = body.permission === true;
  return {
    id: body.submissionId, displayName: field(body.displayName, 60, 'your display name', true),
    rating: body.rating, occasion: body.occasion, relationship: body.relationship,
    comment: field(body.comment, 500, 'your review', true), eventDate: event?.date || dateField(body.eventDate),
    eventReference: field(body.eventReference, 80, 'the event reference'), ...(event && { eventId: event.id }),
    contact: field(body.contact, 120, 'your private contact details'), permission, consentVersion: 'v2-1',
    status: permission ? 'pending' : 'private', createdAt: new Date().toISOString(),
    withdrawalDigest: digest(config.key, 'review withdrawal', body.withdrawalCode),
  };
}

async function withdraw(request, body, config, store) {
  if (!validId(body.code)) throw new RequestError(400, 'Check your withdrawal link.');
  const token = digest(config.key, 'review withdrawal', body.code);
  const ip = ipKey(request, config.key, 'withdrawal IP');
  let found = false;
  await update(store, state => {
    rate(state, 'withdrawal:' + ip, 20);
    const review = state.reviews.find(item => item.withdrawalDigest === token);
    found = Boolean(review);
    if (review && statusOf(review) !== 'withdrawn') {
      review.status = 'withdrawn';
      review.withdrawnAt = new Date().toISOString();
      recordEvent(review, 'withdrawn', 'customer');
    }
  });
  return found ? json({ withdrawn: true }) : json({ error: 'This withdrawal link was not found.' }, 404);
}

export default { fetch: createReviewHandler() };
