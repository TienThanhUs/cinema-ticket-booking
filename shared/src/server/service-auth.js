import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { importPKCS8, importSPKI, jwtVerify, SignJWT } from 'jose';

const algorithm = 'EdDSA';
const digest = (value) => createHash('sha256').update(value).digest();

export function apiKeyMatches(actual, expected) {
  return Boolean(
    expected && typeof actual === 'string' && timingSafeEqual(digest(actual), digest(expected))
  );
}

export async function loadPrivateKey(pem) {
  return importPKCS8(pem.replaceAll('\\n', '\n'), algorithm, { extractable: false });
}

export async function loadPublicKey(pem) {
  return importSPKI(pem.replaceAll('\\n', '\n'), algorithm);
}

export async function signServiceToken(key, { issuer, audience, scope }) {
  return new SignJWT({ scope })
    .setProtectedHeader({ alg: algorithm, typ: 'JWT' })
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime('60s')
    .sign(key);
}

export async function requireServiceToken(token, key, { issuer, audience, scope }) {
  const { payload } = await jwtVerify(token, key, {
    issuer,
    audience,
    algorithms: [algorithm],
    typ: 'JWT',
    requiredClaims: ['iat', 'exp'],
    maxTokenAge: '60s',
  });
  if (payload.scope !== scope || payload.exp - payload.iat > 60)
    throw new Error('Invalid scope or lifetime');
}

export function webhookSignature(secret, timestamp, body) {
  return createHmac('sha256', secret)
    .update(String(timestamp))
    .update('.')
    .update(body)
    .digest('hex');
}

export function verifyWebhook(secret, timestamp, signature, body, now = Date.now()) {
  if (
    !secret ||
    !/^\d{10}$/.test(timestamp ?? '') ||
    !/^[\da-f]{64}$/.test(signature ?? '') ||
    !Buffer.isBuffer(body) ||
    Math.abs(now - Number(timestamp) * 1000) > 300_000
  )
    return false;
  return timingSafeEqual(
    Buffer.from(signature, 'hex'),
    Buffer.from(webhookSignature(secret, timestamp, body), 'hex')
  );
}
