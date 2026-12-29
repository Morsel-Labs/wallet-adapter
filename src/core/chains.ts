/**
 * The SVM networks a dApp can run on, and how Morsel names each one to the wallet.
 *
 * Mirrors the Morsel wallet's own network registry (src/config/networks/registry.js and the in-page
 * table packages/wallet-standard/src/svm-chains.js); a test keeps the ids below in step with it. A
 * network is identified by its genesis hash:
 *   · `id` is the CAIP-2 chain id, 'solana:' + the first 32 characters of the genesis hash. It is what
 *     the wallet receives on every sign / sign-and-send (wallet-standard `chain`, the injected
 *     provider's `network`), so it signs for that network and refuses a transaction for another.
 *   · a network with no fixed genesis hash is named by its own id: 'solayer:mainnet' (its node answers a
 *     placeholder) and 'morselsvm:devnet' (a devnet starts over from a new genesis now and then).
 *   · `aliases` are every other id that names the same network: the plain wallet-standard ids
 *     ('solana:mainnet'), Backpack's 33-character form, the full hash and plain names ('fogo:mainnet').
 *
 * An id that matches nothing is UNKNOWN: svmChain() answers null and everything that signs or connects
 * refuses it. It is never taken to mean Solana.
 */
import { Connection, type Commitment } from '@solana/web3.js';
import { COOKIE_ICON, FOGO_ICON, GORBAGANA_ICON, MORSELSVM_ICON, SOLANA_ICON, SOLAYER_ICON, SONICSVM_ICON, X1_ICON } from './network-icons';

export interface SvmChain {
  /**
   * 'solana' | 'fogo' | 'x1' | 'sonicsvm' | 'solayer' | 'gorbagana' | 'cookie' | 'morselsvm-devnet' |
   * a test network's key ('solana-devnet').
   */
  key: string;
  /** What people read: 'Fogo'. */
  name: string;
  /** The chain id the wallet receives: CAIP-2, or 'solayer:mainnet' / 'morselsvm:devnet'. */
  id: string;
  /** Every other id that names this network (short ids, Backpack's 33 characters, the full genesis hash…). */
  aliases: string[];
  /** Null for a network without a fixed one (Solayer, MorselSVM devnet). */
  genesisHash: string | null;
  /** The gas token. */
  native: { symbol: string; decimals: number };
  /** A public endpoint for reads. Rate limited: pass your own (WalletProvider `rpcUrl`) in production. */
  rpcUrl: string;
  explorerUrl: string;
  explorerTx(signature: string): string;
  explorerAddress(address: string): string;
  testnet: boolean;
  /**
   * The network mark, as in the Morsel wallet: the network's logo on a rounded tile in its colours. One
   * self-contained SVG data URI (nothing to fetch), ready for an <img src>. A test network shows its
   * network's mark.
   */
  icon: string;
}

interface Def {
  key: string;
  name: string;
  genesis: string | null;
  /** The id when there is no genesis hash. */
  chainId?: string;
  aliases: string[];
  symbol: string;
  rpcUrl: string;
  explorer: string;
  /** Path templates under `explorer`, and the query string a test cluster needs. */
  tx: string;
  address: string;
  query?: string;
  testnet?: boolean;
  icon: string;
}

const enc = encodeURIComponent;

function define(d: Def): SvmChain {
  const genesisForms = d.genesis ? [`solana:${d.genesis.slice(0, 33)}`, `solana:${d.genesis}`] : [];
  const id = d.genesis ? `solana:${d.genesis.slice(0, 32)}` : d.chainId!;
  const q = d.query ?? '';
  return Object.freeze({
    key: d.key,
    name: d.name,
    id,
    aliases: Object.freeze([...d.aliases, ...genesisForms]) as unknown as string[],
    genesisHash: d.genesis,
    native: Object.freeze({ symbol: d.symbol, decimals: 9 }),
    rpcUrl: d.rpcUrl,
    explorerUrl: d.explorer,
    explorerTx: (signature: string) => `${d.explorer}${d.tx}${enc(signature)}${q}`,
    explorerAddress: (address: string) => `${d.explorer}${d.address}${enc(address)}${q}`,
    testnet: !!d.testnet,
    icon: d.icon,
  });
}

/**
 * Every network, mainnets first (Solana, Fogo, X1, Sonic SVM, Solayer, Gorbagana, Cookie Chain), then
 * MorselSVM's devnet and the test networks the wallet knows.
 */
