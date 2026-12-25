import 'server-only';

import { getContractAddress } from '@bidv/shared';
import { serverEnv } from '@/lib/config/env';
import { SEED_PROJECTS, type SeedProjectRow } from './seed-data';

export function configuredProjectSeeds(): readonly SeedProjectRow[] {
  if (!serverEnv().enableSepoliaDemoProject) return SEED_PROJECTS;
  return [
    ...SEED_PROJECTS,
    {
      ...SEED_PROJECTS[0],
      chain: 'evm',
      contractAddress: getContractAddress('evm', 'ProjectToken'),
    },
  ];
}
