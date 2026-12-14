import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { envSchema } from '../src/config/env.js';

function startWithSmtpCredentials(user, password) {
  const environment = { ...process.env };
  delete environment.SMTP_USER;
  delete environment.SMTP_PASSWORD;
  if (user !== undefined) environment.SMTP_USER = user;
  if (password !== undefined) environment.SMTP_PASSWORD = password;
  return spawnSync(
    process.execPath,
    ['--input-type=module', '-e', "import './src/config/env.js'"],
    {
      cwd: process.cwd(),
      env: environment,
      encoding: 'utf8',
    }
  );
}

describe('notification SMTP configuration', () => {
  it.each([
    [undefined, undefined],
    ['sender', 'secret'],
    ['', ''],
  ])('accepts a complete or absent credential pair', (user, password) => {
    expect(startWithSmtpCredentials(user, password).status).toBe(0);
  });

  it.each([
    ['sender', undefined],
    [undefined, 'secret'],
    ['sender', ''],
    ['', 'secret'],
    ['   ', 'secret'],
  ])('rejects a partial credential pair at startup', (user, password) => {
    const result = startWithSmtpCredentials(user, password);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('SMTP_PASSWORD');
    expect(result.stderr).not.toContain('secret');
  });

  it('normalizes empty Compose values to absent credentials', () => {
    const parsed = envSchema.parse({ SMTP_USER: '', SMTP_PASSWORD: '' });
    expect(parsed.SMTP_USER).toBeUndefined();
    expect(parsed.SMTP_PASSWORD).toBeUndefined();
  });
});
