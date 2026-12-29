import { PublicKey, Transaction, VersionedTransaction, type Connection, type TransactionSignature } from '@solana/web3.js';
import EventEmitter from 'eventemitter3';
import { resolveSvmChain, svmChain, type SvmChain } from '../core/chains';
import { FOGO_ICON } from '../core/network-icons';
import type { WalletAdapter } from '../core/WalletAdapter';
import type { ChainSendOptions, ConnectOptions } from '../core/types';
import {
  WalletAdapterError, WalletChainNotSupportedError, WalletConnectionError, WalletNotConnectedError,
  WalletSendTransactionError, WalletSignMessageError, WalletSignTransactionError,
} from '../core/errors';

export const FOGO_SESSIONS_NAME = 'Fogo Sessions';

/** What useSession() of Fogo's SDK returns, as far as the adapter reads it. */
export interface FogoSession {
  /** Present while there is no session: starts the sign-in, which the SDK shows itself. */
  establishSession?: () => void;
  walletPublicKey?: PublicKey;
  sendTransaction?: (tx: unknown, options?: unknown) => Promise<{ type: number; signature: string; error?: unknown }>;
  endSession?: () => void;
  solanaWallet?: { signMessage?: (message: Uint8Array) => Promise<Uint8Array> };
}

const isOpen = (s: FogoSession | null): boolean => !!s?.walletPublicKey && typeof s.sendTransaction === 'function';
const isIdle = (s: FogoSession | null): boolean => typeof s?.establishSession === 'function';

/**
 * A Fogo session as a wallet of the kit. The session is Fogo's own: its SDK signs the user in with the
 * Solana wallet they have, keeps the session key and pays the fees through the app's paymaster. This
 * gives it the shape every other wallet has here, so an app sends transactions one way.
 */
export class FogoSessionAdapter extends EventEmitter implements WalletAdapter {
  readonly name = FOGO_SESSIONS_NAME;
  readonly url = 'https://docs.fogo.io/fogo-sessions.html';
  readonly icon = FOGO_ICON;
  readonly opensOwnWindow = true;
  publicKey: PublicKey | null = null;
  connected = false;
  readyState = 'Installed' as const;
  supportedTransactionVersions: ReadonlySet<'legacy' | 0> = new Set(['legacy', 0]);
  chain: SvmChain | null;

  private readonly _home: SvmChain;
  private _session: FogoSession | null = null;
  private _pending: { promise: Promise<void>; resolve(): void; reject(e: Error): void; started: boolean } | null = null;
  private _settled: Array<() => void> = [];

  constructor(network: 'fogo' | 'fogo-testnet' = 'fogo') {
    super();
    this._home = svmChain(network)!;
    this.chain = this._home;
  }

  get connecting(): boolean {
    return this._pending !== null;
  }
  get chains(): readonly string[] {
    return [this._home.id];
  }
  supportsChain(chain: SvmChain): boolean {
    return chain.id === this._home.id;
  }
  setChain(chain: SvmChain | string | null): void {
    this.chain = chain ? resolveSvmChain(chain) : null;
  }

  /** The session's current state, from useSession(). <FogoSessions> calls it on every change. */
  sync(session: FogoSession): void {
    this._session = session;
    const pending = this._pending;
    if (isOpen(session)) {
      const key = session.walletPublicKey!;
      const changed = !this.connected || !this.publicKey?.equals(key);
      this.publicKey = key;
      this.connected = true;
      this._pending = null;
      if (changed) this.emit('connect', key);
      pending?.resolve();
    } else if (isIdle(session)) {
      if (this.connected) this._closed();
      // Back at the start after the sign-in had opened: the user closed it.
      if (pending?.started) {
        this._pending = null;
        const error = new WalletConnectionError('Sign-in was closed by user');
        this.emit('error', error);
        pending.reject(error);
      }
    } else if (pending) pending.started = true;
    if (isOpen(session) || isIdle(session)) this._settled.splice(0).forEach((done) => done());
  }

  private _closed(): void {
    this.connected = false;
    this.publicKey = null;
    this.emit('disconnect');
  }

  async connect(options?: ConnectOptions): Promise<void> {
    if (this._pending) return this._pending.promise;
    // The SDK looks for a stored session first.
    if (!isOpen(this._session) && !isIdle(this._session)) await new Promise<void>((done) => this._settled.push(done));
    if (isOpen(this._session)) return;
    if (this._pending) return (this._pending as { promise: Promise<void> }).promise;
    if (options?.silent) throw new WalletConnectionError('No open Fogo session');
    let resolve!: () => void;
    let reject!: (e: Error) => void;
    const promise = new Promise<void>((a, b) => ((resolve = a), (reject = b)));
    this._pending = { promise, resolve, reject, started: false };
    this._session!.establishSession!();
    return promise;
  }

  async disconnect(): Promise<void> {
    this._session?.endSession?.();
    if (this.connected) this._closed();
  }

  /**
   * A session sends, it does not hand back signed transactions: the SDK adds the paymaster's fee payer
   * and the session's signature to your instructions. A legacy transaction gives its instructions; a
   * versioned one goes as it is.
   */
  async signAndSendTransaction(transaction: Transaction | VersionedTransaction, options?: ChainSendOptions): Promise<TransactionSignature> {
    const session = this._session;
    if (!this.connected || !isOpen(session)) throw this._fail(new WalletNotConnectedError());
    const chain = options?.chain ? resolveSvmChain(options.chain) : this.chain;
    if (chain && !this.supportsChain(chain)) throw this._fail(new WalletChainNotSupportedError(`Fogo Sessions do not work on ${chain.name}`));
    if (transaction instanceof Transaction && transaction.signatures.some((s) => s.signature)) {
      throw this._fail(new WalletSendTransactionError('Fogo Sessions build and sign the transaction: pass it without signatures'));
    }
    try {
      const result = await session!.sendTransaction!(transaction instanceof Transaction ? transaction.instructions : transaction);
      if (result.type !== 0) throw new WalletSendTransactionError(`The transaction failed on Fogo (${result.signature})`);
      return result.signature;
    } catch (error) {
      throw this._fail(error instanceof WalletAdapterError ? error : new WalletSendTransactionError(error instanceof Error ? error.message : 'Unknown error'));
    }
  }

  /** Sends through the session (the paymaster's node), not through `connection`. */
  async sendTransaction(transaction: Transaction | VersionedTransaction, _connection: Connection, options?: ChainSendOptions): Promise<TransactionSignature> {
    return this.signAndSendTransaction(transaction, options);
  }

  async signTransaction(): Promise<never> {
    throw this._fail(new WalletSignTransactionError('Fogo Sessions send transactions themselves: use signAndSendTransaction'));
  }
  async signAllTransactions(): Promise<never> {
    return this.signTransaction();
  }

  /** Signed by the wallet behind the session (its own prompt). */
  async signMessage(message: Uint8Array): Promise<{ signature: Uint8Array }> {
    if (!this.connected) throw this._fail(new WalletNotConnectedError());
    const sign = this._session?.solanaWallet?.signMessage;
    if (!sign) throw this._fail(new WalletSignMessageError('The wallet behind this session cannot sign messages'));
    try {
      return { signature: await sign.call(this._session!.solanaWallet, message) };
    } catch (error) {
      throw this._fail(new WalletSignMessageError(error instanceof Error ? error.message : 'Unknown error'));
    }
  }

  private _fail(error: WalletAdapterError): WalletAdapterError {
    this.emit('error', error);
    return error;
  }
}
