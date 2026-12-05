import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { createBlobReviewStore } from '../lib/review-store.js';

const occasions = new Set(['Wedding', 'Corporate event', 'House party', 'Traditional celebration', 'Other']);
const hour = 60 * 60 * 1000;

class ReviewError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

async function readJson(request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    throw new ReviewError(415, 'Submit the review from the website form.');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new ReviewError(400, 'Enter your review details.');
  const decoder = new TextDecoder();
  let size = 0;
  let body = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 4096) {
      await reader.cancel();
      throw new ReviewError(413, 'The review is too long.');
    }
    body += decoder.decode(value, { stream: true });
  }
  try {
    const parsed = JSON.parse(body + decoder.decode());
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch {
    // The same response covers malformed JSON and values other than objects.
  }
  throw new ReviewError(400, 'Enter your review details.');
}

function checkOrigin(request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) {
    throw new ReviewError(403, 'Submit the review from the website form.');
  }
}

function checkAdmin(request, passcode) {
  const submitted = request.headers.get('authorization')?.match(/^Bearer (.{1,256})$/)?.[1];
  const digest = value => createHash('sha256').update(value).digest();
  if (!submitted || !timingSafeEqual(digest(submitted), digest(passcode))) {
    throw new ReviewError(401, 'Enter the correct moderation passcode.');
  }
}

function normalizeReview(body) {
  const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
  const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
  const { occasion, rating } = body;
  if (!displayName || displayName.length > 60 || !comment || comment.length > 500
      || !occasions.has(occasion) || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new ReviewError(400, 'Enter a display name, occasion, rating, and a review of up to 500 characters.');
  }
  const id = typeof body.submissionId === 'string' && /^[a-f0-9-]{36}$/.test(body.submissionId)
    ? body.submissionId : randomUUID();
  return { id, displayName, occasion, rating, comment, permission: body.permission === true, createdAt: new Date().toISOString() };
}

async function updateStore(store, update) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const { state, version } = await store.read();
    if (!update(state) || await store.commit(state, version)) return;
  }
  throw new ReviewError(503, 'The review queue is busy. Please try again.');
}

export function createReviewHandler({ env = process.env, store = createBlobReviewStore(env), enabled } = {}) {
  const passcode = env.REVIEW_ADMIN_TOKEN;
  const configured = enabled ?? Boolean(env.BLOB_READ_WRITE_TOKEN || (env.BLOB_STORE_ID && env.VERCEL_OIDC_TOKEN));

  return async function handleReview(request) {
    try {
      const moderation = new URL(request.url).searchParams.has('moderation');
      if (!['GET', 'POST', 'PATCH'].includes(request.method)) {
        return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, POST, PATCH' });
      }
      if (!configured || !passcode || passcode.length < 32) {
        throw new ReviewError(503, 'Reviews are temporarily unavailable. Please try again later.');
      }

      if (request.method === 'GET') {
        if (moderation) checkAdmin(request, passcode);
        const { state } = await store.read();
        if (moderation) return json({ reviews: state.reviews });
        const reviews = state.reviews.filter(review => review.publishedAt)
          .sort((first, second) => second.publishedAt.localeCompare(first.publishedAt))
          .slice(0, 24)
          .map(({ displayName, occasion, rating, comment }) => ({ displayName, occasion, rating, comment }));
        return json({ reviews });
      }

      checkOrigin(request);
      if (request.method === 'POST') {
        const body = await readJson(request);
        if (body.website) throw new ReviewError(400, 'The review could not be accepted.');
        const review = normalizeReview(body);
        const now = Date.now();
        const address = request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim();
        const client = address && createHmac('sha256', passcode).update(address).digest('hex');
        await updateStore(store, state => {
          if (state.reviews.some(item => item.id === review.id)) return false;
          if (state.reviews.filter(item => !item.publishedAt).length >= 120) {
            throw new ReviewError(503, 'The review queue is full. Please try again later.');
          }
          state.limits = Object.fromEntries(Object.entries(state.limits).filter(([, limit]) => limit.until > now));
          if (client) {
            const limit = state.limits[client] ?? { count: 0, until: now + hour };
            if (limit.count >= 5) throw new ReviewError(429, 'Too many reviews were sent. Please try again later.');
            state.limits[client] = { ...limit, count: limit.count + 1 };
          }
          state.reviews.unshift(review);
          return true;
        });
        return json({ accepted: true }, 201);
      }

      checkAdmin(request, passcode);
      const { id, action } = await readJson(request);
      if (typeof id !== 'string' || !['publish', 'remove'].includes(action)) {
        throw new ReviewError(400, 'Select a review and an action.');
      }
      await updateStore(store, state => {
        const index = state.reviews.findIndex(item => item.id === id);
        if (action === 'remove') {
          if (index < 0) return false;
          state.reviews.splice(index, 1);
          return true;
        }
        if (index < 0) throw new ReviewError(404, 'That review is no longer available.');
        const review = state.reviews[index];
        if (!review.permission) throw new ReviewError(409, 'The guest did not give permission to publish this review.');
        if (review.publishedAt) return false;
        review.publishedAt = new Date().toISOString();
        return true;
      });
      return json({ updated: true });
    } catch (error) {
      if (error instanceof ReviewError) return json({ error: error.message }, error.status);
      console.error('Reviews storage request failed:', error.name);
      return json({ error: 'Reviews are temporarily unavailable. Please try again later.' }, 503);
    }
  };
}

export default { fetch: createReviewHandler() };
