import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { WPT_ISSUE_PRICE_VND } from '@/lib/config/issue-terms';
import { WPT_ISSUE_PRICE_VND as REEXPORTED_PRICE, wptToVnd } from '@/lib/bank/issuance';
import { createMockLedger, resetMockLedger } from '@/lib/ledger/mock.adapter';

const SRC = path.resolve(__dirname, '../src');
const MOCK_ADAPTER = path.join(SRC, 'lib/ledger/mock.adapter.ts');
const ISSUANCE = path.join(SRC, 'lib/bank/issuance.ts');
const SINGLE_SOURCE = path.join(SRC, 'lib/config/issue-terms.ts');

const LITERAL_PRICE_DECL =
  /(?:export\s+)?const\s+([A-Za-z_$][\w$]*(?:PRICE|Price)[\w$]*)\s*=\s*[\d_]+n?\s*;/g;

function tsFilesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...tsFilesUnder(full));
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('giá phát hành WPT — một nguồn duy nhất', () => {
  beforeEach(() => resetMockLedger());

  it('nguồn duy nhất là số nguyên dương, không phải undefined hay 0', () => {
    expect(typeof WPT_ISSUE_PRICE_VND).toBe('number');
    expect(Number.isSafeInteger(WPT_ISSUE_PRICE_VND)).toBe(true);
    expect(WPT_ISSUE_PRICE_VND).toBeGreaterThan(0);
  });

  it('quotePurchase cho 1 WPT bằng đúng giá ở nguồn duy nhất', async () => {
    const ledger = createMockLedger();
    expect(await ledger.quotePurchase(1n)).toBe(BigInt(WPT_ISSUE_PRICE_VND));
  });

  it.each([2n, 7n, 250n, 1_000_000n, 123_456_789n])(
    'quotePurchase cho %s WPT = lượng × giá ở nguồn duy nhất',
    async (amount) => {
      const ledger = createMockLedger();
      expect(await ledger.quotePurchase(amount)).toBe(BigInt(WPT_ISSUE_PRICE_VND) * amount);
    },
  );

  it.each(['1', '3', '250', '1000000'])(
    'giá hiển thị và giá khớp lệnh cho %s WPT là cùng một con số',
    async (amount) => {
      const ledger = createMockLedger();
      expect(wptToVnd(amount, WPT_ISSUE_PRICE_VND)).toBe(
        (await ledger.quotePurchase(BigInt(amount))).toString(),
      );
    },
  );

  it('re-export ở lib/bank/issuance.ts là chính giá ở nguồn duy nhất', () => {
    expect(REEXPORTED_PRICE).toBe(WPT_ISSUE_PRICE_VND);
  });

  it('mock.adapter.ts suy ra giá từ nguồn duy nhất, không khai bằng số', () => {
    const source = readFileSync(MOCK_ADAPTER, 'utf8');
    const decl = /const\s+DEFAULT_WPT_PRICE_VND\s*=\s*([^;]+);/.exec(source);

    expect(decl, 'mock.adapter.ts phải còn khai `DEFAULT_WPT_PRICE_VND`').not.toBeNull();
    expect(
      decl?.[1],
      'Giá phải suy ra từ `WPT_ISSUE_PRICE_VND` (nguồn: lib/config/issue-terms.ts), ' +
        'không được khai bằng số đếm ở đây.',
    ).toContain('WPT_ISSUE_PRICE_VND');
    expect(source).toContain("from '@/lib/config/issue-terms'");
  });

  it('lib/bank/issuance.ts re-export, không khai lại hằng số', () => {
    const source = readFileSync(ISSUANCE, 'utf8');
    expect(
      /const\s+WPT_ISSUE_PRICE_VND\s*=/.test(source),
      'issuance.ts phải `export { WPT_ISSUE_PRICE_VND }` lấy từ lib/config/issue-terms.ts, ' +
        'không khai lại bằng `const`.',
    ).toBe(false);
    expect(source).toContain("from '@/lib/config/issue-terms'");
  });

  it('mọi hằng số giá khai bằng số đếm đều nằm ở tệp nguồn duy nhất', () => {
    const declarations = tsFilesUnder(SRC).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(LITERAL_PRICE_DECL)].map(
        (match) => `${path.relative(SRC, file)}: ${match[1]}`,
      ),
    );
    const source = path.relative(SRC, SINGLE_SOURCE);

    expect(
      [...declarations].sort(),
      'Mỗi dòng ở đây là một con số về giá không suy ra từ dòng nào khác. Dòng lạ nghĩa là giá ' +
        'lại có hai nguồn — nhập từ `lib/config/issue-terms.ts` thay vì khai thêm.',
    ).toEqual(
      [`${source}: WPT_PRICE_CHANGE_THRESHOLD`].sort(),
    );
  });

  it('cả app/src chỉ có MỘT tệp khai hằng số giá bằng số đếm', () => {
    const files = tsFilesUnder(SRC).filter(
      (file) => [...readFileSync(file, 'utf8').matchAll(LITERAL_PRICE_DECL)].length > 0,
    );

    expect(files.map((file) => path.relative(SRC, file))).toEqual([
      path.relative(SRC, SINGLE_SOURCE),
    ]);
  });
});
