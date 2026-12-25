import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function actAs(context: BrowserContext, baseURL: string, role: 'TELLER' | 'CONTROLLER') {
  await context.addCookies([
    { name: 'bidv_channel', value: role === 'TELLER' ? 'teller' : 'controller', url: baseURL },
    { name: 'bidv_role', value: role, url: baseURL },
  ]);
}

async function countActions(page: Page, path: string, expected: number): Promise<number> {
  let count = 0;
  const onRequest = (request: import('@playwright/test').Request) => {
    if (request.method() === 'POST' && request.headers()['next-action']) count += 1;
  };
  page.on('request', onRequest);
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  if (expected > 0) await expect.poll(() => count, { timeout: 10_000 }).toBeGreaterThanOrEqual(expected);
  await page.waitForTimeout(1_500);
  page.off('request', onRequest);
  return count;
}

const LABELS = ['Dự án đang triển khai', 'Tổng cung token', 'Nhà đầu tư đã định danh', 'Sản lượng luỹ kế', 'Lợi tức đã chia'];

test.describe('FIX-05 màn Tổng quan', () => {
  test('Giao dịch viên: 5 thẻ số liệu, ghi chú unverified, một lời gọi khi mở', async ({ page, context, baseURL }) => {
    await actAs(context, baseURL!, 'TELLER');
    expect(await countActions(page, '/', 1)).toBe(1);
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('Tổng quan');
    for (const label of LABELS) await expect(main.getByText(label, { exact: true })).toBeVisible();
    await expect(main.getByText('unverified', { exact: true }).first()).toBeVisible();
    await expect(main.getByText(/whitelisted/i)).toHaveCount(0);
    const projects = main.locator('[data-kpi]').filter({ has: page.getByText('Dự án đang triển khai', { exact: true }) });
    await expect(projects.locator('.tabular-nums').first()).toHaveText(/^\d+$/);
  });

  test('ba màn vận hành có ghi chú dữ liệu mẫu, tiêu đề giữ nguyên', async ({ page, context, baseURL }) => {
    await actAs(context, baseURL!, 'TELLER');
    for (const [path, title] of [
      ['/assets', 'Dự án điện gió đã token hoá'],
      ['/kyc', 'Nhà đầu tư & KYC'],
      ['/reconciliation', 'Đối soát doanh thu điện'],
    ] as const) {
      expect(await countActions(page, path, 0), path).toBe(0);
      const main = page.getByRole('main');
      await expect(main.getByRole('heading', { level: 1 }), path).toHaveText(title);
      await expect(main.getByText('(đang hiển thị dữ liệu mẫu)', { exact: true }), path).toBeVisible();
    }
  });
});
