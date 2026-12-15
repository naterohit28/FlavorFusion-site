import { BlobPreconditionFailedError, get, put } from '@vercel/blob';
import { getVercelOidcToken } from '@vercel/oidc';

export function storageCredentials(env, identity = getVercelOidcToken) {
  if (env.VERCEL_ENV === 'production') {
    return env.BLOB_READ_WRITE_TOKEN ? async () => ({ token: env.BLOB_READ_WRITE_TOKEN }) : null;
  }
  const storeId = env.FF_PREVIEW_STORE_ID;
  if (storeId && storeId !== env.BLOB_STORE_ID) {
    return async () => {
      const oidcToken = await identity();
      if (!oidcToken) throw new Error('Missing Preview Blob identity');
      return { storeId, oidcToken };
    };
  }
  const token = env.FF_PREVIEW_BLOB_TOKEN;
  return token && token !== env.BLOB_READ_WRITE_TOKEN ? async () => ({ token }) : null;
}

export function createBlobStore(credentials, path, initial) {
  async function read() {
    const result = await get(path, { ...(await credentials()), access: 'private', useCache: false });
    if (!result) return { state: structuredClone(initial), version: null };
    return { state: await new Response(result.stream).json(), version: result.blob.etag };
  }

  async function commit(state, version) {
    try {
      await put(path, JSON.stringify(state), {
        ...(await credentials()), access: 'private', allowOverwrite: version !== null,
        ...(version !== null && { ifMatch: version }), contentType: 'application/json',
      });
      return true;
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) return false;
      if (version === null && (await read()).version !== null) return false;
      throw error;
    }
  }

  return { read, commit };
}

export function createStores(env = process.env) {
  const credentials = storageCredentials(env);
  if (!credentials) return null;
  const scope = env.VERCEL_ENV === 'production' ? 'production' : 'preview-v2';
  return {
    reviews: createBlobStore(credentials, 'reviews/' + scope + '.json', { reviews: [], limits: {} }),
    site: createBlobStore(credentials, 'v2/' + scope + '/site.json', { media: [], events: [], settings: {} }),
    leads: createBlobStore(credentials, 'v2/' + scope + '/leads.json', { leads: [], limits: {} }),
    auth: createBlobStore(credentials, 'v2/' + scope + '/auth.json', { sessions: {}, limits: {} }),
    assets: {
      async put(id, bytes) {
        await put('v2/' + scope + '/media/' + id + '.webp', bytes, {
          ...(await credentials()), access: 'private', contentType: 'image/webp',
        });
      },
      async get(id) {
        return get('v2/' + scope + '/media/' + id + '.webp', { ...(await credentials()), access: 'private' });
      },
    },
  };
}
