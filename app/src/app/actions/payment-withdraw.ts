'use server';

import {
  beginPaymentSend,
  cancelPaymentWithdraw,
  checkPaymentWithdrawTarget,
  createPaymentWithdraw,
  getPaymentWithdrawPage,
  submitPaymentWithdrawTx,
} from '@/lib/bank/payment-withdraw.service';

export async function getPaymentWithdrawPageAction(input: unknown) {
  return getPaymentWithdrawPage(input);
}

export async function checkPaymentWithdrawTargetAction(input: unknown) {
  return checkPaymentWithdrawTarget(input);
}

export async function createPaymentWithdrawAction(input: unknown) {
  return createPaymentWithdraw(input);
}

export async function beginPaymentSendAction(input: unknown) {
  return beginPaymentSend(input);
}

export async function submitPaymentWithdrawTxAction(input: unknown) {
  return submitPaymentWithdrawTx(input);
}

export async function cancelPaymentWithdrawAction(input: unknown) {
  return cancelPaymentWithdraw(input);
}
