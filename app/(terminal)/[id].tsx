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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import TerminalWebView, { TerminalHandle } from '@/components/terminal/TerminalWebView';
import AccessoryBar from '@/components/terminal/AccessoryBar';
import ReconnectBanner from '@/components/connection/ReconnectBanner';
import DiagnosticsSheet from '@/components/connection/DiagnosticsSheet';
import { useSSH, SSHStatus } from '@/hooks/useSSH';
import { useKeyboardVisible } from '@/hooks/useExternalKeyboard';
import { useWakeLock } from '@/hooks/useWakeLock';
import { useAppState } from '@/hooks/useAppState';
import { useNetworkMonitor } from '@/hooks/useNetworkMonitor';
import { useReconnect } from '@/hooks/useReconnect';
import type { HostConfig } from '@/types/Host';
import { getHost, touchHost } from '@/lib/storage/hostStore';
import { getPassword, getPrivateKey, getPassphrase } from '@/lib/storage/keychain';
import { verifyFingerprint, trustFingerprint } from '@/lib/storage/hostKeyStore';
import { getSettings } from '@/lib/storage/settingsStore';
import { track } from '@/lib/telemetry';
import type { SSHConfig } from '@/modules/BasshSSH/src/types';

const STATUS_COLOR: Record<SSHStatus, string> = {
  idle: '#007acc', connecting: '#e5a310', authenticating: '#e5a310',
  open: '#0dbc79', disconnected: '#cd3131', error: '#cd3131',
};

