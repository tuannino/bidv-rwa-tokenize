import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  profitDistributorAbi,
  projectTokenAbi,
  redemptionAbi,
  identityRegistryAbi,
  modularComplianceAbi,
  spvPaymentVaultAbi,
  orderSettlementAbi,
  vndTokenAbi,
} from '@bidv/shared';

const GENERATED_DIR = path.resolve(__dirname, '../../packages/shared/generated');

interface AbiParameter {
  type: string;
  components?: AbiParameter[];
  indexed?: boolean;
}
interface AbiEntry {
  type: string;
  name?: string;
  inputs?: AbiParameter[];
  outputs?: AbiParameter[];
  stateMutability?: string;
}

function signature(entry: AbiEntry): string {
  const inputs = (entry.inputs ?? []).map((input) => input.type).join(',');
  return `${entry.type} ${entry.name}(${inputs})`;
}

function loadGenerated(contract: string): AbiEntry[] {
  const file = path.join(GENERATED_DIR, `${contract}.abi.json`);
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as AbiEntry[];
  } catch {
    throw new Error(
      `Không đọc được ${file}. Sinh lại bằng: ` +
        `cd packages/contracts-evm && npx hardhat run scripts/deploy.js --network localhost`,
    );
  }
}

describe.each([
  ['ProjectToken', projectTokenAbi as unknown as AbiEntry[]],
  ['VNDToken', vndTokenAbi as unknown as AbiEntry[]],
  ['ProfitDistributor', profitDistributorAbi as unknown as AbiEntry[]],
  ['Redemption', redemptionAbi as unknown as AbiEntry[]],
  ['IdentityRegistry', identityRegistryAbi as unknown as AbiEntry[]],
  ['ModularCompliance', modularComplianceAbi as unknown as AbiEntry[]],
  ['SpvPaymentVault', spvPaymentVaultAbi as unknown as AbiEntry[]],
  ['OrderSettlement', orderSettlementAbi as unknown as AbiEntry[]],
])('ABI tối giản %s khớp contract thật', (contract, minimalAbi) => {
  const generated = loadGenerated(contract);
  const generatedSignatures = new Set(generated.map(signature));

  it('mọi chữ ký và chỉ mục sự kiện trong ABI tối giản đều khớp contract', () => {
    const missing = minimalAbi.map(signature).filter((sig) => !generatedSignatures.has(sig));
    expect(missing, `Chữ ký không có trong ${contract}.sol`).toEqual([]);

    const generatedBySignature = new Map(generated.map((entry) => [signature(entry), entry]));
    for (const entry of minimalAbi.filter((item) => item.type === 'event')) {
      const real = generatedBySignature.get(signature(entry));
      expect(
        (entry.inputs ?? []).map((input) => Boolean(input.indexed)),
        `indexed của ${entry.name}`,
      ).toEqual((real!.inputs ?? []).map((input) => Boolean(input.indexed)));
    }
  });

  it('kiểu trả về của hàm view khớp contract', () => {
    const byName = new Map(generated.filter((e) => e.type === 'function').map((e) => [signature(e), e]));

    for (const entry of minimalAbi.filter((e) => e.type === 'function')) {
      const real = byName.get(signature(entry));
      expect(real, `thiếu ${signature(entry)}`).toBeDefined();
      expect(
        (entry.outputs ?? []).map((o) => o.type),
        `outputs của ${entry.name}`,
      ).toEqual((real!.outputs ?? []).map((o) => o.type));
      expect(entry.stateMutability, `stateMutability của ${entry.name}`).toBe(real!.stateMutability);
    }
  });
});
