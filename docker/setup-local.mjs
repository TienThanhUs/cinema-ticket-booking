import process from 'node:process';
import { randomBytes, generateKeyPairSync } from 'node:crypto';
import { readFileSync, writeFileSync, chmodSync } from 'node:fs';

const environmentPath = '/postgres/settings.json';
let settings;
try {
  settings = JSON.parse(readFileSync(environmentPath, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const secret = () => randomBytes(32).toString('hex');
if (!settings) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  settings = {
    publicKey,
    privateKey,
    paymentKey: secret(),
    notificationKey: secret(),
    webhookSecret: secret(),
    postgres: secret(),
    api: secret(),
    payment: secret(),
    notification: secret(),
  };
  writeFileSync(environmentPath, JSON.stringify(settings), { mode: 0o600 });
}
function save(path, body) {
  writeFileSync(path, body, { mode: 0o644 });
  chmodSync(path, 0o644);
}
save('/postgres/password', process.env.LEGACY_POSTGRES_PASSWORD || settings.postgres);
for (const role of ['api', 'payment', 'notification']) {
  save('/postgres/' + role, settings[role]);
  const db =
    'postgresql://cinema_' + role + '_app:' + settings[role] + '@postgres:5432/cinema_' + role;
  save('/' + role + '/database-url', db);
  save(
    '/' + role + '/services.json',
    JSON.stringify({
      ed25519Key: role === 'api' ? settings.privateKey : settings.publicKey,
      ...(role !== 'notification' && {
        paymentKey: settings.paymentKey,
        webhookSecret: settings.webhookSecret,
      }),
      ...(role !== 'payment' && { notificationKey: settings.notificationKey }),
    })
  );
}
