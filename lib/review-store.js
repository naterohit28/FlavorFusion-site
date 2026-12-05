import { BlobPreconditionFailedError, get, put } from '@vercel/blob';

export function createBlobReviewStore(env) {
  const environment = ['production', 'preview'].includes(env.VERCEL_ENV) ? env.VERCEL_ENV : 'development';
  const path = `reviews/${environment}.json`;
  const options = { access: 'private' };
  if (env.BLOB_READ_WRITE_TOKEN) options.token = env.BLOB_READ_WRITE_TOKEN;

  async function read() {
    const result = await get(path, { ...options, useCache: false });
    if (!result) return { state: { reviews: [], limits: {} }, version: null };
    return {
      state: await new Response(result.stream).json(),
      version: result.blob.etag,
    };
  }

  async function commit(state, version) {
    try {
      await put(path, JSON.stringify(state), {
        ...options,
        allowOverwrite: version !== null,
        ...(version !== null && { ifMatch: version }),
        contentType: 'application/json',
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
