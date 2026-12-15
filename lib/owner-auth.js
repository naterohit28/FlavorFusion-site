import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { digest, ipKey, json, RequestError, update, rate } from './v2-http.js';

const duration = 8 * 3600;
const jwks = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const name = '__Host-ff-owner';

export function getOwnerConfig(env) {
  const key = env.VERCEL_ENV === 'production' ? env.REVIEW_ADMIN_TOKEN : env.FF_PREVIEW_OWNER_KEY;
  if (typeof key !== 'string' || key.length < 32) return null;
  const clientId = env.FF_GOOGLE_CLIENT_ID?.trim();
  const email = env.FF_GOOGLE_OWNER_EMAIL?.trim().toLowerCase();
  return { key, google: clientId && email ? { clientId, email } : null };
}

export function cookieValue(request, key) {
  return request.headers.get('cookie')?.split(';').map(pair => pair.trim())
    .find(pair => pair.startsWith(key + '='))?.slice(key.length + 1) || '';
}

function cookie(key, value, age) {
  return key + '=' + value + '; Path=/; Max-Age=' + age + '; HttpOnly; Secure; SameSite=Strict';
}

function sessionKey(request, config) {
  const token = cookieValue(request, name);
  return /^[a-f0-9]{64}$/.test(token) ? digest(config.key, 'owner session', token) : '';
}

export async function requireOwner(request, config, store) {
  const key = sessionKey(request, config);
  if (!key) throw new RequestError(401, 'Sign in to continue.');
  const { state } = await store.read();
  const session = state.sessions[key];
  if (!session || session.until <= Date.now() || session.mode !== (config.google ? 'google' : 'passcode')) {
    throw new RequestError(401, 'Sign in to continue.');
  }
  return session.actor;
}

export function signInDetails(config) {
  if (!config.google) return json({ mode: 'passcode' });
  const nonce = randomBytes(32).toString('hex');
  return json({ mode: 'google', clientId: config.google.clientId, nonce }, 200, {
    'Set-Cookie': cookie('__Host-ff-login', nonce, 600),
  });
}

export async function signIn(request, input, config, store, verify = jwtVerify) {
  const ip = ipKey(request, config.key, 'owner sign in');
  await update(store, state => rate(state, ip, 10));
  let actor = 'owner';
  if (config.google) {
    const nonce = cookieValue(request, '__Host-ff-login');
    if (!nonce || typeof input.credential !== 'string') throw new RequestError(401, 'Open a fresh Google sign-in and try again.');
    let claims;
    try {
      ({ payload: claims } = await verify(input.credential, jwks, {
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience: config.google.clientId,
        requiredClaims: ['sub', 'iat', 'exp'],
        maxTokenAge: '5 minutes',
      }));
    } catch {
      throw new RequestError(401, 'Google sign-in could not be verified.');
    }
    const email = claims.email?.toLowerCase();
    if (claims.nonce !== nonce || email !== config.google.email || claims.email_verified !== true
        || !(email.endsWith('@gmail.com') || claims.hd === email.split('@')[1])) {
      throw new RequestError(403, 'Use the Google account approved for this website.');
    }
    actor = 'google:' + claims.sub;
  } else {
    const submitted = typeof input.passphrase === 'string' ? input.passphrase : '';
    const hash = value => createHash('sha256').update(value).digest();
    if (!timingSafeEqual(hash(submitted), hash(config.key))) throw new RequestError(401, 'The passphrase is incorrect.');
  }
  const token = randomBytes(32).toString('hex');
  const id = digest(config.key, 'owner session', token);
  await update(store, state => {
    const now = Date.now();
    for (const [key, session] of Object.entries(state.sessions)) if (session.until <= now) delete state.sessions[key];
    const previous = sessionKey(request, config);
    delete state.sessions[previous];
    state.sessions[id] = { actor, until: now + duration * 1000, mode: config.google ? 'google' : 'passcode' };
  });
  const response = json({ signedIn: true });
  response.headers.append('Set-Cookie', cookie(name, token, duration));
  response.headers.append('Set-Cookie', cookie('__Host-ff-login', '', 0));
  return response;
}

export async function signOut(request, config, store) {
  const key = sessionKey(request, config);
  if (key) await update(store, state => state.sessions[key] ? delete state.sessions[key] : false);
  return json({ signedOut: true }, 200, { 'Set-Cookie': cookie(name, '', 0) });
}
