import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ThemeName } from '@/lib/storage/settingsStore';

const THEMES: Array<{ name: ThemeName; label: string; bg: string; fg: string }> = [
  { name: 'dark',      label: 'Dark',      bg: '#1e1e1e', fg: '#d4d4d4' },
  { name: 'light',     label: 'Light',     bg: '#ffffff', fg: '#333333' },
  { name: 'solarized', label: 'Solarized', bg: '#002b36', fg: '#839496' },
  { name: 'dracula',   label: 'Dracula',   bg: '#282a36', fg: '#f8f8f2' },
];

interface Props {
  value: ThemeName;
  onChange: (theme: ThemeName) => void;
}

export default function ThemePicker({ value, onChange }: Props) {
  return (
    <View style={styles.row}>
      {THEMES.map((t) => (
        <Pressable
          key={t.name}
          style={[styles.chip, { backgroundColor: t.bg }, value === t.name && styles.chipActive]}
          onPress={() => onChange(t.name)}
        >
          <Text style={[styles.chipText, { color: t.fg }]}>{t.label}</Text>
          {value === t.name && <Text style={[styles.check, { color: t.fg }]}>✓</Text>}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  chipActive: { borderColor: '#007acc' },
  chipText: { fontSize: 13, fontWeight: '500' },
  check: { fontSize: 12 },
});
