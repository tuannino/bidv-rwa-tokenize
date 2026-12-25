import { z } from 'zod';
import { CHAIN_KEYS } from '@bidv/shared';
import { WPT_TOKEN_SYMBOL } from '@/lib/config/issue-terms';
import {
  TOKEN_REQUEST_BURN_SOURCES,
  TOKEN_REQUEST_STATUSES,
  TOKEN_REQUEST_TYPES,
} from '@/lib/store/token-request.store.port';
import { ORDER_SIDES, ORDER_STATUSES } from './purchase.state';

export const walletSchema = z
  .string()
  .trim()
  .regex(/^0x[0-9a-fA-F]{40}$/, 'Địa chỉ ví phải là 0x + 40 ký tự hex.');

export const chainSchema = z.enum(CHAIN_KEYS);

export const accountWalletSchema = z.object({ chain: chainSchema, wallet: walletSchema.optional() });

const amountSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, 'Số lượng phải là số nguyên không dấu.')
  .transform((value) => BigInt(value))
  .refine((value) => value > 0n, 'Số lượng phải lớn hơn 0.');

export const onboardInvestorSchema = z.object({
  chain: chainSchema,
  wallet: walletSchema,
  fullName: z.string().trim().max(120).optional(),
  nationalId: z.string().trim().max(40).optional(),
});
export type OnboardInvestorInput = z.input<typeof onboardInvestorSchema>;

export const mintSchema = z.object({
  chain: chainSchema,
  wallet: walletSchema,
  amount: amountSchema,
});
export type MintInput = z.input<typeof mintSchema>;

export const issueInitialSupplySchema = z.object({
  chain: chainSchema,
  spvWallet: walletSchema,
  tokenSymbol: z.string().trim().min(1).max(20).default(WPT_TOKEN_SYMBOL),
  amount: amountSchema.optional(),
});
export type IssueInitialSupplyInput = z.input<typeof issueInitialSupplySchema>;

export const balanceQuerySchema = z.object({
  chain: chainSchema,
  wallet: walletSchema,
});

