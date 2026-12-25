import 'server-only';

import { randomUUID } from 'node:crypto';
import {
  assertConfigValueType,
  type ConfigChange,
  type ConfigHistoryRecord,
  type ConfigRecord,
  type IConfigStore,
} from './config.store.port';
import { memoryState } from './memory.state';
import { SEED_ACTOR_ROLE, SEED_CONFIG_ROWS } from './seed-data';

interface ConfigState {
  values: Map<string, ConfigRecord>;
  history: ConfigHistoryRecord[];
}

const state = (): ConfigState =>
  memoryState('config', () => {
    const values = new Map<string, ConfigRecord>();
    const now = new Date().toISOString();
    for (const row of SEED_CONFIG_ROWS) {
      values.set(row.key, {
        key: row.key,
        value: row.value,
        type: assertConfigValueType(row.type),
        updatedBy: SEED_ACTOR_ROLE,
        updatedAt: now,
      });
    }
    return { values, history: [] };
  });

const newestFirst = (a: ConfigHistoryRecord, b: ConfigHistoryRecord) =>
  b.changedAt.localeCompare(a.changedAt) || b.id.localeCompare(a.id);

export function createMemoryConfigStore(): IConfigStore {
  return {
    kind: 'memory',

    async getConfig(key) {
      const found = state().values.get(key);
      return found ? { ...found } : null;
    },

    async setConfig(change: ConfigChange): Promise<ConfigRecord> {
      const type = assertConfigValueType(change.type);
      const s = state();

      const previous = s.values.get(change.key);
      const now = new Date().toISOString();

      const record: ConfigRecord = {
        key: change.key,
        value: change.value,
        type,
        updatedBy: change.changedBy,
        updatedAt: now,
      };

      s.values.set(change.key, record);
      s.history.unshift({
        id: randomUUID(),
        key: change.key,
        oldValue: previous?.value ?? null,
        newValue: change.value,
        changedBy: change.changedBy,
        reason: change.reason ?? null,
        changedAt: now,
      });

      return { ...record };
    },

    async listConfigHistory(options = {}) {
      const { key, limit = 50 } = options;
      return state()
        .history.filter((entry) => (key ? entry.key === key : true))
        .sort(newestFirst)
        .slice(0, limit)
        .map((entry) => ({ ...entry }));
    },
  };
}
