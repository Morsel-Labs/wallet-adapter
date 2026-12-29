# Morsel Connect Kit

A "Connect wallet" button for your dApp on any SVM network. You name the network. The kit brings the button, the
wallet list, the signing and the connection.

```bash
npm install @morsel-wallet/adapter @solana/web3.js
```

```tsx
import { WalletProvider, WalletModalProvider, WalletModal, ConnectButton } from '@morsel-wallet/adapter';

export default function App() {
  return (
    <WalletProvider chain="fogo" autoConnect>
      <WalletModalProvider>
        <ConnectButton />
        {/* your app */}
        <WalletModal />
      </WalletModalProvider>
    </WalletProvider>
  );
}
```

That is a working connect button on Fogo. For another network change one word.

## Networks

| `chain` | Network | Gas | Wallets your users see |
|---|---|---|---|
| `solana` | Solana | SOL | Morsel, Phantom, Backpack, Solflare, and every other Solana wallet they have installed |
| `fogo` | Fogo | FOGO | Morsel, [Fogo Sessions](#fogo-sessions), Backpack, Nightly |
| `x1` | X1 | XNT | Morsel, X1 Wallet |
| `sonicsvm` | Sonic SVM | SOL | Morsel, Backpack, Nightly |
| `solayer` | Solayer | SOL | Morsel, Nightly |
| `gorbagana` | Gorbagana | GOR | Morsel, Backpack |
| `cookie` | Cookie Chain | COOK | Morsel, Nightly |
| `morselsvm-devnet` | MorselSVM | SOL (test) | Morsel |

MorselSVM is on devnet, on its way to mainnet.

Test networks: `solana-devnet`, `solana-testnet`, `fogo-testnet`, `sonicsvm-testnet`, `x1-testnet`.

You do not set up any wallet. The kit finds the ones on the page, shows them with their own logos, and
offers a download for the ones that are missing. On Solana, Phantom, Backpack and Solflare are always on the
first screen. Any other wallet appears under "More wallets" once it is installed.

## Send a transaction

```tsx
import { useChain, useWallet } from '@morsel-wallet/adapter';
import { PublicKey, SystemProgram, Transaction } from '@solana/web3.js';

function Tip() {
  const { chain, connection } = useChain();
  const { publicKey, connected, signAndSendTransaction } = useWallet();

  async function send() {
    const { blockhash } = await connection.getLatestBlockhash();
    const tx = new Transaction({ feePayer: publicKey!, recentBlockhash: blockhash }).add(
      SystemProgram.transfer({ fromPubkey: publicKey!, toPubkey: new PublicKey('…'), lamports: 1_000_000 })
    );
    const signature = await signAndSendTransaction(tx);
    console.log(chain.explorerTx(signature));
  }

  return <button disabled={!connected} onClick={send}>Tip 0.001 {chain.native.symbol}</button>;
}
```

This code is the same on every network and with every wallet.

Backpack and Nightly have to be moved to a network before they sign for it. The kit does that for you, and the
wallet may ask the user once.

## Sign a message

```tsx
const { signMessage } = useWallet();
const { signature } = await signMessage(new TextEncoder().encode('Sign in to example.com'));
```

## Use your own RPC

Public endpoints are rate limited. Pass yours before you go live:

```tsx
<WalletProvider chain="fogo" rpcUrl="https://your-fogo-node.example">
```

`useChain().connection` then reads from it. The kit never hands your URL to a wallet.

## Several networks in one app

```tsx
<WalletProvider
  chain="fogo"
  chains={['fogo', 'solana', 'x1']}
  rpcUrl={{ fogo: 'https://your-fogo-node.example', solana: 'https://your-solana-node.example' }}
>
```

The widget shows a network picker, and the wallet list follows it. From code:

```tsx
const { chain, chains, setChain, connection } = useChain();
setChain('solana');
await signAndSendTransaction(tx, { chain: 'x1' }); // one request on another network
```

## Fogo Sessions

With [Fogo Sessions](https://docs.fogo.io/fogo-sessions.html) people sign in once and then use your app without
paying gas or approving each transaction. It is Fogo's own service, so it needs two things from you first:
your domain and paymaster registered with Fogo, and a program that accepts session keys. Fogo's
[integration guide](https://docs.fogo.io/user-guides/integrating-fogo-sessions.html) covers both.

Then install Fogo's SDK (it needs React 19) and wrap your provider:

```bash
npm install @fogo/sessions-sdk-react
```

```tsx
import { FogoSessions } from '@morsel-wallet/adapter/fogo';
import { Network } from '@fogo/sessions-sdk-react';

<FogoSessions network={Network.Mainnet} domain="https://your-app.example" tokens={[/* mints */]}>
  <WalletProvider chain="fogo" autoConnect>
    …
  </WalletProvider>
</FogoSessions>
```

"Fogo Sessions" is then the first choice under Morsel. `<FogoSessions>` takes every prop of Fogo's
`<FogoSessionProvider>`, and `signAndSendTransaction` goes through the session. Without this step the row is
not shown.

A session sends transactions, it does not return signed ones, so `signTransaction` is refused with a message
that says so. For the rest of Fogo's API use `useSession()`, exported from the same place.

## WalletProvider

| Prop | Default | |
|---|---|---|
| `chain` | `'solana'` | Your app's network. |
| `chains` | | The networks your app offers. Adds the picker. |
| `rpcUrl` | public endpoint | A URL for `chain`, `{ [key]: url }`, or `(chain) => url`. |
| `autoConnect` | `false` | Reconnects the wallet they last used, silently, until they disconnect. |
| `onChainChange` | | Called with the new network. |
| `onError` | | Called with every wallet error. |
| `adapter`, `adapters` | Morsel | Your own adapters instead of the default one. Installed wallets are still found. |

## Hooks

| Hook | Gives you |
|---|---|
| `useWallet()` | `publicKey`, `connected`, `connect`, `disconnect`, `signTransaction`, `signAllTransactions`, `signAndSendTransaction`, `sendTransaction`, `signMessage` |
| `useChain()` | `chain`, `chains`, `setChain`, `connection` |
| `useWalletBalance()` | `balance`, `symbol`, `loading`, `error`, `refetch` on the app's network |
| `useWalletAddress()` | The address as text, or `null` |
| `useWalletModal()` | `open`, `close`, `visible` |
| `useOnConnect(fn)`, `useOnDisconnect(fn)` | Events |

## Make it yours

```tsx
<WalletModal theme="dark" accentColor="#ff6b00" title="Join the game" />
<ConnectButton size="sm" />
```

Every prop, the CSS variables and the unstyled variant: [docs/widget.md](docs/widget.md).

## Without React

```ts
import { MorselWalletAdapter, connectionFor, svmChain } from '@morsel-wallet/adapter/core';

const morsel = new MorselWalletAdapter({ chain: 'x1' });
await morsel.connect();
const signature = await morsel.signAndSendTransaction(tx);
console.log(svmChain('x1')!.explorerTx(signature));
```

For a wallet registered through the Wallet Standard: `new StandardWalletAdapter(wallet, 'fogo')`.
`walletPolicy(svmChain('fogo')!)` returns the network's wallet list with names, logos and links.

## Network details

| Key | Chain id | Public RPC | Explorer |
|---|---|---|---|
| `solana` | `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp` | https://solana-rpc.publicnode.com | solscan.io |
| `fogo` | `solana:CDLtwKnaCoK157uaHQDj4fHu72AyD251` | https://mainnet.fogo.io | fogoscan.com |
| `x1` | `solana:4SvBP3omtvcCVWdxq1zBY5cDp4wndjsT` | https://rpc.mainnet.x1.xyz | explorer.mainnet.x1.xyz |
| `sonicsvm` | `solana:9qoRTAHGWBZHYzMJGkt62wBbFRASj6H7` | https://api.mainnet-alpha.sonic.game | explorer.sonicsvm.org |
| `solayer` | `solayer:mainnet` | https://mainnet-rpc.solayer.org | explorer.solayer.org |
| `gorbagana` | `solana:9Xev9AWhZjfkBzkt2uap5JYeWxn48L2N` | https://rpc.gorbagana.wtf | explorer.gorbagana.wtf |
| `cookie` | `solana:9wDaBRDgArEUpvhHxGguNkwozsZh4UpG` | https://rpc.cookiescan.io | cookiescan.io |
| `morselsvm-devnet` | `morselsvm:devnet` | https://devnet-rpc.morselsvm.com | explorer.morselsvm.com |

`svmChain('fogo')` returns all of it, with explorer links and the network's logo ready for an `<img>`.
Common other names work too (`fogo:mainnet`, `solana:mainnet`, the full genesis hash). A name the kit does not
know throws an error. It is never taken for Solana.

For a network that is not here, pass your own object with the same fields as `chain`.

## How signing stays on the right network

Every request names your app's network to the wallet. Morsel signs for that network only and refuses a
transaction built for another one. A wallet that does not have the network is refused before it is asked:
`WalletChainNotSupportedError`, "Phantom does not support Fogo". What Morsel signs is checked again on your page:
the same transaction must come back, with a valid signature of the connected account.

The QR connection to the phone, step by step: [docs/morsel-connect.md](docs/morsel-connect.md).

## Take payments

`<MorselPay />` adds a pay button for USDC, USDT, SOL or COOK: [docs/morsel-pay.md](docs/morsel-pay.md).

## Troubleshooting

| You see | Do this |
|---|---|
| `Unknown SVM network: …` | Use a key from the table above. |
| `429` from the RPC | You are on the public endpoint. Pass `rpcUrl`. |
| "Fogo Sessions" is not in the list | Wrap `WalletProvider` in `<FogoSessions>` and use `chain="fogo"`. |
| `useWallet must be used within a WalletProvider` | Render the component inside the provider. |
| A wallet refuses with a network error | The transaction's blockhash comes from another network. Get it from `useChain().connection`. |

## Work on the kit

```bash
npm install
npm test             # build and unit tests
npm run playground   # http://localhost:5178, a demo dApp with every wallet stubbed
                     # http://localhost:5178/test.html, your real wallets on the real networks
npm run size         # what a dApp ships
```

In the playground, switch network, theme and platform from the panel. `window.__mw` drives the phone and the
wallets: `__mw.relay.scan()`, `__mw.relay.approve()`, `__mw.walletMode.mode = 'reject'`.

## License

MIT. Wallet and network logos belong to their owners.
