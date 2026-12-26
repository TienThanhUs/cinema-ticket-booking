/* global document, window */
import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1280', width: 1280, height: 800 },
];

async function getSampleMovie(request) {
  const res = await request.get('/api/v1/movies?nowShowing=true&pageSize=1');
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  expect(Array.isArray(body.data) && body.data.length > 0).toBeTruthy();
  return body.data[0];
}

test.describe('Responsive, Accessibility & CSR vs SSR verification', () => {
  test('customer pages have zero horizontal overflow and valid image alt at 360/768/1280px', async ({
    page,
    request,
  }) => {
    const movie = await getSampleMovie(request);
    const paths = [
      '/',
      '/showtimes',
      `/movies/${movie.id}`,
      `/share/movies/${movie.slug}`,
      '/booking-lookup',
      '/login',
      '/register',
    ];

    for (const targetPath of paths) {
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(targetPath, { waitUntil: 'networkidle' });

        const metrics = await page.evaluate(() => {
          const imgs = Array.from(document.querySelectorAll('img'));
          return {
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            missingAltCount: imgs.filter((img) => !img.hasAttribute('alt')).length,
            brokenImgCount: imgs.filter((img) => img.complete && img.naturalWidth === 0).length,
          };
        });

        expect(
          metrics.scrollWidth,
          `${targetPath} @ ${vp.name} horizontal overflow`
        ).toBeLessThanOrEqual(metrics.innerWidth);
        expect(metrics.missingAltCount, `${targetPath} @ ${vp.name} img missing alt`).toBe(0);
        expect(metrics.brokenImgCount, `${targetPath} @ ${vp.name} broken img`).toBe(0);
      }
    }
  });

  test('admin pages fit tablet (768px) and desktop (1280px) without horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.getByRole('textbox', { name: /Email/i }).fill('admin@cinema.vn');
    await page.getByRole('textbox', { name: /Mật khẩu/i }).fill('Password123');
    await page.locator('form').getByRole('button', { name: 'Đăng nhập' }).click();
    await expect(page).not.toHaveURL(/\/login$/);

    for (const adminPath of ['/admin/reports', '/admin/movies']) {
      for (const vp of VIEWPORTS.slice(1)) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(adminPath, { waitUntil: 'networkidle' });

        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        );
        expect(overflow, `${adminPath} @ ${vp.name} overflow`).toBeLessThanOrEqual(0);
      }
    }
  });

  test('forms expose accessible labels/errors and movie search works with keyboard', async ({
    page,
    request,
  }) => {
    const movie = await getSampleMovie(request);

    // Form labels & inline validation errors
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login', { waitUntil: 'networkidle' });
    await expect(page.getByRole('textbox', { name: /Email/i })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /Mật khẩu/i })).toBeVisible();
    await page.locator('form').getByRole('button', { name: 'Đăng nhập' }).click();
    await expect(page.getByRole('alert').first()).toBeVisible();

    // Keyboard navigation on movie search autocomplete
    await page.goto('/', { waitUntil: 'networkidle' });
    const searchInput = page.locator('#movie-search');
    await searchInput.focus();
    const keyword = movie.title.split(' ').slice(0, 2).join(' ');
    await page.keyboard.type(keyword);

    const firstOption = page.locator('#movie-suggestions [role="option"]').first();
    await expect(firstOption).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/movies\/[^/]+$/);
  });

  test('CSR movie detail shell vs SSR share HTML metadata and headers', async ({ request }) => {
    const movie = await getSampleMovie(request);

    const csrRes = await request.get(`/movies/${movie.id}`);
    expect(csrRes.status()).toBe(200);
    const csrHtml = await csrRes.text();
    expect(csrHtml).toContain('<div id="root"></div>');
    expect(csrHtml).not.toContain('property="og:title"');
    expect(csrHtml).not.toContain(movie.title);

    const ssrRes = await request.get(`/share/movies/${encodeURIComponent(movie.slug)}`);
    expect(ssrRes.status()).toBe(200);
    expect(ssrRes.headers()['content-type']).toContain('text/html');
    expect(ssrRes.headers()['cache-control']).toContain('public');
    expect(ssrRes.headers()['content-security-policy']).toContain("default-src 'none'");

    const ssrHtml = await ssrRes.text();
    expect(ssrHtml).toContain(`<title>${movie.title} | Cinema VN</title>`);
    expect(ssrHtml).toContain('name="description"');
    expect(ssrHtml).toContain('property="og:title"');
    expect(ssrHtml).toContain('property="og:description"');
    expect(ssrHtml).toContain('property="og:url"');
    expect(ssrHtml).toContain('name="twitter:card"');
    expect(ssrHtml).toContain(`<h1>${movie.title}</h1>`);
  });
});
