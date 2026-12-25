import 'server-only';

import { cookies } from 'next/headers';
import { CHANNEL_COOKIE, DEFAULT_CHANNEL, isChannel, type Channel } from './channel';

export async function currentChannel(): Promise<Channel> {
  let fromCookie: string | undefined;
  try {
    const store = await cookies();
    fromCookie = store.get(CHANNEL_COOKIE)?.value;
  } catch {
  }

  return isChannel(fromCookie) ? fromCookie : DEFAULT_CHANNEL;
}
