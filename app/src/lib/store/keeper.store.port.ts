import { assertStatus, type StoreKind } from './store.errors';

export const KEEPER_RUN_STATUSES = ['RUNNING', 'SUCCESS', 'FAILED'] as const;
export type KeeperRunStatus = (typeof KEEPER_RUN_STATUSES)[number];

export type KeeperRunTerminalStatus = Exclude<KeeperRunStatus, 'RUNNING'>;

export const assertKeeperRunStatus = (value: string): KeeperRunStatus =>
  assertStatus('KeeperRun', KEEPER_RUN_STATUSES, value);

export const KEEPER_TRIGGER_SOURCES = ['MANUAL', 'KEEPER'] as const;
export type KeeperTriggerSource = (typeof KEEPER_TRIGGER_SOURCES)[number];

export const assertKeeperTriggerSource = (value: string): KeeperTriggerSource =>
  assertStatus('KeeperRun.triggerSource', KEEPER_TRIGGER_SOURCES, value);

export interface KeeperRunRecord {
  id: string;
  jobName: string;
  periodKey: string;
  startedAt: string;
  finishedAt: string | null;
  status: KeeperRunStatus;
  error: string | null;
  triggerSource: KeeperTriggerSource;
}

export interface IKeeperStore {
  readonly kind: StoreKind;

  startRun(input: {
    jobName: string;
    periodKey: string;
    triggerSource?: KeeperTriggerSource;
  }): Promise<KeeperRunRecord>;

  finishRun(input: {
    id: string;
    status: KeeperRunTerminalStatus;
    error?: string | null;
  }): Promise<KeeperRunRecord | null>;

  findRun(input: { jobName: string; periodKey: string }): Promise<KeeperRunRecord | null>;

  listRuns(options?: {
    jobName?: string;
    status?: KeeperRunStatus;
    periodKeyPrefix?: string;
    limit?: number;
  }): Promise<KeeperRunRecord[]>;
}
