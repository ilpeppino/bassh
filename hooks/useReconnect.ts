import { useCallback, useEffect, useRef, useState } from 'react';
import type { SSHStatus } from './useSSH';
import { track } from '@/lib/telemetry';

const MAX_ATTEMPTS = 3;
const BACKOFF_SECONDS = [5, 15, 30]; // delay before each retry

export interface ReconnectState {
  bannerVisible: boolean;
  attemptsLeft: number;
  countdown: number;
}

/**
 * Drives the reconnect banner and exponential-backoff retry loop.
 *
 * @param status   Current SSH status from useSSH
 * @param onRetry  Async callback that re-runs the connect flow
 */
export function useReconnect(
  status: SSHStatus,
  onRetry: () => Promise<void>,
): ReconnectState & { triggerReconnect: () => void; dismiss: () => void } {
  const [visible, setVisible] = useState(false);
  const [attemptsLeft, setAttemptsLeft] = useState(MAX_ATTEMPTS);
  const [countdown, setCountdown] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const retryRef = useRef(onRetry);
  retryRef.current = onRetry;

  const clearTimers = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (countdownRef.current) clearInterval(countdownRef.current);
    timerRef.current = null;
    countdownRef.current = null;
  }, []);

  const scheduleRetry = useCallback((attempt: number) => {
    const left = MAX_ATTEMPTS - attempt;
    if (left <= 0) {
      setAttemptsLeft(0);
      setCountdown(0);
      return;
    }
    const delay = BACKOFF_SECONDS[attempt] ?? BACKOFF_SECONDS[BACKOFF_SECONDS.length - 1];
    setAttemptsLeft(left);
    setCountdown(delay);

    // Tick countdown
    countdownRef.current = setInterval(() => {
      setCountdown((c) => Math.max(0, c - 1));
    }, 1000);

    // Fire retry after delay
    timerRef.current = setTimeout(async () => {
      clearInterval(countdownRef.current!);
      track('reconnect_attempted');
      await retryRef.current();
    }, delay * 1000);
  }, [clearTimers]);

  // Show banner and start auto-retry when session disconnects
  useEffect(() => {
    if (status === 'disconnected' || status === 'error') {
      setVisible(true);
      setAttemptsLeft(MAX_ATTEMPTS);
      scheduleRetry(0);
    } else if (status === 'open') {
      setVisible(false);
      setAttemptsLeft(MAX_ATTEMPTS);
      clearTimers();
    }
    return clearTimers;
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const triggerReconnect = useCallback(async () => {
    clearTimers();
    setCountdown(0);
    track('reconnect_attempted');
    await retryRef.current();
  }, [clearTimers]);

  const dismiss = useCallback(() => {
    clearTimers();
    setVisible(false);
  }, [clearTimers]);

  return { bannerVisible: visible, attemptsLeft, countdown, triggerReconnect, dismiss };
}
