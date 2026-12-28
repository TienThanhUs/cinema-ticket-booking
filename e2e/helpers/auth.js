import { test as base } from '@playwright/test';

const roles = ['admin', 'manager', 'staff', 'customer'];
const loopbackHosts = ['localhost', '127.0.0.1', '[::1]'];

function parseTestOrigin(baseURL) {
  let url;
  try {
    url = new URL(baseURL?.trim());
  } catch {
    throw new Error('E2E_BASE_URL must be an absolute HTTP(S) origin.');
  }

  if (!['http:', 'https:'].includes(url.protocol) || url.href !== `${url.origin}/`) {
    throw new Error(
      'E2E_BASE_URL must be an HTTP(S) origin without credentials, a path, or a query.'
    );
  }
  if (url.protocol === 'http:' && !loopbackHosts.includes(url.hostname)) {
    throw new Error('E2E_BASE_URL must use HTTPS outside loopback.');
  }
  return url;
}

function credentialsFor(role, hostname) {
  const prefix = `E2E_${role.toUpperCase()}`;
  const email = process.env[`${prefix}_EMAIL`]?.trim().toLowerCase();
  const password = process.env[`${prefix}_PASSWORD`];
  if (email && password?.trim()) return { email, password };

  if (email === undefined && password === undefined && loopbackHosts.includes(hostname)) {
    // These public demo credentials match backend/api/seeds/03_auth_users.js.
    return { email: `${role}@cinema.vn`, password: 'Password123' };
  }

  throw new Error(`Set both ${prefix}_EMAIL and ${prefix}_PASSWORD for the E2E test account.`);
}

export const test = base.extend({
  loginAs: async ({ browser, baseURL, trace, timezoneId }, use, testInfo) => {
    if (trace !== 'off' && trace?.mode !== 'off') {
      throw new Error('Run the E2E role login with Playwright tracing disabled.');
    }

    const { origin, hostname } = parseTestOrigin(baseURL);
    const pendingContexts = [];
    let contextCloseFailed = false;

    try {
      await use(async (role, fixtureCredentials) => {
        if (!roles.includes(role)) {
          throw new Error(`Unsupported E2E login role: ${role}`);
        }
        const credentials = fixtureCredentials ?? credentialsFor(role, hostname);
        const pendingContext = browser.newContext({ baseURL: origin, timezoneId });
        pendingContexts.push(pendingContext);
        const context = await pendingContext;

        // context.request shares the real HttpOnly refresh cookie with this browser context.
        let response;
        try {
          response = await context.request.post('/api/v1/auth/login', {
            data: credentials,
            maxRedirects: 0,
          });
        } catch {
          throw new Error(`E2E login request for ${role} could not be completed.`);
        }
        if (!response.ok()) {
          throw new Error(`E2E login for ${role} failed with HTTP ${response.status()}.`);
        }

        let payload;
        try {
          payload = await response.json();
        } catch {
          throw new Error(`E2E login for ${role} returned invalid JSON.`);
        }
        const { user, accessToken } = payload?.data ?? {};
        if (typeof accessToken !== 'string' || !accessToken.trim()) {
          throw new Error(`E2E login for ${role} did not return an access token.`);
        }
        if (
          user?.role !== role ||
          user.email !== credentials.email ||
          typeof user.id !== 'string' ||
          !user.id.trim()
        ) {
          throw new Error(`E2E login for ${role} returned an unexpected user identity.`);
        }

        return { page: await context.newPage(), context, user };
      });
    } finally {
      const closedContexts = await Promise.allSettled(
        pendingContexts.map(async (pendingContext) => {
          const context = await pendingContext.catch(() => undefined);
          await context?.close();
        })
      );
      contextCloseFailed = closedContexts.some((result) => result.status === 'rejected');
    }
    if (contextCloseFailed && testInfo.status === 'passed') {
      throw new Error('Failed to close one or more E2E login contexts.');
    }
  },
});
