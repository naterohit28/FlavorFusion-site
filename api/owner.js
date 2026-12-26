import { randomBytes, randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { createStores } from '../lib/review-store.js';
import { getOwnerConfig, requireOwner, signIn, signInDetails, signOut } from '../lib/owner-auth.js';
import { evidenceTypes, findRecord, recordEvent, statusOf } from '../lib/review-model.js';
import { categories, dateField, field, handleFailure, json, occasions, readBytes, readJson, RequestError, sameOrigin, update } from '../lib/v2-http.js';

const photoLimit = 3 * 1024 * 1024;
const leadStatuses = ['new', 'contacted', 'closed'];

export function createOwnerHandler({ env = process.env, stores = createStores(env), config = getOwnerConfig(env) } = {}) {
  return async request => {
    try {
      if (!stores || !config) throw new RequestError(503, 'Owner access is unavailable in this environment.');
      const url = new URL(request.url);
      const action = url.searchParams.get('action');
      if (request.method === 'GET' && action === 'signin') return signInDetails(config);

      if (request.method === 'GET') {
        await requireOwner(request, config, stores.auth);
        if (action === 'qr') return await eventQr(request, url, stores.site, env.VERCEL_ENV);
        if (action === 'backup') return await backup(stores, env.VERCEL_ENV);
        const [reviews, site, leads] = await Promise.all([stores.reviews.read(), stores.site.read(), stores.leads.read()]);
        return json({
          reviews: reviews.state.reviews.map(({ withdrawalDigest, ...review }) => ({ ...review, status: statusOf(review) })),
          media: site.state.media, settings: site.state.settings, events: site.state.events,
          leads: leads.state.leads,
        });
      }

      if (!['POST','DELETE'].includes(request.method)) return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, POST, DELETE' });
      sameOrigin(request);
      if (request.method === 'DELETE' && action === 'signin') return await signOut(request, config, stores.auth);
      if (request.method !== 'POST') throw new RequestError(405, 'Method not allowed.');
      if (action === 'signin') return await signIn(request, await readJson(request), config, stores.auth);
      const actor = await requireOwner(request, config, stores.auth);
      if (action === 'upload') return await uploadPhoto(request, stores);
      const input = await readJson(request, 16384);
      switch (action) {
        case 'review':
          await moderate(stores.reviews, input, actor);
          break;
        case 'event':
          await changeEvent(stores.site, input);
          break;
        case 'media':
          await changeMedia(stores.site, input);
          break;
        case 'settings':
          await saveSettings(stores.site, input);
          break;
        case 'lead':
          if (!leadStatuses.includes(input.status)) throw new RequestError(400, 'Choose a valid enquiry status.');
          await update(stores.leads, state => {
            const lead = findRecord(state.leads, input.id);
            lead.status = input.status;
            lead.updatedAt = new Date().toISOString();
          });
          break;
        default:
          throw new RequestError(404, 'That action was not found.');
      }
      return json({ saved: true });
    } catch (error) {
      return handleFailure(error);
    }
  };
}

async function moderate(store, input, actor) {
  const note = field(input.note, 500, 'the internal note');
  await update(store, state => {
    const review = findRecord(state.reviews, input.id);
    const status = statusOf(review);
    if (status === 'withdrawn') throw new RequestError(409, 'This review has been withdrawn.');
    if (input.operation === 'reply') {
      if (status !== 'published') throw new RequestError(409, 'Publish the review before adding a public reply.');
      const reply = field(input.reply, 600, 'the public reply');
      review.response = reply ? { text: reply, at: new Date().toISOString() } : null;
      recordEvent(review, reply ? 'response saved' : 'response cleared', actor);
      return;
    }
    if (input.operation === 'verify') {
      if (!review.permission || ['published', 'private', 'rejected'].includes(status)) throw new RequestError(409, 'Only a consented review awaiting approval can be verified.');
      if (!note || !evidenceTypes.includes(input.evidence)) throw new RequestError(400, 'Choose an evidence type and record a short internal verification note.');
      review.verification = { type: input.evidence, note, at: new Date().toISOString(), actor };
      review.status = 'verified';
    } else if (input.operation === 'publish') {
      if (!review.permission || status !== 'verified' || !review.verification?.note) {
        throw new RequestError(409, 'Publication requires consent and recorded verification.');
      }
      review.status = 'published';
      review.publishedAt = new Date().toISOString();
    } else if (input.operation === 'unpublish') {
      if (status !== 'published') return false;
      review.status = review.verification ? 'verified' : 'pending';
    } else if (input.operation === 'request') {
      if (status === 'published') throw new RequestError(409, 'Unpublish the review before requesting verification.');
      if (!note) throw new RequestError(400, 'Record what needs to be verified.');
      review.status = 'verification-requested';
      delete review.verification;
    } else if (input.operation === 'reject') {
      if (!note) throw new RequestError(400, 'Record a short reason for rejection.');
      review.status = 'rejected';
      delete review.verification;
    } else if (input.operation === 'private') {
      review.status = 'private';
      delete review.verification;
    } else {
      throw new RequestError(400, 'Choose a valid review action.');
    }
    recordEvent(review, input.operation, actor, note);
  });
}

async function changeEvent(store, input) {
  if (input.id) {
    return update(store, state => { findRecord(state.events, input.id).disabled = true; });
  }
  const date = dateField(input.date);
  if (!date || !occasions.includes(input.category)) throw new RequestError(400, 'Enter an event date and category.');
  const event = {
    id: randomUUID(), token: randomBytes(24).toString('base64url'),
    date, category: input.category, reference: field(input.reference, 80, 'the internal event reference'),
    disabled: false, createdAt: new Date().toISOString(),
  };
  return update(store, state => {
    if (state.events.length >= 300) throw new RequestError(409, 'The event QR catalogue is full.');
    state.events.unshift(event);
  });
}

async function eventQr(request, url, store, environment) {
  const { state } = await store.read();
  const event = findRecord(state.events, url.searchParams.get('id'));
  const target = (environment === 'production' ? 'https://www.flavorfusioncaterer.com' : new URL(request.url).origin)
    + '/review#event=' + event.token;
  const format = url.searchParams.get('format');
  if (format === 'url') return json({ url: target });
  if (!['png', 'svg'].includes(format)) throw new RequestError(400, 'Choose PNG or SVG.');
  const options = { width: 768, margin: 4, errorCorrectionLevel: 'M' };
  const body = format === 'svg' ? await QRCode.toString(target, { ...options, type: 'svg' }) : await QRCode.toBuffer(target, options);
  return new Response(body, { headers: {
    'Content-Type': format === 'svg' ? 'image/svg+xml' : 'image/png',
    'Content-Disposition': 'attachment; filename="flavor-fusion-event.' + format + '"',
    'Cache-Control': 'no-store',
  } });
}

async function uploadPhoto(request, stores) {
  const kind = request.headers.get('content-type');
  if (!['image/jpeg','image/png','image/webp','image/avif'].includes(kind)) throw new RequestError(415, 'Choose a JPEG, PNG, WebP or AVIF photograph.');
  const { state } = await stores.site.read();
  if (state.media.length >= 240) throw new RequestError(409, 'The gallery catalogue is full.');
  const source = await readBytes(request, photoLimit);
  let large, small;
  try {
    const photo = sharp(source, { limitInputPixels: 30000000, failOn: 'error' });
    const metadata = await photo.metadata();
    if (!['jpeg','png','webp','heif'].includes(metadata.format) || metadata.pages > 1) throw new Error('Invalid image');
    const base = photo.rotate().resize({ width: 1500, height: 1500, fit: 'inside', withoutEnlargement: true });
    [large, small] = await Promise.all([
      base.clone().webp({ quality: 82 }).toBuffer({ resolveWithObject: true }),
      photo.clone().rotate().resize({ width: 540, height: 540, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(),
    ]);
  } catch {
    throw new RequestError(400, 'The file must be a readable, single-frame photograph.');
  }
  if (large.data.length > photoLimit) throw new RequestError(413, 'Use a smaller photo.');
  const id = randomUUID();
  await Promise.all([stores.assets.put(id, large.data), stores.assets.put(id + '-small', small)]);
  await update(stores.site, state => {
    if (state.media.length >= 240) throw new RequestError(409, 'The gallery catalogue is full.');
    const { width, height } = large.info;
    state.media.push({ id, kind: 'photo', width, height, category: 'Food photography', caption: '', alt: '', published: false, approved: false });
  });
  return json({ id }, 201);
}

function approvedVideo(value) {
  const text = field(value, 450, 'the official video link', true);
  try {
    const url = new URL(text);
    if (url.origin === 'https://youtu.be' && /^\/[\w-]{11}$/.test(url.pathname)) return 'https://www.youtube.com/watch?v=' + url.pathname.slice(1);
    if (url.origin === 'https://www.youtube.com' && url.pathname === '/watch' && /^[\w-]{11}$/.test(url.searchParams.get('v') ?? '')) {
      return 'https://www.youtube.com/watch?v=' + url.searchParams.get('v');
    }
    if (url.origin === 'https://vimeo.com' && /^\/\d+$/.test(url.pathname)) return url.origin + url.pathname;
  } catch {
    // Only exact supported origins and paths are accepted.
  }
  throw new RequestError(400, 'Enter an approved YouTube or Vimeo video link.');
}

async function changeMedia(store, input) {
  if (!input.id) {
    const videoUrl = approvedVideo(input.videoUrl);
    return update(store, state => {
      if (state.media.length >= 240) throw new RequestError(409, 'The gallery catalogue is full.');
      state.media.push({ id: randomUUID(), kind: 'video', videoUrl, category: 'Weddings', caption: '', alt: '', published: false, approved: false });
    });
  }
  await update(store, state => {
    const media = findRecord(state.media, input.id);
    if (['up', 'down'].includes(input.operation)) {
      const present = state.media.indexOf(media);
      const next = present + (input.operation === 'up' ? -1 : 1);
      if (next < 0 || next >= state.media.length) return false;
      [state.media[present], state.media[next]] = [state.media[next], media];
      return;
    }
    const publishing = input.published === true;
    if (!categories.includes(input.category)) throw new RequestError(400, 'Choose a gallery category.');
    if (publishing && input.approved !== true) throw new RequestError(400, 'Confirm originality and permission before publishing.');
    const caption = field(input.caption, 180, 'the caption', publishing);
    const alt = field(input.alt, 240, 'the image description', publishing && media.kind === 'photo');
    const transcript = media.kind === 'video' ? field(input.transcript, 3000, 'the transcript or caption confirmation') : '';
    if (publishing && media.kind === 'video' && !transcript && input.captionsConfirmed !== true) {
      throw new RequestError(400, 'Provide a transcript or confirm the video can be understood with its existing captions or without sound.');
    }
    Object.assign(media, { caption, alt, transcript, captionsConfirmed: input.captionsConfirmed === true,
      category: input.category, published: publishing, approved: input.approved === true });
  });
}

async function saveSettings(store, input) {
  const email = field(input.email, 150, 'the business email');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new RequestError(400, 'Enter a valid business email.');
  const instagram = field(input.instagram, 160, 'the official Instagram link');
  if (instagram && !/^https:\/\/www\.instagram\.com\/[a-zA-Z0-9_.]+\/?$/.test(instagram)) {
    throw new RequestError(400, 'Enter the official Instagram profile URL.');
  }
  const reviewsUrl = field(input.reviewsUrl, 300, 'the external reviews link');
  if (reviewsUrl && !/^https:\/\/[^\s]+$/.test(reviewsUrl)) throw new RequestError(400, 'Enter the full external reviews link, starting with https://.');
  const phones = [input.primary, input.secondary].map((value, index) => {
    const fallback = ['919819576256','918104334307'][index];
    const text = field(value, 25, 'the phone number').replace(/[\s+()-]/g, '');
    if (text && !/^91\d{10}$/.test(text)) throw new RequestError(400, 'Enter an Indian phone number with country code 91.');
    return text || fallback;
  });
  const settings = { email, instagram, reviewsUrl, phones, venueNote: field(input.venueNote, 350, 'the venue information'),
    address: field(input.address, 240, 'the business address') };
  await update(store, state => { state.settings = settings; });
}

async function backup(stores, environment) {
  const { state: reviews } = await stores.reviews.read();
  const { state: site } = await stores.site.read();
  const { state: leads } = await stores.leads.read();
  return json({ schema: 2, environment, createdAt: new Date().toISOString(), reviews: reviews.reviews, site, leads: leads.leads }, 200, {
    'Content-Disposition': 'attachment; filename="flavor-fusion-private-data.json"',
  });
}

export default { fetch: createOwnerHandler() };
