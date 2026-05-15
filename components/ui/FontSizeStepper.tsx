import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

const MIN = 10;
const MAX = 24;

interface Props {
  value: number;
  onChange: (size: number) => void;
}

export default function FontSizeStepper({ value, onChange }: Props) {
  return (
    <View style={styles.row}>
      <Pressable
        style={[styles.btn, value <= MIN && styles.btnDisabled]}
        onPress={() => onChange(Math.max(MIN, value - 1))}
        disabled={value <= MIN}
      >
        <Text style={styles.btnText}>−</Text>
      </Pressable>

      <Text style={styles.value}>{value} pt</Text>

      <Pressable
        style={[styles.btn, value >= MAX && styles.btnDisabled]}
        onPress={() => onChange(Math.min(MAX, value + 1))}
        disabled={value >= MAX}
      >
        <Text style={styles.btnText}>＋</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  btn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#3e3e3e', alignItems: 'center', justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.3 },
  btnText: { color: '#d4d4d4', fontSize: 20, lineHeight: 22 },
  value: { color: '#d4d4d4', fontSize: 15, fontWeight: '600', minWidth: 50, textAlign: 'center' },
});
