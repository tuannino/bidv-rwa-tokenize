import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function enterInvestorChannel(context: BrowserContext, baseURL: string) {
  await context.addCookies([
    { name: 'bidv_channel', value: 'investor', url: baseURL },
    { name: 'bidv_role', value: 'INVESTOR', url: baseURL },
  ]);
}

async function waitForHydration(page: Page) {
  await expect(page.locator('button[title^="Chuyển sang"]')).toBeVisible();
}

test.describe('Trang Ví của tôi', () => {
  test('có trong menu nhà đầu tư và mở được', async ({ page, context, baseURL }) => {
    await enterInvestorChannel(context, baseURL!);

    await page.goto('/portfolio');
    const link = page
      .getByRole('complementary')
      .getByRole('link', { name: /Kết nối ví/ });
    await expect(link).toBeVisible();

    await link.click();
    await expect(page).toHaveURL(/\/wallet$/);
    await expect(page.getByRole('heading', { name: 'Ví của tôi', level: 1 })).toBeVisible();
  });

  test('chế độ mock: nói rõ không cần ví, KHÔNG cảnh báo sai mạng', async ({
    page,
    context,
    baseURL,
  }) => {
    await enterInvestorChannel(context, baseURL!);
    await page.goto('/wallet');
    await waitForHydration(page);

    await page.locator('#chain-selector').selectOption('mock');
    await expect(page.locator('#chain-selector')).toHaveValue('mock');
    await expect(page.getByRole('heading', { name: /Đang ở chế độ mô phỏng/ })).toBeVisible();
    await expect(page.getByText(/không cần ví thật/)).toBeVisible();

    await expect(page.locator('main').getByRole('alert')).toHaveCount(0);
    await expect(page.getByText('Ví đang ở mạng khác')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /Chưa có ví trong trình duyệt/ })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /Chưa kết nối ví/ })).toHaveCount(0);
  });

  test('không có ví trong trình duyệt: hiện hướng dẫn cài, không lỗi kỹ thuật', async ({
    page,
    context,
    baseURL,
  }) => {
    await enterInvestorChannel(context, baseURL!);
    await page.goto('/wallet');
    await waitForHydration(page);

    await page.locator('#chain-selector').selectOption('hardhat-local');

    await expect(page.getByRole('heading', { name: /Chưa có ví trong trình duyệt/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /MetaMask/ })).toHaveAttribute(
      'href',
      /metamask\.io/,
    );
    await expect(page.getByText(/Tải lại trang này/)).toBeVisible();

    const body = (await page.locator('main').innerText()).toLowerCase();
    for (const jargon of ['provider', 'injected', 'eip-1193', 'undefined', 'null']) {
      expect(body, `không được hiện thuật ngữ "${jargon}"`).not.toContain(jargon);
    }
  });

  test('có ví nhưng chưa kết nối: mời kết nối, không đòi cài ví', async ({
    page,
    context,
    baseURL,
  }) => {
    await enterInvestorChannel(context, baseURL!);
    await page.addInitScript(() => {
      Object.defineProperty(window, 'ethereum', {
        value: {
          isMetaMask: true,
          request: async ({ method }: { method: string }) => {
            if (method === 'eth_accounts') return [];
            if (method === 'eth_chainId') return '0x7a69';
            throw Object.assign(new Error('không hỗ trợ trong e2e'), { code: 4200 });
          },
          on: () => {},
          removeListener: () => {},
        },
        configurable: true,
      });
    });

    await page.goto('/wallet');
    await waitForHydration(page);
    await page.locator('#chain-selector').selectOption('hardhat-local');

    await expect(page.getByRole('heading', { name: /Chưa kết nối ví/ })).toBeVisible();
    await expect(page.locator('main').getByRole('button', { name: /Kết nối ví/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Chưa có ví trong trình duyệt/ })).toHaveCount(0);
  });

  test('mạng Stellar bị disable trong bộ chọn nên không vào được trạng thái ví Stellar', async ({
    page,
    context,
    baseURL,
  }) => {
    await enterInvestorChannel(context, baseURL!);
    await page.goto('/wallet');
    await waitForHydration(page);

    await expect(page.locator('#chain-selector option[value="stellar"]')).toBeDisabled();
  });

  test('không có lỗi lệch kết xuất khi tải trang', async ({ page, context, baseURL }) => {
    await enterInvestorChannel(context, baseURL!);

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto('/wallet');
    await waitForHydration(page);
    await page.waitForTimeout(1000);

    const hydrationErrors = consoleErrors.filter((text) =>
      /hydrat|did not match|server rendered|text content does not match/i.test(text),
    );

    expect(hydrationErrors, `lỗi lệch kết xuất:\n${hydrationErrors.join('\n')}`).toEqual([]);
    expect(pageErrors, `ngoại lệ chưa bắt:\n${pageErrors.join('\n')}`).toEqual([]);
  });

  for (const [channel, role] of [
    ['teller', 'TELLER'],
    ['controller', 'CONTROLLER'],
  ]) {
    test(`vai ${role} KHÔNG vào được trang kết nối ví`, async ({ page, context, baseURL }) => {
      await context.addCookies([
        { name: 'bidv_channel', value: channel, url: baseURL! },
        { name: 'bidv_role', value: role, url: baseURL! },
      ]);
      await page.goto('/wallet');
      await expect(
        page.getByRole('heading', { name: /Không có quyền vào kênh Kết nối ví/i }),
      ).toBeVisible();
    });
  }

  test('vai Người bán VÀO ĐƯỢC trang kết nối ví', async ({ page, context, baseURL }) => {
    await context.addCookies([
      { name: 'bidv_channel', value: 'seller', url: baseURL! },
      { name: 'bidv_role', value: 'SELLER', url: baseURL! },
    ]);
    await page.goto('/wallet');
    await expect(page.getByRole('heading', { name: 'Ví của tôi', level: 1 })).toBeVisible();
    await expect(page.getByRole('complementary')).toContainText('Kết nối ví');
  });
});
