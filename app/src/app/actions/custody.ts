'use server';

import { setFireblocksCustody } from '@/lib/bank/custody.service';

export async function setFireblocksCustodyAction(input: unknown) {
  return setFireblocksCustody(input);
}
