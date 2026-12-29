import { useWallet } from '../useWallet';
import { rememberedWallet, rememberWallet } from '../auto-connect';

export function useAutoConnect() {
  const wallet = useWallet();

  const enableAutoConnect = async (): Promise<void> => {
    rememberWallet(wallet.activeAdapter.name);
    if (!wallet.connected && !wallet.connecting) {
      await wallet.connect();
    }
  };

  const disableAutoConnect = (): void => {
    rememberWallet(null);
  };

  const isAutoConnectEnabled = (): boolean => {
    return rememberedWallet() !== null;
  };

  return { enableAutoConnect, disableAutoConnect, isAutoConnectEnabled };
}
