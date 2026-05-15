import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import type { HostConfig } from '@/types/Host';
import { getAllHosts, deleteHost } from '@/lib/storage/hostStore';

function HostRow({
  host,
  onConnect,
  onEdit,
  onDelete,
}: {
  host: HostConfig;
  onConnect: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <Pressable style={styles.row} onPress={onConnect} onLongPress={onEdit}>
      <View style={styles.rowMain}>
        <Text style={styles.rowName}>{host.name}</Text>
        <Text style={styles.rowAddr}>
          {host.username}@{host.hostname}:{host.port}
        </Text>
        {host.lastConnectedAt ? (
          <Text style={styles.rowMeta}>
            Last: {new Date(host.lastConnectedAt).toLocaleDateString()}
          </Text>
        ) : null}
      </View>
      <View style={styles.rowActions}>
        <Pressable style={styles.actionBtn} onPress={onEdit} hitSlop={8}>
          <Text style={styles.actionText}>Edit</Text>
        </Pressable>
        <Pressable
          style={[styles.actionBtn, styles.deleteBtn]}
          onPress={onDelete}
          hitSlop={8}
        >
          <Text style={[styles.actionText, styles.deleteText]}>Delete</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

function EmptyState() {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>No hosts yet</Text>
      <Text style={styles.emptyBody}>
        Tap the + button to add your first server.
      </Text>
    </View>
  );
}

export default function HostListScreen() {
  const insets = useSafeAreaInsets();
  const [hosts, setHosts] = useState<HostConfig[]>([]);

  const reload = useCallback(async () => {
    const all = await getAllHosts();
    setHosts(all.sort((a, b) => (b.lastConnectedAt ?? 0) - (a.lastConnectedAt ?? 0)));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Reload whenever we navigate back to this screen via focus events
  // (expo-router v3+ provides useFocusEffect via @react-navigation/native)
  useEffect(() => {
    reload();
  }, [reload]);

  const handleDelete = useCallback(
    async (id: string) => {
      await deleteHost(id);
      reload();
    },
    [reload],
  );

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.title}>bassh</Text>
        <View style={styles.headerActions}>
          <Pressable
            style={styles.headerBtn}
            onPress={() => router.push('/settings')}
            hitSlop={8}
          >
            <Text style={styles.headerBtnText}>⚙</Text>
          </Pressable>
          <Pressable
            style={styles.headerBtn}
            onPress={() => router.push('/keys')}
            hitSlop={8}
          >
            <Text style={styles.headerBtnText}>Keys</Text>
          </Pressable>
          <Pressable
            style={[styles.headerBtn, styles.addBtn]}
            onPress={() => router.push('/hosts/new')}
            hitSlop={8}
          >
            <Text style={styles.addBtnText}>＋</Text>
          </Pressable>
        </View>
      </View>

      <FlatList
        data={hosts}
        keyExtractor={(h) => h.id}
        renderItem={({ item }) => (
          <HostRow
            host={item}
            onConnect={() => router.push(`/(terminal)/${item.id}`)}
            onEdit={() => router.push(`/hosts/${item.id}`)}
            onDelete={() => handleDelete(item.id)}
          />
        )}
        ListEmptyComponent={<EmptyState />}
        contentContainerStyle={[
          hosts.length === 0 ? styles.emptyContainer : undefined,
          { paddingBottom: insets.bottom },
        ]}
      />
    </View>
  );
}

const C = { bg: '#1e1e1e', surface: '#252526', border: '#3e3e3e', text: '#d4d4d4', muted: '#858585', accent: '#007acc', red: '#cd3131' };
const MONO = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  title: { color: C.text, fontSize: 22, fontWeight: '700', fontFamily: MONO },
  headerActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  headerBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: C.border,
  },
  headerBtnText: { color: C.text, fontSize: 13 },
  addBtn: { backgroundColor: C.accent, borderColor: C.accent },
  addBtnText: { color: '#fff', fontSize: 18, lineHeight: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  rowMain: { flex: 1 },
  rowName: { color: C.text, fontSize: 15, fontWeight: '600' },
  rowAddr: { color: C.muted, fontSize: 12, fontFamily: MONO, marginTop: 2 },
  rowMeta: { color: C.muted, fontSize: 11, marginTop: 2 },
  rowActions: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: C.border,
  },
  actionText: { color: C.text, fontSize: 12 },
  deleteBtn: { borderColor: C.red },
  deleteText: { color: C.red },
  emptyContainer: { flex: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyTitle: { color: C.text, fontSize: 18, fontWeight: '600', marginBottom: 8 },
  emptyBody: { color: C.muted, fontSize: 14, textAlign: 'center' },
});
