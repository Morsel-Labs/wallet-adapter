import { MorselProvider } from './types';

function looksLikeMorselProvider(value: unknown): value is MorselProvider {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as any;
  return (
    typeof candidate.connect === 'function' &&
    typeof candidate.signTransaction === 'function'
  );
}

/**
 * Detect the injected Morsel provider: `window.morsel`, which the extension and Morsel's in-app browser
 * expose. Its provider object is read wherever a wallet version keeps it (`.cookie`, the object itself,
 * `.solana`): it is one provider, and the network is named on every request.
 */
export function detectMorselProvider(): MorselProvider | null {
  if (typeof window === 'undefined') return null;
  const root = (window as any).morsel;
  if (!root) return null;
  return ([root.cookie, root, root.solana].find(looksLikeMorselProvider) as MorselProvider | undefined) ?? null;
}


export { detectStandardMorselProvider } from './standard-provider';
