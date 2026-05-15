import { useEffect, useState } from 'react';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ONBOARDING_DONE_KEY } from './onboarding/index';

const DARK_SCREEN = {
  headerShown: false,
  contentStyle: { backgroundColor: '#1e1e1e' },
  animation: 'slide_from_right' as const,
};

export default function RootLayout() {
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(ONBOARDING_DONE_KEY).then((done) => {
      if (!done) {
        router.replace('/onboarding');
      }
      setChecked(true);
    });
  }, []);

  if (!checked) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack screenOptions={DARK_SCREEN}>
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding/index" options={{ gestureEnabled: false }} />
        <Stack.Screen name="hosts/[id]" />
        <Stack.Screen name="(terminal)/[id]" options={{ animation: 'fade' }} />
        <Stack.Screen name="keys/index" />
        <Stack.Screen name="settings/index" />
      </Stack>
    </SafeAreaProvider>
  );
}
