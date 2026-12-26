import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import sharp from 'sharp';
import { createReviewHandler } from '../api/reviews.js';
import { createCallbackHandler } from '../api/callback.js';
import { createOwnerHandler } from '../api/owner.js';
import { createSiteHandler } from '../api/site.js';
import { getOwnerConfig, signIn, requireOwner, signInDetails } from '../lib/owner-auth.js';
import { storageCredentials } from '../lib/review-store.js';

const origin = 'https://preview.example.test';
const key = 'synthetic-passphrase-only-for-automated-test';
const config = { key, google: null };

function memory(initial) {
  let state = structuredClone(initial), version = 0;
  let conflicts = 0;
  return {
    async read() { return { state: structuredClone(state), version }; },
    async commit(next, prior) {
      if (version !== prior) { conflicts++; return false; }
      state = structuredClone(next);
      version++;
      return true;
    },
    collisions: () => conflicts,
  };
}

function fixture({ legacy = [] } = {}) {
  const files = new Map();
  const stores = {
    reviews: memory({ reviews: legacy, limits: {} }),
    site: memory({ media: [], events: [], settings: {} }),
    leads: memory({ leads: [], limits: {} }),
    auth: memory({ sessions: {}, limits: {} }),
    assets: {
      async put(id, bytes) { files.set(id, Buffer.from(bytes)); },
      async get(id) { return files.has(id) ? { stream: new Response(files.get(id)).body } : null; },
    },
  };
  const env = { VERCEL_ENV: 'preview' };
  const owner = createOwnerHandler({ stores, config, env });
  const review = createReviewHandler({ stores, config, env });
  const callback = createCallbackHandler({ stores, config, env });
  const site = createSiteHandler({ stores, config, env });
  return { stores, owner, review, callback, site };
}

function request(path, { method = 'GET', body, cookie, ip = '192.0.2.8', domain = origin, file } = {}) {
  const headers = { 'x-vercel-forwarded-for': ip };
  if (method !== 'GET') headers.origin = domain;
  if (cookie) headers.cookie = cookie;
  if (file || body) headers['content-type'] = file ? 'image/png' : 'application/json';
  return new Request(origin + path, { method, headers, body: file || (body && JSON.stringify(body)) });
}

function send(f, path, body, cookie) {
  return f(request(path, { method: 'POST', body, cookie }));
}

function reviewBody(extra = {}) {
  return { submissionId: randomUUID(), withdrawalCode: randomUUID(), displayName: 'QA fixture', relationship: 'Guest',
    occasion: 'Wedding', rating: 2, comment: 'Synthetic fixture', permission: true, ...extra };
}

async function ownerCookie(owner) {
  const response = await send(owner, '/api/owner?action=signin', { passphrase: key });
  assert.equal(response.status, 200);
  const header = response.headers.getSetCookie()[0];
  assert.match(header, /HttpOnly; Secure; SameSite=Strict/);
  return header.split(';')[0];
}

test('Preview cannot use shared production storage or the production owner key', async () => {
  assert.equal(storageCredentials({ VERCEL_ENV: 'preview', BLOB_READ_WRITE_TOKEN: 'prod' }), null);
  assert.equal(storageCredentials({ VERCEL_ENV: 'preview', FF_PREVIEW_BLOB_TOKEN: 'prod', BLOB_READ_WRITE_TOKEN: 'prod' }), null);
  assert.equal(storageCredentials({ VERCEL_ENV: 'preview', FF_PREVIEW_STORE_ID: 'prod', BLOB_STORE_ID: 'prod' }), null);
  await assert.rejects(storageCredentials({ FF_PREVIEW_STORE_ID: 'preview' }, async () => undefined)(), /Missing Preview/);
  assert.deepEqual(await storageCredentials({ FF_PREVIEW_STORE_ID: 'preview' }, async () => 'test-jwt')(), { storeId: 'preview', oidcToken: 'test-jwt' });
  assert.equal(getOwnerConfig({ VERCEL_ENV: 'preview', REVIEW_ADMIN_TOKEN: key }), null);
});

