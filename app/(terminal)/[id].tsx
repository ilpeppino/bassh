import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import TerminalWebView, { TerminalHandle } from '@/components/terminal/TerminalWebView';
import AccessoryBar from '@/components/terminal/AccessoryBar';
import { useSSH, SSHStatus } from '@/hooks/useSSH';
import { useKeyboardVisible } from '@/hooks/useExternalKeyboard';
import { useWakeLock } from '@/hooks/useWakeLock';
import type { HostConfig } from '@/types/Host';
import { getHost, touchHost } from '@/lib/storage/hostStore';
import { getPassword, getPrivateKey, getPassphrase } from '@/lib/storage/keychain';
import { verifyFingerprint, trustFingerprint } from '@/lib/storage/hostKeyStore';
import { getSettings } from '@/lib/storage/settingsStore';
import type { SSHConfig } from '@/modules/BasshSSH/src/types';

const STATUS_COLOR: Record<SSHStatus, string> = {
  idle: '#007acc', connecting: '#e5a310', authenticating: '#e5a310',
  open: '#0dbc79', disconnected: '#cd3131', error: '#cd3131',
};

export default function TerminalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const termRef = useRef<TerminalHandle>(null);
  const [dims, setDims] = useState({ cols: 80, rows: 24 });
  const [host, setHost] = useState<HostConfig | null>(null);
  const termReadyRef = useRef(false);
  const keyboardVisible = useKeyboardVisible();

  const onData = useCallback((base64: string) => {
    termRef.current?.writeBase64(base64);
  }, []);

  const { status, errorMsg, fingerprint, connect, sendInput, resize, disconnect } = useSSH({
    onData,
    onDisconnect: (reason) => {
      termRef.current?.write(`\r\n\x1b[33m[bassh] Disconnected: ${reason}\x1b[0m\r\n`);
    },
    onError: (msg) => {
      termRef.current?.write(`\r\n\x1b[31m[bassh] Error: ${msg}\x1b[0m\r\n`);
    },
    onFingerprintCheck: (fp, isNew) =>
      new Promise<boolean>((resolve) => {
        const title = isNew ? 'New host key' : '⚠️  Host key changed!';
        const msg = isNew
          ? `First connection to this server.\n\nFingerprint:\n${fp}\n\nTrust and continue?`
          : `The host key has changed — possible security risk.\n\nNew fingerprint:\n${fp}\n\nConnect anyway?`;
        Alert.alert(title, msg, [
          { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
          { text: isNew ? 'Trust' : 'Connect anyway', style: isNew ? 'default' : 'destructive', onPress: () => resolve(true) },
        ]);
      }),
  });

  // Retrieve settings and apply to terminal once it's ready
  const applyCurrentSettings = useCallback(async () => {
    const s = await getSettings();
    termRef.current?.applySettings({
      theme: s.theme,
      fontSize: s.fontSize,
      cursorStyle: s.cursorStyle,
      scrollback: s.scrollback,
    });
  }, []);

  // Wake lock — keep screen on while session is open
  const [wakeLockEnabled, setWakeLockEnabled] = useState(true);
  useEffect(() => {
    getSettings().then((s) => setWakeLockEnabled(s.wakeLock));
  }, []);
  useWakeLock(status, wakeLockEnabled);

  const doConnect = useCallback(async (h: HostConfig, cols: number, rows: number) => {
    let sshConfig: SSHConfig;
    if (h.auth.type === 'password') {
      const pwd = await getPassword(h.id);
      if (!pwd) { Alert.alert('No password', 'Edit this host and enter a password.'); return; }
      sshConfig = { host: h.hostname, port: h.port, username: h.username, auth: { type: 'password', password: pwd } };
    } else {
      const pem = await getPrivateKey(h.auth.keyId);
      if (!pem) { Alert.alert('Key not found', 'The SSH key for this host was not found.'); return; }
      const passphrase = await getPassphrase(h.auth.keyId);
      sshConfig = { host: h.hostname, port: h.port, username: h.username, auth: { type: 'key', pem, passphrase: passphrase ?? undefined } };
    }

    await connect(
      sshConfig,
      cols,
      rows,
      (fp) => verifyFingerprint(h.hostname, h.port, fp),
    );

    if (status !== 'error') {
      await touchHost(h.id);
      if (fingerprint) await trustFingerprint(h.hostname, h.port, fingerprint);
    }
  }, [connect, status, fingerprint]);

  const onReady = useCallback(
    async (cols: number, rows: number) => {
      setDims({ cols, rows });
      termReadyRef.current = true;
      await applyCurrentSettings();
      if (host) doConnect(host, cols, rows);
    },
    [host, doConnect, applyCurrentSettings],
  );

  useEffect(() => {
    getHost(id).then(setHost);
  }, [id]);

  useEffect(() => {
    if (host && termReadyRef.current) {
      doConnect(host, dims.cols, dims.rows);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host]);

  const onInput = useCallback((data: string) => { sendInput(data); }, [sendInput]);

  const onResize = useCallback(
    (cols: number, rows: number) => {
      setDims({ cols, rows });
      resize(cols, rows);
    },
    [resize],
  );

  const handleBack = useCallback(() => {
    disconnect();
    router.back();
  }, [disconnect]);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Status bar */}
      <View style={[styles.bar, { backgroundColor: STATUS_COLOR[status] }]}>
        <Pressable onPress={handleBack} hitSlop={8}>
          <Text style={styles.back}>←</Text>
        </Pressable>
        <Text style={styles.barTitle} numberOfLines={1}>
          {host ? `${host.username}@${host.hostname}` : '…'}
        </Text>
        <View style={styles.barRight}>
          {fingerprint ? (
            <Text style={styles.fpText}>{fingerprint.slice(0, 16)}…</Text>
          ) : null}
          <Text style={styles.dims}>{dims.cols}×{dims.rows}</Text>
          <Pressable
            onPress={() => router.push('/settings')}
            hitSlop={8}
            style={styles.settingsBtn}
          >
            <Text style={styles.settingsIcon}>⚙</Text>
          </Pressable>
        </View>
      </View>

      {/* Error / reconnect banner */}
      {errorMsg ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText} numberOfLines={1}>{errorMsg}</Text>
          <Pressable onPress={() => host && doConnect(host, dims.cols, dims.rows)} hitSlop={8}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Terminal */}
      <TerminalWebView
        ref={termRef}
        style={styles.terminal}
        onReady={onReady}
        onInput={onInput}
        onResize={onResize}
      />

      {/* Accessory bar — shown only when software keyboard is visible */}
      {keyboardVisible && (
        <AccessoryBar onKey={onInput} />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1e1e1e' },
  bar: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 12, paddingVertical: 6, gap: 8,
  },
  back: { color: '#fff', fontSize: 20, fontWeight: '600' },
  barTitle: { flex: 1, color: '#fff', fontSize: 13, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  barRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fpText: { color: 'rgba(255,255,255,0.6)', fontSize: 10 },
  dims: { color: 'rgba(255,255,255,0.7)', fontSize: 11 },
  settingsBtn: { padding: 2 },
  settingsIcon: { color: 'rgba(255,255,255,0.8)', fontSize: 15 },
  terminal: { flex: 1 },
  errorBanner: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#cd3131', paddingHorizontal: 12, paddingVertical: 6,
  },
  errorText: { color: '#fff', fontSize: 12, flex: 1 },
  retryText: { color: '#fff', fontSize: 12, fontWeight: '600', paddingLeft: 8 },
});
