import { useEffect, useRef } from 'react';
import NetInfo from '@react-native-community/netinfo';

/**
 * Calls `onOffline` when the device loses internet connectivity,
 * and `onOnline` when it recovers. Both fire relative to the
 * previous known state, so they don't trigger on initial mount
 * unless the state changes immediately.
 */
export function useNetworkMonitor(callbacks: {
  onOffline?: () => void;
  onOnline?: () => void;
}) {
  const wasConnected = useRef<boolean | null>(null);
  const cbRef = useRef(callbacks);
  cbRef.current = callbacks;

  useEffect(() => {
    const unsub = NetInfo.addEventListener((state) => {
      const isConnected = state.isConnected ?? false;

      if (wasConnected.current === null) {
        // First reading — just record, don't fire
        wasConnected.current = isConnected;
        return;
      }

      if (wasConnected.current && !isConnected) {
        cbRef.current.onOffline?.();
      } else if (!wasConnected.current && isConnected) {
        cbRef.current.onOnline?.();
      }

      wasConnected.current = isConnected;
    });

    return unsub;
  }, []);
}