export const SVM_CHAINS: readonly SvmChain[] = Object.freeze([
  define({
    key: 'solana', name: 'Solana', genesis: '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',
    aliases: ['solana:mainnet', 'solana:mainnet-beta', 'solana-mainnet', 'mainnet', 'mainnet-beta'],
    // api.mainnet-beta.solana.com refuses every request that comes from a web page (403).
    symbol: 'SOL', rpcUrl: 'https://solana-rpc.publicnode.com',
    explorer: 'https://solscan.io', tx: '/tx/', address: '/account/', icon: SOLANA_ICON,
  }),
  define({
    key: 'fogo', name: 'Fogo', genesis: 'CDLtwKnaCoK157uaHQDj4fHu72AyD2519Cphmpiq6hvT',
    aliases: ['fogo:mainnet', 'fogo-mainnet'],
    symbol: 'FOGO', rpcUrl: 'https://mainnet.fogo.io',
    explorer: 'https://fogoscan.com', tx: '/tx/', address: '/account/', icon: FOGO_ICON,
  }),
  define({
    key: 'x1', name: 'X1', genesis: '4SvBP3omtvcCVWdxq1zBY5cDp4wndjsThb6nEMn6iMdN',
    aliases: ['x1:mainnet', 'x1-mainnet'],
    symbol: 'XNT', rpcUrl: 'https://rpc.mainnet.x1.xyz',
    explorer: 'https://explorer.mainnet.x1.xyz', tx: '/tx/', address: '/address/', icon: X1_ICON,
  }),
  define({
    key: 'sonicsvm', name: 'Sonic SVM', genesis: '9qoRTAHGWBZHYzMJGkt62wBbFRASj6H7CvoNsNyRw2h4',
    aliases: ['sonicsvm:mainnet', 'sonicsvm-mainnet', 'sonic-svm'],
    symbol: 'SOL', rpcUrl: 'https://api.mainnet-alpha.sonic.game',
    explorer: 'https://explorer.sonicsvm.org', tx: '/tx/', address: '/address/', icon: SONICSVM_ICON,
  }),
  define({
    // No real genesis hash (the node answers a placeholder), so no CAIP-2 id.
    key: 'solayer', name: 'Solayer', genesis: null, chainId: 'solayer:mainnet',
    aliases: ['solayer-mainnet'],
    symbol: 'SOL', rpcUrl: 'https://mainnet-rpc.solayer.org',
    explorer: 'https://explorer.solayer.org', tx: '/tx/', address: '/address/', icon: SOLAYER_ICON,
  }),
  define({
    key: 'gorbagana', name: 'Gorbagana', genesis: '9Xev9AWhZjfkBzkt2uap5JYeWxn48L2N21JA76bWebWd',
    aliases: ['gorbagana:mainnet', 'gbgn:mainnet', 'gbgn-mainnet', 'gbgn'],
    symbol: 'GOR', rpcUrl: 'https://rpc.gorbagana.wtf',
    explorer: 'https://explorer.gorbagana.wtf', tx: '/tx/', address: '/address/', icon: GORBAGANA_ICON,
  }),
  define({
    key: 'cookie', name: 'Cookie Chain', genesis: '9wDaBRDgArEUpvhHxGguNkwozsZh4UpGZB9o2EoEcBB2',
    aliases: ['cookie:mainnet', 'cookie-mainnet', 'cookiechain', 'cookie-chain'],
    symbol: 'COOK', rpcUrl: 'https://rpc.cookiescan.io',
    explorer: 'https://cookiescan.io', tx: '/tx/', address: '/address/', icon: COOKIE_ICON,
  }),
  define({
    // A devnet starts over from a new genesis now and then, so it is named by its own id. The key says
    // devnet on purpose: 'morselsvm' alone is kept for the mainnet and names nothing until then.
    key: 'morselsvm-devnet', name: 'MorselSVM Devnet', genesis: null, chainId: 'morselsvm:devnet',
    aliases: [], testnet: true,
    symbol: 'SOL', rpcUrl: 'https://devnet-rpc.morselsvm.com',
    explorer: 'https://explorer.morselsvm.com/morsel', tx: '/tx/', address: '/address/', icon: MORSELSVM_ICON,
  }),
  define({
    key: 'solana-devnet', name: 'Solana Devnet', genesis: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
    aliases: ['solana:devnet', 'devnet'], testnet: true,
    symbol: 'SOL', rpcUrl: 'https://api.devnet.solana.com',
    explorer: 'https://solscan.io', tx: '/tx/', address: '/account/', query: '?cluster=devnet', icon: SOLANA_ICON,
  }),
  define({
    key: 'solana-testnet', name: 'Solana Testnet', genesis: '4uhcVJyU9pJkvQyS88uRDiswHXSCkY3zQawwpjk2NsNY',
    aliases: ['solana:testnet', 'testnet'], testnet: true,
    symbol: 'SOL', rpcUrl: 'https://api.testnet.solana.com',
    explorer: 'https://solscan.io', tx: '/tx/', address: '/account/', query: '?cluster=testnet', icon: SOLANA_ICON,
  }),
  define({
    key: 'fogo-testnet', name: 'Fogo Testnet', genesis: '9GGSFo95raqzZxWqKM5tGYvJp5iv4Dm565S4r8h5PEu9',
    aliases: ['fogo:testnet'], testnet: true,
    symbol: 'FOGO', rpcUrl: 'https://testnet.fogo.io',
    explorer: 'https://fogoscan.com', tx: '/tx/', address: '/account/', query: '?cluster=testnet', icon: FOGO_ICON,
  }),
  define({
    key: 'sonicsvm-testnet', name: 'Sonic SVM Testnet', genesis: 'BRSVhduW2sGkyhrxK6MYqyymirEggFv1hQh8jPqdYBLH',
    aliases: ['sonicsvm:testnet'], testnet: true,
    symbol: 'SOL', rpcUrl: 'https://api.testnet.sonic.game',
    explorer: 'https://explorer.sonicsvm.org', tx: '/tx/', address: '/address/', query: '?cluster=testnet.v1', icon: SONICSVM_ICON,
  }),
  define({
    key: 'x1-testnet', name: 'X1 Testnet', genesis: 'C7ucgdDEhxLTpXHhWSZxavSVmaNTUJWwT5iTdeaviDho',
    aliases: ['x1:testnet'], testnet: true,
    symbol: 'XNT', rpcUrl: 'https://rpc.testnet.x1.xyz',
    explorer: 'https://explorer.mainnet.x1.xyz', tx: '/tx/', address: '/address/', icon: X1_ICON,
  }),
]);

