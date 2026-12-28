import { createHash, createHmac, createPrivateKey, createPublicKey } from 'node:crypto';
import { spawn } from 'node:child_process';
import pg from 'pg';

const { DATABASE_URL, SERVICE_SEED, JWT_SECRET, FRONTEND_URL, PORT = '10000' } = process.env;
if (
  !DATABASE_URL ||
  !SERVICE_SEED ||
  SERVICE_SEED.length < 32 ||
  !JWT_SECRET ||
  JWT_SECRET.length < 32 ||
  !FRONTEND_URL
) {
  throw new Error('Missing deployment configuration');
}
const frontend = new URL(FRONTEND_URL).origin;
if (!frontend.startsWith('https://')) throw new Error('FRONTEND_URL must use HTTPS');
const roles = ['api', 'payment', 'notification'];
const connection = new pg.Client({ connectionString: DATABASE_URL });
await connection.connect();
try {
  for (const role of roles) await connection.query('CREATE SCHEMA IF NOT EXISTS "' + role + '"');
} finally {
  await connection.end();
}
const derive = (label) => createHmac('sha256', SERVICE_SEED).update(label).digest('hex');
const seed = createHash('sha256').update(SERVICE_SEED).digest();
const privateKey = createPrivateKey({
  key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]),
  format: 'der',
  type: 'pkcs8',
});
const privatePem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString();
const publicPem = createPublicKey(privateKey).export({ format: 'pem', type: 'spki' }).toString();
function environment(role) {
  const url = new URL(DATABASE_URL);
  url.searchParams.set('options', '-c search_path=' + role);
  const env = { ...process.env };
  delete env.SERVICE_SEED;
  return {
    ...env,
    NODE_ENV: 'production',
    DATABASE_URL: url.toString(),
    PORT: role === 'api' ? PORT : role === 'payment' ? '4001' : '4002',
    API_URL: 'http://127.0.0.1:' + PORT,
    PAYMENT_URL: 'http://127.0.0.1:4001',
    NOTIFICATION_URL: 'http://127.0.0.1:4002',
    FRONTEND_URL: frontend,
    CORS_ORIGINS: frontend,
    TRUST_PROXY: '1',
    SECURE_COOKIES: 'true',
    COOKIE_SECURE: 'true',
    PAYMENT_DEMO: 'true',
    SERVICE_ED25519_KEY: role === 'api' ? privatePem : publicPem,
    PAYMENT_API_KEY: derive('payment'),
    NOTIFICATION_API_KEY: derive('notification'),
    PAYMENT_WEBHOOK_SECRET: derive('webhook'),
    IP_HASH_SECRET: derive('ip-hash'),
  };
}
function run(args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn('npm', args, { env, stdio: 'inherit' });
    child.once('error', reject);
    child.once('exit', (code) =>
      code === 0 ? resolve() : reject(new Error('Command failed with exit code ' + code))
    );
  });
}
for (const role of roles)
  await run(['run', 'migrate', '--workspace=@cinema/' + role], environment(role));
if (process.env.SEED_CATALOG === 'true') {
  for (const name of ['01_concessions.js', '02_catalog.js', '04_seat_booking.js', '06_aeonbeta_sample_movies.js']) {
    await run(
      ['run', 'seed', '--workspace=@cinema/api', '--', '--specific=' + name],
      environment('api')
    );
  }
}
const children = roles.map((role) =>
  spawn(process.execPath, ['backend/' + role + '/src/index.js'], {
    env: environment(role),
    stdio: 'inherit',
  })
);
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill('SIGTERM');
  setTimeout(() => process.exit(code), 10000).unref();
}
for (const child of children) {
  child.once('error', () => stop(1));
  child.once('exit', () => {
    if (!stopping) stop(1);
  });
}
process.once('SIGTERM', () => stop(0));
process.once('SIGINT', () => stop(0));
