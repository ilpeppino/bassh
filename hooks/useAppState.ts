import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';

/**
 * Calls `onForeground` when the app returns to the active state
 * after being backgrounded. Does NOT fire on initial mount.
 */
export function useAppState(onForeground: () => void) {
  const prevState = useRef<AppStateStatus>(AppState.currentState);
  const callbackRef = useRef(onForeground);
  callbackRef.current = onForeground;

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (prevState.current !== 'active' && next === 'active') {
        callbackRef.current();
      }
      prevState.current = next;
    });
    return () => sub.remove();
  }, []);
}
