import type { Role } from '@/lib/rbac';

export const CHANNEL_COOKIE = 'bidv_channel';

export const CHANNELS = ['investor', 'seller', 'teller', 'controller'] as const;
export type Channel = (typeof CHANNELS)[number];

export const DEFAULT_CHANNEL: Channel = 'teller';

export function isChannel(value: unknown): value is Channel {
  return typeof value === 'string' && (CHANNELS as readonly string[]).includes(value);
}

export const CHANNEL_HOME: Record<Channel, string> = {
  investor: '/portfolio',
  seller: '/seller',
  teller: '/',
  controller: '/',
};

export const CHANNEL_ROLE: Record<Channel, Role> = {
  investor: 'INVESTOR',
  seller: 'SELLER',
  teller: 'TELLER',
  controller: 'CONTROLLER',
};

export const ROLE_CHANNEL: Record<Role, Channel> = Object.fromEntries(
  CHANNELS.map((channel) => [CHANNEL_ROLE[channel], channel]),
) as Record<Role, Channel>;

export const SAMPLE_ACCOUNTS: Record<Channel, string> = {
  investor: 'NDT001',
  seller: 'NB001',
  teller: 'GDV001',
  controller: 'KSV001',
};

export function homeForRole(role: Role): string {
  return CHANNEL_HOME[ROLE_CHANNEL[role]];
}
