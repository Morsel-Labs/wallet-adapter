/** The wallet to reconnect on the next visit: the name of the last one connected, until it is disconnected. */
import { MORSEL_WALLET_AUTO_CONNECT_KEY } from './constants';

export function rememberedWallet(): string | null {
  try {
    return localStorage.getItem(MORSEL_WALLET_AUTO_CONNECT_KEY) || null;
  } catch {
    return null;
  }
}

export function rememberWallet(name: string | null): void {
  try {
    if (name) localStorage.setItem(MORSEL_WALLET_AUTO_CONNECT_KEY, name);
    else localStorage.removeItem(MORSEL_WALLET_AUTO_CONNECT_KEY);
  } catch {
    /* no storage: nothing is remembered */
  }
}
