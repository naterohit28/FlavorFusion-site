import { createStores } from '../lib/review-store.js';
import { getOwnerConfig, requireOwner } from '../lib/owner-auth.js';
import { handleFailure, json, RequestError, validId } from '../lib/v2-http.js';

export function createSiteHandler({ env = process.env, stores = createStores(env), config = getOwnerConfig(env) } = {}) {
  return async request => {
    try {
      if (request.method !== 'GET') return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET' });
      const url = new URL(request.url);
      const id = url.searchParams.get('photo');
      const { state } = stores ? await stores.site.read() : { state: { media: [], settings: {} } };
      if (id) {
        const variant = url.searchParams.get('size') === 'small' ? '-small' : '';
        const photo = validId(id) && state.media.find(item => item.id === id && item.kind === 'photo');
        if (!photo) throw new RequestError(404, 'Photo not found.');
        if (!photo.published) {
          if (!config) throw new RequestError(404, 'Photo not found.');
          await requireOwner(request, config, stores.auth);
        }
        const result = await stores.assets.get(id + variant);
        if (!result?.stream) throw new RequestError(404, 'Photo not found.');
        return new Response(result.stream, { headers: {
          'Content-Type': 'image/webp', 'Cache-Control': photo.published ? 'public, max-age=0, must-revalidate' : 'no-store',
        } });
      }
      const media = state.media.filter(item => item.published).map(({ id, kind, category, caption, alt, width, height, videoUrl, transcript }) =>
        ({ id, kind, category, caption, alt, width, height, videoUrl, transcript }));
      return json({ media, settings: state.settings, analytics: env.VERCEL_ENV === 'production' && env.FF_ENABLE_ANALYTICS === '1' });
    } catch (error) {
      return handleFailure(error);
    }
  };
}

export default { fetch: createSiteHandler() };
