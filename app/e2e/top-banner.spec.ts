import { expect, test, type Page } from '@playwright/test';

const header = (page: Page) => page.locator('header:has(button[title^="Chuyển sang"])');
test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([
    { name: 'bidv_channel', value: 'teller', url: baseURL! },
    { name: 'bidv_role', value: 'TELLER', url: baseURL! },
  ]);
});

test('banner nhường nút, tiêu đề ở dưới và không tràn ở desktop/mobile', async ({ page }) => {
  for (const width of [1440, 1100, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/vault');
    const theme = page.locator('button[title^="Chuyển sang"]');
    await expect(theme).toBeVisible();
    await expect(page.locator('.shell-banner')).toBeVisible();
    expect(await page.locator(".shell-banner").evaluate(el => getComputedStyle(el, "::before").backgroundSize)).toBe("100% auto");
    const banner = await page.locator('.shell-banner').boundingBox();
    if (width >= 1100) {
      const sidebar = await page.locator("#app-sidebar").boundingBox();
      expect(Math.abs(banner!.y - sidebar!.y)).toBeLessThanOrEqual(1);
    }
    await expect(page.getByText('PoC by AIIC, KDV&TT, SPBL, PC, QLRRHD&TT', { exact: true })).toBeVisible();
    const credit = await page.locator('.shell-banner-credit').boundingBox();
    expect(Math.abs(credit!.x - (banner!.x + banner!.width * 0.60))).toBeLessThanOrEqual(1);
    expect(Math.abs(banner!.y + banner!.height - credit!.y - credit!.height - 5)).toBeLessThanOrEqual(1);
    const title = await page.locator('main h1').boundingBox();
    expect(title!.y).toBeGreaterThanOrEqual(banner!.y + banner!.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const before = await theme.getAttribute('title');
    await theme.click();
    await expect(theme).not.toHaveAttribute('title', before!);
    await page.screenshot({ path: `test-results/banner-${width}.png` });
    if (width === 390) {
      await page.getByRole('button', { name: 'Mở menu', exact: true }).click();
      await expect(header(page)).toHaveAttribute('inert', '');
      await page.keyboard.press('Escape');
      await expect(header(page)).not.toHaveAttribute('inert');
    }
  }
});

test('kéo đầu trang có giới hạn, thả trở về; cuộn và reduced motion không kéo', async ({ page }) => {
  await page.goto('/vault');
  await expect(page.locator('button[title^="Chuyển sang"]')).toBeVisible();
  const bar = header(page);
  const box = (await page.locator(".shell-banner").boundingBox())!;
  const pull = () => bar.evaluate(el => parseFloat(el.parentElement!.style.getPropertyValue('--shell-pull')) || 0);
  await page.mouse.move(box.x + box.width / 2, box.y + 80);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + 280, { steps: 5 });
  expect(await pull()).toBeGreaterThan(64);
  expect(await pull()).toBeLessThanOrEqual(100);
  await page.mouse.up();
  await expect.poll(pull).toBe(0);
  await expect.poll(() => bar.evaluate(el => getComputedStyle(el).translate)).toBe('0px');
  await page.mouse.move(box.x + box.width / 2, box.y + 80);
  await page.mouse.wheel(0, -100);
  await expect.poll(pull).toBeGreaterThan(0);
  await expect.poll(pull).toBe(0);
  await bar.evaluate(el => { el.parentElement!.scrollTop = 500; });
  await expect.poll(() => bar.evaluate(el => el.getAttribute('data-on'))).toBe('');
  expect(await pull()).toBe(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await bar.evaluate(el => { el.parentElement!.scrollTop = 0; });
  await page.mouse.wheel(0, -100);
  expect(await pull()).toBe(0);
});
