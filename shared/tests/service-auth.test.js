import { generateKeyPairSync } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { SignJWT } from 'jose';
import {
  apiKeyMatches,
  loadPrivateKey,
  loadPublicKey,
  requireServiceToken,
  signServiceToken,
  verifyWebhook,
  webhookSignature,
} from '../src/server/service-auth.js';

const claims = { issuer: 'api', audience: 'payment', scope: 'payments:write' };
const secret = 'secret for automated tests';
const body = Buffer.from('{"eventId":"event"}');
const timestamp = '1790000000';
const now = Number(timestamp) * 1000;

describe('service authentication', () => {
  let privateKey;
  let publicKey;
  let token;
  beforeAll(async () => {
    const pair = generateKeyPairSync('ed25519', {
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    privateKey = await loadPrivateKey(pair.privateKey);
    publicKey = await loadPublicKey(pair.publicKey);
    token = await signServiceToken(privateKey, claims);
  });
  it('accepts the configured API key', () => expect(apiKeyMatches(secret, secret)).toBe(true));
  it('rejects missing and differing API keys', () => {
    expect(apiKeyMatches(undefined, secret)).toBe(false);
    expect(apiKeyMatches(secret + 'x', secret)).toBe(false);
  });
  it('accepts an Ed25519 service token', async () => {
    await expect(requireServiceToken(token, publicKey, claims)).resolves.toBeUndefined();
  });
  it('checks audience', async () => {
    await expect(
      requireServiceToken(token, publicKey, { ...claims, audience: 'notification' })
    ).rejects.toThrow();
  });
  it('checks issuer', async () => {
    await expect(
      requireServiceToken(token, publicKey, { ...claims, issuer: 'other' })
    ).rejects.toThrow();
  });
  it('checks scope', async () => {
    await expect(
      requireServiceToken(token, publicKey, { ...claims, scope: 'payments:read' })
    ).rejects.toThrow();
  });
  it('rejects expiration and excessive lifetime', async () => {
    const issued = Math.floor(Date.now() / 1000);
    for (const [iat, exp] of [
      [issued - 80, issued - 20],
      [issued, issued + 61],
    ]) {
      const custom = await new SignJWT({ scope: claims.scope })
        .setProtectedHeader({ alg: 'EdDSA', typ: 'JWT' })
        .setIssuer(claims.issuer)
        .setAudience(claims.audience)
        .setIssuedAt(iat)
        .setExpirationTime(exp)
        .sign(privateKey);
      await expect(requireServiceToken(custom, publicKey, claims)).rejects.toThrow();
    }
  });
  it('authenticates the exact body at the five-minute boundary', () => {
    expect(
      verifyWebhook(
        secret,
        timestamp,
        webhookSignature(secret, timestamp, body),
        body,
        now + 300_000
      )
    ).toBe(true);
  });
  it('rejects a modified body and expired timestamp', () => {
    const signature = webhookSignature(secret, timestamp, body);
    expect(verifyWebhook(secret, timestamp, signature, Buffer.from('{}'), now)).toBe(false);
    expect(verifyWebhook(secret, timestamp, signature, body, now + 300_001)).toBe(false);
  });
  it('rejects malformed signatures and timestamps', () => {
    expect(verifyWebhook(secret, timestamp, 'abc', body, now)).toBe(false);
    expect(verifyWebhook(secret, 'invalid', '0'.repeat(64), body, now)).toBe(false);
  });
});
