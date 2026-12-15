import { RequestError, validId } from './v2-http.js';

export const reviewStatuses = ['pending', 'verification-requested', 'verified', 'published', 'private', 'rejected', 'withdrawn'];
export const relationships = ['Host', 'Guest', 'Corporate client'];
export const evidenceTypes = ['Booking record', 'Attendee confirmation'];

export function statusOf(review) {
  return review.status ?? (review.publishedAt && review.permission ? 'published' : review.permission ? 'pending' : 'private');
}

export function recordEvent(record, action, actor, note = '') {
  record.history ??= [];
  record.history.push({ action, actor, at: new Date().toISOString(), ...(note && { note }) });
  if (record.history.length > 100) record.history.shift();
}

export function publicReview(review) {
  const { displayName, occasion, rating, comment, response, verification } = review;
  return {
    displayName, occasion, rating, comment,
    ...(response && { response: response.text }),
    ...(verification && evidenceTypes.includes(verification.type) && verification.note && verification.at && {
      verified: verification.type === 'Booking record' ? 'Verified booking customer' : 'Verified event attendee',
    }),
  };
}

export function activeEvent(events, token) {
  if (typeof token !== 'string' || !/^[a-zA-Z0-9_-]{32}$/.test(token)) return null;
  return events.find(event => event.token === token && !event.disabled) ?? null;
}

export function findRecord(items, id) {
  const item = validId(id) && items.find(record => record.id === id);
  if (!item) throw new RequestError(404, 'That record was not found.');
  return item;
}