const INDEX = new Map<string, SvmChain>();
for (const c of SVM_CHAINS) {
  for (const name of [c.key, c.id, ...c.aliases]) if (!INDEX.has(name)) INDEX.set(name, c);
}

/**
 * The network a key ('fogo'), chain id ('solana:CDLtwKnaCoK157uaHQDj4fHu72AyD251', 'solayer:mainnet')
 * or alias ('fogo:mainnet', 'solana:mainnet') names; null when it names none. Exact match (names are
 * also matched lower-cased; chain ids are case-sensitive base58, so 'solana:…' must be exact).
 */
export function svmChain(keyOrId: string): SvmChain | null {
  if (typeof keyOrId !== 'string') return null;
  const raw = keyOrId.trim();
  if (!raw) return null;
  return INDEX.get(raw) ?? (raw.startsWith('solana:') ? null : INDEX.get(raw.toLowerCase()) ?? null);
}

/**
 * A network given by key / id, or a network object you described yourself. Throws for a name that
 * matches nothing: an unknown network is refused, never taken for Solana.
 */
export function resolveSvmChain(chain: SvmChain | string): SvmChain {
  if (chain && typeof chain === 'object' && typeof chain.id === 'string' && chain.id) return chain;
  const found = typeof chain === 'string' ? svmChain(chain) : null;
  if (!found && /^morselsvm(:mainnet|-mainnet)?$/i.test(String(chain).trim())) {
    throw new Error("Unknown SVM network: MorselSVM has no mainnet yet. Use 'morselsvm-devnet'.");
  }
  if (!found) throw new Error(`Unknown SVM network: ${String(chain)}. Use one of ${SVM_CHAINS.map((c) => c.key).join(', ')}.`);
  return found;
}

/** Every id that names `chain`: its id first, then its aliases. */
export const chainIdsOf = (chain: SvmChain): string[] => [chain.id, ...chain.aliases];

/**
 * A web3.js Connection to `chain` for reads: its public endpoint, or `rpcUrl` (yours). Throws for an
 * unknown network.
 */
export function connectionFor(chain: SvmChain | string, rpcUrl?: string, commitment: Commitment = 'confirmed'): Connection {
  const c = resolveSvmChain(chain);
  return new Connection(rpcUrl || c.rpcUrl, commitment);
}

