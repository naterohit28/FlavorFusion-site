import { createStores } from '../lib/review-store.js';
import { getOwnerConfig } from '../lib/owner-auth.js';
import { dateField, field, handleFailure, ipKey, json, occasions, rate, readJson, RequestError, sameOrigin, update, validId } from '../lib/v2-http.js';

export function createCallbackHandler({ env = process.env, stores = createStores(env), config = getOwnerConfig(env) } = {}) {
  return async request => {
    try {
      if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
      sameOrigin(request);
      if (!stores || !config) throw new RequestError(503, 'Callback requests are unavailable. Please call or use WhatsApp.');
      const body = await readJson(request);
      const mobile = field(body.mobile, 25, 'your mobile number', true).replace(/[\s()-]/g, '');
      if (body.website || body.consent !== true || !validId(body.submissionId) || !/^\+?\d{10,15}$/.test(mobile)
          || !occasions.includes(body.occasion) || !Number.isInteger(body.guests) || body.guests < 1 || body.guests > 100000) {
        throw new RequestError(400, 'Check the mobile number, event details and contact consent.');
      }
      const record = {
        id: body.submissionId, name: field(body.name, 80, 'your name', true), mobile,
        occasion: body.occasion, date: dateField(body.date), guests: body.guests,
        area: field(body.area, 150, 'the area or venue', true), notes: field(body.notes, 600, 'additional requirements'),
        consent: true, consentVersion: 'v2-1', status: 'new', createdAt: new Date().toISOString(),
      };
      const ip = ipKey(request, config.key, 'callback IP');
      await update(stores.leads, state => {
        if (state.leads.some(item => item.id === record.id)) return false;
        rate(state, 'callback:' + ip, 8);
        rate(state, 'callback:all', 150);
        if (state.leads.length >= 2000) throw new RequestError(503, 'The callback queue is full. Please call or use WhatsApp.');
        state.leads.unshift(record);
      });
      return json({ accepted: true }, 201);
    } catch (error) {
      return handleFailure(error);
    }
  };
}

export default { fetch: createCallbackHandler() };
