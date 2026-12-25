import { afterEach, describe, expect, it } from 'vitest';
import { privateKeyToAccount } from 'viem/accounts';
import {
  KEEPER_SECRET_MIN_LENGTH,
  keeperSecretMatches,
  resetServerEnvCache,
  serverEnv,
} from '@/lib/config/env';

const HEX64 = 'ac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const EXPECTED = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';

afterEach(() => {
  delete process.env.SERVER_SIGNER_PRIVATE_KEY;
  resetServerEnvCache();
});

describe('SERVER_SIGNER_PRIVATE_KEY', () => {
  it('nhận dạng có tiền tố 0x', () => {
    process.env.SERVER_SIGNER_PRIVATE_KEY = `0x${HEX64}`;
    resetServerEnvCache();
    expect(serverEnv().serverSignerPrivateKey).toBe(`0x${HEX64}`);
  });

  it('nhận dạng 64 hex trơn và tự thêm 0x (dạng MetaMask xuất ra)', () => {
    process.env.SERVER_SIGNER_PRIVATE_KEY = HEX64;
    resetServerEnvCache();
    expect(serverEnv().serverSignerPrivateKey).toBe(`0x${HEX64}`);
  });

  it('cả hai dạng cho ra CÙNG một địa chỉ ví', () => {
    process.env.SERVER_SIGNER_PRIVATE_KEY = HEX64;
    resetServerEnvCache();
    const fromBare = privateKeyToAccount(serverEnv().serverSignerPrivateKey as `0x${string}`);

    process.env.SERVER_SIGNER_PRIVATE_KEY = `0x${HEX64}`;
    resetServerEnvCache();
    const fromPrefixed = privateKeyToAccount(serverEnv().serverSignerPrivateKey as `0x${string}`);

    expect(fromBare.address).toBe(EXPECTED);
    expect(fromPrefixed.address).toBe(EXPECTED);
  });

  it('từ chối khóa sai độ dài kèm message nói rõ cả hai dạng đều được', () => {
    process.env.SERVER_SIGNER_PRIVATE_KEY = '0xdeadbeef';
    resetServerEnvCache();
    expect(() => serverEnv()).toThrow(/hex 32 byte/);
  });

  it('trống thì là undefined, không phải lỗi (chain mock không cần khóa)', () => {
    process.env.SERVER_SIGNER_PRIVATE_KEY = '';
    resetServerEnvCache();
    expect(serverEnv().serverSignerPrivateKey).toBeUndefined();
  });
});

describe('KEEPER_SECRET', () => {
  afterEach(() => {
    delete process.env.KEEPER_SECRET;
    resetServerEnvCache();
  });

  it('trống thì là undefined — route sẽ từ chối hết', () => {
    delete process.env.KEEPER_SECRET;
    resetServerEnvCache();
    expect(serverEnv().keeperSecret).toBeUndefined();
    expect(keeperSecretMatches('bất kỳ')).toBe(false);
  });

  it('từ chối khoá quá ngắn, kèm lệnh sinh khoá trong thông báo', () => {
    process.env.KEEPER_SECRET = 'secret';
    resetServerEnvCache();
    expect(() => serverEnv()).toThrow(/openssl rand/);
  });

  it('khoá đủ dài thì khớp chính nó và không khớp khoá khác cùng độ dài', () => {
    const secret = 'f'.repeat(KEEPER_SECRET_MIN_LENGTH);
    process.env.KEEPER_SECRET = secret;
    resetServerEnvCache();

    expect(keeperSecretMatches(secret)).toBe(true);
    expect(keeperSecretMatches('e'.repeat(KEEPER_SECRET_MIN_LENGTH))).toBe(false);
    expect(keeperSecretMatches(`${secret.slice(0, -1)}e`)).toBe(false);
    expect(keeperSecretMatches(null)).toBe(false);
  });

  it('cắt khoảng trắng hai đầu, để khoá dán từ tệp cấu hình có xuống dòng vẫn dùng được', () => {
    const secret = '0'.repeat(KEEPER_SECRET_MIN_LENGTH);
    process.env.KEEPER_SECRET = `  ${secret}\n`;
    resetServerEnvCache();

    expect(serverEnv().keeperSecret).toBe(secret);
  });
});
