import type { ChainKey } from '@bidv/shared';
import { assertStatus, type StoreKind } from './store.errors';

export const PROJECT_STATUSES = ['DRAFT', 'ISSUED', 'CLOSED'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const assertProjectStatus = (value: string): ProjectStatus =>
  assertStatus('Project', PROJECT_STATUSES, value);

export interface ProjectRecord {
  id: string;
  tokenSymbol: string;
  name: string;
  totalSupply: string;
  status: ProjectStatus;
  chain: ChainKey;
  contractAddress: string | null;
  issuedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NewProject {
  tokenSymbol: string;
  name: string;
  totalSupply: string;
  chain: ChainKey;
  contractAddress?: string | null;
  status?: ProjectStatus;
}

export interface IProjectStore {
  readonly kind: StoreKind;

  createProject(project: NewProject): Promise<ProjectRecord>;

  findProject(input: { tokenSymbol: string; chain: ChainKey }): Promise<ProjectRecord | null>;

  markIssued(input: {
    id: string;
    issuedAt: string;
    contractAddress?: string | null;
  }): Promise<ProjectRecord | null>;

  listProjects(options?: {
    chain?: ChainKey;
    status?: ProjectStatus;
    limit?: number;
  }): Promise<ProjectRecord[]>;
}
