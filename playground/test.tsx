// The test page: nothing is stubbed. The wallets installed in this browser, the real QR connection to the
// Morsel phone app and the networks themselves. Every action writes its result to the log, and each
// network and wallet pair gets a row in the results table (kept in this browser).
//
//   npm run playground   then http://localhost:5178/test.html
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { getWallets } from '@wallet-standard/app';
import { PublicKey, SystemProgram, Transaction, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import nacl from 'tweetnacl';
import {
  ConnectButton, MorselPay, SVM_CHAINS, WalletModal, WalletModalProvider, WalletProvider, connectionFor, svmChain,
  useChain, useOnDisconnect, useOnWalletError, useWallet, useWalletBalance, useWalletModal, verifySignedMessage, walletPolicy,
  type SvmChain,
} from '../src';

const MAIN = SVM_CHAINS.filter((c) => !c.testnet || c.key === 'morselsvm-devnet');
const TEST = SVM_CHAINS.filter((c) => !MAIN.includes(c));
const CHAINS = [...MAIN, ...TEST].map((c) => c.key);

const kept = <T,>(key: string, or: T): T => {
  try { return JSON.parse(localStorage.getItem(`mw-test.${key}`) ?? '') as T; } catch { return or; }
};
const keep = (key: string, v: unknown) => { try { localStorage.setItem(`mw-test.${key}`, JSON.stringify(v)); } catch { /* this visit only */ } };

type State = 'ok' | 'bad' | 'info';
type Line = { at: string; state: State; text: string; link?: string };
type Theme = 'light' | 'dark' | 'system';
const CHECKS = ['Connect', 'Message', 'Sign', 'Sign two', 'Versioned', 'Wrong network', 'Send'] as const;
type Check = (typeof CHECKS)[number];
type Results = Record<string, Partial<Record<Check, State>>>;

const why = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e));
const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;

/** The check stopped before the wallet was asked: neither a pass nor a failure. */
class NotAsked extends Error {}

/** Did `owner` really sign this transaction? */
function signedBy(tx: Transaction | VersionedTransaction, owner: PublicKey): boolean {
  if (tx instanceof VersionedTransaction) {
    const i = tx.message.staticAccountKeys.findIndex((k) => k.equals(owner));
    return i >= 0 && !!tx.signatures[i] && nacl.sign.detached.verify(tx.message.serialize(), tx.signatures[i], owner.toBytes());
  }
  const sig = tx.signatures.find((s) => s.publicKey.equals(owner))?.signature;
  return !!sig && nacl.sign.detached.verify(tx.serializeMessage(), sig, owner.toBytes());
}

