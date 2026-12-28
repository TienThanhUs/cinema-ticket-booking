import http from 'node:http';
import https from 'node:https';

export const config = { api: { bodyParser: false } };
const hopByHop = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
]);

export default function handler(req, res) {
  let target;
  try {
    const origin = new URL(process.env.API_ORIGIN);
    if (origin.protocol !== 'https:' || origin.username || origin.password) throw new Error();
    const path = Array.isArray(req.query.path) ? req.query.path : [req.query.path];
    if (path.some((part) => !part || part === '.' || part === '..' || part.includes('/')))
      throw new Error();
    target = new URL('/api/' + path.map(encodeURIComponent).join('/'), origin.origin);
    target.search = new URL(req.url, 'https://local.invalid').search;
  } catch {
    res.statusCode = 503;
    return res.end('API unavailable');
  }
  const headers = Object.fromEntries(
    Object.entries(req.headers).filter(([key]) => !hopByHop.has(key.toLowerCase()))
  );
  const upstream = (target.protocol === 'https:' ? https : http).request(
    target,
    {
      method: req.method,
      headers,
    },
    (response) => {
      res.statusCode = response.statusCode;
      for (const [key, value] of Object.entries(response.headers)) {
        if (value !== undefined && !hopByHop.has(key.toLowerCase())) res.setHeader(key, value);
      }
      response.pipe(res);
    }
  );
  upstream.on('error', () => {
    if (!res.headersSent) res.statusCode = 502;
    res.end();
  });
  upstream.setTimeout(55000, () => upstream.destroy());
  req.pipe(upstream);
}
