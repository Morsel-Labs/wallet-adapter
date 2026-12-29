// The parts of Fogo's SDK this entry uses, so the kit builds without installing it. In your app the types
// come from the SDK itself.
declare module '@fogo/sessions-sdk-react' {
  import type { ComponentType } from 'react';
  export const FogoSessionProvider: ComponentType<any>;
  export function useSession(): any;
}
