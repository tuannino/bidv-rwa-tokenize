import type { Role } from '@/lib/rbac';
import { CHANNEL_HOME, ROLE_CHANNEL } from '@/lib/session/channel';

export const roleHomeHref = (role: Role): string => CHANNEL_HOME[ROLE_CHANNEL[role]];
