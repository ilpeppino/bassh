import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import type { HostConfig, AuthMethod } from '@/types/Host';
import type { SSHKeyMetadata } from '@/types/SSHKey';
import { getHost, saveHost, deleteHost } from '@/lib/storage/hostStore';
import { getAllKeys } from '@/lib/storage/keyStore';
import { savePassword, deletePassword } from '@/lib/storage/keychain';

function randomId() {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return uuid;

  return `host-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function HostFormScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const isNew = id === 'new';

  const [name, setName] = useState('');
  const [hostname, setHostname] = useState('');
  const [port, setPort] = useState('22');
  const [username, setUsername] = useState('');
  const [authType, setAuthType] = useState<'password' | 'key'>('password');
  const [password, setPassword] = useState('');
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null);
  const [keys, setKeys] = useState<SSHKeyMetadata[]>([]);
  const [saving, setSaving] = useState(false);

  // Load existing host data and available SSH keys
  useEffect(() => {
    getAllKeys().then(setKeys);
    if (!isNew) {
      getHost(id).then((host) => {
        if (!host) return;
        setName(host.name);
        setHostname(host.hostname);
        setPort(String(host.port));
        setUsername(host.username);
        if (host.auth.type === 'key') {
          setAuthType('key');
          setSelectedKeyId(host.auth.keyId);
        }
        // Note: password is not loaded back — user must re-enter to change it
      });
    }
  }, [id, isNew]);

  const handleSave = useCallback(async () => {
    if (!hostname.trim() || !username.trim()) {
      Alert.alert('Missing fields', 'Hostname and username are required.');
      return;
    }

    setSaving(true);
    try {
      const hostId = isNew ? randomId() : id;
      const auth: AuthMethod =
        authType === 'key' && selectedKeyId
          ? { type: 'key', keyId: selectedKeyId }
          : { type: 'password' };

      const host: HostConfig = {
        id: hostId,
        name: name.trim() || hostname.trim(),
        hostname: hostname.trim(),
        port: parseInt(port, 10) || 22,
        username: username.trim(),
        auth,
      };

      await saveHost(host);

      if (authType === 'password' && password) {
        await savePassword(hostId, password);
      }

      router.back();
    } catch (error) {
      console.error('Failed to save host', error);
      Alert.alert(
        'Could not save host',
        error instanceof Error ? error.message : 'An unexpected error occurred while saving.',
      );
    } finally {
      setSaving(false);
    }
  }, [id, isNew, name, hostname, port, username, authType, password, selectedKeyId]);

  const handleDelete = useCallback(async () => {
    Alert.alert('Delete host', `Remove "${name || hostname}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteHost(id);
          await deletePassword(id);
          router.back();
        },
      },
    ]);
  }, [id, name, hostname]);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable
          style={[styles.headerAction, styles.headerActionLeft]}
          onPress={() => router.back()}
          hitSlop={8}
        >
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          {isNew ? 'Add Host' : 'Edit Host'}
        </Text>
        <Pressable
          style={[styles.headerAction, styles.headerActionRight]}
          onPress={handleSave}
          disabled={saving}
          hitSlop={8}
        >
          <Text style={[styles.saveText, saving && styles.disabled]}>
            {saving ? 'Saving…' : 'Save'}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom }}
      >
        <Section title="Connection">
          <Field label="Display name" value={name} onChangeText={setName} placeholder="My Mac" />
          <Field
            label="Hostname / IP"
            value={hostname}
            onChangeText={setHostname}
            placeholder="192.168.1.10 or myhost.tail.ts.net"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Field
            label="Port"
            value={port}
            onChangeText={setPort}
            placeholder="22"
            keyboardType="numeric"
          />
          <Field
            label="Username"
            value={username}
            onChangeText={setUsername}
            placeholder="alice"
            autoCapitalize="none"
            autoCorrect={false}
          />
        </Section>

        <Section title="Authentication">
          <View style={styles.segmented}>
            {(['password', 'key'] as const).map((t) => (
              <Pressable
                key={t}
                style={[styles.segment, authType === t && styles.segmentActive]}
                onPress={() => setAuthType(t)}
              >
                <Text style={[styles.segmentText, authType === t && styles.segmentTextActive]}>
                  {t === 'password' ? 'Password' : 'SSH Key'}
                </Text>
              </Pressable>
            ))}
          </View>

          {authType === 'password' ? (
            <Field
              label={isNew ? 'Password' : 'New password (leave blank to keep)'}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••••"
            />
          ) : (
            <View style={styles.keyPicker}>
              {keys.length === 0 ? (
                <View>
                  <Text style={styles.noKeys}>No SSH keys found.</Text>
                  <Pressable onPress={() => router.push('/keys')} style={styles.linkBtn}>
                    <Text style={styles.linkText}>→ Generate or import a key</Text>
                  </Pressable>
                </View>
              ) : (
                keys.map((k) => (
                  <Pressable
                    key={k.id}
                    style={[styles.keyRow, selectedKeyId === k.id && styles.keyRowActive]}
                    onPress={() => setSelectedKeyId(k.id)}
                  >
                    <Text style={styles.keyName}>{k.name}</Text>
                    <Text style={styles.keyType}>{k.type}</Text>
                  </Pressable>
                ))
              )}
            </View>
          )}
        </Section>

        {!isNew && (
          <Pressable style={styles.deleteRow} onPress={handleDelete}>
            <Text style={styles.deleteText}>Delete Host</Text>
          </Pressable>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  autoCapitalize,
  autoCorrect,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences';
  autoCorrect?: boolean;
  keyboardType?: 'default' | 'numeric';
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#555"
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize ?? 'sentences'}
        autoCorrect={autoCorrect ?? true}
        keyboardType={keyboardType ?? 'default'}
      />
    </View>
  );
}

