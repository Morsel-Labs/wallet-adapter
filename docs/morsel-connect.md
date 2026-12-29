# Morsel Connect: the QR code and the relay

How a page on a computer talks to the Morsel app on a phone. The widget does all of this for you; read on if
you draw your own QR code, or want to check how it is secured. [Back to the README](../README.md)

## Your own QR code

```ts
import { MorselWalletAdapter } from '@morsel-wallet/adapter/core';

const morsel = new MorselWalletAdapter({ chain: 'fogo' });

morsel.startRelaySession();   // when your QR view opens: mints the pairing URI, opens the relay
morsel.wcUri;                 // morsel://connect?... pairing URI for your own QR ('' until started)
morsel.relayStatus;           // 'waiting' | 'scanned' | 'rejected' | 'connected' | 'idle'
morsel.on('relayStatusChange', (status) => {});
morsel.on('wcUriChange', (uri) => {});
morsel.restartRelaySession(); // fresh QR (the relay keeps a pairing for 5 minutes)
morsel.stopRelaySession();    // when your QR view closes: nothing stays open to the relay
morsel.relayPeerFingerprint;  // 'xxxx-xxxx' of the paired phone's channel key, while connected
```

Creating the adapter contacts nothing. The relay is opened when a QR code is asked for: the widget's QR
screen, `startRelaySession()`, or a `connect()` that finds no Morsel on the page. It is end-to-end encrypted
(NaCl box) between the page and the app. The relay server only passes on bytes it cannot read.

## How the phone is authenticated

The phone authenticates the page from the QR (the page's X25519 key travels out of band). In the
other direction, the Morsel app proves the address it connects: `session_approve` carries an ed25519
signature, by that address's key, over:

```
morsel-connect/approve/v1
<sessionId>                        the QR's `s`
<dappX25519Pub>                    the QR's `k` (base64url, no padding)
<walletX25519Pub>                  the `pubkey` of wallet_hello (base64url, no padding)
<walletAddress>                    base58
```

(UTF-8, lines joined with `\n`, no trailing newline; see `src/core/approve-proof.ts`). The adapter
rebuilds those bytes from what it observed itself and verifies the signature before it reports a
connection; a missing, forged or replayed proof is refused with a `WalletConnectionError` and a fresh
QR. Only the first `wallet_hello` on a session binds the channel key. Hardware wallets sign the Solana
off-chain envelope carrying the payload and send it as `signedMessage`.

An app that sends no proof is refused with "Morsel on your phone needs an update before it can connect here."

## How a signature is checked

Every signing result is bound to its request: a returned transaction must carry the same message
bytes and a valid signature of the connected account, and a message signature must verify for the
connected key (`signedMessage` is returned when a hardware wallet signed an envelope instead).
