'use client';

import { digitsOnly, formatAmount } from '@/lib/format';

type AmountInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: string;
  onValueChange: (raw: string) => void;
};

export function AmountInput({ value, onValueChange, ...rest }: AmountInputProps) {
  return (
    <input
      {...rest}
      type="text"
      inputMode="numeric"
      value={value === '' ? '' : formatAmount(value)}
      onChange={(event) => onValueChange(digitsOnly(event.target.value))}
    />
  );
}
