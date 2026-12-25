import type { Role } from '@/lib/rbac';
import { assertStatus, type StoreKind } from './store.errors';

export const CONFIG_VALUE_TYPES = ['bigint', 'number', 'boolean', 'string'] as const;
export type ConfigValueType = (typeof CONFIG_VALUE_TYPES)[number];

export const assertConfigValueType = (value: string): ConfigValueType =>
  assertStatus('SystemConfig', CONFIG_VALUE_TYPES, value);

export interface ConfigRecord {
  key: string;
  value: string;
  type: ConfigValueType;
  updatedBy: Role;
  updatedAt: string;
}

export interface ConfigHistoryRecord {
  id: string;
  key: string;
  oldValue: string | null;
  newValue: string;
  changedBy: Role;
  reason: string | null;
  changedAt: string;
}

export interface ConfigChange {
  key: string;
  value: string;
  type: ConfigValueType;
  changedBy: Role;
  reason?: string | null;
}

export interface IConfigStore {
  readonly kind: StoreKind;

  getConfig(key: string): Promise<ConfigRecord | null>;

  setConfig(change: ConfigChange): Promise<ConfigRecord>;

  listConfigHistory(options?: { key?: string; limit?: number }): Promise<ConfigHistoryRecord[]>;
}
