import { readFile } from 'node:fs/promises';
import { loadPrivateKey, loadPublicKey } from './service-auth.js';

export async function readServiceConfig(env, role) {
  const file = env.SERVICE_CONFIG_FILE;
  const entries = file ? JSON.parse(await readFile(file, 'utf8')) : {};
  const pem = env.SERVICE_ED25519_KEY || entries.ed25519Key;
  const key = pem ? await (role === 'api' ? loadPrivateKey(pem) : loadPublicKey(pem)) : undefined;
  const result = {
    privateKey: role === 'api' ? key : undefined,
    publicKey: role !== 'api' ? key : undefined,
    paymentKey: env.PAYMENT_API_KEY || entries.paymentKey,
    notificationKey: env.NOTIFICATION_API_KEY || entries.notificationKey,
    webhookSecret: env.PAYMENT_WEBHOOK_SECRET || entries.webhookSecret,
  };
  if (env.NODE_ENV === 'production' && (env.PAYMENT_DEMO || role === 'notification')) {
    const required = {
      api: ['privateKey', 'paymentKey', 'notificationKey', 'webhookSecret'],
      payment: ['publicKey', 'paymentKey', 'webhookSecret'],
      notification: ['publicKey', 'notificationKey'],
    }[role];
    for (const name of required) {
      if (!result[name] || (typeof result[name] === 'string' && result[name].length < 32)) {
        throw new Error('Missing or invalid service configuration: ' + name);
      }
    }
  }
  return result;
}

export function startServer(app, { port, db, work }) {
  const server = app.listen(port, () => console.log('Listening on port ' + port));
  let stopping = false;
  let timeout;
  let running = Promise.resolve();
  const tick = () => {
    if (stopping) return;
    running = Promise.resolve()
      .then(work)
      .catch(() => {
        console.warn(JSON.stringify({ message: 'Background job failed and will be retried' }));
      })
      .finally(() => {
        if (!stopping) timeout = setTimeout(tick, 1000);
      });
  };
  if (work) tick();
  const stop = () => {
    if (stopping) return;
    stopping = true;
    clearTimeout(timeout);
    server.close(async () => {
      await running;
      await db.destroy();
    });
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}
