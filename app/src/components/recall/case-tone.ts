import type { RecallPhaseKind } from '@/lib/bank/recall-phase';
import { SETTLEMENT_CASE_STATUSES, type SettlementCaseStatus } from '@/lib/store/settlement.store.port';

export type CaseTone = 'ok' | 'warn' | 'bad' | 'info';

export type CaseRowStatus = SettlementCaseStatus | 'PREVIEW';

const CASE_TONES: Record<CaseRowStatus, CaseTone> = {
  NOTIFIED: 'warn',
  CONFIRMED: 'info',
  PAID: 'info',
  BURNING: 'info',
  BURNED: 'ok',
  FAILED: 'bad',
  PREVIEW: 'info',
};

const isCaseRowStatus = (value: string): value is CaseRowStatus =>
  value === 'PREVIEW' || (SETTLEMENT_CASE_STATUSES as readonly string[]).includes(value);

export function caseTone(status: string): CaseTone {
  return isCaseRowStatus(status) ? CASE_TONES[status] : 'info';
}

const PHASE_TONES: Record<RecallPhaseKind, CaseTone> = {
  NONE: 'info',
  SCHEDULED: 'info',
  NOTICE: 'info',
  FROZEN: 'info',
  CLOSED: 'info',
};

export function phaseTone(phase: RecallPhaseKind): CaseTone {
  return PHASE_TONES[phase] ?? 'info';
}
