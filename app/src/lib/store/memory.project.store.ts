import 'server-only';

import { randomUUID } from 'node:crypto';
import type { ChainKey } from '@bidv/shared';
import { memoryState } from './memory.state';
import {
  assertProjectStatus,
  type IProjectStore,
  type NewProject,
  type ProjectRecord,
} from './project.store.port';
import { configuredProjectSeeds } from './configured-seed-data';
import { assertAmount, UniqueConstraintError } from './store.errors';

interface ProjectState {
  projects: ProjectRecord[];
}

const state = (): ProjectState =>
  memoryState('project', () => {
    const now = new Date().toISOString();
    return {
      projects: configuredProjectSeeds().map((seed) => ({
        id: randomUUID(),
        tokenSymbol: seed.tokenSymbol,
        name: seed.name,
        totalSupply: assertAmount('totalSupply', seed.totalSupply),
        status: assertProjectStatus(seed.status),
        chain: seed.chain,
        contractAddress: seed.contractAddress ?? null,
        issuedAt: null,
        createdAt: now,
        updatedAt: now,
      })),
    };
  });

function assertSymbolFree(tokenSymbol: string, chain: ChainKey): void {
  const clash = state().projects.find(
    (project) => project.tokenSymbol === tokenSymbol && project.chain === chain,
  );
  if (!clash) return;
  throw new UniqueConstraintError(
    'Project',
    ['tokenSymbol', 'chain'],
    `Mã token này đã thuộc dự án "${clash.name}" (${clash.id}) trên chuỗi "${chain}".`,
  );
}

export function stampIssuedInMemory(id: string, issuedAt: string): void {
  const found = state().projects.find((project) => project.id === id);
  if (!found || found.issuedAt !== null) return;
  if (found.status === 'DRAFT') found.status = 'ISSUED';
  found.issuedAt = issuedAt;
  found.updatedAt = new Date().toISOString();
}

export function closeProjectInMemory(id: string): boolean {
  const found = state().projects.find((project) => project.id === id);
  if (!found) return false;
  found.status = 'CLOSED';
  found.updatedAt = new Date().toISOString();
  return true;
}

export function projectExistsInMemory(id: string): boolean {
  return state().projects.some((project) => project.id === id);
}

export function createMemoryProjectStore(): IProjectStore {
  return {
    kind: 'memory',

    async createProject(project: NewProject): Promise<ProjectRecord> {
      assertSymbolFree(project.tokenSymbol, project.chain);
      const now = new Date().toISOString();
      const record: ProjectRecord = {
        id: randomUUID(),
        tokenSymbol: project.tokenSymbol,
        name: project.name,
        totalSupply: assertAmount('totalSupply', project.totalSupply),
        status: assertProjectStatus(project.status ?? 'DRAFT'),
        chain: project.chain,
        contractAddress: project.contractAddress ?? null,
        issuedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      state().projects.push(record);
      return { ...record };
    },

    async findProject({ tokenSymbol, chain }) {
      const found = state().projects.find(
        (project) => project.tokenSymbol === tokenSymbol && project.chain === chain,
      );
      return found ? { ...found } : null;
    },

    async markIssued({ id, issuedAt, contractAddress }) {
      const found = state().projects.find((project) => project.id === id);
      if (!found || found.status !== 'DRAFT' || found.issuedAt !== null) return null;

      found.status = 'ISSUED';
      found.issuedAt = issuedAt;
      if (contractAddress !== undefined) found.contractAddress = contractAddress;
      found.updatedAt = new Date().toISOString();
      return { ...found };
    },

    async listProjects(options = {}) {
      const { chain, status, limit = 50 } = options;
      return state()
        .projects.filter((project) => (chain ? project.chain === chain : true))
        .filter((project) => (status ? project.status === status : true))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
        .slice(0, limit)
        .map((project) => ({ ...project }));
    },
  };
}
