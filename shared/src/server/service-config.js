import { HttpError } from './http.js';
import { apiKeyMatches, requireServiceToken, signServiceToken } from './service-auth.js';

export function serviceGuard({ key, publicKey, issuer = 'api', audience, scope }) {
  return async (req, _res, next) => {
    try {
      const match = /^Bearer (\S+)$/.exec(req.get('authorization') ?? '');
      if (!apiKeyMatches(req.get('x-api-key'), key) || !match || !publicKey) throw new Error();
      await requireServiceToken(match[1], publicKey, { issuer, audience, scope });
    } catch {
      throw new HttpError(401, 'Xác thực dịch vụ thất bại');
    }
    next();
  };
}

export function serviceClient({ url, key, privateKey, audience }) {
  return async (path, { scope, requestId, body, timeoutMs = 3000 } = {}) => {
    if (!url || !key || !privateKey) throw new HttpError(503, 'Dịch vụ chưa được cấu hình');
    const token = await signServiceToken(privateKey, { issuer: 'api', audience, scope });
    return fetch(new URL(path, url), {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        authorization: 'Bearer ' + token,
        'x-api-key': key,
        'x-request-id': requestId,
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
  };
}
