'use server';

import { demoPaymentContext, mintDemoPayment } from '@/lib/bank/demo-payment.service';

export async function mintDemoPaymentAction(input: unknown) {
  return mintDemoPayment(input);
}

export async function demoPaymentContextAction(input: unknown) {
  return demoPaymentContext(input);
}
