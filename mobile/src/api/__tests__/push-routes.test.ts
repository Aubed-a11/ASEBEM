import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHttpApi } from '../httpRoutes';

// Jeton d'accès au format JWT, valable une heure : aucun rafraîchissement avant l'appel
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const access = `${b64({ alg: 'HS256' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 })}.signature`;

type Call = { url: string; method: string; body: unknown; auth: string | null };

function stubFetch(calls: Call[]) {
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    calls.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : null, auth: headers.get('Authorization') });
    return new Response(null, { status: 204 });
  }) as typeof fetch;
}

test('le jeton du téléphone est envoyé au service notifications avec la plateforme', async () => {
  const calls: Call[] = [];
  stubFetch(calls);
  const api = createHttpApi('https://api.exemple.test/api/v1', 'wss://api.exemple.test/ws');
  api.setTokens({ access, refresh: 'jeton-refresh' });
  await api.registerPushToken('fcm-abc:123', 'android');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].url, 'https://api.exemple.test/api/v1/devices/push-token/');
  assert.deepEqual(calls[0].body, { token: 'fcm-abc:123', platform: 'android' });
  assert.equal(calls[0].auth, `Bearer ${access}`);
});

test('à la déconnexion, le jeton est retiré, encodé dans la requête', async () => {
  const calls: Call[] = [];
  stubFetch(calls);
  const api = createHttpApi('https://api.exemple.test/api/v1', 'wss://api.exemple.test/ws');
  api.setTokens({ access, refresh: 'jeton-refresh' });
  await api.unregisterPushToken('fcm-abc:123/x');
  assert.equal(calls[0].method, 'DELETE');
  assert.equal(calls[0].url, 'https://api.exemple.test/api/v1/devices/push-token/?token=fcm-abc%3A123%2Fx');
});
