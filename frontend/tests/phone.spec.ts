import { test, expect } from '@playwright/test';

test.use({
  viewport: { width: 844, height: 390 },
  screen: { width: 844, height: 390 },
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
});

test('a real-phone form factor keeps mobile navigation in landscape and portrait', async ({ page }) => {
  await page.goto('/');
  const app = page.locator('.app-shell');
  await expect(app).toHaveClass(/phone-device/);
  await expect(app).not.toHaveClass(/mobile-preview/);
  await expect(page.locator('.preview-toolbar')).not.toBeVisible();
  await expect(page.locator('.sidebar')).toBeVisible();
  await expect(page.locator('.conversation')).not.toBeVisible();
  await expect(page.locator('.thread-column')).not.toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await app.evaluate(element => getComputedStyle(element).display)).toBe('block');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(app).toHaveClass(/phone-device/);
  await expect(page.locator('.preview-toolbar')).not.toBeVisible();
  await expect(page.locator('.sidebar')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(app).toHaveClass(/phone-device/);
  await expect(page.locator('.preview-toolbar')).not.toBeVisible();
  await expect(page.locator('.conversation')).not.toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
