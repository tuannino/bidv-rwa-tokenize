'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { refresh } from 'next/cache';
import { ROLE_COOKIE } from '@/lib/rbac/session';
import { isRole, type Role } from '@/lib/rbac';
import { CHANNEL_COOKIE, CHANNEL_HOME, CHANNEL_ROLE, isChannel } from '@/lib/session/channel';

const COOKIE_OPTIONS = {
  httpOnly: false,
  sameSite: 'lax',
  path: '/',
} as const;

export async function setDemoRole(role: string): Promise<void> {
  if (!isRole(role)) return;

  const store = await cookies();
  store.set(ROLE_COOKIE, role, COOKIE_OPTIONS);

  refresh();
}

export async function setChannel(channel: string): Promise<void> {
  if (!isChannel(channel)) return;

  const store = await cookies();
  store.set(CHANNEL_COOKIE, channel, COOKIE_OPTIONS);
  store.set(ROLE_COOKIE, CHANNEL_ROLE[channel] satisfies Role, COOKIE_OPTIONS);

  redirect(CHANNEL_HOME[channel]);
}
