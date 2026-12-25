export const amount = (value: string) => BigInt(value).toLocaleString('vi-VN');
export const short = (value: string) => `${value.slice(0, 8)}…${value.slice(-6)}`;
