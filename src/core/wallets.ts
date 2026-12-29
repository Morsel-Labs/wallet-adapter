/**
 * Which wallets the connect widget offers on each network, and the wallets it can name before they are
 * installed (with their real logos). Morsel is on every network and is not in these lists.
 *
 *   Solana             any wallet; Phantom, Backpack and Solflare always shown, the rest once detected
 *   Fogo               Fogo Sessions (when the app has set it up), Backpack, Nightly
 *   X1                 X1 Wallet
 *   Sonic SVM          Backpack, Nightly
 *   Solayer            Nightly
 *   Gorbagana          Backpack
 *   Cookie Chain       Nightly
 *   MorselSVM          none besides Morsel
 *
 * A test network offers what its mainnet does, where the wallet has that test network.
 */
import type { SvmChain } from './chains';
import { BACKPACK_ICON, NIGHTLY_ICON, PHANTOM_ICON, SOLFLARE_ICON, X1_WALLET_ICON } from './wallet-icons';

export interface KnownWallet {
  id: 'phantom' | 'backpack' | 'solflare' | 'nightly' | 'x1-wallet';
  /** The name the wallet registers under (Wallet Standard). */
  name: string;
  icon: string;
  /** Where to get it. */
  url: string;
  /** A link that opens a page inside the wallet's own browser on a phone, where the wallet documents one. */
  browseLink?(url: string, ref: string): string;
  /** Only a browser extension: not suggested on a phone. */
  desktopOnly?: boolean;
}

const browse = (base: string) => (url: string, ref: string) => `${base}${encodeURIComponent(url)}?ref=${encodeURIComponent(ref)}`;

export const KNOWN_WALLETS: Readonly<Record<KnownWallet['id'], KnownWallet>> = Object.freeze({
  phantom: { id: 'phantom', name: 'Phantom', icon: PHANTOM_ICON, url: 'https://phantom.app/download', browseLink: browse('https://phantom.app/ul/browse/') },
  backpack: { id: 'backpack', name: 'Backpack', icon: BACKPACK_ICON, url: 'https://backpack.app/download', browseLink: browse('https://backpack.app/ul/v1/browse/') },
  solflare: { id: 'solflare', name: 'Solflare', icon: SOLFLARE_ICON, url: 'https://solflare.com/download', browseLink: browse('https://solflare.com/ul/v1/browse/') },
  nightly: { id: 'nightly', name: 'Nightly', icon: NIGHTLY_ICON, url: 'https://nightly.app/download' },
  'x1-wallet': {
    id: 'x1-wallet', name: 'X1 Wallet', icon: X1_WALLET_ICON, desktopOnly: true,
    url: 'https://chromewebstore.google.com/detail/kcfmcpdmlchhbikbogddmgopmjbflnae',
  },
} as const);

export interface WalletPolicy {
  /** Always shown under Morsel, in this order, installed or not. */
  featured: readonly KnownWallet[];
  /** Every other installed wallet that has the network is offered too (behind "More wallets"). */
  any: boolean;
}

const only = (...ids: KnownWallet['id'][]): WalletPolicy => ({ featured: ids.map((id) => KNOWN_WALLETS[id]), any: false });
const solana: WalletPolicy = { ...only('phantom', 'backpack', 'solflare'), any: true };

const POLICY: Record<string, WalletPolicy> = {
  solana,
  'solana-devnet': solana,
  'solana-testnet': solana,
  fogo: only('backpack', 'nightly'),
  'fogo-testnet': only('nightly'),
  x1: only('x1-wallet'),
  'x1-testnet': only('x1-wallet'),
  sonicsvm: only('backpack', 'nightly'),
  'sonicsvm-testnet': only('nightly'),
  solayer: only('nightly'),
  gorbagana: only('backpack'),
  cookie: only('nightly'),
  'morselsvm-devnet': only(),
};

/** The wallets offered on `chain`. A network you described yourself: every installed wallet that has it. */
export function walletPolicy(chain: SvmChain): WalletPolicy {
  return POLICY[chain.key] ?? { featured: [], any: true };
}
