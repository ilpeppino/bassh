// Opt-in anonymous telemetry stub.
// Replace the body of `send` with a real provider (PostHog, Amplitude, etc.)
// once telemetry consent is wired up in Settings.
//
// Rules enforced here:
//  - Never log terminal content, passwords, private keys, or passphrases.
//  - Never log hostnames or usernames.
//  - Only log feature-usage events with anonymous counts.

import AsyncStorage from '@react-native-async-storage/async-storage';

const OPT_IN_KEY = '@bassh/telemetry_optin';

export async function isTelemetryEnabled(): Promise<boolean> {
  const v = await AsyncStorage.getItem(OPT_IN_KEY);
  return v === '1';
}

export async function setTelemetryEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(OPT_IN_KEY, enabled ? '1' : '0');
}

export type TelemetryEvent =
  | 'session_started'
  | 'session_ended'
  | 'key_generated'
  | 'key_imported'
  | 'reconnect_attempted'
  | 'onboarding_completed';

export async function track(event: TelemetryEvent, _props?: Record<string, string | number | boolean>): Promise<void> {
  if (!(await isTelemetryEnabled())) return;
  // TODO: replace with actual provider SDK call
  // e.g. posthog.capture(event, props);
}
