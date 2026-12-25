import 'server-only';

import { cookies } from 'next/headers';
import { serverEnv } from '@/lib/config/env';
import {
  CHANNEL_ROLE,
  DEFAULT_CHANNEL,
  ROLE_CHANNEL,
  SAMPLE_ACCOUNTS,
} from '@/lib/session/channel';
import { isRole, type Role } from './permissions';

export const ROLE_COOKIE = 'bidv_role';

export async function currentRole(): Promise<Role> {
  let fromCookie: string | undefined;
  try {
    const store = await cookies();
    fromCookie = store.get(ROLE_COOKIE)?.value;
  } catch {
  }

  if (isRole(fromCookie)) return fromCookie;

  const fromEnv = serverEnv().demoRole;
  return isRole(fromEnv) ? fromEnv : CHANNEL_ROLE[DEFAULT_CHANNEL];
}

export async function currentActorId(role: Role): Promise<string> {
  return serverEnv().demoActor ?? SAMPLE_ACCOUNTS[ROLE_CHANNEL[role]];
}
