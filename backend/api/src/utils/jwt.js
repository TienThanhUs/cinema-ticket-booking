import { SignJWT, jwtVerify } from 'jose';
import { env } from '../config/env.js';

const ALLOWED_ALG = 'HS256';
const textEncoder = new TextEncoder();

function getSecretKey(secret = env.JWT_SECRET) {
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters');
  }
  return textEncoder.encode(secret);
}

export async function signAccessToken(
  user,
  {
    secret = env.JWT_SECRET,
    issuer = env.JWT_ISSUER,
    audience = env.JWT_AUDIENCE,
    ttlSeconds = env.ACCESS_TOKEN_TTL_SECONDS,
  } = {}
) {
  const key = getSecretKey(secret);
  const now = Math.floor(Date.now() / 1000);

  return new SignJWT({
    role: user.role,
    cinemaId: user.cinemaId ?? null,
    email: user.email,
  })
    .setProtectedHeader({ alg: ALLOWED_ALG, typ: 'JWT' })
    .setSubject(String(user.id))
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt(now)
    .setExpirationTime(now + ttlSeconds)
    .sign(key);
}

export async function verifyAccessToken(
  token,
  { secret = env.JWT_SECRET, issuer = env.JWT_ISSUER, audience = env.JWT_AUDIENCE } = {}
) {
  const key = getSecretKey(secret);
  const { payload } = await jwtVerify(token, key, {
    algorithms: [ALLOWED_ALG],
    issuer,
    audience,
  });

  if (!payload.sub || typeof payload.role !== 'string') {
    throw new Error('Invalid token claims');
  }

  return {
    id: payload.sub,
    role: payload.role,
    cinemaId: payload.cinemaId ?? null,
    email: payload.email ?? null,
    exp: payload.exp,
    iat: payload.iat,
  };
}