export const txnQuerySchema = z.object({
  chain: chainSchema.optional(),
  wallet: walletSchema.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

const orderIntentSchema = z.object({
  chain: chainSchema,
  investorWallet: walletSchema,
  wptAmount: amountSchema,
  side: z.enum(ORDER_SIDES).default('BUY'),
})
  .strict();

const decimalUint = z.string().regex(/^\d{1,78}$/, 'Phải là số nguyên không dấu dạng chuỗi thập phân.');

export const orderPermitSchema = z
  .object({
    value: decimalUint,
    deadline: decimalUint,
    nonce: decimalUint,
    signature: z
      .string()
      .regex(/^0x[0-9a-fA-F]{130}$/, 'Chữ ký phải là 0x + 130 ký tự hex (65 byte).'),
  })
  .strict();

export const placeOrderSchema = orderIntentSchema.extend({
  clientRequestId: z.uuid('Mã chống trùng phải là UUID.'),
  permit: orderPermitSchema.optional(),
});
export type PlaceOrderInput = z.input<typeof placeOrderSchema>;

export const previewPurchaseSchema = orderIntentSchema;
export type PreviewPurchaseInput = z.input<typeof previewPurchaseSchema>;

export const preparePermitSchema = orderIntentSchema;

const orderIdSchema = z
  .string()
  .trim()
  .pipe(z.uuid('Mã lệnh phải là UUID.'));

export const executeOrderSchema = z.object({
  chain: chainSchema,
  orderId: orderIdSchema,
});
export type ExecuteOrderInput = z.input<typeof executeOrderSchema>;

export const orderQuerySchema = z
  .object({
    chain: chainSchema.optional(),
    investorWallet: walletSchema.optional(),
    status: z.enum(ORDER_STATUSES).optional(),
    side: z.enum(ORDER_SIDES).optional(),
    orderId: orderIdSchema.optional(),
    fromDate: z.iso.date('Ngày bắt đầu phải có dạng YYYY-MM-DD.').optional(),
    toDate: z.iso.date('Ngày kết thúc phải có dạng YYYY-MM-DD.').optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .refine((q) => !q.fromDate || !q.toDate || q.fromDate <= q.toDate, {
    message: 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.',
    path: ['toDate'],
  });
export type OrderQueryInput = z.input<typeof orderQuerySchema>;

export const orderDailyStatsSchema = z.object({
  chain: chainSchema.optional(),
  date: z.iso.date('Ngày phải có dạng YYYY-MM-DD.').optional(),
});
export type OrderDailyStatsInput = z.input<typeof orderDailyStatsSchema>;

export const expireOrdersSchema = z.object({
  olderThanMinutes: z.coerce.number().int().min(1).max(60 * 24 * 30).default(30),
});
export type ExpireOrdersInput = z.input<typeof expireOrdersSchema>;

const periodKeySchema = z
  .string()
  .trim()
  .min(1, 'Mã kỳ không được rỗng.')
  .max(64, 'Mã kỳ tối đa 64 ký tự.')
  .regex(/^[A-Za-z0-9._:-]+$/, 'Mã kỳ chỉ gồm chữ, số và các dấu . _ - :');

const periodIdSchema = z.string().trim().pipe(z.uuid('Mã kỳ chia phải là UUID.'));

export const openPeriodSchema = z
  .object({
    chain: chainSchema,
    periodKey: periodKeySchema,
  })
  .refine(
    (value) =>
      value.periodKey.startsWith(`${value.chain}:`) &&
      value.periodKey.length > value.chain.length + 1,
    { message: 'Mã kỳ mới phải có tiền tố chain, ví dụ "mock:2026-Q1".', path: ['periodKey'] },
  );
export type OpenPeriodInput = z.input<typeof openPeriodSchema>;

export const distributionPeriodSchema = z.object({
  chain: chainSchema,
  periodId: periodIdSchema,
});
export type DistributionPeriodInput = z.input<typeof distributionPeriodSchema>;

export const distributionPeriodQuerySchema = z
  .object({
    chain: chainSchema,
    periodId: periodIdSchema.optional(),
    periodKey: periodKeySchema.optional(),
  })
  .refine((value) => Boolean(value.periodId) !== Boolean(value.periodKey), {
    message: 'Truyền đúng một trong hai: periodId hoặc periodKey.',
    path: ['periodId'],
  });
export type DistributionPeriodQueryInput = z.input<typeof distributionPeriodQuerySchema>;

export const distributionCycleSchema = z.object({
  chain: chainSchema,
});
export type DistributionCycleInput = z.input<typeof distributionCycleSchema>;

export const keeperRunQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  periodKey: periodKeySchema.optional(),
});
export type KeeperRunQueryInput = z.input<typeof keeperRunQuerySchema>;

const vndbAmountSchema = z
  .string()
  .trim()
  .regex(/^\d+$/, 'Số VNDB là số nguyên không âm.')
  .refine((value) => BigInt(value) > 0n, 'Số VNDB phải lớn hơn 0.');

export const approveDistributionSchema = z.object({
  chain: chainSchema,
  expectedAmount: vndbAmountSchema,
});
export type ApproveDistributionInput = z.input<typeof approveDistributionSchema>;

export const reapproveDistributionSchema = z.object({
  chain: chainSchema,
  periodId: periodIdSchema,
  amount: vndbAmountSchema,
});
export type ReapproveDistributionInput = z.input<typeof reapproveDistributionSchema>;

const pageFields = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

export const distributionOverviewSchema = z.object({ chain: chainSchema });
export type DistributionOverviewInput = z.input<typeof distributionOverviewSchema>;

export const listDistributionPeriodsSchema = z.object({ chain: chainSchema, ...pageFields });
export type ListDistributionPeriodsInput = z.input<typeof listDistributionPeriodsSchema>;

export const distributionPageSchema = z.object({
  chain: chainSchema,
  ...pageFields,
  runLimit: z.coerce.number().int().min(1).max(200).default(20),
});
export type DistributionPageInput = z.input<typeof distributionPageSchema>;

export const listDistributionPayoutsSchema = z.object({
  chain: chainSchema,
  periodId: periodIdSchema,
  ...pageFields,
});
export type ListDistributionPayoutsInput = z.input<typeof listDistributionPayoutsSchema>;

const tokenRequestIdSchema = z.string().trim().pipe(z.uuid('Mã yêu cầu phải là UUID.'));

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .optional()
    .transform((value) => (value ? value : undefined));

const tokenRequestBase = {
  chain: chainSchema,
  tokenSymbol: z.string().trim().min(1).max(20).default(WPT_TOKEN_SYMBOL),
  amount: amountSchema,
  reason: z.string().trim().min(1, 'Phải nêu lý do.').max(500, 'Lý do tối đa 500 ký tự.'),
  documentRef: optionalText(120),
  effectiveDate: z.iso.date('Ngày hiệu lực phải có dạng YYYY-MM-DD.').optional(),
  note: optionalText(1000),
};

export const createTokenRequestSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('MINT'), wallet: walletSchema, ...tokenRequestBase }),
  z.object({
    type: z.literal('BURN'),
    burnSource: z.enum(TOKEN_REQUEST_BURN_SOURCES),
    ...tokenRequestBase,
  }),
]);
export type CreateTokenRequestInput = z.input<typeof createTokenRequestSchema>;

export const approveTokenRequestSchema = z.object({
  requestId: tokenRequestIdSchema,
  chain: chainSchema,
});
export type ApproveTokenRequestInput = z.input<typeof approveTokenRequestSchema>;

export const reconcileTokenRequestSchema = approveTokenRequestSchema;

export const rejectTokenRequestSchema = z.object({
  requestId: tokenRequestIdSchema,
  chain: chainSchema,
  reason: z.string().trim().min(1, 'Từ chối phải nêu lý do.').max(500, 'Lý do tối đa 500 ký tự.'),
});
export type RejectTokenRequestInput = z.input<typeof rejectTokenRequestSchema>;

export const tokenRequestQuerySchema = z.object({
  chain: chainSchema,
  type: z.enum(TOKEN_REQUEST_TYPES).optional(),
  status: z.enum(TOKEN_REQUEST_STATUSES).optional(),
  mine: z.boolean().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export type TokenRequestQueryInput = z.input<typeof tokenRequestQuerySchema>;

export const tokenInfoQuerySchema = z.object({
  chain: chainSchema,
  tokenSymbol: z
    .string()
    .trim()
    .min(1, 'Nhập mã hoặc ký hiệu token.')
    .max(20)
    .transform((value) => value.toUpperCase()),
});
export type TokenInfoQueryInput = z.input<typeof tokenInfoQuerySchema>;

export const tokenRequestDetailSchema = z.object({
  requestId: tokenRequestIdSchema,
  chain: chainSchema,
});