export default function TerminalScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const termRef = useRef<TerminalHandle>(null);
  const [dims, setDims] = useState({ cols: 80, rows: 24 });
  const [host, setHost] = useState<HostConfig | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const termReadyRef = useRef(false);
  const dimsRef = useRef(dims);
  dimsRef.current = dims;
  const keyboardVisible = useKeyboardVisible();
  const [wakeLockEnabled, setWakeLockEnabled] = useState(true);

  // ── SSH ──────────────────────────────────────────────────────────────────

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

  const terminalStatus =
    status === 'idle'
      ? host ? 'Preparing session...' : 'Loading host...'
      : status === 'connecting'
        ? `Connecting to ${host?.hostname ?? 'host'}:${host?.port ?? 22}...`
        : status === 'authenticating'
          ? 'Authenticating...'
          : status === 'error'
            ? errorMsg ? `Connection failed: ${errorMsg}` : 'Connection failed'
            : status === 'disconnected'
              ? 'Disconnected'
              : '';

  useWakeLock(status, wakeLockEnabled);

  // ── Connect helper ───────────────────────────────────────────────────────

  const buildConfig = useCallback(async (h: HostConfig): Promise<SSHConfig | null> => {
    if (h.auth.type === 'password') {
      const pwd = await getPassword(h.id);
      if (!pwd) {
        const msg = 'No saved password. Edit this host and enter a password.';
        termRef.current?.write(`\r\n\x1b[31m[bassh] ${msg}\x1b[0m\r\n`);
        Alert.alert('No password', msg);
        return null;
      }
      return { host: h.hostname, port: h.port, username: h.username, auth: { type: 'password', password: pwd } };
    }
    const pem = await getPrivateKey(h.auth.keyId);
    if (!pem) {
      const msg = 'The SSH key for this host was not found.';
      termRef.current?.write(`\r\n\x1b[31m[bassh] ${msg}\x1b[0m\r\n`);
      Alert.alert('Key not found', msg);
      return null;
    }
    const passphrase = await getPassphrase(h.auth.keyId);
    return { host: h.hostname, port: h.port, username: h.username, auth: { type: 'key', pem, passphrase: passphrase ?? undefined } };
  }, []);

  const doConnect = useCallback(async () => {
    const h = host;
    if (!h) return;
    const cfg = await buildConfig(h);
    if (!cfg) return;

    termRef.current?.write(`\r\n\x1b[36m[bassh] Connecting to ${h.username}@${h.hostname}:${h.port}...\x1b[0m\r\n`);
    await connect(cfg, dimsRef.current.cols, dimsRef.current.rows, (fp) =>
      verifyFingerprint(h.hostname, h.port, fp),
    );

    await touchHost(h.id);
    if (fingerprint) await trustFingerprint(h.hostname, h.port, fingerprint);
    track('session_started');
  }, [host, buildConfig, connect, fingerprint]);

  // ── Reconnect ────────────────────────────────────────────────────────────

  const { bannerVisible, attemptsLeft, countdown, triggerReconnect, dismiss } = useReconnect(
    status,
    doConnect,
  );

  // Re-connect when app comes back to foreground and session was lost
  useAppState(() => {
    if (status === 'disconnected' || status === 'error') {
      triggerReconnect();
    }
  });

  // Warn on network change; offer reconnect
  useNetworkMonitor({
    onOffline: () => {
      termRef.current?.write('\r\n\x1b[33m[bassh] Network lost\x1b[0m\r\n');
    },
    onOnline: () => {
      termRef.current?.write('\r\n\x1b[32m[bassh] Network restored\x1b[0m\r\n');
      if (status === 'disconnected' || status === 'error') {
        triggerReconnect();
      }
    },
  });

  // ── Settings & init ──────────────────────────────────────────────────────

  const applyCurrentSettings = useCallback(async () => {
    const s = await getSettings();
    setWakeLockEnabled(s.wakeLock);
    termRef.current?.applySettings({
      theme: s.theme, fontSize: s.fontSize,
      cursorStyle: s.cursorStyle, scrollback: s.scrollback,
    });
  }, []);

  useEffect(() => { getHost(id).then(setHost); }, [id]);

  const onReady = useCallback(async (cols: number, rows: number) => {
    setDims({ cols, rows });
    termReadyRef.current = true;
    await applyCurrentSettings();
    if (host) doConnect();
  }, [host, doConnect, applyCurrentSettings]);

  useEffect(() => {
    if (host && termReadyRef.current) doConnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host]);

  const onInput = useCallback((data: string) => { sendInput(data); }, [sendInput]);
  const onResize = useCallback((cols: number, rows: number) => {
    setDims({ cols, rows });
    resize(cols, rows);
  }, [resize]);

  const handleBack = useCallback(() => { disconnect(); track('session_ended'); router.back(); }, [disconnect]);

  // ── Render ───────────────────────────────────────────────────────────────

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {/* Status bar */}
      <View style={[styles.bar, { backgroundColor: STATUS_COLOR[status], paddingTop: insets.top + 6 }]}>
        <Pressable onPress={handleBack} hitSlop={8}>
          <Text style={styles.back}>←</Text>
        </Pressable>
        <Pressable onLongPress={() => setShowDiagnostics(true)} style={styles.barCenter} hitSlop={4}>
          <Text style={styles.barTitle} numberOfLines={1}>
            {host ? `${host.username}@${host.hostname}` : '…'}
          </Text>
        </Pressable>
        <View style={styles.barRight}>
          {fingerprint ? <Text style={styles.fpText}>{fingerprint.slice(0, 14)}…</Text> : null}
          <Text style={styles.dims}>{dims.cols}×{dims.rows}</Text>
          <Pressable onPress={() => router.push('/settings')} hitSlop={8}>
            <Text style={styles.settingsIcon}>⚙</Text>
          </Pressable>
        </View>
      </View>

      {/* Reconnect banner (slides in from top on disconnect) */}
      <ReconnectBanner
        visible={bannerVisible}
        attemptsLeft={attemptsLeft}
        countdown={countdown}
        onReconnect={triggerReconnect}
        onDismiss={dismiss}
      />

      {/* Terminal */}
      <View style={styles.terminalWrap}>
        <TerminalWebView
          ref={termRef}
          style={styles.terminal}
          onReady={onReady}
          onInput={onInput}
          onResize={onResize}
        />
        {terminalStatus ? (
          <View style={styles.statusOverlay} pointerEvents="none">
            <Text style={styles.statusText}>{terminalStatus}</Text>
          </View>
        ) : null}
      </View>

      {/* Accessory bar — visible only with software keyboard */}
      {keyboardVisible && <AccessoryBar onKey={onInput} />}

      {/* Diagnostics modal (long-press the host title to open) */}
      {host && (
        <DiagnosticsSheet
          visible={showDiagnostics}
          hostname={host.hostname}
          port={host.port}
          onClose={() => setShowDiagnostics(false)}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1e1e1e' },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, gap: 6 },
  back: { color: '#fff', fontSize: 20, fontWeight: '600' },
  barCenter: { flex: 1 },
  barTitle: { color: '#fff', fontSize: 13, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  barRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fpText: { color: 'rgba(255,255,255,0.6)', fontSize: 10 },
  dims: { color: 'rgba(255,255,255,0.7)', fontSize: 11 },
  settingsIcon: { color: 'rgba(255,255,255,0.8)', fontSize: 15 },
  terminalWrap: { flex: 1, backgroundColor: '#1e1e1e' },
  terminal: { flex: 1 },
  statusOverlay: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
  },
  statusText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
});
