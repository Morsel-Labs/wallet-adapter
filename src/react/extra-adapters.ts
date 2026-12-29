import { createContext } from 'react';
import type { WalletAdapter } from '../core/WalletAdapter';

/** Wallets a provider around <WalletProvider> adds (Fogo Sessions). */
export const ExtraAdaptersContext = createContext<readonly WalletAdapter[]>([]);
