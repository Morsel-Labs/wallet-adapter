/**
 * Fogo Sessions in the connect widget: `@morsel-wallet/adapter/fogo`.
 *
 * Wrap <WalletProvider> in <FogoSessions>, with the props of Fogo's own <FogoSessionProvider>, and "Fogo
 * Sessions" is the first wallet under Morsel on Fogo. Needs `@fogo/sessions-sdk-react` in your app, and
 * your domain and paymaster registered with Fogo (https://docs.fogo.io/fogo-sessions.html).
 */
import { useEffect, useMemo, useState, type ComponentProps } from 'react';
import { FogoSessionProvider, useSession } from '@fogo/sessions-sdk-react';
import { ExtraAdaptersContext } from '../react/extra-adapters';
import { FogoSessionAdapter } from './FogoSessionAdapter';

export type FogoSessionsProps = ComponentProps<typeof FogoSessionProvider>;

function Bridge({ adapter }: { adapter: FogoSessionAdapter }) {
  const session = useSession();
  useEffect(() => adapter.sync(session as Parameters<FogoSessionAdapter['sync']>[0]), [adapter, session]);
  return null;
}

export function FogoSessions(props: FogoSessionsProps) {
  const { children, ...session } = props;
  // The SDK's Network enum: Testnet 0, Mainnet 1.
  const [adapter] = useState(() => new FogoSessionAdapter((props as { network?: number }).network === 0 ? 'fogo-testnet' : 'fogo'));
  const adapters = useMemo(() => [adapter], [adapter]);
  return (
    <FogoSessionProvider {...(session as FogoSessionsProps)}>
      <Bridge adapter={adapter} />
      <ExtraAdaptersContext.Provider value={adapters}>{children}</ExtraAdaptersContext.Provider>
    </FogoSessionProvider>
  );
}

export { useSession };
export { FogoSessionAdapter, FOGO_SESSIONS_NAME } from './FogoSessionAdapter';
export type { FogoSession } from './FogoSessionAdapter';
