import { useCallback, useEffect, useRef, useState } from 'react';
import BasshSSHModule, { SSHEventEmitter } from '@/modules/BasshSSH/src/BasshSSHModule';
import type { SSHConfig } from '@/modules/BasshSSH/src/types';

export type SSHStatus = 'idle' | 'connecting' | 'authenticating' | 'open' | 'disconnected' | 'error';

interface UseSSHOptions {
  onData: (base64: string) => void;
  onDisconnect?: (reason: string) => void;
  onError?: (message: string) => void;
  /**
   * TOFU callback. Return true to trust and proceed, false to abort.
   * `isNew` is true on first connect; false means the fingerprint changed.
   */
  onFingerprintCheck?: (fingerprint: string, isNew: boolean) => Promise<boolean>;
}

export function useSSH({ onData, onDisconnect, onError, onFingerprintCheck }: UseSSHOptions) {
  const [status, setStatus] = useState<SSHStatus>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fingerprint, setFingerprint] = useState<string>('');
  const connectionIdRef = useRef<number | null>(null);

  const onDataRef = useRef(onData);
  const onDisconnectRef = useRef(onDisconnect);
  const onErrorRef = useRef(onError);
  const onFingerprintCheckRef = useRef(onFingerprintCheck);
  onDataRef.current = onData;
  onDisconnectRef.current = onDisconnect;
  onErrorRef.current = onError;
  onFingerprintCheckRef.current = onFingerprintCheck;

  useEffect(() => {
    const dataSub = SSHEventEmitter.addListener('onData', (event) => {
      if (event.connectionId === connectionIdRef.current) {
        onDataRef.current(event.data);
      }
    });
    const disconnectSub = SSHEventEmitter.addListener('onDisconnect', (event) => {
      if (event.connectionId === connectionIdRef.current) {
        setStatus('disconnected');
        onDisconnectRef.current?.(event.reason);
      }
    });
    const errorSub = SSHEventEmitter.addListener('onError', (event) => {
      if (event.connectionId === connectionIdRef.current) {
        setStatus('error');
        setErrorMsg(event.message);
        onErrorRef.current?.(event.message);
      }
    });
    return () => {
      dataSub.remove();
      disconnectSub.remove();
      errorSub.remove();
    };
  }, []);

  const connect = useCallback(
    async (
      config: SSHConfig,
      cols: number,
      rows: number,
      /** Optional TOFU verification function injected by the terminal screen. */
      verifyFingerprint?: (fp: string) => Promise<'trusted' | 'first-use' | 'mismatch'>,
    ) => {
      try {
        setStatus('connecting');
        setErrorMsg(null);

        const id: number = await BasshSSHModule.connect(config.host, config.port, config.username);
        connectionIdRef.current = id;

        // TOFU: check fingerprint before authenticating
        const fp: string = await BasshSSHModule.serverFingerprint(id);
        setFingerprint(fp);

        if (fp && verifyFingerprint) {
          const verdict = await verifyFingerprint(fp);
          if (verdict === 'mismatch') {
            const proceed = await onFingerprintCheckRef.current?.(fp, false);
            if (!proceed) {
              BasshSSHModule.disconnect(id);
              connectionIdRef.current = null;
              setStatus('error');
              setErrorMsg('Host key mismatch — connection aborted.');
              return;
            }
          } else if (verdict === 'first-use') {
            const proceed = await onFingerprintCheckRef.current?.(fp, true);
            if (!proceed) {
              BasshSSHModule.disconnect(id);
              connectionIdRef.current = null;
              setStatus('idle');
              return;
            }
          }
        }

        setStatus('authenticating');
        if (config.auth.type === 'password') {
          await BasshSSHModule.authenticatePassword(id, config.auth.password);
        } else {
          await BasshSSHModule.authenticateKey(id, config.auth.pem, config.auth.passphrase ?? null);
        }

        setStatus('open');
        await BasshSSHModule.openShell(id, cols, rows);
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : String(e);
        setStatus('error');
        setErrorMsg(message);
        onErrorRef.current?.(message);
      }
    },
    [],
  );

  const sendInput = useCallback((text: string) => {
    const id = connectionIdRef.current;
    if (id === null) return;
    const base64 = btoa(
      encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, p1) =>
        String.fromCharCode(parseInt(p1, 16)),
      ),
    );
    BasshSSHModule.writeStdin(id, base64);
  }, []);

  const resize = useCallback((cols: number, rows: number) => {
    const id = connectionIdRef.current;
    if (id !== null) BasshSSHModule.resizePty(id, cols, rows);
  }, []);

  const disconnect = useCallback(() => {
    const id = connectionIdRef.current;
    if (id !== null) {
      BasshSSHModule.disconnect(id);
      connectionIdRef.current = null;
      setStatus('disconnected');
    }
  }, []);

  return { status, errorMsg, fingerprint, connect, sendInput, resize, disconnect };
}
