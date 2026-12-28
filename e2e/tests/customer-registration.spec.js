import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { test } from '../helpers/test-data.js';

const registerPath = '/api/v1/auth/register';
const verifyPage = '/verify-email';
const verifyPath = '/api/v1/auth/verify-email';
const verificationSubject = 'Xác thực tài khoản Cinema VN';

test.use({ trace: 'off', screenshot: 'off', video: 'off' });

function localOrigin(value, variable) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${variable} must be a local HTTP origin.`);
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.href !== `${url.origin}/`
  ) {
    throw new Error(`${variable} must be a local HTTP origin.`);
  }
  return url.origin;
}

async function mailpitJson(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(4000) });
  if (!response.ok) throw new Error(`Mailpit returned HTTP ${response.status}.`);
  return response.json();
}

async function readVerificationLink(mailpit, email, appOrigin) {
  const search = new URL('/api/v1/search', mailpit);
  search.searchParams.set('query', `to:${email}`);
  const matches = async () => {
    const { messages } = await mailpitJson(search);
    return messages.filter(
      ({ To, Subject }) =>
        To.length === 1 && To[0].Address === email && Subject === verificationSubject
    );
  };
  await expect.poll(async () => (await matches()).length, { timeout: 15000 }).toBe(1);
  const [{ ID }] = await matches();
  const { Text } = await mailpitJson(new URL(`/api/v1/message/${encodeURIComponent(ID)}`, mailpit));
  const links = Text.split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^https?:\/\//.test(line));
  if (links.length !== 1) throw new Error('Expected one verification link in the Mailpit message.');
  let link;
  try {
    link = new URL(links[0]);
  } catch {
    throw new Error('The Mailpit message contained a malformed verification link.');
  }
  if (
    link.origin !== appOrigin ||
    link.pathname !== verifyPage ||
    link.username ||
    link.password ||
    link.hash ||
    link.searchParams.size !== 1 ||
    !/^[a-f0-9]{64}$/.test(link.searchParams.get('token') ?? '')
  ) {
    throw new Error('The Mailpit verification link does not match the local app contract.');
  }
  return link;
}

async function submitRegistration(page) {
  const [response] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' && new URL(response.url()).pathname === registerPath,
      { timeout: 10000 }
    ),
    page.getByRole('button', { name: 'Tiếp tục', exact: true }).click({ timeout: 5000 }),
  ]);
  return response;
}

async function withRegistrationPassword(page, password, submit) {
  try {
    try {
      await page.getByLabel(/Mật khẩu$/).fill(password, { timeout: 4000 });
    } catch {
      throw new Error('Could not fill the registration password.');
    }
    return await submit();
  } finally {
    // Playwright's failure snapshots can include the value of a password input.
    await page.evaluate(() => {
      const field = globalThis.document.getElementById('reg-password');
      if (field) field.value = '';
    });
  }
}

async function postAuthSecret(page, path, data) {
  try {
    return await page.request.post(path, { data, timeout: 8000 });
  } catch {
    throw new Error(`Auth request to ${path} failed.`);
  }
}

async function openVerificationLink(page, link) {
  await page.goto(verifyPage);
  await expect(page.getByRole('heading', { name: 'Xác thực email' })).toBeVisible();
  try {
    // Let the real SPA handle the received link without sending the token in a document
    // request or Referer header, which the local reverse proxy would log.
    const [response] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === 'POST' && new URL(response.url()).pathname === verifyPath,
        { timeout: 8000 }
      ),
      page.evaluate((path) => {
        const { document, history, PopStateEvent } = globalThis;
        const referrer = document.createElement('meta');
        referrer.name = 'referrer';
        referrer.content = 'no-referrer';
        document.head.append(referrer);
        history.replaceState(history.state, '', path);
        globalThis.dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
      }, link.pathname + link.search),
    ]);
    return response;
  } finally {
    await page.evaluate(() => {
      const { history, location } = globalThis;
      history.replaceState(history.state, '', location.pathname);
    });
  }
}

test('customer registers and verifies the account using the real email', async ({
  page,
  baseURL,
  testData,
}) => {
  const appOrigin = localOrigin(baseURL, 'E2E_BASE_URL');
  const mailpit = localOrigin(process.env.MAILPIT_URL ?? 'http://localhost:8025', 'MAILPIT_URL');
  const identity = testData.unique();
  const email = `${identity.code}-task10@example.test`;
  const password = `Aa9-${randomUUID()}`;
  const emailField = page.getByRole('textbox', { name: 'Email', exact: true });
  const fillForm = async (address) => {
    await page.getByLabel('Họ và tên').fill(identity.name);
    await emailField.fill(address);
  };
  let posts = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === registerPath) posts += 1;
  });

  await page.goto('/register');
  await fillForm('invalid-email');
  await withRegistrationPassword(page, password, () =>
    page.getByRole('button', { name: 'Tiếp tục', exact: true }).click({ timeout: 5000 })
  );
  await expect(page.getByRole('alert')).toHaveText('Địa chỉ email không hợp lệ');
  expect(await page.locator('#reg-password').evaluate((field) => field.value === '')).toBe(true);
  expect(posts).toBe(0);

  testData.trackRegisteredCustomer(email);
  await emailField.fill(email);
  const created = await withRegistrationPassword(page, password, () => submitRegistration(page));
  expect(created.status()).toBe(201);
  const {
    data: { user },
  } = await created.json();
  const expectedUser = {
    id: expect.stringMatching(/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i),
    email,
    fullName: identity.name,
    role: 'customer',
    isActive: true,
    emailVerifiedAt: null,
  };
  expect(user).toMatchObject(expectedUser);
  await expect(page.getByRole('alert')).toContainText(
    'Vui lòng kiểm tra email để xác thực tài khoản'
  );
  const stored = await testData.getAdminUser(user.id);
  expect(stored).toMatchObject({ ...expectedUser, id: user.id });

  const unverified = await postAuthSecret(page, '/api/v1/auth/login', { email, password });
  expect(unverified.status()).toBe(403);
  const denied = await unverified.json();
  expect(denied.code).toBe('EMAIL_NOT_VERIFIED');
  expect(Boolean(denied.data?.accessToken || unverified.headers()['set-cookie'])).toBe(false);

  await page.goto('/register');
  await fillForm(email);
  const duplicate = await withRegistrationPassword(page, password, () => submitRegistration(page));
  expect(duplicate.status()).toBe(409);
  await expect(page.getByRole('alert')).toHaveText('Địa chỉ email này đã được đăng ký tài khoản.');

  const link = await readVerificationLink(mailpit, email, appOrigin);
  const verified = await openVerificationLink(page, link);
  expect(verified.status()).toBe(200);
  await expect(page.getByRole('alert')).toContainText('Xác thực thành công');
  await expect(page.getByRole('link', { name: 'Đăng nhập ngay' })).toHaveAttribute(
    'href',
    '/login'
  );
  const confirmed = await testData.getAdminUser(user.id);
  expect(confirmed).toMatchObject({
    ...expectedUser,
    id: user.id,
    emailVerifiedAt: expect.any(String),
  });
  expect(Number.isFinite(Date.parse(confirmed.emailVerifiedAt))).toBe(true);

  const replay = await postAuthSecret(page, verifyPath, {
    token: link.searchParams.get('token'),
  });
  expect(replay.status()).toBe(400);
  expect((await replay.json()).code).toBe('INVALID_VERIFICATION_TOKEN');
  expect((await testData.getAdminUser(user.id)).emailVerifiedAt).toBe(confirmed.emailVerifiedAt);
});
