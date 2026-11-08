import { expect, test, type BrowserContext, type Page } from '@playwright/test';

/**
 * FE-UX-08: chuyển động hoàn thiện (design mục 3). Chỉ project `mock`; không đổi dữ liệu. Mọi ca mở
 * `/gioi-thieu` chặn video (YouTube) như `fe-ux-07a-gioi-thieu.spec.ts`. Mẫu theo từng khung hình ghi
 * ngay trong trang (`addInitScript`, `evaluate`), không lấy mẫu qua nhiều lượt `evaluate`.
 */

const VIDEO = /youtube|ytimg|googlevideo/;
const LOGO_LABEL = 'BIDV RWA Tokenize Platform';

async function blockVideo(context: BrowserContext) {
  await context.route(VIDEO, (route) => route.abort());
}

async function actAs(context: BrowserContext, baseURL: string, channel: string, role: string) {
  await context.addCookies([
    { name: 'bidv_channel', value: channel, url: baseURL },
    { name: 'bidv_role', value: role, url: baseURL },
  ]);
}

async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1000);
}

const frames = (page: Page, count: number) =>
  page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        const tick = (left: number) => (left === 0 ? resolve() : requestAnimationFrame(() => tick(left - 1)));
        tick(n);
      }),
    count,
  );

/** Chờ mọi animation của các ô số liệu chạy xong (kiểu vào CSS dịch ô, đo hình học sau khi xong). */
const kpisSettled = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() =>
        [...document.querySelectorAll('[data-kpi]')].every((kpi) => kpi.getAnimations().every((a) => a.playState !== 'running')),
      ),
    )
    .toBe(true);

const toBottom = (page: Page) =>
  page.evaluate(() => {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    return window.scrollY;
  });

test.describe('FE-UX-08 chuyển động', () => {
  test('ca 1: gợi ý cuộn nằm trên hàng ô số liệu, dưới hàng nút màn đầu, ở năm bề rộng', async ({ browser, baseURL }) => {
    for (const [width, height] of [
      [1440, 900],
      [1100, 900],
      [760, 900],
      [759, 900],
      [390, 844],
    ]) {
      const context = await browser.newContext({ baseURL, viewport: { width, height } });
      await blockVideo(context);
      const page = await context.newPage();
      await page.goto('/gioi-thieu');
      await settle(page);
      await kpisSettled(page);
      const box = await page.evaluate(() => {
        const hint = document.querySelector('[data-scroll-hint]')!.getBoundingClientRect();
        const kpis = [...document.querySelectorAll('[data-kpi]')].map((kpi) => kpi.getBoundingClientRect());
        const cta = [...document.querySelectorAll('a')]
          .find((a) => a.textContent?.includes('Khám phá dự án'))!
          .parentElement!.getBoundingClientRect();
        const overlap = kpis.some((k) => !(k.right <= hint.left || k.left >= hint.right || k.bottom <= hint.top || k.top >= hint.bottom));
        return {
          overlap,
          gapKpi: Math.min(...kpis.map((k) => k.top)) - hint.bottom,
          gapCta: hint.top - cta.bottom,
          after: getComputedStyle(document.querySelector('[data-scroll-hint]')!, '::after').animationName,
        };
      });
      expect(box.overlap, `${width}`).toBe(false);
      expect(box.gapKpi, `${width} cách hàng ô`).toBeGreaterThanOrEqual(6);
      expect(box.gapCta, `${width} cách hàng nút`).toBeGreaterThanOrEqual(2);
      expect(box.after, `${width} hoạt ảnh`).not.toBe('');
      expect(box.after, `${width} hoạt ảnh`).not.toBe('none');
      await context.close();
    }
  });

  test('ca 2: về đầu trang chạy ngược lên thấy đường đi, dừng khi người dùng cuộn hoặc bấm; giảm chuyển động thì tức thì', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
    await blockVideo(context);
    const page = await context.newPage();
    await page.goto('/gioi-thieu');
    await settle(page);
    const button = page.getByRole('button', { name: 'Về đầu trang' });

    /** Cuộn xuống đáy, chờ nút hiện, gắn bộ ghi `scrollY` mỗi khung và mốc bấm. */
    const prepare = async (p: Page, target: typeof button) => {
      await toBottom(p);
      await expect.poll(() => target.evaluate((el) => el.hasAttribute('inert'))).toBe(false);
      await frames(p, 2);
      await p.evaluate(() => {
        const w = window as unknown as { __ys: { t: number; y: number }[]; __click: number; __rec: boolean };
        w.__ys = [];
        w.__click = 0;
        w.__rec = true;
        document
          .querySelector('button[aria-label="Về đầu trang"]')!
          .addEventListener('click', () => (w.__click = performance.now()), { capture: true, once: true });
        const rec = () => {
          if (!w.__rec) return;
          w.__ys.push({ t: performance.now(), y: window.scrollY });
          requestAnimationFrame(rec);
        };
        requestAnimationFrame(rec);
      });
      return p.evaluate(() => window.scrollY);
    };
    const record = (p: Page) =>
      p.evaluate(() => {
        const w = window as unknown as { __ys: { t: number; y: number }[]; __click: number; __rec: boolean };
        w.__rec = false;
        return { ys: w.__ys, click: w.__click };
      });

    const top = await prepare(page, button);
    expect(top).toBeGreaterThan(1500);
    await button.click();
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 1300 }).toBe(0);
    const { ys, click } = await record(page);
    const after = ys.filter((s) => s.t >= click);
    for (let i = 1; i < after.length; i++) expect(after[i].y, `mẫu ${i}`).toBeLessThanOrEqual(after[i - 1].y);
    const middle = new Set(after.map((s) => s.y).filter((y) => y > 0 && y < top));
    expect(middle.size).toBeGreaterThanOrEqual(10);
    const reached = after.find((s) => s.y === 0)!;
    expect(reached.t - click).toBeGreaterThanOrEqual(450);
    expect(reached.t - click).toBeLessThanOrEqual(1100);
    expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))).toBe(LOGO_LABEL);

    // (i) Cuộn bánh xe giữa chừng thì dừng.
    await prepare(page, button);
    await button.click();
    await page.waitForTimeout(150);
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => window.scrollY), 'bánh xe').toBeGreaterThan(0);
    await record(page);

    // (ii) Bấm chuột ngoài nút (như kéo thanh cuộn) thì dừng.
    await prepare(page, button);
    await button.click();
    await page.waitForTimeout(150);
    await page.mouse.move(720, 450);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => window.scrollY), 'bấm chuột').toBeGreaterThan(0);
    await record(page);
    await context.close();

    // Giảm chuyển động: về đầu ngay, không vị trí trung gian.
    const reduced = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await blockVideo(reduced);
    const quiet = await reduced.newPage();
    await quiet.goto('/gioi-thieu');
    await settle(quiet);
    const quietButton = quiet.getByRole('button', { name: 'Về đầu trang' });
    const quietTop = await prepare(quiet, quietButton);
    await quietButton.click();
    await frames(quiet, 2);
    expect(await quiet.evaluate(() => window.scrollY)).toBe(0);
    const quietRecord = await record(quiet);
    const quietMiddle = quietRecord.ys.filter((s) => s.t >= quietRecord.click && s.y > 0 && s.y < quietTop);
    expect(quietMiddle).toEqual([]);
    await reduced.close();
  });
});
