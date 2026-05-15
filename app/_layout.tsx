import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

const DARK_SCREEN = {
  headerShown: false,
  contentStyle: { backgroundColor: '#1e1e1e' },
  animation: 'slide_from_right' as const,
};

export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={DARK_SCREEN}>
        <Stack.Screen name="index" />
        <Stack.Screen name="hosts/[id]" />
        <Stack.Screen name="(terminal)/[id]" options={{ animation: 'fade' }} />
        <Stack.Screen name="keys/index" />
        <Stack.Screen name="settings/index" />
      </Stack>
    </>
  );
}