function Bench({ rpc, setRpc }: { rpc: Record<string, string>; setRpc: (r: Record<string, string>) => void }) {
  const { chain, setChain, connection } = useChain();
  const w = useWallet();
  const modal = useWalletModal();
  const { balance, symbol, loading, error: balanceError, refetch } = useWalletBalance();
  const [log, setLog] = useState<Line[]>([]);
  const [busy, setBusy] = useState<Check | null>(null);
  const [results, setResults] = useState<Results>(() => kept('results', {}));
  const [checkout, setCheckout] = useState('');
  const [found, setFound] = useState<{ name: string; icon: string; chains: string }[]>([]);
  const [node, setNode] = useState<{ state: State; text: string }>({ state: 'info', text: 'Checking…' });

  const say = useCallback((state: State, text: string, link?: string) => {
    setLog((l) => [{ at: new Date().toLocaleTimeString(), state, text, link }, ...l].slice(0, 200));
  }, []);
  const mark = useCallback((check: Check, state: State, wallet: string) => {
    setResults((r) => {
      const row = `${chain.name} · ${wallet}`;
      const next = { ...r, [row]: { ...r[row], [check]: state } };
      keep('results', next);
      return next;
    });
  }, [chain.name]);

  // Every wallet this browser registers, as it describes itself.
  useEffect(() => {
    const api = getWallets();
    const read = () => setFound(api.get().map((x) => ({ name: x.name, icon: x.icon, chains: x.chains.join(', ') })));
    read();
    const off = [api.on('register', read), api.on('unregister', read)];
    return () => off.forEach((f) => f());
  }, []);

  useEffect(() => {
    let live = true;
    setNode({ state: 'info', text: 'Checking…' });
    const t = Date.now();
    Promise.race([
      connection.getLatestBlockhash(),
      new Promise<never>((_, no) => setTimeout(() => no(new Error('no answer in 10 seconds')), 10_000)),
    ]).then(
      () => live && setNode({ state: 'ok', text: `Answers in ${Date.now() - t} ms` }),
      (e) => live && setNode({ state: 'bad', text: `Does not answer: ${why(e).slice(0, 120)}` }),
    );
    return () => { live = false; };
  }, [connection]);

  const wallet = w.connected ? w.activeAdapter?.name ?? 'Wallet' : null;
  const address = w.publicKey?.toBase58() ?? null;
  useEffect(() => {
    if (!wallet || !address) return;
    say('ok', `Connected: ${wallet} on ${chain.name}, ${address}`);
    mark('Connect', 'ok', wallet);
  }, [wallet, address, chain.key]); // eslint-disable-line react-hooks/exhaustive-deps
  useOnDisconnect(() => say('info', 'Disconnected'));
  useOnWalletError((e) => say('bad', why(e)));

  /** Runs one check. `refusal`: the wallet must refuse, so an error is the good answer. */
  const run = (check: Check, fn: () => Promise<[string, string?]>, refusal = false) => async () => {
    if (!wallet) return;
    setBusy(check);
    say('info', `${check}: asked ${wallet} on ${chain.name}`);
    try {
      const [text, link] = await fn();
      say(refusal ? 'bad' : 'ok', `${check}: ${text}`, link);
      mark(check, refusal ? 'bad' : 'ok', wallet);
    } catch (e) {
      if (e instanceof NotAsked) { say('info', `${check}: ${e.message}`); return; }
      say(refusal ? 'ok' : 'bad', `${check}: ${refusal ? 'not signed. This counts only if the wallet refused by itself, not if you pressed Reject. ' : ''}${why(e)}`);
      mark(check, refusal ? 'ok' : 'bad', wallet);
    } finally {
      setBusy(null);
    }
  };

  /** One lamport from you to you. */
  const toSelf = async (lamports = 1, on = connection) => {
    const me = w.publicKey!;
    const { blockhash } = await on.getLatestBlockhash();
    return new Transaction({ feePayer: me, recentBlockhash: blockhash })
      .add(SystemProgram.transfer({ fromPubkey: me, toPubkey: me, lamports }));
  };
  const mustBeSigned = (tx: Transaction | VersionedTransaction) => {
    if (!signedBy(tx, w.publicKey!)) throw new Error('the signature is not valid for this account');
  };

  const message = run('Message', async () => {
    const bytes = new TextEncoder().encode(`Morsel Connect test on ${chain.name}\n${new Date().toISOString()}`);
    const { signature, signedMessage } = await w.signMessage(bytes);
    if (!verifySignedMessage(bytes, signature, w.publicKey!.toBytes(), signedMessage)) throw new Error('the signature is not valid');
    return ['signed, and the signature is valid'];
  });
  const sign = run('Sign', async () => {
    mustBeSigned(await w.signTransaction(await toSelf()));
    return ['signed, valid, not sent'];
  });
  const signTwo = run('Sign two', async () => {
    const out = await w.signAllTransactions([await toSelf(1), await toSelf(2)]);
    out.forEach(mustBeSigned);
    return [`${out.length} signed, valid, not sent`];
  });
  const versioned = run('Versioned', async () => {
    const me = w.publicKey!;
    const { blockhash } = await connection.getLatestBlockhash();
    const msg = new TransactionMessage({
      payerKey: me, recentBlockhash: blockhash,
      instructions: [SystemProgram.transfer({ fromPubkey: me, toPubkey: me, lamports: 1 })],
    }).compileToV0Message();
    mustBeSigned(await w.signTransaction(new VersionedTransaction(msg)));
    return ['version 0 transaction signed, valid, not sent'];
  });
  const other = chain.key === 'fogo' ? 'x1' : 'fogo';
  const wrong = run('Wrong network', async () => {
    let tx: Transaction;
    try {
      tx = await toSelf(1, connectionFor(other));
    } catch (e) {
      throw new NotAsked(`could not read ${other} to prepare the test: ${why(e)}`);
    }
    await w.signTransaction(tx);
    return [`the wallet signed a transaction made for ${svmChain(other)!.name}. Only Morsel promises to refuse this.`];
  }, true);
  const send = run('Send', async () => {
    const coin = chain.native.symbol;
    if (!window.confirm(`This sends a real transaction on ${chain.name}: 0.000000001 ${coin} from you to yourself. You pay only the network fee. Continue?`)) {
      throw new NotAsked('you cancelled');
    }
    const sig = await w.signAndSendTransaction(await toSelf());
    for (let i = 0; i < 40; i += 1) {
      const s = (await connection.getSignatureStatuses([sig])).value[0];
      if (s?.err) throw new Error(`the network refused it: ${JSON.stringify(s.err)}`);
      if (s?.confirmationStatus === 'confirmed' || s?.confirmationStatus === 'finalized') {
        refetch();
        return [`sent and confirmed, ${short(sig)}`, chain.explorerTx(sig)];
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    throw new Error(`sent (${sig}), but no confirmation after 40 seconds`);
  });

  const ACTIONS: [Check, string, () => void, string][] = [
    ['Message', 'Sign a message', message, 'Free'],
    ['Sign', 'Sign a transaction', sign, 'Free, not sent'],
    ['Sign two', 'Sign two at once', signTwo, 'Free, not sent'],
    ['Versioned', 'Sign a version 0 transaction', versioned, 'Free, not sent'],
    ['Wrong network', 'Ask for the wrong network', wrong, 'Morsel must refuse'],
    ['Send', 'Send a real transaction', send, 'Costs the network fee'],
  ];
  const report = () => [
    `Morsel Connect Kit 0.5.0 test, ${new Date().toISOString()}`, navigator.userAgent, '',
    ...Object.entries(results).map(([k, r]) => `${k}: ${CHECKS.map((c) => `${c} ${r[c] === 'ok' ? 'OK' : r[c] === 'bad' ? 'FAILED' : '-'}`).join(', ')}`),
    '', ...[...log].reverse().map((l) => `${l.at} [${l.state}] ${l.text}${l.link ? ` ${l.link}` : ''}`),
  ].join('\n');
  const copy = () => navigator.clipboard.writeText(report()).then(() => say('info', 'Report copied'), (e) => say('bad', why(e)));

  const netButton = (c: SvmChain) => (
    <button key={c.key} className="net" aria-pressed={chain.key === c.key} onClick={() => setChain(c.key)}>
      <img src={c.icon} alt="" width={22} height={22} />{c.name}
    </button>
  );
  const offered = walletPolicy(chain);

  return (
    <main>
      <section className="card">
        <h2><i>1</i>Pick a network</h2>
        <div className="nets">{MAIN.map(netButton)}</div>
        <details><summary>Test networks</summary><div className="nets">{TEST.map(netButton)}</div></details>
        <dl>
          <dt>Chain id</dt><dd><code>{chain.id}</code></dd>
          <dt>Node</dt><dd><code>{rpc[chain.key] || chain.rpcUrl}</code> <b className={node.state}>{node.text}</b></dd>
          <dt>Your own RPC</dt>
          <dd>
            <input key={chain.key} defaultValue={rpc[chain.key] ?? ''} placeholder="https://… (optional)" aria-label={`Your RPC for ${chain.name}`}
              onChange={(e) => { const v = e.target.value.trim(); if (!v || /^https?:\/\/[^\s/]+/.test(v)) { const n = { ...rpc }; if (v) n[chain.key] = v; else delete n[chain.key]; setRpc(n); } }} />
          </dd>
        </dl>
      </section>

      <section className="card">
        <h2><i>2</i>Connect</h2>
        <div className="row">
          <ConnectButton connection={connection} />
          <button onClick={() => modal.open()}>Open the wallet list</button>
          <button onClick={() => modal.open({ view: 'get-morsel' })}>Get Morsel card</button>
          <button disabled={!wallet} onClick={() => void w.disconnect()}>Disconnect</button>
          <button onClick={() => location.reload()}>Reload (it must reconnect)</button>
        </div>
        <dl>
          <dt>Wallet</dt><dd>{wallet ?? (w.connecting ? 'Connecting…' : 'Not connected')}</dd>
          <dt>Address</dt><dd>{address ? <a href={chain.explorerAddress(address)} target="_blank" rel="noopener noreferrer">{address}</a> : 'None'}</dd>
          <dt>Balance</dt><dd>{!address ? 'None' : loading ? 'Loading…' : balanceError ? why(balanceError) : `${balance ?? '?'} ${symbol}`}</dd>
        </dl>
        <h3>On {chain.name} the list must show</h3>
        <div className="wallets">
          <span>Morsel</span>
          {chain.key === 'fogo' ? <span className="soft">Fogo Sessions, only in an app registered with Fogo</span> : null}
          {offered.featured.map((k) => <span key={k.id}><img src={k.icon} alt="" width={18} height={18} />{k.name}</span>)}
          {offered.any ? <span className="soft">every other installed Solana wallet, under More wallets</span> : null}
        </div>
      </section>

      <section className="card">
        <h2><i>3</i>Sign and send</h2>
        <div className="acts">
          {ACTIONS.map(([id, label, fn, note]) => (
            <button key={id} disabled={!wallet || !!busy} onClick={fn} className={id === 'Send' ? 'real' : ''}>
              <b>{busy === id ? 'Waiting for the wallet…' : label}</b><small>{note}</small>
            </button>
          ))}
        </div>
        {!wallet ? <p className="hint">Connect a wallet first.</p> : null}
        <details>
          <summary>Morsel Pay</summary>
          <p className="hint">Paste a checkout id from your Morsel Pay dashboard. This pays for real.</p>
          <div className="row">
            <input value={checkout} onChange={(e) => setCheckout(e.target.value.trim())} placeholder="cs_…" aria-label="Checkout id" />
            <MorselPay checkout={checkout} disabled={!checkout} onPaid={() => say('ok', 'Morsel Pay: paid')} onError={(e) => say('bad', `Morsel Pay: ${why(e)}`)} />
          </div>
        </details>
      </section>

      <section className="card">
        <h2><i>4</i>Log</h2>
        <div className="row"><button onClick={copy}>Copy the report</button><button onClick={() => setLog([])}>Clear the log</button></div>
        <ol className="log" aria-live="polite">
          {log.length === 0 ? <li className="info">Nothing yet.</li> : log.map((l, i) => (
            <li key={log.length - i} className={l.state}><time>{l.at}</time><span>{l.text} {l.link ? <a href={l.link} target="_blank" rel="noopener noreferrer">Open in the explorer</a> : null}</span></li>
          ))}
        </ol>
      </section>

      <section className="card wide">
        <h2>Results so far</h2>
        {Object.keys(results).length === 0 ? <p className="hint">Each network and wallet you try gets a row here.</p> : (
          <div className="scroll">
            <table>
              <thead><tr><th>Network and wallet</th>{CHECKS.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {Object.entries(results).map(([k, r]) => (
                  <tr key={k}><th>{k}</th>{CHECKS.map((c) => <td key={c} className={r[c] ?? ''}>{r[c] === 'ok' ? 'OK' : r[c] === 'bad' ? 'Failed' : ''}</td>)}</tr>
                ))}
              </tbody>
            </table>
            <button onClick={() => { setResults({}); keep('results', {}); }}>Clear the results</button>
          </div>
        )}
      </section>

      <section className="card wide">
        <h2>Wallets in this browser</h2>
        {found.length === 0 ? <p className="hint">No wallet extension registered here. You can still connect Morsel with the QR code.</p> : (
          <ul className="found">{found.map((f) => <li key={f.name}><img src={f.icon} alt="" width={24} height={24} /><div><b>{f.name}</b><small>{f.chains || 'names no network'}</small></div></li>)}</ul>
        )}
      </section>
    </main>
  );
}

function App() {
  const [theme, setTheme] = useState<Theme>(() => kept('theme', 'system'));
  const [placement, setPlacement] = useState<'center' | 'anchor'>('center');
  const [rpc, setRpc] = useState<Record<string, string>>(() => kept('rpc', {}));
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const m = matchMedia('(prefers-color-scheme: dark)');
    const f = () => setDark(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme === 'system' ? (dark ? 'dark' : 'light') : theme;
    keep('theme', theme);
  }, [theme, dark]);
  const first = useMemo(() => {
    const c = new URLSearchParams(location.search).get('chain') || kept('chain', 'solana');
    return svmChain(c)?.key ?? 'solana';
  }, []);
  return (
    <WalletProvider chain={first} chains={CHAINS} rpcUrl={(c) => rpc[c.key]} autoConnect onChainChange={(c) => keep('chain', c.key)}>
      <WalletModalProvider>
        <header>
          <div><h1>Morsel Connect Kit test</h1><p>Version 0.5.0. Real wallets, real networks.</p></div>
          <div className="row">
            {(['light', 'dark', 'system'] as Theme[]).map((x) => <button key={x} aria-pressed={theme === x} onClick={() => setTheme(x)}>{x[0].toUpperCase() + x.slice(1)}</button>)}
            <button aria-pressed={placement === 'anchor'} onClick={() => setPlacement(placement === 'anchor' ? 'center' : 'anchor')}>Open under the button</button>
            <a href="./">Simulated wallets</a>
          </div>
        </header>
        <Bench rpc={rpc} setRpc={(r) => { setRpc(r); keep('rpc', r); }} />
        <WalletModal theme={theme} placement={placement} />
      </WalletModalProvider>
    </WalletProvider>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