const C = { bg: '#1e1e1e', surface: '#252526', border: '#3e3e3e', text: '#d4d4d4', muted: '#858585', accent: '#007acc', red: '#cd3131' };
const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: C.border,
  },
  headerAction: {
    minHeight: 44,
    justifyContent: 'center',
    zIndex: 1,
  },
  headerActionLeft: { width: 88, alignItems: 'flex-start' },
  headerActionRight: { width: 88, alignItems: 'flex-end' },
  title: {
    color: C.text,
    flex: 1,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  backText: { color: C.accent, fontSize: 15 },
  saveText: { color: C.accent, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.4 },
  scroll: { flex: 1 },
  section: { marginTop: 24, paddingHorizontal: 16 },
  sectionTitle: { color: C.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 },
  field: { marginBottom: 12 },
  label: { color: C.muted, fontSize: 12, marginBottom: 4 },
  input: {
    backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 6,
    color: C.text, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15,
    fontFamily: MONO,
  },
  segmented: { flexDirection: 'row', borderWidth: 1, borderColor: C.border, borderRadius: 6, overflow: 'hidden', marginBottom: 12 },
  segment: { flex: 1, paddingVertical: 8, alignItems: 'center' },
  segmentActive: { backgroundColor: C.accent },
  segmentText: { color: C.muted, fontSize: 14 },
  segmentTextActive: { color: '#fff', fontWeight: '600' },
  keyPicker: { gap: 8 },
  keyRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 12, borderRadius: 6, borderWidth: 1, borderColor: C.border, backgroundColor: C.surface,
  },
  keyRowActive: { borderColor: C.accent },
  keyName: { color: C.text, fontSize: 14 },
  keyType: { color: C.muted, fontSize: 12, fontFamily: MONO },
  noKeys: { color: C.muted, fontSize: 14, marginBottom: 8 },
  linkBtn: { paddingVertical: 4 },
  linkText: { color: C.accent, fontSize: 14 },
  deleteRow: {
    marginTop: 32, marginHorizontal: 16, padding: 14, borderRadius: 6,
    borderWidth: 1, borderColor: C.red, alignItems: 'center',
  },
  deleteText: { color: C.red, fontSize: 15, fontWeight: '600' },
});
