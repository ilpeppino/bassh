import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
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
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import type { SSHKeyMetadata } from '@/types/SSHKey';
import { getAllKeys, saveKeyMetadata, deleteKey } from '@/lib/storage/keyStore';
import { savePrivateKey } from '@/lib/storage/keychain';
import { generateEd25519KeyPair } from '@/lib/crypto/sshKeygen';

type Panel = 'list' | 'generate' | 'import';

export default function KeyManagerScreen() {
  const [keys, setKeys] = useState<SSHKeyMetadata[]>([]);
  const [panel, setPanel] = useState<Panel>('list');
  const [newName, setNewName] = useState('');
  const [importPem, setImportPem] = useState('');
  const [busy, setBusy] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setKeys(await getAllKeys());
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const handleGenerate = useCallback(async () => {
    const name = newName.trim() || 'bassh key';
    setBusy(true);
    try {
      const { privatePem, authorizedKey } = generateEd25519KeyPair(name);
      const id = crypto.randomUUID();
      const meta: SSHKeyMetadata = {
        id,
        name,
        type: 'ed25519',
        publicKey: authorizedKey,
        createdAt: Date.now(),
        hasPassphrase: false,
      };
      await savePrivateKey(id, privatePem);
      await saveKeyMetadata(meta);
      setNewName('');
      setPanel('list');
      await reload();
      Alert.alert(
        'Key generated',
        `"${name}" was created.\n\nCopy the public key and add it to ~/.ssh/authorized_keys on your server.`,
      );
    } finally {
      setBusy(false);
    }
  }, [newName, reload]);

  const handleImport = useCallback(async () => {
    const pem = importPem.trim();
    if (!pem.startsWith('-----BEGIN')) {
      Alert.alert('Invalid key', 'Paste a valid PEM private key.');
      return;
    }
    const name = newName.trim() || 'Imported key';
    setBusy(true);
    try {
      const id = crypto.randomUUID();
      // For imported keys we store the PEM directly;
      // public key extraction would require Rust crypto (M2).
      const meta: SSHKeyMetadata = {
        id,
        name,
        type: 'ed25519',
        publicKey: '(imported — public key not extracted)',
        createdAt: Date.now(),
        hasPassphrase: false,
      };
      await savePrivateKey(id, pem);
      await saveKeyMetadata(meta);
      setImportPem('');
      setNewName('');
      setPanel('list');
      await reload();
    } finally {
      setBusy(false);
    }
  }, [importPem, newName, reload]);

  const handleDelete = useCallback(async (k: SSHKeyMetadata) => {
    Alert.alert('Delete key', `Remove "${k.name}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await deleteKey(k.id); reload(); } },
    ]);
  }, [reload]);

  const handleCopyPublic = useCallback(async (k: SSHKeyMetadata) => {
    await Clipboard.setStringAsync(k.publicKey);
    Alert.alert('Copied', 'Public key copied to clipboard.\n\nPaste it into ~/.ssh/authorized_keys on your server.');
  }, []);

  if (panel === 'generate') {
    return (
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Header title="Generate Key" onBack={() => setPanel('list')} />
        <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.section}>
            <Text style={styles.label}>Key name</Text>
            <TextInput
              style={styles.input}
              value={newName}
              onChangeText={setNewName}
              placeholder="My MacBook key"
              placeholderTextColor="#555"
              autoFocus
            />
            <Text style={styles.hint}>An Ed25519 key pair will be generated on-device. The private key is stored in your iOS Keychain and never leaves your device.</Text>
            <Pressable style={[styles.primaryBtn, busy && styles.disabled]} onPress={handleGenerate} disabled={busy}>
              <Text style={styles.primaryBtnText}>{busy ? 'Generating…' : 'Generate Ed25519 Key'}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  if (panel === 'import') {
    return (
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Header title="Import Key" onBack={() => setPanel('list')} />
        <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.section}>
            <Text style={styles.label}>Key name</Text>
            <TextInput style={styles.input} value={newName} onChangeText={setNewName} placeholder="Imported key" placeholderTextColor="#555" />
            <Text style={styles.label}>Private key (PEM)</Text>
            <TextInput
              style={[styles.input, styles.pemInput]}
              value={importPem}
              onChangeText={setImportPem}
              placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
              placeholderTextColor="#555"
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
            />
            <Pressable style={[styles.primaryBtn, busy && styles.disabled]} onPress={handleImport} disabled={busy}>
              <Text style={styles.primaryBtnText}>{busy ? 'Importing…' : 'Import'}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <View style={styles.container}>
      <Header title="SSH Keys" onBack={() => router.back()} />
      <View style={styles.toolbar}>
        <Pressable style={styles.toolbarBtn} onPress={() => setPanel('generate')}>
          <Text style={styles.toolbarBtnText}>＋ Generate</Text>
        </Pressable>
        <Pressable style={styles.toolbarBtn} onPress={() => setPanel('import')}>
          <Text style={styles.toolbarBtnText}>↓ Import</Text>
        </Pressable>
      </View>

      <FlatList
        data={keys}
        keyExtractor={(k) => k.id}
        renderItem={({ item }) => (
          <View>
            <Pressable style={styles.keyRow} onPress={() => setExpandedId(expandedId === item.id ? null : item.id)}>
              <View style={styles.keyMain}>
                <Text style={styles.keyName}>{item.name}</Text>
                <Text style={styles.keyMeta}>
                  {item.type} · {new Date(item.createdAt).toLocaleDateString()}
                </Text>
              </View>
              <Text style={styles.chevron}>{expandedId === item.id ? '▲' : '▼'}</Text>
            </Pressable>

            {expandedId === item.id && (
              <View style={styles.keyDetail}>
                <Text style={styles.pubKeyText} selectable>{item.publicKey}</Text>
                <View style={styles.detailActions}>
                  <Pressable style={styles.detailBtn} onPress={() => handleCopyPublic(item)}>
                    <Text style={styles.detailBtnText}>Copy public key</Text>
                  </Pressable>
                  <Pressable style={[styles.detailBtn, styles.deleteBtn]} onPress={() => handleDelete(item)}>
                    <Text style={[styles.detailBtnText, styles.deleteBtnText]}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No keys yet. Generate one to get started.</Text>
          </View>
        }
      />
    </View>
  );
}

function Header({ title, onBack }: { title: string; onBack: () => void }) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      <Pressable onPress={onBack} hitSlop={8}>
        <Text style={styles.backText}>← Back</Text>
      </Pressable>
      <Text style={styles.title}>{title}</Text>
      <View style={{ width: 60 }} />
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
  title: { color: C.text, fontSize: 17, fontWeight: '600' },
  backText: { color: C.accent, fontSize: 15, width: 60 },
  toolbar: { flexDirection: 'row', gap: 8, padding: 12, borderBottomWidth: 1, borderBottomColor: C.border },
  toolbarBtn: { flex: 1, padding: 10, borderRadius: 6, borderWidth: 1, borderColor: C.accent, alignItems: 'center' },
  toolbarBtnText: { color: C.accent, fontSize: 14, fontWeight: '600' },
  keyRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: C.border,
  },
  keyMain: { flex: 1 },
  keyName: { color: C.text, fontSize: 15, fontWeight: '600' },
  keyMeta: { color: C.muted, fontSize: 12, fontFamily: MONO, marginTop: 2 },
  chevron: { color: C.muted, fontSize: 12 },
  keyDetail: { backgroundColor: C.surface, padding: 12, borderBottomWidth: 1, borderBottomColor: C.border },
  pubKeyText: { color: C.muted, fontSize: 11, fontFamily: MONO, marginBottom: 10 },
  detailActions: { flexDirection: 'row', gap: 8 },
  detailBtn: { flex: 1, padding: 8, borderRadius: 5, borderWidth: 1, borderColor: C.border, alignItems: 'center' },
  detailBtnText: { color: C.text, fontSize: 13 },
  deleteBtn: { borderColor: C.red },
  deleteBtnText: { color: C.red },
  empty: { padding: 32, alignItems: 'center' },
  emptyText: { color: C.muted, fontSize: 14, textAlign: 'center' },
  scroll: { flex: 1 },
  section: { padding: 16 },
  label: { color: C.muted, fontSize: 12, marginBottom: 4, marginTop: 12 },
  input: {
    backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 6,
    color: C.text, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15,
    fontFamily: MONO, marginBottom: 8,
  },
  pemInput: { height: 120, textAlignVertical: 'top' },
  hint: { color: C.muted, fontSize: 12, lineHeight: 18, marginBottom: 16 },
  primaryBtn: { backgroundColor: C.accent, borderRadius: 6, padding: 14, alignItems: 'center', marginTop: 8 },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.5 },
});