test('Owner sessions, same-origin mutations, throttling, and logout', async () => {
  const f = fixture();
  assert.equal((await f.owner(request('/api/owner'))).status, 401);
  assert.equal((await send(f.owner, '/api/owner?action=review', {})).status, 401);
  for (let i = 0; i < 10; i++) assert.equal((await f.owner(request('/api/owner?action=signin', { method:'POST', ip:'192.0.2.9', body:{passphrase:'bad'} }))).status, 401);
  assert.equal((await f.owner(request('/api/owner?action=signin', { method:'POST', ip:'192.0.2.9', body:{passphrase:key} }))).status, 429);
  const cookie = await ownerCookie(f.owner);
  assert.equal((await f.owner(request('/api/owner', { cookie }))).status, 200);
  assert.equal((await f.owner(request('/api/owner?action=settings', { method: 'POST', cookie, domain: 'https://other.example', body: {} }))).status, 403);
  assert.equal((await f.owner(request('/api/owner?action=settings', { method: 'POST', cookie, body: { reviewsUrl: 'javascript:alert(1)' } }))).status, 400);
  assert.equal((await f.owner(request('/api/owner?action=settings', { method: 'POST', cookie, body: { reviewsUrl: 'https://g.page/r/example/review' } }))).status, 200);
  assert.equal((await (await f.owner(request('/api/owner', { cookie }))).json()).settings.reviewsUrl, 'https://g.page/r/example/review');
  assert.equal((await f.owner(request('/api/owner?action=signin', { method: 'DELETE', cookie }))).status, 200);
  assert.equal((await f.owner(request('/api/owner', { cookie }))).status, 401);
});

test('Google sign-in checks approved account, verified email and matching nonce', async () => {
  const f = fixture();
  const google = { key, google: { clientId: 'fixture-client', email: 'owner@example.test' } };
  const { nonce } = await signInDetails(google).json();
  const authRequest = request('/api/owner?action=signin', { cookie: '__Host-ff-login=' + nonce });
  const login = payload => signIn(authRequest, { credential: 'fixture' }, google, f.stores.auth, async () => ({ payload }));
  const fields = { sub: 'subject', hd: 'example.test', email: 'owner@example.test', email_verified: true, nonce };
  await assert.rejects(login({ ...fields, email: 'different@example.test' }), /approved/);
  await assert.rejects(login({ ...fields, nonce: 'wrong' }), /approved/);
  await assert.rejects(login({ ...fields, email_verified: false }), /approved/);
  const response = await login(fields);
  const cookie = response.headers.getSetCookie()[0].split(';')[0];
  assert.equal(await requireOwner(request('/api/owner', { cookie }), google, f.stores.auth), 'google:subject');
});

test('Event QR, shared venue submissions, consent, verification, reply and withdrawal', async () => {
  const f = fixture();
  const cookie = await ownerCookie(f.owner);
  assert.equal((await send(f.owner, '/api/owner?action=event', { date: '2026-12-18', category: 'Wedding', reference: 'Private booking' }, cookie)).status, 200);
  const { events: [event] } = await (await f.owner(request('/api/owner', { cookie }))).json();
  const qr = await f.owner(request('/api/owner?action=qr&id=' + event.id + '&format=png', { cookie }));
  assert.equal(qr.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await qr.arrayBuffer()).subarray(0, 8), Buffer.from([137,80,78,71,13,10,26,10]));
  const svg = await f.owner(request('/api/owner?action=qr&id=' + event.id + '&format=svg', { cookie }));
  assert.match(await svg.text(), /<svg/);
  const share = await (await f.owner(request('/api/owner?action=qr&id=' + event.id + '&format=url', { cookie }))).json();
  assert.equal(share.url, origin + '/review#event=' + event.token);
  const publicEvent = await (await f.review(request('/api/reviews?event=' + event.token))).json();
  assert.deepEqual(publicEvent.event, { date: event.date, category: event.category });

  const submission = reviewBody({ event: event.token, contact: 'Private contact' });
  for (const body of [submission, submission, ...Array.from({ length: 8 }, () => reviewBody({ event: event.token })), reviewBody({ permission: false })]) {
    assert.equal((await send(f.review, '/api/reviews', body)).status, 201);
  }
  assert.equal((await f.stores.reviews.read()).state.reviews.length, 10);
  assert.deepEqual((await (await f.review(request('/api/reviews'))).json()).reviews, []);
  const moderate = (operation, extra = {}) => send(f.owner, '/api/owner?action=review', { id: submission.submissionId, operation, ...extra }, cookie);
  assert.equal((await moderate('publish')).status, 409);
  assert.equal((await moderate('verify', { evidence: 'Attendee confirmation', note: 'Matched to independently confirmed guest list' })).status, 200);
  assert.equal((await moderate('publish')).status, 200);
  assert.equal((await moderate('reply', { reply: 'Thank you for telling us.' })).status, 200);
  const { reviews: [visible] } = await (await f.review(request('/api/reviews'))).json();
  assert.deepEqual(Object.keys(visible).sort(), ['comment','displayName','occasion','rating','response','verified']);
  assert.equal(visible.verified, 'Verified event attendee');
  assert.equal((await moderate('unpublish')).status, 200);
  assert.equal((await moderate('publish')).status, 200);
  assert.equal((await send(f.review, '/api/reviews', { action: 'withdraw', code: submission.withdrawalCode })).status, 200);
  assert.equal((await moderate('publish')).status, 409);
  assert.deepEqual((await (await f.review(request('/api/reviews'))).json()).reviews, []);
  assert.equal((await send(f.owner, '/api/owner?action=event', { id: event.id }, cookie)).status, 200);
  assert.equal((await send(f.review,'/api/reviews',reviewBody({ event: event.token }))).status, 409);
});

