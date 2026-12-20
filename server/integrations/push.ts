/**
 * Web Push without a dependency: VAPID (RFC 8292) + aes128gcm payload
 * encryption (RFC 8188 / 8291), using node:crypto only.
 */
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from 'node:crypto';
import { env } from './registry.ts';

const b64 = (b: Buffer | Uint8Array | string) => Buffer.from(b as Buffer).toString('base64url');
export interface Subscription { endpoint: string; p256dh: string; auth: string }

export function encryptPayload(payload: string, sub: Pick<Subscription, 'p256dh' | 'auth'>, opts: { salt?: Buffer; privateKey?: Buffer } = {}): Buffer {
  const receiver = Buffer.from(sub.p256dh, 'base64url'), secret = Buffer.from(sub.auth, 'base64url');
  const ecdh = createECDH('prime256v1');
  if (opts.privateKey) ecdh.setPrivateKey(opts.privateKey); else ecdh.generateKeys();
  const sender = ecdh.getPublicKey(), salt = opts.salt ?? randomBytes(16);
  const ikm = Buffer.from(hkdfSync('sha256', ecdh.computeSecret(receiver), secret, Buffer.concat([Buffer.from('WebPush: info\0'), receiver, sender]), 32));
  const key = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const cipher = createCipheriv('aes-128-gcm', key, nonce);
  const data = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload, 'utf8'), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const size = Buffer.alloc(4); size.writeUInt32BE(4096);
  return Buffer.concat([salt, size, Buffer.from([sender.length]), sender, data]);
}

export function vapidHeader(endpoint: string, keys: { publicKey: string; privateKey: string; subject: string }, now = Date.now()): string {
  const pub = Buffer.from(keys.publicKey, 'base64url');
  const key = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: keys.privateKey, x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33, 65)) } });
  const head = `${b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: keys.subject }))}`;
  return `vapid t=${head}.${b64(sign('sha256', Buffer.from(head), { key, dsaEncoding: 'ieee-p1363' }))}, k=${keys.publicKey}`;
}

/** Browser push services only: never call an arbitrary address a user supplied. */
const PUSH_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)\//;
export const isPushEndpoint = (url: string): boolean => PUSH_HOSTS.test(url);

export async function sendPush(sub: Subscription, payload: object, send: typeof fetch = fetch): Promise<'sent' | 'gone' | 'failed'> {
  if (!isPushEndpoint(sub.endpoint)) return 'gone';
  const keys = { publicKey: env('VAPID_PUBLIC_KEY'), privateKey: env('VAPID_PRIVATE_KEY'), subject: env('VAPID_SUBJECT') };
  const res = await send(sub.endpoint, {
    method: 'POST', body: new Uint8Array(encryptPayload(JSON.stringify(payload), sub)), signal: AbortSignal.timeout(8000),
    headers: { Authorization: vapidHeader(sub.endpoint, keys), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' },
  });
  return res.status < 300 ? 'sent' : res.status === 404 || res.status === 410 ? 'gone' : 'failed';
}
