import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Empty, IconButton, Screen, T, useIsWide } from '@/components/ui';
import { relativeAge } from '@/lib/dates';
import { noteTitle, useStore } from '@/lib/store';
import type { TableName } from '@/lib/types';
import { space } from '@/theme/palette';
import { useColors } from '@/theme/theme';

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

/** O que se apagou nos últimos trinta dias, e ainda volta. */
export default function Trash() {
  const c = useColors();
  const wide = useIsWide();
  const store = useStore();
  const items: { table: TableName; id: string; label: string; icon: 'checkbox-outline' | 'document-text-outline' | 'folder-outline'; deleted: string }[] = [
    ...store.tasks.filter((t) => t.deleted_at).map((t) => ({ table: 'tasks' as const, id: t.id, label: t.title, icon: 'checkbox-outline' as const, deleted: t.deleted_at! })),
    ...store.notes.filter((n) => n.deleted_at).map((n) => ({ table: 'notes' as const, id: n.id, label: noteTitle(n), icon: 'document-text-outline' as const, deleted: n.deleted_at! })),
    ...store.folders.filter((f) => f.deleted_at).map((f) => ({ table: 'folders' as const, id: f.id, label: f.name || 'Sem nome', icon: 'folder-outline' as const, deleted: f.deleted_at! })),
  ].sort((a, b) => b.deleted.localeCompare(a.deleted));

  // Ao fim de trinta dias, sai de vez — como na app Swift.
  const { purge } = store;
  useEffect(() => {
    const cutoff = Date.now() - THIRTY_DAYS;
    for (const item of items) if (new Date(item.deleted).getTime() < cutoff) purge(item.table, item.id);
  }, [items, purge]);

  return (
    <Screen title="Lixo" subtitle="Fica aqui 30 dias e depois sai de vez" back={wide ? undefined : () => router.navigate('/browse')}>
      <Card padded={false} style={{ overflow: 'hidden', marginTop: space.sm }}>
        {items.length === 0 ? <Empty icon="trash-outline" title="O lixo está vazio" /> : items.map((item) => (
          <View key={item.id} style={[styles.row, { borderBottomColor: c.rowLine }]}>
            <Ionicons name={item.icon} size={16} color={c.textMuted} />
            <View style={{ flex: 1 }}>
              <T variant="row" tone="textRow" numberOfLines={1}>{item.label || 'Sem título'}</T>
              <T variant="caption" tone="textFaint">Apagado {relativeAge(item.deleted)}</T>
            </View>
            <IconButton icon="arrow-undo-outline" label="Recuperar" size={17} onPress={() => store.restore(item.table, item.id)} />
            <IconButton icon="close-circle-outline" label="Apagar de vez" tone="overdue" size={17} onPress={() => store.purge(item.table, item.id)} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 8, paddingHorizontal: space.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
