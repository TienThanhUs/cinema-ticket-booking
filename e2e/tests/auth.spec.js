import { expect } from '@playwright/test';
import { test } from '../helpers/auth.js';

test('each role keeps its own real browser session', async ({ loginAs, page: guestPage }) => {
  const roles = ['admin', 'manager', 'staff', 'customer'];
  const sessions = await Promise.all(
    roles.map(async (role) => ({ role, ...(await loginAs(role)) }))
  );
  expect(new Set(sessions.map(({ user }) => user.id)).size).toBe(roles.length);
  expect(new Set(sessions.map(({ user }) => user.email)).size).toBe(roles.length);

  await guestPage.goto('/profile');
  await expect(guestPage).toHaveURL(/\/login$/);
  await expect(guestPage.getByRole('heading', { name: 'Đăng nhập', exact: true })).toBeVisible();
  await expect(guestPage.getByRole('heading', { name: 'Hồ sơ của tôi' })).toHaveCount(0);

  for (const { role, page, user } of sessions) {
    await test.step(`${role} restores its session in the browser`, async () => {
      const [refresh] = await Promise.all([
        page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === '/api/v1/auth/refresh' &&
            response.request().method() === 'POST'
        ),
        page.goto('/profile'),
      ]);
      expect(refresh.status()).toBe(200);
      const profile = page.getByRole('main');
      await expect(profile.getByRole('heading', { name: 'Hồ sơ của tôi' })).toBeVisible();
      await expect(profile.getByText(role, { exact: true })).toBeVisible();
      await expect(
        profile.getByText(`Email tài khoản: ${user.email}`, { exact: true })
      ).toBeVisible();
    });
  }
});
