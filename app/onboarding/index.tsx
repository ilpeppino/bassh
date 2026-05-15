import React, { useCallback, useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewToken,
} from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const ONBOARDING_DONE_KEY = '@bassh/onboarding_done';

const { width: W } = Dimensions.get('window');

const SLIDES = [
  {
    key: 'welcome',
    title: 'Your terminal,\nalways in your pocket',
    body: 'bassh connects directly to your own machines — Mac, server, NAS, Raspberry Pi — over SSH. Your keys never leave your device.',
    icon: '⌨️',
  },
  {
    key: 'network',
    title: 'Use a private network',
    body: 'For the safest access, connect your phone and computer to the same private network — or use Tailscale (free) to reach any machine from anywhere without opening firewall ports.',
    icon: '🔒',
    action: { label: 'Get Tailscale (free)', url: 'https://tailscale.com/download' },
  },
  {
    key: 'keys',
    title: 'Use SSH keys',
    body: 'SSH keys are more secure than passwords. bassh can generate an Ed25519 key pair on your device. Copy the public key to your server once, and you\'re done.',
    icon: '🗝️',
  },
];

export default function OnboardingScreen() {
  const [index, setIndex] = useState(0);
  const listRef = useRef<FlatList>(null);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      if (viewableItems[0]) setIndex(viewableItems[0].index ?? 0);
    },
    [],
  );

  const goNext = useCallback(() => {
    if (index < SLIDES.length - 1) {
      listRef.current?.scrollToIndex({ index: index + 1, animated: true });
    }
  }, [index]);

  const finish = useCallback(async () => {
    await AsyncStorage.setItem(ONBOARDING_DONE_KEY, '1');
    router.replace('/');
  }, []);

  const isLast = index === SLIDES.length - 1;

  return (
    <View style={styles.container}>
      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(s) => s.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={{ itemVisiblePercentThreshold: 50 }}
        renderItem={({ item }) => (
          <View style={styles.slide}>
            <Text style={styles.icon}>{item.icon}</Text>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body}>{item.body}</Text>
            {item.action && (
              <Pressable style={styles.linkBtn}>
                <Text style={styles.linkText}>{item.action.label} →</Text>
              </Pressable>
            )}
          </View>
        )}
      />

      {/* Dots */}
      <View style={styles.dots}>
        {SLIDES.map((_, i) => (
          <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
        ))}
      </View>

      {/* Navigation */}
      <View style={styles.nav}>
        <Pressable onPress={finish} hitSlop={8}>
          <Text style={styles.skip}>Skip</Text>
        </Pressable>
        <Pressable
          style={[styles.nextBtn, isLast && styles.finishBtn]}
          onPress={isLast ? finish : goNext}
        >
          <Text style={styles.nextBtnText}>{isLast ? 'Get started' : 'Next'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const C = { bg: '#1e1e1e', text: '#d4d4d4', muted: '#858585', accent: '#007acc' };
const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  slide: {
    width: W,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
  },
  icon: { fontSize: 64, marginBottom: 28 },
  title: {
    color: C.text,
    fontSize: 26,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 34,
    fontFamily: MONO,
  },
  body: {
    color: C.muted,
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 20,
  },
  linkBtn: { marginTop: 8 },
  linkText: { color: C.accent, fontSize: 15 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 20 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3e3e3e' },
  dotActive: { backgroundColor: C.accent, width: 20 },
  nav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingBottom: Platform.OS === 'ios' ? 40 : 24,
  },
  skip: { color: C.muted, fontSize: 15 },
  nextBtn: {
    backgroundColor: C.accent,
    paddingHorizontal: 28,
    paddingVertical: 13,
    borderRadius: 10,
  },
  finishBtn: { backgroundColor: '#0dbc79' },
  nextBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
