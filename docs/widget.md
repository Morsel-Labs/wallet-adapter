# The connect widget

`<WalletModal />` is a 360 px card on a computer and a bottom sheet on a phone. `<ConnectButton />` opens it.
[Back to the README](../README.md)

## What happens when someone picks Morsel

| Where they are | What they see |
|---|---|
| Computer, Morsel extension installed | "Approve in Morsel", in the extension. |
| Computer, no extension | A QR code to scan with the Morsel app, then "Approve on your phone". A code lasts 5 minutes and is renewed in one tap. |
| Phone browser | "Continue in Morsel": the page opens inside Morsel's browser and connects there. |
| Inside Morsel's browser | No list. It connects straight away. |

## What happens when someone picks another wallet

| Where they are | What they see |
|---|---|
| The wallet is installed | "Approve in Backpack", in that wallet. If the site has to move to another network, the wallet asks that too. |
| Not installed, on a computer | "Get" opens the wallet's download page. |
| Not installed, on a phone | "Open" loads your page inside the wallet's own browser (Phantom, Backpack, Solflare). |
| Fogo Sessions | The widget steps aside for Fogo's own sign-in. |

With more than one of `chains`, a network picker sits under the title.

## WalletModal props

All optional.

| Prop | Type | Default | |
|---|---|---|---|
| `variant` | `'compact' \| 'premium' \| 'headless'` | `'compact'` | `headless` is a bare, unstyled list with the same wallets per network. `premium` renders the widget. |
| `theme` | `'light' \| 'dark' \| 'system' \| 'auto'` | `'system'` | `system` follows the OS setting live. |
| `accentColor` | CSS colour | Morsel blue | Same as setting `--mw-accent`. |
| `placement` | `'center' \| 'anchor'` | `'center'` | `anchor` drops the widget down from the button that opened it (desktop). |
| `title` | `string` | `'Connect a wallet'` | Title of the wallet list. |
| `subtitle` | `string` | | Line under the title. |
| `logo` | URL or node | | Your dApp's logo, next to the title. |
| `networks`, `selectedNetworkId`, `onNetworkChange` | | | Your own network list for the picker, instead of `WalletProvider`'s `chains`. |
| `connectLabel` | `string` | `'Connect'` | Label of the Morsel action. |
| `installLabel` | `string` | `'Get'` | Label for wallets that are not installed. |
| `closeLabel` | `string` | `'Close'` | Accessible name of the close button. |
| `mobileDeepLink` | `string` | universal browse link | Override the "Open in Morsel" link on phones. |
| `links` | `{ install, ios, android, extension, website }` | Morsel's install page | Where the "Get Morsel" surfaces point. |
| `autoClose` | `boolean` | `true` | Close a moment after a successful connection. |
| `autoConnectInMorsel` | `boolean` | `true` | Inside Morsel's browser, connect without showing the list. |
| `showPoweredBy` | `boolean` | `false` | |
| `onConnectError` | `(error) => void` | | |
| `className`, `overlayClassName` | `string` | | Extra classes on the card and backdrop. |
| `zIndex` | `number` | `2147483000` | |
| `nonce` | `string` | | CSP nonce for the injected stylesheet. |

## ConnectButton props

| Prop | Default | |
|---|---|---|
| `theme`, `accentColor` | `'system'` | As on the widget. |
| `connection` | | A web3.js `Connection`; shows the balance in the chip. |
| `balanceSymbol` | the network's gas token | |
| `disconnectedLabel` | `'Connect wallet'` | |
| `connectingLabel` | `'Connecting…'` | |
| `showLogo` | `true` | The Morsel mark on the button. |
| `size` | `'md'` | `'sm'` for tight headers. |
| `useModal` | | `false` connects the active adapter directly instead of opening the widget. |

With `className` or `children` it is a plain `<button>` for you to style. It then connects, or
disconnects while connected (`showAddress` and `connectedLabel` apply).

## Open it from code

```tsx
const { open, close, visible } = useWalletModal();

open();                                  // wallet list
open({ view: 'get-morsel' });            // the Get Morsel card
open({ anchor: buttonRef.current });     // with placement="anchor"
```

## Theming

Every class is scoped under `.mw-scope`: the widget does not change your page, and your page's `button`
and `img` rules do not change the widget. The stylesheet is added once to `<head>` (pass `nonce` for a
strict CSP, or ship `getMorselConnectCss()` yourself). Override any token from your CSS:

```css
.mw-scope {
  --mw-accent: #ff6b00;
  --mw-radius: 20px;
  --mw-font: inherit; /* use your page's typeface (the default is the system UI font) */
}
.mw-scope[data-mw-theme='dark'] {
  --mw-bg: #0b0b0f;
}
```

Tokens: `--mw-accent`, `--mw-accent-fg`, `--mw-bg`, `--mw-bg-2`, `--mw-bg-3`, `--mw-fg`, `--mw-fg-2`,
`--mw-fg-3`, `--mw-line`, `--mw-overlay`, `--mw-success`, `--mw-danger`, `--mw-warn`, `--mw-shadow`,
`--mw-radius`, `--mw-font`, `--mw-z`.

## Accessibility

A labelled dialog with a focus trap. Esc closes it, the arrow keys move through the wallets, and focus goes
back to the button. Status changes are announced. With `prefers-reduced-motion` every movement is a short
fade. Nothing touches `window` while rendering on a server.
