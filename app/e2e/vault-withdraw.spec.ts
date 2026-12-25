import { expect, test, type BrowserContext } from '@playwright/test';
import sampleWallets from '../../packages/shared/src/sample-wallets.json';

const PAYOUT = sampleWallets.wallets.NB001;

async function actAs(context: BrowserContext, baseURL: string, role: 'TELLER' | 'CONTROLLER' | 'SELLER') {
  await context.clearCookies();
  await context.addCookies([
    { name: 'bidv_channel', value: role.toLowerCase(), url: baseURL },
    { name: 'bidv_role', value: role, url: baseURL },
  ]);
}

test.describe.serial('BE-13 ca 15: cấu hình khoá vault và rút qua màn hình', () => {
  test('chuẩn bị: Giao dịch viên định danh và gắn ví NB001 ở màn Định danh ví', async ({ page, context, baseURL }) => {
    await actAs(context, baseURL!, 'TELLER');
    await page.goto('/wallet-binding');
    const form = page.getByRole('form', { name: 'Biểu mẫu định danh ví' });
    await form.getByLabel('Hồ sơ').selectOption('NB001');
    await form.getByLabel('Địa chỉ ví').fill(PAYOUT);
    await form.getByRole('button', { name: 'Định danh và gắn ví' }).click();
    await expect(page.getByLabel('Kết quả định danh ví')).toContainText(/(Đã định danh và gắn|Ví đã được gắn từ trước cho) ví .* cho hồ sơ NB001/);
    await expect(page.getByRole('table', { name: 'Ví đã định danh' }).locator(`tr[data-wallet="${PAYOUT}"]`)).toContainText('NB001');
  });

  test('Kiểm soát viên lưu cấu hình, /vault cập nhật', async ({ page, context, baseURL }) => {
    await actAs(context, baseURL!, 'CONTROLLER');
    await page.goto('/vault');
    const form = page.getByRole('form', { name: 'Biểu mẫu cấu hình khoá' });
    await expect(form).toBeVisible();
    await form.getByRole('radiogroup', { name: 'Chế độ khoá' }).getByLabel('Khoá số cố định').check();
    await expect(form.getByLabel('Tỷ lệ khoá (%)')).toHaveCount(0);
    await form.getByLabel('Số khoá cố định (VNDB)').fill('1');
    await expect(form.getByLabel('Ví nhận tiền rút')).toHaveCount(0);
    await form.getByRole('button', { name: 'Lưu cấu hình khoá' }).click();
    await expect(page.getByLabel('Kết quả lưu cấu hình')).toContainText(
      /Đã lưu cấu hình lên chuỗi|Chuỗi đã đúng cấu hình này/,
    );
    await expect(page.getByText('Khoá số tiền cố định', { exact: true }).first()).toBeVisible();
    const history = page.getByRole('table', { name: 'Lịch sử cấu hình' });
    await expect(history.locator('tbody tr[data-param="LOCK_MODE"]').first()).toContainText('Khoá số tiền cố định');
  });

  test('vai khác chỉ xem cấu hình', async ({ page, context, baseURL }) => {
    await actAs(context, baseURL!, 'TELLER');
    await page.goto('/vault');
    await expect(page.getByText('Chỉ Kiểm soát viên lưu được cấu hình; vai của bạn chỉ xem.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Lưu cấu hình khoá' })).toHaveCount(0);
  });

  test('Người bán tạo lệnh rút, thấy COMPLETED', async ({ page, context, baseURL }) => {
    await actAs(context, baseURL!, 'SELLER');
    await page.goto('/seller/withdraw');
    await expect(page.getByText('Phí ngân hàng ngoài chuỗi: chưa áp dụng (POC).')).toBeVisible();
    await page.getByLabel('Ví nhận', { exact: true }).fill(PAYOUT);
    await page.getByLabel('Số tiền rút (VNDB)').fill('1');
    await page.getByLabel('Mục đích').fill('Rút thử e2e BE-13');
    await page.getByRole('button', { name: 'Tạo lệnh rút' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByTestId('otp-payout-wallet')).toContainText(`${PAYOUT} (đã whitelist)`);
    await dialog.getByLabel('Mã một lần').fill('12345');
    await expect(dialog.getByRole('button', { name: 'Xác nhận' })).toBeDisabled();
    await dialog.getByLabel('Mã một lần').fill('123456');
    await dialog.getByRole('button', { name: 'Xác nhận' }).click();

    await expect(page.getByLabel('Kết quả lệnh rút')).toContainText(`Đã rút 1 VNDB về ví ${PAYOUT}`);
    const row = page.getByRole('table', { name: 'Yêu cầu rút của tôi' }).locator('tbody tr').first();
    await expect(row).toHaveAttribute('data-status', 'COMPLETED');
    await expect(row).toContainText('Hoàn tất');

    await page.goto('/seller/transactions');
    await page.getByLabel('Loại').selectOption('WITHDRAW');
    await expect(page.locator('tbody tr[data-type="WITHDRAW"]').first()).toContainText('Rút');
  });
});
