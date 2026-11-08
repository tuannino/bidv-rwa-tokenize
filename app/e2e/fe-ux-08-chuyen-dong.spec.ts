import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { MOCK_PROJECTS, MOCK_WIND_STATS } from '../src/lib/mock-data';

/**
 * FE-UX-08: chuyển động hoàn thiện (design mục 3). Chỉ project `mock`; không đổi dữ liệu. Mọi ca mở
 * `/gioi-thieu` chặn video (YouTube) như `fe-ux-07a-gioi-thieu.spec.ts`. Mẫu theo từng khung hình ghi
 * ngay trong trang (`addInitScript`, `evaluate`), không lấy mẫu qua nhiều lượt `evaluate`.
 */

const VIDEO = /youtube|ytimg|googlevideo/;

/**
 * Sáu giá trị của hàng ô số liệu, tính từ hằng như trang (`landing-page.tsx` `integer`, `oneDecimal`; unit nhóm 3
 * dùng chính hai hàm đó). Lợi tức mục tiêu đọc từ `issue-terms.ts` (tệp đó nhập `@bidv/shared` dạng mã nguồn TS,
 * trình chạy e2e không nạp được).
 */
const integer = (value: number) => value.toLocaleString('vi-VN');
const oneDecimal = (value: number) => value.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const YIELD = Number(
  /WPT_ANNUAL_YIELD_PERCENT\s*=\s*([\d.]+)/.exec(readFileSync(path.join(__dirname, '../src/lib/config/issue-terms.ts'), 'utf8'))![1],
);
const KPI_TEXTS = [
  integer(MOCK_PROJECTS.length),
  oneDecimal(MOCK_WIND_STATS.totalCapacityMw),
  integer(MOCK_WIND_STATS.cumulativeGenerationMwh),
  integer(MOCK_WIND_STATS.wptIssued),
  oneDecimal(MOCK_WIND_STATS.profitDistributedVndBn),
  oneDecimal(YIELD),
];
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

  /**
   * Bộ ghi số lăn (gắn bằng `addInitScript`): mỗi khung lấy chữ, `data-roll`, hình học và vị trí cột của sáu ô;
   * `MutationObserver` ghi mốc hydrate (lần đầu thấy `data-roll`, không có thì `load` cộng một khung), lúc gắn
   * `run` và lúc gỡ `data-roll` của từng ô. `events` giữ cả lịch sử theo ô (`data-roll`, `data-reveal-state`,
   * sự kiện chuyển tiếp của chữ số) để thông báo lỗi chỉ ra đúng trình tự khi ca đỏ.
   */
  const rollRecorder = (windowMs: number) => {
    type Kpi = { roll: string; h: number; off: number; d: { y: number; lh: number; digit: number }[] };
    const w = window as unknown as {
      __roll: {
        samples: { t: number; texts: string[]; run: number; any: number; kpis: Kpi[] }[];
        hydrate: { t: number; opacity: number[] } | null;
        runAt: number[];
        offAt: number[];
        events: RollEvent[];
      };
    };
    w.__roll = { samples: [], hydrate: null, runAt: [], offAt: [], events: [] };
    const note = (k: number, what: string, from: string | null, to: string | null) =>
      w.__roll.events.push([Math.round(performance.now()), k, what, from, to]);
    const roots = () => [...document.querySelectorAll<HTMLElement>('[data-kpi] [data-rolling]')];
    const markHydrate = () => {
      if (w.__roll.hydrate) return;
      w.__roll.hydrate = {
        t: performance.now(),
        opacity: [...document.querySelectorAll('[data-kpi]')].map((kpi) => Number(getComputedStyle(kpi).opacity)),
      };
    };
    const px = (value: string) => {
      const parts = value.trim().split(/\s+/);
      return parts.length > 1 ? Number.parseFloat(parts[1]) : 0;
    };
    new MutationObserver((records) => {
      for (const record of records) {
        const el = record.target as HTMLElement;
        if (record.attributeName === 'data-reveal-state') {
          const kpi = [...document.querySelectorAll('[data-kpi]')].indexOf(el);
          if (kpi >= 0) note(kpi, 'reveal', record.oldValue, el.getAttribute('data-reveal-state'));
          continue;
        }
        const index = roots().indexOf(el);
        if (index < 0) continue;
        note(index, 'roll', record.oldValue, el.getAttribute('data-roll'));
        if (el.dataset.roll) markHydrate();
        if (el.dataset.roll === 'run') w.__roll.runAt[index] = performance.now();
        if (!el.dataset.roll && record.oldValue) w.__roll.offAt[index] = performance.now();
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-roll', 'data-reveal-state'], attributeOldValue: true });
    for (const type of ['transitionrun', 'transitionend', 'transitioncancel']) {
      document.addEventListener(
        type,
        (event) => {
          const target = event.target as HTMLElement;
          if (!target.hasAttribute?.('data-digit')) return;
          const e = event as TransitionEvent;
          note(roots().indexOf(target.closest('[data-rolling]') as HTMLElement), type, `${e.propertyName}${e.pseudoElement}`, String(e.elapsedTime));
        },
        true,
      );
    }
    window.addEventListener('load', () => requestAnimationFrame(markHydrate));
    const start = performance.now();
    const tick = () => {
      if (performance.now() - start > windowMs) return;
      const list = roots();
      w.__roll.samples.push({
        t: performance.now(),
        texts: list.map((root) => root.textContent ?? ''),
        run: document.querySelectorAll('[data-roll="run"]').length,
        any: document.querySelectorAll('[data-roll]').length,
        kpis: list.map((root) => {
          const kpi = root.closest('[data-kpi]')!.getBoundingClientRect();
          const value = root.closest('.tabular-nums')!.getBoundingClientRect();
          return {
            roll: root.dataset.roll ?? '',
            h: kpi.height,
            off: value.bottom - kpi.top,
            d: [...root.querySelectorAll<HTMLElement>('[data-digit]')].map((digit) => ({
              y: px(getComputedStyle(digit, '::before').translate),
              lh: Number.parseFloat(getComputedStyle(digit).lineHeight),
              digit: Number(digit.textContent),
            })),
          };
        }),
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  /** `[ms, ô, loại, trước, sau]`: loại `roll`, `reveal` (thuộc tính) hoặc tên sự kiện chuyển tiếp. */
  type RollEvent = [number, number, string, string | null, string | null];
  type RollLog = {
    samples: { t: number; texts: string[]; run: number; any: number; kpis: { roll: string; h: number; off: number; d: { y: number; lh: number; digit: number }[] }[] }[];
    hydrate: { t: number; opacity: number[] } | null;
    runAt: number[];
    offAt: number[];
    events: RollEvent[];
  };

  /** Kỳ vọng chung của ca 3 cho một lượt ghi. */
  const checkRoll = (raw: RollLog, label: string) => {
    // Bỏ các khung trước khi HTML có hàng ô (ghi từ lúc bắt đầu tải).
    const log = { ...raw, samples: raw.samples.filter((sample) => sample.texts.length > 0) };
    expect(log.samples.length, `${label} số mẫu`).toBeGreaterThan(60);
    for (const sample of log.samples) expect(sample.texts, `${label} chữ luôn đúng số cuối`).toEqual(KPI_TEXTS);
    expect(log.hydrate, `${label} mốc hydrate`).not.toBeNull();
    const hidden = log.hydrate!.opacity.some((value) => value < 0.05);
    console.log(`FE-UX-08 ${label}: hydrate ${Math.round(log.hydrate!.t)} ms, opacity ${log.hydrate!.opacity.map((v) => v.toFixed(2)).join(' ')}`);
    if (!hidden) {
      expect(log.samples.every((sample) => sample.any === 0), `${label} hydrate muộn thì không lăn`).toBe(true);
      return;
    }
    expect(log.samples.some((sample) => sample.run > 0), `${label} có lăn`).toBe(true);
    expect(log.samples.at(-1)!.any, `${label} xong thì gỡ data-roll`).toBe(0);
    let rolled = 0;
    KPI_TEXTS.forEach((text, k) => {
      const runAt = log.runAt[k];
      if (runAt === undefined) return;
      rolled++;
      const name = `${label} ô ${k + 1} (nhật ký ${JSON.stringify(log.events.filter((event) => event[1] === k))})`;
      const offAt = log.offAt[k];
      expect(offAt, `${name} gỡ data-roll`).toBeDefined();
      const digits = [...text].filter((char) => char >= '0' && char <= '9').length;
      expect(offAt - runAt, `${name} không gỡ sớm`).toBeGreaterThanOrEqual(70 * (digits - 1) + 1100 - 50);
      const running = log.samples.filter((sample) => sample.t >= runAt && sample.kpis[k].roll === 'run');
      expect(running.length, `${name} có mẫu khi lăn`).toBeGreaterThan(2);
      const first = running[0].kpis[k];
      const last = running.at(-1)!.kpis[k];
      first.d.forEach((cell, i) => {
        const target = -(10 + cell.digit) * cell.lh;
        expect(Math.abs(cell.y), `${name} chữ số ${i + 1} bắt đầu ở 0`).toBeLessThan(cell.lh / 2);
        expect(
          running.some((sample) => {
            const y = sample.kpis[k].d[i].y;
            return y < -1 && y > target + 1;
          }),
          `${name} chữ số ${i + 1} có vị trí giữa`,
        ).toBe(true);
        expect(Math.abs(last.d[i].y - target), `${name} chữ số ${i + 1} dừng đúng dòng`).toBeLessThanOrEqual(1);
      });
      const before = log.samples.filter((sample) => sample.kpis[k].roll === '').filter((sample) => sample.t < runAt).at(-1);
      const middle = running[Math.floor(running.length / 2)].kpis[k];
      const end = log.samples.at(-1)!.kpis[k];
      for (const [which, kpi] of [
        ['trước', before?.kpis[k]],
        ['giữa', middle],
      ] as const) {
        if (!kpi) continue;
        expect(Math.abs(kpi.h - end.h), `${name} cao hộp ${which}`).toBeLessThanOrEqual(1);
        expect(Math.abs(kpi.off - end.off), `${name} đường chân chữ ${which}`).toBeLessThanOrEqual(1);
      }
    });
    expect(rolled, `${label} số ô đã lăn`).toBeGreaterThan(0);
  };

  test('ca 3: số lăn của sáu ô số liệu; chữ trong DOM luôn đúng; cột dừng đúng dòng; giảm chuyển động thì không lăn', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    // (a) 1440 x 1300: hàng ô nằm trong khung nhìn lúc tải, lăn theo kiểu vào CSS của ô (QĐ-3, ô đang thấy).
    // (b) 1440 x 900: màn đầu cao hơn cửa sổ nên hàng ô nằm dưới mép lúc tải; cuộn tới thì lăn (ô dưới mép).
    // (c) 390 x 844: cuộn tới hàng ô cuối.
    for (const [label, width, height, scroll] of [
      ['1440x1300', 1440, 1300, 0],
      ['1440x900', 1440, 900, 700],
      ['390x844', 390, 844, 1400],
    ] as const) {
      const context = await browser.newContext({ baseURL, viewport: { width, height } });
      await blockVideo(context);
      await context.addInitScript(rollRecorder, 5000);
      const page = await context.newPage();
      await page.goto('/gioi-thieu', { waitUntil: 'commit' });
      if (scroll) {
        await expect.poll(() => page.evaluate(() => document.querySelectorAll('[data-reveal-state="pending"]').length)).toBeGreaterThan(0);
        await page.mouse.move(width / 2, height / 2);
        for (let step = 0; step < scroll / 100; step++) {
          await page.mouse.wheel(0, 100);
          await page.waitForTimeout(30);
        }
      }
      await page.waitForTimeout(5300);
      checkRoll((await page.evaluate(() => (window as unknown as { __roll: RollLog }).__roll)) as RollLog, label);
      if (label === '390x844') {
        const log = (await page.evaluate(() => (window as unknown as { __roll: RollLog }).__roll)) as RollLog;
        expect(log.runAt.slice(4).filter((t) => t !== undefined).length, '390 ô dưới mép lăn').toBeGreaterThan(0);
      }
      await context.close();
    }

    // Hồi quy CI: Chromium trên CI bắn thêm `transitionend` `elapsedTime` 0 ngay sau khi cột chạy (nhật ký lượt
    // CI đầu của PR). Bơm đúng sự kiện đó 30 ms sau `run` của mỗi ô: `data-roll` vẫn chỉ gỡ khi cột dừng thật.
    const early = await browser.newContext({ baseURL, viewport: { width: 1440, height: 1300 } });
    await blockVideo(early);
    await early.addInitScript(rollRecorder, 5000);
    await early.addInitScript(() => {
      new MutationObserver((records) => {
        for (const record of records) {
          const root = record.target as HTMLElement;
          if (root.dataset.roll !== 'run') continue;
          setTimeout(() => {
            for (const digit of root.querySelectorAll('[data-digit]')) {
              digit.dispatchEvent(new TransitionEvent('transitionend', { bubbles: true, propertyName: 'translate', pseudoElement: '::before', elapsedTime: 0 }));
            }
          }, 30);
        }
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-roll'] });
    });
    const earlyPage = await early.newPage();
    await earlyPage.goto('/gioi-thieu', { waitUntil: 'commit' });
    await earlyPage.waitForTimeout(5300);
    checkRoll((await earlyPage.evaluate(() => (window as unknown as { __roll: RollLog }).__roll)) as RollLog, '1440x1300 sự kiện kết thúc giả');
    await early.close();

    const reduced = await browser.newContext({ baseURL, viewport: { width: 1440, height: 1300 }, reducedMotion: 'reduce' });
    await blockVideo(reduced);
    await reduced.addInitScript(rollRecorder, 3000);
    const quiet = await reduced.newPage();
    await quiet.goto('/gioi-thieu', { waitUntil: 'commit' });
    await quiet.waitForTimeout(3300);
    const quietLog = (await quiet.evaluate(() => (window as unknown as { __roll: RollLog }).__roll)) as RollLog;
    const quietSamples = quietLog.samples.filter((sample) => sample.texts.length > 0);
    expect(quietSamples.length).toBeGreaterThan(10);
    for (const sample of quietSamples) {
      expect(sample.any).toBe(0);
      expect(sample.texts).toEqual(KPI_TEXTS);
    }
    await reduced.close();
  });

  /** Ghi mọi lần một phần tử nhận `pending` (kèm `top`, `innerHeight`) và mẫu mỗi khung của các đích đang `in`. */
  const revealRecorder = () => {
    const w = window as unknown as {
      __reveal: { pending: { top: number; vh: number; id: string }[]; frames: { opacity: number; translate: string }[]; rec: boolean };
    };
    w.__reveal = { pending: [], frames: [], rec: true };
    new MutationObserver((records) => {
      for (const record of records) {
        const el = record.target as HTMLElement;
        if (el.dataset.revealState === 'pending' && record.oldValue !== 'pending') {
          w.__reveal.pending.push({ top: el.getBoundingClientRect().top, vh: window.innerHeight, id: el.id });
        }
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-reveal-state'], attributeOldValue: true });
    const tick = () => {
      if (!w.__reveal.rec) return;
      for (const el of document.querySelectorAll('[data-reveal-state="in"]')) {
        const style = getComputedStyle(el);
        w.__reveal.frames.push({ opacity: Number(style.opacity), translate: style.translate });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  type RevealLog = { pending: { top: number; vh: number; id: string }[]; frames: { opacity: number; translate: string }[] };

  /** Cuộn dần tới đáy bằng bánh xe, chờ mọi đích xong; trả nhật ký. */
  const revealAll = async (page: Page, width: number, height: number) => {
    await page.mouse.move(width / 2, height / 2);
    for (let step = 0; step < 80; step++) {
      await page.mouse.wheel(0, 180);
      await page.waitForTimeout(40);
      const atEnd = await page.evaluate(() => {
        // Màn có khung cuộn trong cha của `header`; trang giới thiệu cuộn cả tài liệu.
        const inner = document.querySelector('[data-page-enter]')
          ? document.querySelector('[data-page-enter]')!.closest('main')!.parentElement!
          : document.scrollingElement!;
        return inner.scrollTop + inner.clientHeight >= inner.scrollHeight - 2;
      });
      if (atEnd) break;
    }
    await expect
      .poll(() => page.evaluate(() => document.querySelectorAll('[data-reveal-state="pending"], [data-reveal-state="in"]').length), { timeout: 3000 })
      .toBe(0);
    return page.evaluate(() => {
      const w = window as unknown as { __reveal: RevealLog & { rec: boolean } };
      w.__reveal.rec = false;
      const targets = [...document.querySelectorAll<HTMLElement>('[data-reveal-state]')].map((el) => {
        const style = getComputedStyle(el);
        return { state: el.dataset.revealState, opacity: Number(style.opacity), translate: style.translate, id: el.id };
      });
      return { log: { pending: w.__reveal.pending, frames: w.__reveal.frames }, targets };
    });
  };

  const checkReveal = (result: Awaited<ReturnType<typeof revealAll>>, label: string, minPending: number) => {
    const { log, targets } = result;
    expect(log.pending.length, `${label} số đích ẩn chờ`).toBeGreaterThanOrEqual(minPending);
    for (const entry of log.pending) {
      expect(entry.top, `${label} chỉ ẩn đích dưới mép`).toBeGreaterThanOrEqual(entry.vh);
      expect(entry.id, `${label} không ẩn phần tử có id`).toBe('');
    }
    expect(targets.length).toBe(log.pending.length);
    for (const target of targets) {
      expect(target.state, label).toBe('done');
      expect(target.opacity, label).toBe(1);
      expect(['none', '0px'], label).toContain(target.translate);
      expect(target.id, label).toBe('');
    }
    if (minPending > 0) {
      expect(
        log.frames.some((frame) => frame.opacity > 0.05 && frame.opacity < 0.95 && !['none', '0px', '0px 0px'].includes(frame.translate)),
        `${label} kiểu vào thật sự chạy`,
      ).toBe(true);
    }
  };

  test('ca 4: hiện dần khi cuộn; chỉ ẩn phần chưa thấy; Tab vào đích đang chờ thì hiện ngay; giảm chuyển động không gắn gì', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    // (a) /gioi-thieu 1440 x 900
    const landing = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
    await blockVideo(landing);
    await landing.addInitScript(revealRecorder);
    const page = await landing.newPage();
    await page.goto('/gioi-thieu');
    await settle(page);
    checkReveal(await revealAll(page, 1440, 900), '/gioi-thieu 1440', 3);
    await landing.close();

    // (b) /portfolio (Nhà đầu tư) 390 x 844
    const investor = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    await actAs(investor, baseURL!, 'investor', 'INVESTOR');
    await investor.addInitScript(revealRecorder);
    const portfolio = await investor.newPage();
    await portfolio.goto('/portfolio');
    await settle(portfolio);
    const below = await portfolio.evaluate(() =>
      [...document.querySelectorAll('[data-page-enter] [data-kpi], [data-page-enter] [data-slot="card"]')].some(
        (el) => el.getBoundingClientRect().top >= window.innerHeight,
      ),
    );
    expect(below, '/portfolio 390 có đích dưới mép').toBe(true);
    checkReveal(await revealAll(portfolio, 390, 844), '/portfolio 390', 1);
    await investor.close();

    // (c) Bàn phím: đưa tiêu điểm vào phần tử bấm được đầu tiên trong đích đang chờ đầu tiên.
    const keyboard = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
    await blockVideo(keyboard);
    const kb = await keyboard.newPage();
    await kb.goto('/gioi-thieu');
    await settle(kb);
    const focused = await kb.evaluate(() => {
      const target = [...document.querySelectorAll<HTMLElement>('[data-reveal-state="pending"]')].find((el) =>
        el.querySelector('a[href], button'),
      );
      if (!target) return null;
      target.setAttribute('data-test-focus', '1');
      (target.querySelector('a[href], button') as HTMLElement).focus();
      return target.tagName;
    });
    expect(focused, 'có đích đang chờ chứa phần tử bấm được').not.toBeNull();
    await frames(kb, 1);
    const state = await kb.locator('[data-test-focus]').evaluate((el) => ({
      state: (el as HTMLElement).dataset.revealState,
      opacity: Number(getComputedStyle(el).opacity),
    }));
    expect(state).toEqual({ state: 'done', opacity: 1 });
    await keyboard.close();

    // Giảm chuyển động: không lần ẩn nào.
    for (const [path, width, height, who] of [
      ['/gioi-thieu', 1440, 900, null],
      ['/portfolio', 390, 844, 'investor'],
    ] as const) {
      const reduced = await browser.newContext({ baseURL, viewport: { width, height }, reducedMotion: 'reduce' });
      await blockVideo(reduced);
      if (who) await actAs(reduced, baseURL!, 'investor', 'INVESTOR');
      await reduced.addInitScript(revealRecorder);
      const quiet = await reduced.newPage();
      await quiet.goto(path);
      await settle(quiet);
      const log = await quiet.evaluate(() => (window as unknown as { __reveal: RevealLog }).__reveal);
      expect(log.pending, `${path} giảm chuyển động`).toEqual([]);
      await reduced.close();
    }
  });

  /** Màn có khung: chờ thanh đầu, vùng cuộn là cha của `header` (FE-UX-07b). */
  const openShell = async (page: Page, target: string) => {
    await page.goto(target);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('button[title^="Chuyển sang"]')).toBeVisible();
    await page.waitForTimeout(1000);
  };
  const shellBar = (page: Page) => page.locator('header:has(button[title^="Chuyển sang"])');
  const scrollShell = (page: Page, y: number) =>
    shellBar(page).evaluate((el, top) => {
      el.parentElement!.scrollTop = top;
      return el.parentElement!.scrollTop;
    }, y);
  const titleOpacity = (page: Page) => page.locator('main h1').first().evaluate((el) => Number(getComputedStyle(el).opacity));

  test('ca 5: tiêu đề màn mờ dần theo --hp, không nhoè, nút cạnh tiêu đề vẫn rõ; đổi trang thì tìm lại', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
    await actAs(context, baseURL!, 'teller', 'TELLER');
    const page = await context.newPage();
    await openShell(page, '/vault');
    expect(await scrollShell(page, 500), '/vault cuộn được 500 px').toBeGreaterThanOrEqual(500);
    await scrollShell(page, 0);
    await expect.poll(() => shellBar(page).evaluate((el) => Number.parseFloat(getComputedStyle(el).getPropertyValue('--hp')))).toBe(0);

    const fade = await page.evaluate(() => {
      const list = [...document.querySelectorAll('[data-title-fade]')];
      return { count: list.length, isMainH1: list[0] === document.querySelector('main h1') };
    });
    expect(fade).toEqual({ count: 1, isMainH1: true });
    expect(await titleOpacity(page)).toBe(1);

    await scrollShell(page, 500);
    await expect.poll(() => titleOpacity(page)).toBe(0);
    await expect.poll(() => shellBar(page).evaluate((el) => Number.parseFloat(getComputedStyle(el).getPropertyValue('--hp')))).toBe(1);
    expect(await page.locator('main h1').first().evaluate((el) => getComputedStyle(el).filter)).toBe('none');
    const buttons = await page.locator('main h1').first().evaluate((h1) => {
      const row = h1.parentElement?.parentElement;
      return [...(row?.querySelectorAll('button, a[href]') ?? [])]
        .filter((el) => !h1.contains(el))
        .map((el) => Number(getComputedStyle(el).opacity));
    });
    for (const value of buttons) expect(value, 'nút cạnh tiêu đề').toBe(1);
    await scrollShell(page, 0);
    await expect.poll(() => titleOpacity(page)).toBe(1);

    await page.evaluate(() => {
      (window as unknown as { __oldTitle: Element | null }).__oldTitle = document.querySelector('[data-title-fade]');
    });
    await page.getByRole('complementary').getByRole('link', { name: /Lập lệnh/ }).first().click();
    await expect(page).toHaveURL(/\/draft$/);
    await expect(page.getByRole('main').getByRole('heading', { level: 1, name: 'Lập lệnh', exact: true })).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const list = [...document.querySelectorAll('[data-title-fade]')];
          const old = (window as unknown as { __oldTitle: Element | null }).__oldTitle;
          return {
            count: list.length,
            isMainH1: list[0] === document.querySelector('main h1'),
            text: list[0]?.textContent,
            oldClean: !old || !old.hasAttribute('data-title-fade'),
          };
        }),
      )
      .toEqual({ count: 1, isMainH1: true, text: 'Lập lệnh', oldClean: true });
    await context.close();
  });

  /** Bọc `document.startViewTransition` để đếm lần gọi và ghi các hoạt ảnh lúc chuyển trang sẵn sàng. */
  const vtRecorder = () => {
    const w = window as unknown as { __vt: { calls: number; anims: { pe: string; dur: number }[][]; errors: string[] } };
    w.__vt = { calls: 0, anims: [], errors: [] };
    const original = document.startViewTransition?.bind(document);
    if (!original) return;
    document.startViewTransition = ((arg: Parameters<typeof original>[0]) => {
      const transition = original(arg);
      w.__vt.calls++;
      transition.ready
        .then(() => {
          w.__vt.anims.push(
            document.getAnimations().map((animation) => {
              const effect = animation.effect as KeyframeEffect | null;
              return { pe: effect?.pseudoElement ?? '', dur: Number(effect?.getComputedTiming().duration ?? 0) };
            }),
          );
        })
        .catch((error: Error) => w.__vt.errors.push(`${error.name}: ${error.message}`));
      return transition;
    }) as typeof document.startViewTransition;
  };
  type VtLog = { calls: number; anims: { pe: string; dur: number }[][]; errors: string[] };
  const vtLog = (page: Page) => page.evaluate(() => (window as unknown as { __vt: VtLog }).__vt);
  /** Chờ chuyển trang sẵn sàng; không có thì báo kèm nhật ký (số lần gọi, lỗi `ready`). */
  const waitAnims = async (page: Page, count: number, label: string) => {
    try {
      await expect.poll(async () => (await vtLog(page)).anims.length).toBeGreaterThan(count);
    } catch (error) {
      throw new Error(`${label}: ${JSON.stringify(await vtLog(page))}\n${error}`);
    }
  };

  test('ca 6: đổi trang có chuyển trang; nội dung cũ mờ không quá 200 ms; không chụp cả trang; thanh đầu chụp riêng', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
    await actAs(context, baseURL!, 'teller', 'TELLER');
    await context.addInitScript(vtRecorder);
    const page = await context.newPage();
    await openShell(page, '/');
    test.skip(!(await page.evaluate(() => 'startViewTransition' in document)), 'Trình duyệt không có startViewTransition');

    for (const [link, url, title] of [
      [/Lập lệnh/, '/draft', 'Lập lệnh'],
      [/Giao dịch/, '/transactions', 'Giao dịch toàn hệ thống'],
    ] as const) {
      const before = await vtLog(page);
      await page.getByRole('complementary').getByRole('link', { name: link }).first().click();
      await expect(page).toHaveURL(new RegExp(`${url}$`));
      await expect(page.getByRole('main').getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
      await waitAnims(page, before.anims.length, url);
      const after = await vtLog(page);
      expect(after.calls, url).toBeGreaterThan(before.calls);
      const anims = after.anims.slice(before.anims.length).flat();
      const old = anims.filter((a) => a.pe.startsWith('::view-transition-old('));
      expect(old.length, `${url} có ảnh nội dung cũ`).toBeGreaterThan(0);
      for (const a of old) expect(a.dur, `${url} ${a.pe}`).toBeLessThanOrEqual(200);
      expect(anims.filter((a) => /^::view-transition-(old|new)\(root\)$/.test(a.pe)), `${url} không chụp cả trang`).toEqual([]);
      await expect.poll(() => page.locator('[data-page-enter]').evaluate((el) => getComputedStyle(el).opacity), { message: url }).toBe('1');
    }

    // Đổi trang từ trạng thái đã cuộn: thanh đầu có nhóm chụp riêng.
    await openShell(page, '/vault');
    await scrollShell(page, 500);
    const before = await vtLog(page);
    await page.getByRole('complementary').getByRole('link', { name: /Lập lệnh/ }).first().click();
    await expect(page).toHaveURL(/\/draft$/);
    await waitAnims(page, before.anims.length, '/vault đã cuộn sang /draft');
    const anims = (await vtLog(page)).anims.slice(before.anims.length).flat();
    expect(anims.some((a) => /^::view-transition-(group|old|new)\(shell-header\)$/.test(a.pe)), 'thanh đầu chụp riêng').toBe(true);

    // Rê chuột trên mục menu đủ 3 giây (bong bóng gợi ý HoverHint mở) rồi bấm: chuyển trang vẫn chạy, không bị
    // bỏ vì bong bóng đóng bằng `flushSync` giữa chuyển trang (hover-hint.tsx).
    await openShell(page, '/vault');
    const draftLink = page.getByRole('complementary').getByRole('link', { name: /Lập lệnh/ }).first();
    // Chuột có thể đang nằm sẵn trên mục này từ lần bấm trước: đưa ra vùng nội dung rồi rê vào lại.
    await page.mouse.move(900, 600);
    await draftLink.hover();
    await expect(page.locator('[data-slot="tooltip-content"]')).toBeVisible({ timeout: 6000 });
    const beforeHint = await vtLog(page);
    await draftLink.click();
    await expect(page).toHaveURL(/\/draft$/);
    await waitAnims(page, beforeHint.anims.length, 'rê gợi ý rồi bấm');
    expect((await vtLog(page)).errors, 'không chuyển trang nào bị bỏ').toEqual([]);
    await context.close();

    // Giảm chuyển động: không hoạt ảnh chuyển trang nào có thời lượng.
    const reduced = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await actAs(reduced, baseURL!, 'teller', 'TELLER');
    await reduced.addInitScript(vtRecorder);
    const quiet = await reduced.newPage();
    await openShell(quiet, '/');
    await quiet.getByRole('complementary').getByRole('link', { name: /Lập lệnh/ }).first().click();
    await expect(quiet).toHaveURL(/\/draft$/);
    await expect(quiet.getByRole('main').getByRole('heading', { level: 1, name: 'Lập lệnh', exact: true })).toBeVisible();
    await quiet.waitForTimeout(500);
    const quietAnims = (await vtLog(quiet)).anims.flat();
    expect(quietAnims.filter((a) => a.pe.startsWith('::view-transition') && a.dur > 0)).toEqual([]);
    await reduced.close();
  });

  test('ca 7: không lỗi console, pageerror, hydrate khi mở, cuộn tới đáy và về đầu ở sáu màn, hai bề rộng', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(180_000);
    for (const width of [1440, 390]) {
      for (const [who, role, target] of [
        [null, null, '/gioi-thieu'],
        ['teller', 'TELLER', '/'],
        ['investor', 'INVESTOR', '/portfolio'],
        ['seller', 'SELLER', '/seller'],
        ['controller', 'CONTROLLER', '/approvals'],
        ['teller', 'TELLER', '/transactions'],
      ] as const) {
        const context = await browser.newContext({ baseURL, viewport: { width, height: width === 390 ? 844 : 900 } });
        await blockVideo(context);
        if (who) await actAs(context, baseURL!, who, role!);
        const page = await context.newPage();
        const errors: string[] = [];
        page.on('console', (message) => {
          if (/hydrat/i.test(message.text())) errors.push(message.text());
          else if (message.type() === 'error' && message.location().url.startsWith(baseURL!)) errors.push(message.text());
        });
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(target);
        await settle(page);
        await page.mouse.move(width / 2, 400);
        for (let step = 0; step < 30; step++) {
          await page.mouse.wheel(0, 400);
          await page.waitForTimeout(30);
        }
        await page.waitForTimeout(1200);
        for (let step = 0; step < 30; step++) {
          await page.mouse.wheel(0, -400);
          await page.waitForTimeout(30);
        }
        await page.waitForTimeout(800);
        expect(errors, `${width} ${target}`).toEqual([]);
        await context.close();
      }
    }
  });
});