test('Legacy review data survives and no legacy entry receives a verification badge', async () => {
  const legacy = { id: randomUUID(), displayName: 'Legacy fixture', occasion: 'House party', comment: 'Original text', rating: 4,
    permission: true, createdAt: '2023-01-01T00:00:00.000Z', publishedAt: '2023-01-02T00:00:00.000Z' };
  const f = fixture({ legacy: [legacy, { ...legacy, id: randomUUID(), permission: false }] });
  const published = (await (await f.review(request('/api/reviews'))).json()).reviews;
  assert.equal(published.length, 1);
  assert.equal(published[0].verified, undefined);
  assert.equal(published[0].comment, legacy.comment);
  const cookie = await ownerCookie(f.owner);
  const response = await f.owner(request('/api/owner?action=backup', { cookie }));
  const snapshot = await response.json();
  assert.deepEqual(snapshot.reviews[0], legacy);
  const restored = fixture({ legacy: snapshot.reviews });
  assert.deepEqual((await restored.stores.reviews.read()).state.reviews, snapshot.reviews);
  assert.equal((await f.owner(request('/api/owner?action=backup'))).status, 401);
});

test('Callback persistence, permission, deduplication and status', async () => {
  const f = fixture();
  const body = { submissionId: randomUUID(), name: 'Synthetic Lead', mobile: '9000000000', occasion: 'Corporate event',
    guests: 12, area: 'Test location' };
  assert.equal((await send(f.callback, '/api/callback', body)).status, 400);
  assert.equal((await send(f.callback, '/api/callback', { ...body, consent: true })).status, 201);
  assert.equal((await send(f.callback, '/api/callback', { ...body, consent: true })).status, 201);
  const cookie = await ownerCookie(f.owner);
  assert.equal((await send(f.owner, '/api/owner?action=lead', { id: body.submissionId, status: 'contacted' }, cookie)).status, 200);
  const output = (await (await f.owner(request('/api/owner', { cookie }))).json()).leads;
  assert.equal(output.length, 1);
  assert.equal(output[0].status, 'contacted');
});

test('Gallery validates uploads and only serves approved published content', async () => {
  const f = fixture();
  const bytes = await sharp({ create: { width: 550, height: 300, channels: 3, background: '#dbcaaa' } }).png().toBuffer();
  const cookie = await ownerCookie(f.owner);
  const path = '/api/owner?action=upload';
  assert.equal((await f.owner(request(path, { method: 'POST', file: bytes }))).status, 401);
  assert.equal((await f.owner(request(path, { method: 'POST', file: Buffer.from('<svg/>'), cookie }))).status, 400);
  const uploaded = await f.owner(request(path, { method: 'POST', file: bytes, cookie }));
  assert.equal(uploaded.status, 201);
  const { id } = await uploaded.json();
  assert.equal((await f.site(request('/api/site?photo=' + id))).status, 401);
  const mediaPath = '/api/owner?action=media';
  const details = { id, category: 'Food photography', caption: 'Synthetic fixture', alt: 'A plain fixture', published: true };
  assert.equal((await send(f.owner, mediaPath, details, cookie)).status, 400);
  assert.equal((await send(f.owner, mediaPath, { ...details, approved: true }, cookie)).status, 200);
  const photo = await f.site(request('/api/site?photo=' + id + '&size=small'));
  assert.equal(photo.status, 200);
  const material = await sharp(Buffer.from(await photo.arrayBuffer())).metadata();
  assert.equal(material.format, 'webp');
  assert.equal(material.width, 540);
  assert.equal((await send(f.owner, mediaPath, { ...details, published: false }, cookie)).status, 200);
  assert.equal((await f.site(request('/api/site?photo=' + id))).status, 401);
  const publicData = await (await f.site(request('/api/site'))).json();
  assert.equal(publicData.media.length, 0);
  assert.equal(publicData.analytics, false);
});

test('Concurrent submissions retry conflicting writes and a failed store returns no success', async () => {
  const f = fixture();
  const requests = Array.from({ length: 5 }, () => send(f.review, '/api/reviews', reviewBody()));
  const results = await Promise.all(requests);
  assert(results.every(result => result.status === 201));
  assert(f.stores.reviews.collisions() > 0);
  assert.equal((await f.stores.reviews.read()).state.reviews.length, 5);
  f.stores.reviews.read = async () => { throw new Error('Synthetic storage outage'); };
  const result = await send(f.review, '/api/reviews', reviewBody());
  assert.equal(result.status, 503);
  assert.equal((await result.json()).accepted, undefined);
});
