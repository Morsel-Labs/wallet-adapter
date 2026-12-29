# Morsel Pay

Take payments from your page in USDC, USDT, SOL or COOK, straight from the customer's wallet to yours. Morsel's
fee rides in the same transaction; Morsel never holds the money. [Back to the README](../README.md)

1. On your server, create a checkout with your secret key:

```bash
curl https://api.morselwallet.app/v1/pay/checkout/sessions \
  -H "Authorization: Bearer sk_live_…" -H "Content-Type: application/json" \
  -d '{"amount":"30","token":"USDC","description":"Gold, 1 month","success_url":"https://shop.example/thanks"}'
# → { "id": "cs_…", "url": "https://morselwallet.app/checkout/cs_…", … }
```

2. In the page, the button (or the function):

```tsx
import { MorselPay } from '@morsel-wallet/adapter';

<MorselPay
  checkout={() => fetch('/api/checkout', { method: 'POST' }).then((r) => r.json()).then((j) => j.id)}
  onPaid={(r) => console.log('paid', r.signature)}
  onError={(e) => console.warn(e.code, e.message)}
/>
```

```ts
import { morselPay } from '@morsel-wallet/adapter/core';

const result = await morselPay({ checkout: 'cs_…', wallet /* optional, any Solana wallet adapter */ });
```

With a wallet connected the customer approves one transaction right in your page (Morsel shows its
simulation and Morsel Guard first); without one the hosted checkout opens in a popup (Pay with Morsel, or
any Solana wallet by QR). The promise resolves once Morsel has seen the payment on chain, never because a
wallet said it sent something. Errors carry a `code`: `expired`, `closed`, `rejected`, `not_found`,
`aborted`, `timeout`, `network`. `useMorselPay()` gives the same with `status` for your own UI.

Your server learns it too, from the signed `checkout.session.completed` webhook: trust that, not the page.

## Subscriptions

A recurring charge, paid each period straight from the customer's wallet on the wallet's own recurring
rails: USDC on Solana, COOK on Cookie Chain. The customer approves it once in Morsel and stops it there.

```bash
curl https://api.morselwallet.app/v1/pay/subscriptions \
  -H "Authorization: Bearer sk_live_…" -H "Content-Type: application/json" \
  -d '{"network":"solana","amount":"9.99","interval":"month","cycles":12,"description":"Gold"}'
# → { "id": "sub_…", "url": "https://morselwallet.app/subscribe/sub_…", "status": "incomplete", … }
```

Send the customer to `url`. Webhooks: `customer.subscription.created` once it is set up, `invoice.paid`
(with the payment) for every period, `customer.subscription.deleted` when it ends or is stopped.

The checkout's network decides where it is paid (`payChainOf(checkout)`, from `SVM_CHAINS`): the wallet is
asked to sign for that network even when your page is on another one. A network the table does not know
is refused (`MorselPayError` with `code: 'network'`), never paid on Solana.
