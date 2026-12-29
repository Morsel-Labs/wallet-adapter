import type { WalletAdapter } from '../../core/WalletAdapter';
import type { SvmChain } from '../../core/chains';
import { walletSupportsChain } from '../../core/support';
import { walletPolicy, type KnownWallet } from '../../core/wallets';
import { isMorselAdapterName } from './env';

/** One row of the widget: a wallet on this page, or a known one that is not installed (`i` is -1). */
export interface WalletEntry {
  a: Pick<WalletAdapter, 'name' | 'icon' | 'url' | 'readyState'>;
  /** Its index in useWallet().adapters (what selectAdapter takes), or -1. */
  i: number;
  known?: KnownWallet;
}

export interface ChainWallets {
  /** Morsel's index in the adapter list, or -1. Morsel is always offered: it works on every network. */
  morselIndex: number;
  /** The wallets shown under Morsel, in order. */
  main: WalletEntry[];
  /** Every other wallet found on this device that has the network (behind "More wallets"). */
  more: WalletEntry[];
}

const nameOf = (name: string) => name.trim().toLowerCase();

/**
 * Which wallets the connect widget offers on `chain` (core/wallets.ts has the list per network). Morsel
 * always; then what signs in through its own service on this network (Fogo Sessions); then the network's
 * featured wallets, installed or not; and, where any wallet is welcome, the others once detected.
 * No chain (outside a WalletProvider): every detected wallet.
 */
export function walletsForChain(adapters: WalletAdapter[], chain: SvmChain | null | undefined, phone = false): ChainWallets {
  const morselIndex = adapters.findIndex((a) => isMorselAdapterName(a.name));
  const found: WalletEntry[] = adapters
    .map((a, i) => ({ a, i }))
    .filter((x) => x.i !== morselIndex && x.a.readyState !== 'NotDetected' && x.a.readyState !== 'Unsupported')
    .filter((x) => !chain || walletSupportsChain(x.a, chain));
  const { featured, any } = chain ? walletPolicy(chain) : { featured: [], any: true };

  const main: WalletEntry[] = found.filter((x) => (x.a as WalletAdapter).opensOwnWindow);
  for (const known of featured) {
    const installed = found.find((x) => nameOf(x.a.name) === nameOf(known.name));
    if (installed) main.push({ ...installed, known });
    else if (!(phone && known.desktopOnly)) main.push({ a: { name: known.name, icon: known.icon, url: known.url, readyState: 'NotDetected' }, i: -1, known });
  }
  const shown = new Set(main.map((x) => x.i));
  const rest = any ? found.filter((x) => !shown.has(x.i)) : [];
  // Nothing featured (a network you described yourself): the detected wallets are the list.
  return main.length === 0 ? { morselIndex, main: rest.slice(0, 3), more: rest.slice(3) } : { morselIndex, main, more: rest };
}
