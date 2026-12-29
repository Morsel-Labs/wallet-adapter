/**
 * Wallets that work on more networks than they list through the Wallet Standard.
 *
 * Backpack and Nightly register Solana's networks only, and answer a request for any other `chain` with
 * a refusal. Each has its own call that moves the site to another SVM network; after it, a request is
 * signed for that network. The adapter makes that call when a request needs it, so a dApp asks for a
 * signature on Fogo the same way with every wallet.
 *
 * The transaction itself is what binds a signature to a network (its blockhash exists on one network
 * only); this makes the wallet show, simulate and check it on the right one.
 */
import type { SvmChain } from './chains';

export interface NetworkSwitch {
  supports(chain: SvmChain): boolean;
  /** Move the site to `chain`. Resolves at once when it is there already; may show the wallet's prompt. */
  move(chain: SvmChain): Promise<void>;
  /** Move the site back to Solana, for a request on one of the networks the wallet lists. */
  home(): Promise<void>;
}

/** How Backpack names each network: the first 33 characters of the genesis hash it holds for it. */
const BACKPACK: Record<string, string> = {
  fogo: 'CDLtwKnaCoK157uaHQDj4fHu72AyD2519',
  sonicsvm: '9qoRTAHGWBZHYzMJGkt62wBbFRASj6H7C',
  gorbagana: 'Cj89PHtnK34CQe29usy1S5JF7tfN8CJZE',
};
const SOLANA_GENESIS = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';

function backpack(wallet: any): NetworkSwitch | null {
  const provider = wallet.features?.['backpack:']?.backpack;
  if (typeof provider?.connect !== 'function') return null;
  const to = async (chainGenesisHash: string) => void (await provider.connect({ chainGenesisHash }));
  return {
    supports: (chain) => chain.key in BACKPACK,
    move: (chain) => to(BACKPACK[chain.key]),
    home: () => to(SOLANA_GENESIS),
  };
}

/** Nightly holds Sonic SVM by its genesis hash; the others it takes by their public endpoint. */
const NIGHTLY = new Set(['fogo', 'fogo-testnet', 'sonicsvm', 'sonicsvm-testnet', 'solayer', 'cookie']);

function nightly(wallet: any): NetworkSwitch | null {
  if (typeof wallet.changeNetwork !== 'function') return null;
  let homeUrl: string | undefined;
  return {
    supports: (chain) => NIGHTLY.has(chain.key),
    async move(chain) {
      const now = wallet.chainInfo?.provider;
      // Always the network's public endpoint: the wallet keeps it, and yours may carry a key.
      if (now === chain.rpcUrl) return;
      if (typeof now === 'string') homeUrl ??= now;
      await wallet.changeNetwork(chain.key === 'sonicsvm' ? { genesisHash: chain.genesisHash, url: chain.rpcUrl } : { url: chain.rpcUrl });
    },
    home: () => wallet.changeNetwork({ genesisHash: SOLANA_GENESIS, url: homeUrl ?? 'https://api.mainnet-beta.solana.com' }),
  };
}

export function networkSwitchOf(wallet: any): NetworkSwitch | null {
  const name = String(wallet?.name ?? '').trim().toLowerCase();
  if (name === 'backpack') return backpack(wallet);
  if (name === 'nightly') return nightly(wallet);
  return null;
}

// A site stays on the network it was moved to after a reload, so that is remembered per wallet.
const MOVED_KEY = 'morsel.wallet.moved.';

export function wasMoved(name: string): boolean {
  try {
    return localStorage.getItem(MOVED_KEY + name) === '1';
  } catch {
    return false;
  }
}

export function setMoved(name: string, moved: boolean): void {
  try {
    if (moved) localStorage.setItem(MOVED_KEY + name, '1');
    else localStorage.removeItem(MOVED_KEY + name);
  } catch {
    /* no storage: the adapter still knows for as long as the page lives */
  }
}
