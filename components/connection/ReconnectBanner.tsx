import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

interface Props {
  visible: boolean;
  attemptsLeft: number;
  countdown: number; // seconds until next retry
  onReconnect: () => void;
  onDismiss: () => void;
}

export default function ReconnectBanner({
  visible,
  attemptsLeft,
  countdown,
  onReconnect,
  onDismiss,
}: Props) {
  const slideY = useRef(new Animated.Value(-60)).current;

  useEffect(() => {
    Animated.spring(slideY, {
      toValue: visible ? 0 : -60,
      useNativeDriver: true,
      tension: 100,
      friction: 12,
    }).start();
  }, [visible, slideY]);

  if (!visible) return null;

  return (
    <Animated.View style={[styles.banner, { transform: [{ translateY: slideY }] }]}>
      <View style={styles.left}>
        <Text style={styles.title}>Connection lost</Text>
        <Text style={styles.sub}>
          {attemptsLeft > 0
            ? `Retrying in ${countdown}s (${attemptsLeft} attempt${attemptsLeft !== 1 ? 's' : ''} left)`
            : 'All retries exhausted'}
        </Text>
      </View>
      <View style={styles.actions}>
        <Pressable style={styles.retryBtn} onPress={onReconnect} hitSlop={8}>
          <Text style={styles.retryText}>Retry now</Text>
        </Pressable>
        <Pressable onPress={onDismiss} hitSlop={8}>
          <Text style={styles.dismiss}>✕</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#3a2000',
    borderBottomWidth: 1,
    borderBottomColor: '#e5a310',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  left: { flex: 1 },
  title: { color: '#e5a310', fontSize: 13, fontWeight: '600' },
  sub: { color: '#9e7000', fontSize: 11, marginTop: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  retryBtn: {
    backgroundColor: '#e5a310',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 5,
  },
  retryText: { color: '#1e1e1e', fontSize: 12, fontWeight: '700' },
  dismiss: { color: '#858585', fontSize: 16 },
});
