import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import ThemePicker from '@/components/ui/ThemePicker';
import FontSizeStepper from '@/components/ui/FontSizeStepper';
import { getSettings, saveSettings, type Settings, type ThemeName, type CursorStyle } from '@/lib/storage/settingsStore';
import { isTelemetryEnabled, setTelemetryEnabled } from '@/lib/telemetry';

const CURSOR_STYLES: CursorStyle[] = ['block', 'bar', 'underline'];
const SCROLLBACK_OPTIONS = [500, 1000, 2000, 5000];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [telemetry, setTelemetry] = useState(false);

  useEffect(() => {
    getSettings().then(setSettings);
    isTelemetryEnabled().then(setTelemetry);
  }, []);

  const update = useCallback(async (patch: Partial<Settings>) => {
    if (!settings) return;
    const next = { ...settings, ...patch };
    setSettings(next);
    await saveSettings(next);
  }, [settings]);

  if (!settings) return null;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Text style={styles.back}>← Back</Text>
        </Pressable>
        <Text style={styles.title}>Settings</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: insets.bottom }}>
        <Section title="Appearance">
          <Row label="Theme">
            <ThemePicker
              value={settings.theme}
              onChange={(theme: ThemeName) => update({ theme })}
            />
          </Row>
          <Row label="Font size">
            <FontSizeStepper
              value={settings.fontSize}
              onChange={(fontSize) => update({ fontSize })}
            />
          </Row>
          <Row label="Cursor style">
            <View style={styles.segmented}>
              {CURSOR_STYLES.map((s) => (
                <Pressable
                  key={s}
                  style={[styles.segment, settings.cursorStyle === s && styles.segmentActive]}
                  onPress={() => update({ cursorStyle: s })}
                >
                  <Text style={[styles.segmentText, settings.cursorStyle === s && styles.segmentActiveText]}>
                    {s}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Row>
        </Section>

        <Section title="Terminal">
          <Row label="Scrollback lines">
            <View style={styles.segmented}>
              {SCROLLBACK_OPTIONS.map((n) => (
                <Pressable
                  key={n}
                  style={[styles.segment, settings.scrollback === n && styles.segmentActive]}
                  onPress={() => update({ scrollback: n })}
                >
                  <Text style={[styles.segmentText, settings.scrollback === n && styles.segmentActiveText]}>
                    {n >= 1000 ? `${n / 1000}k` : String(n)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Row>
        </Section>

        <Section title="Battery">
          <Row label="Keep screen awake during sessions">
            <Switch
              value={settings.wakeLock}
              onValueChange={(wakeLock) => update({ wakeLock })}
              trackColor={{ true: '#007acc' }}
            />
          </Row>
        </Section>

        <Section title="Privacy">
          <Row label="Send anonymous usage data">
            <Switch
              value={telemetry}
              onValueChange={async (v) => { setTelemetry(v); await setTelemetryEnabled(v); }}
              trackColor={{ true: '#007acc' }}
            />
          </Row>
        </Section>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.rowValue}>{children}</View>
    </View>
  );
}

const C = { bg: '#1e1e1e', surface: '#252526', border: '#3e3e3e', text: '#d4d4d4', muted: '#858585', accent: '#007acc' };

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: C.border,
  },
  title: { color: C.text, fontSize: 17, fontWeight: '600' },
  back: { color: C.accent, fontSize: 15, width: 60 },
  scroll: { flex: 1 },
  section: { marginTop: 24, paddingHorizontal: 16 },
  sectionTitle: { color: C.muted, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 },
  sectionBody: { borderRadius: 8, overflow: 'hidden', backgroundColor: C.surface, borderWidth: 1, borderColor: C.border },
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    flexWrap: 'wrap', gap: 8,
    paddingHorizontal: 14, paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border,
  },
  rowLabel: { color: C.text, fontSize: 14, flex: 1, minWidth: 120 },
  rowValue: { alignItems: 'flex-end' },
  segmented: {
    flexDirection: 'row',
    borderWidth: 1, borderColor: C.border, borderRadius: 6, overflow: 'hidden',
  },
  segment: { paddingHorizontal: 12, paddingVertical: 6, alignItems: 'center' },
  segmentActive: { backgroundColor: C.accent },
  segmentText: { color: C.muted, fontSize: 13 },
  segmentActiveText: { color: '#fff', fontWeight: '600' },
});
