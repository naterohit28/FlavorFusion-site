import { createHmac } from 'node:crypto';

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const hour = 3600000;
export const occasions = ['Wedding', 'Corporate event', 'House party', 'Traditional celebration', 'Other'];
export const categories = ['Weddings', 'Receptions', 'Corporate events', 'House parties', 'Traditional meals', 'Regional catering', 'Live counters', 'Buffet presentation', 'Food photography', 'Behind the scenes'];

export function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', ...headers } });
}

export function handleFailure(error) {
  if (error instanceof RequestError) return json({ error: error.message }, error.status);
  console.error('Flavor Fusion request failed:', error.name);
  return json({ error: 'The service is temporarily unavailable. Please try again.' }, 503);
}

export function sameOrigin(request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    throw new RequestError(403, 'Please use the form on this website.');
  }
}

export function validId(id) {
  return typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
}

export async function readBytes(request, max) {
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError(400, 'The request is empty.');
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new RequestError(413, 'This submission is too large.');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function readJson(request, limit = 8192) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    throw new RequestError(415, 'Please use the form on this website.');
  }
  const body = await readBytes(request, limit);
  try {
    const data = JSON.parse(body);
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {
    // All invalid JSON receives the same input error.
  }
  throw new RequestError(400, 'Check the submitted details.');
}

export function field(value, max, label, required = false) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length > max || (required && !text)) throw new RequestError(400, 'Check ' + label + '.');
  return text;
}

export function dateField(value) {
  if (!value) return '';
  const text = field(value, 10, 'the event date', true);
  const date = new Date(text);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(+date) || date.toISOString().slice(0, 10) !== text) {
    throw new RequestError(400, 'Enter a valid event date.');
  }
  return text;
}

export function digest(secret, scope, value) {
  return createHmac('sha256', secret).update(scope).update('\0').update(value).digest('hex');
}

export function rate(state, key, max, windowMs = hour, now = Date.now()) {
  for (const [entry, value] of Object.entries(state.limits)) {
    if (value.until <= now) delete state.limits[entry];
  }
  const previous = state.limits[key];
  if (previous?.count >= max) throw new RequestError(429, 'Too many attempts. Please try again later.');
  state.limits[key] = { count: (previous?.count ?? 0) + 1, until: previous?.until ?? now + windowMs };
}

export function ipKey(request, secret, purpose) {
  const ip = request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim() || 'unknown';
  return digest(secret, purpose, ip);
}

export async function update(store, modify) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const { state, version } = await store.read();
    if (modify(state) === false) return;
    if (await store.commit(state, version)) return;
    await new Promise(resolve => setTimeout(resolve, 10 * attempt + Math.random() * 20));
  }
  throw new RequestError(503, 'The service is busy. Please try again.');
}
