import { useEffect } from 'react';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import type { SSHStatus } from './useSSH';

const LOCK_TAG = 'bassh-ssh-session';

/**
 * Activates the wake lock while the SSH session is open,
 * and releases it on disconnect / unmount.
 */
export function useWakeLock(status: SSHStatus, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    if (status === 'open') {
      activateKeepAwakeAsync(LOCK_TAG);
    } else {
      deactivateKeepAwake(LOCK_TAG);
    }
    return () => {
      deactivateKeepAwake(LOCK_TAG);
    };
  }, [status, enabled]);
}
