/**
 * Fogo Sessions as a wallet of the kit: the adapter over the states of Fogo's SDK (a stand-in here), and
 * the wallet the page remembers. Nothing reaches a network.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Keypair, SystemProgram, Transaction, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import { FogoSessionAdapter } from '../dist/fogo/FogoSessionAdapter.js';
import { svmChain, WalletSendTransactionError, WalletSignTransactionError, WalletChainNotSupportedError } from '../dist/core/index.js';
import { rememberedWallet, rememberWallet } from '../dist/react/auto-connect.js';

const me = Keypair.generate().publicKey;
const transfer = () => SystemProgram.transfer({ fromPubkey: me, toPubkey: Keypair.generate().publicKey, lamports: 1 });

/** useSession() of the SDK, by hand. */
function sdk(adapter) {
  const log = [];
  const idle = { type: 2, establishSession: () => { log.push('establish'); adapter.sync({ type: 3, cancel() {} }); } };
  const open = {
    type: 7, walletPublicKey: me,
    sendTransaction: async (tx) => { log.push(tx); return open.result; },
    result: { type: 0, signature: 'sig' },
    endSession: () => { log.push('end'); adapter.sync(idle); },
    solanaWallet: { signMessage: async (m) => new Uint8Array([m.length]) },
  };
  return { log, idle, open, loading: { type: 0 } };
}
const collect = (a) => { const seen = []; for (const e of ['connect', 'disconnect', 'error']) a.on(e, () => seen.push(e)); return seen; };

test('sign in, send, sign out', async () => {
  const a = new FogoSessionAdapter();
  const s = sdk(a);
  const seen = collect(a);
  a.sync(s.idle);
  const c = a.connect();
  await Promise.resolve();
  assert.equal(a.connecting, true);
  a.sync(s.open);
  await c;
  assert.equal(a.connected, true);
  assert.ok(a.publicKey.equals(me));

  const ix = transfer();
  assert.equal(await a.sendTransaction(new Transaction().add(ix), null), 'sig');
  assert.deepEqual(s.log.at(-1), [ix], 'a legacy transaction gives its instructions');
  const v0 = new VersionedTransaction(new TransactionMessage({ payerKey: me, recentBlockhash: me.toBase58(), instructions: [ix] }).compileToV0Message());
  await a.signAndSendTransaction(v0);
  assert.equal(s.log.at(-1), v0, 'a versioned one goes as it is');
  assert.deepEqual(await a.signMessage(new Uint8Array(5)), { signature: new Uint8Array([5]) });

  await a.disconnect();
  assert.equal(a.connected, false);
  assert.deepEqual(seen, ['connect', 'disconnect']);
});

test('what a session cannot do is refused with the reason', async () => {
  const a = new FogoSessionAdapter();
  const s = sdk(a);
  a.on('error', () => {});
  a.sync(s.open);
  const tx = new Transaction().add(transfer());
  await assert.rejects(a.signTransaction(tx), (e) => e instanceof WalletSignTransactionError && /use signAndSendTransaction/.test(e.message));
  await assert.rejects(a.signAndSendTransaction(tx, { chain: 'solana' }), WalletChainNotSupportedError);
  a.setChain('x1');
  await assert.rejects(a.signAndSendTransaction(tx), /do not work on X1/);
  a.setChain('fogo');
  const signed = new Transaction({ feePayer: me, recentBlockhash: me.toBase58() }).add(transfer());
  signed.signatures = [{ publicKey: me, signature: Buffer.alloc(64, 1) }];
  await assert.rejects(a.signAndSendTransaction(signed), /pass it without signatures/);
  s.open.result = { type: 1, signature: 'bad' };
  await assert.rejects(a.signAndSendTransaction(tx), (e) => e instanceof WalletSendTransactionError && /failed on Fogo \(bad\)/.test(e.message));
  assert.equal(a.supportsChain(svmChain('fogo')), true);
  assert.equal(new FogoSessionAdapter('fogo-testnet').supportsChain(svmChain('fogo')), false);
});

test('closing the sign-in is a user saying no, and it can be opened again', async () => {
  const a = new FogoSessionAdapter();
  const s = sdk(a);
  a.on('error', () => {});
  a.sync(s.idle);
  const c = a.connect();
  a.sync(s.idle);
  await assert.rejects(c, /closed by user/);
  assert.equal(a.connecting, false);
  const again = a.connect();
  a.sync(s.open);
  await again;
  assert.equal(s.log.filter((x) => x === 'establish').length, 2);
});

test('coming back: a stored session is picked up silently, and none opens nothing', async () => {
  const a = new FogoSessionAdapter();
  const s = sdk(a);
  a.sync(s.loading);
  const c = a.connect({ silent: true });
  a.sync(s.open);
  await c;
  assert.equal(a.connected, true);

  const b = new FogoSessionAdapter();
  const t = sdk(b);
  const quiet = b.connect({ silent: true });
  b.sync(t.idle);
  await assert.rejects(quiet, /No open Fogo session/);
  assert.deepEqual(t.log, []);
});

test('the wallet to reconnect is remembered by name', () => {
  assert.equal(rememberedWallet(), null, 'no storage');
  const m = new Map();
  globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  try {
    rememberWallet('Nightly');
    assert.equal(rememberedWallet(), 'Nightly');
    rememberWallet(null);
    assert.equal(rememberedWallet(), null);
  } finally {
    delete globalThis.localStorage;
  }
});
