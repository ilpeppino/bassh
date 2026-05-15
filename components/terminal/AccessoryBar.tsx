import React, { useCallback, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

// Control-character map: letter → Ctrl+letter byte
function ctrlChar(letter: string): string {
  return String.fromCharCode(letter.toUpperCase().charCodeAt(0) & 0x1f);
}

// Keys that are sent directly without a Ctrl modifier
const DIRECT_KEYS: Array<{ label: string; value: string }> = [
  { label: 'Esc', value: '\x1b' },
  { label: 'Tab', value: '\t' },
  { label: '↑',   value: '\x1b[A' },
  { label: '↓',   value: '\x1b[B' },
  { label: '←',   value: '\x1b[D' },
  { label: '→',   value: '\x1b[C' },
  { label: '|',   value: '|' },
  { label: '~',   value: '~' },
  { label: '/',   value: '/' },
  { label: '-',   value: '-' },
  { label: '[',   value: '[' },
  { label: ']',   value: ']' },
  { label: '`',   value: '`' },
  { label: "'",   value: "'" },
];

// Common Ctrl+key combos shown when Ctrl is sticky
const CTRL_KEYS: Array<{ label: string; key: string; hint?: string }> = [
  { label: 'C', key: 'C', hint: 'interrupt' },
  { label: 'D', key: 'D', hint: 'EOF' },
  { label: 'Z', key: 'Z', hint: 'suspend' },
  { label: 'A', key: 'A', hint: 'bol' },
  { label: 'E', key: 'E', hint: 'eol' },
  { label: 'K', key: 'K', hint: 'kill' },
  { label: 'L', key: 'L', hint: 'clear' },
  { label: 'R', key: 'R', hint: 'search' },
  { label: 'U', key: 'U', hint: 'cut' },
  { label: 'W', key: 'W', hint: 'del-w' },
];

interface Props {
  onKey: (data: string) => void;
}

export default function AccessoryBar({ onKey }: Props) {
  const [ctrlActive, setCtrlActive] = useState(false);

  const handleCtrlToggle = useCallback(() => {
    setCtrlActive((v) => !v);
  }, []);

  const handleCtrlKey = useCallback(
    (key: string) => {
      onKey(ctrlChar(key));
      setCtrlActive(false);
    },
    [onKey],
  );

  const handleDirect = useCallback(
    (value: string) => {
      onKey(value);
    },
    [onKey],
  );

  return (
    <View style={styles.container}>
      {/* Ctrl toggle — always visible on the left */}
      <Pressable
        style={[styles.key, styles.ctrlKey, ctrlActive && styles.ctrlActive]}
        onPress={handleCtrlToggle}
      >
        <Text style={[styles.keyLabel, ctrlActive && styles.ctrlActiveLabel]}>Ctrl</Text>
      </Pressable>

      <View style={styles.divider} />

      {/* When Ctrl is sticky: show Ctrl+key shortcuts */}
      {ctrlActive ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="always"
        >
          {CTRL_KEYS.map(({ label, key, hint }) => (
            <Pressable
              key={key}
              style={[styles.key, styles.ctrlComboKey]}
              onPress={() => handleCtrlKey(key)}
            >
              <Text style={styles.ctrlComboLabel}>^{label}</Text>
              {hint && <Text style={styles.keyHint}>{hint}</Text>}
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        /* Normal direct-send keys */
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="always"
        >
          {DIRECT_KEYS.map(({ label, value }) => (
            <Pressable
              key={label}
              style={styles.key}
              onPress={() => handleDirect(value)}
            >
              <Text style={styles.keyLabel}>{label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const BAR_BG = Platform.OS === 'ios' ? '#d1d3d9' : '#2c2c2c';
const KEY_BG = Platform.OS === 'ios' ? '#adb5bd' : '#3a3a3a';
const KEY_FG = Platform.OS === 'ios' ? '#000000' : '#d4d4d4';

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BAR_BG,
    paddingVertical: 4,
    paddingHorizontal: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(0,0,0,0.2)',
  },
  scrollContent: {
    paddingHorizontal: 2,
    alignItems: 'center',
    gap: 4,
  },
  key: {
    backgroundColor: KEY_BG,
    borderRadius: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 36,
    alignItems: 'center',
    justifyContent: 'center',
    // iOS shadow
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 0,
    elevation: 2,
  },
  keyLabel: {
    color: KEY_FG,
    fontSize: 14,
    fontWeight: '500',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  keyHint: {
    color: KEY_FG,
    fontSize: 8,
    opacity: 0.6,
    marginTop: 1,
  },
  ctrlKey: {
    backgroundColor: KEY_BG,
    minWidth: 46,
    marginHorizontal: 2,
  },
  ctrlActive: {
    backgroundColor: '#007acc',
  },
  ctrlActiveLabel: {
    color: '#ffffff',
  },
  ctrlComboKey: {
    minWidth: 44,
  },
  ctrlComboLabel: {
    color: KEY_FG,
    fontSize: 13,
    fontWeight: '600',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 24,
    backgroundColor: 'rgba(0,0,0,0.2)',
    marginHorizontal: 2,
  },
});
