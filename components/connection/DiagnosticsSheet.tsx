import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import NetInfo from '@react-native-community/netinfo';

type CheckState = 'pending' | 'ok' | 'fail' | 'warn';

interface Check {
  label: string;
  state: CheckState;
  detail?: string;
}

interface Props {
  visible: boolean;
  hostname: string;
  port: number;
  onClose: () => void;
}

const ICON: Record<CheckState, string> = {
  pending: '…',
  ok: '✓',
  fail: '✗',
  warn: '⚠',
};
const COLOR: Record<CheckState, string> = {
  pending: '#858585',
  ok: '#0dbc79',
  fail: '#cd3131',
  warn: '#e5a310',
};

async function runChecks(hostname: string, port: number): Promise<Check[]> {
  const results: Check[] = [];

  // 1. Network connectivity
  const net = await NetInfo.fetch();
  results.push({
    label: 'Network connectivity',
    state: net.isConnected ? 'ok' : 'fail',
    detail: net.isConnected
      ? `${net.type}${net.details ? ` (${(net.details as { ipAddress?: string }).ipAddress ?? ''})` : ''}`
      : 'No network connection',
  });

  // 2. Internet reachable
  results.push({
    label: 'Internet reachable',
    state: net.isInternetReachable ? 'ok' : 'warn',
    detail: net.isInternetReachable ? 'Yes' : 'Not confirmed — VPN or local network may still work',
  });

  // 3. Target info
  results.push({
    label: 'Target',
    state: 'ok',
    detail: `${hostname}:${port}`,
  });

  // 4. Private network hint
  const isPrivate =
    hostname.startsWith('192.168.') ||
    hostname.startsWith('10.') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.ts.net');
  results.push({
    label: 'Network type',
    state: isPrivate ? 'ok' : 'warn',
    detail: isPrivate
      ? 'Private / Tailscale address — recommended'
      : 'Public address — ensure firewall rules are configured',
  });

  return results;
}

export default function DiagnosticsSheet({ visible, hostname, port, onClose }: Props) {
  const [checks, setChecks] = useState<Check[]>([]);
  const [loading, setLoading] = useState(false);

  const run = useCallback(async () => {
    setLoading(true);
    setChecks([]);
    const results = await runChecks(hostname, port);
    setChecks(results);
    setLoading(false);
  }, [hostname, port]);

  useEffect(() => {
    if (visible) run();
  }, [visible, run]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Connection Diagnostics</Text>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={styles.close}>Done</Text>
          </Pressable>
        </View>

        <View style={styles.body}>
          {loading && (
            <View style={styles.loadingRow}>
              <ActivityIndicator color="#007acc" />
              <Text style={styles.loadingText}>Running checks…</Text>
            </View>
          )}

          {checks.map((c, i) => (
            <View key={i} style={styles.checkRow}>
              <Text style={[styles.checkIcon, { color: COLOR[c.state] }]}>
                {c.state === 'pending' ? '…' : ICON[c.state]}
              </Text>
              <View style={styles.checkText}>
                <Text style={styles.checkLabel}>{c.label}</Text>
                {c.detail ? <Text style={styles.checkDetail}>{c.detail}</Text> : null}
              </View>
            </View>
          ))}

          {checks.length > 0 && (
            <Pressable style={styles.rerunBtn} onPress={run}>
              <Text style={styles.rerunText}>Run again</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

const C = { bg: '#1e1e1e', surface: '#252526', border: '#3e3e3e', text: '#d4d4d4', muted: '#858585', accent: '#007acc' };
const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16,
    borderBottomWidth: 1, borderBottomColor: C.border,
  },
  title: { color: C.text, fontSize: 17, fontWeight: '600' },
  close: { color: C.accent, fontSize: 16 },
  body: { padding: 20, gap: 12 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  loadingText: { color: C.muted, fontSize: 14 },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border },
  checkIcon: { fontSize: 16, fontWeight: '700', width: 20, textAlign: 'center', marginTop: 1 },
  checkText: { flex: 1 },
  checkLabel: { color: C.text, fontSize: 14, fontWeight: '500' },
  checkDetail: { color: C.muted, fontSize: 12, marginTop: 2, fontFamily: MONO },
  rerunBtn: {
    marginTop: 16, borderWidth: 1, borderColor: C.accent,
    borderRadius: 8, padding: 12, alignItems: 'center',
  },
  rerunText: { color: C.accent, fontSize: 14, fontWeight: '600' },
});
