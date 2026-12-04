import { router } from 'expo-router';
import { useEffect } from 'react';

import { relativeAge } from '@/lib/dates';
import { noteTitle, useStore } from '@/lib/store';
import type { TableName } from '@/lib/types';
import { useColors } from '@/theme/theme';
import { Empty, Icon, IconButton, ListRow, Page, Row, TitleIcon, useIsWide, type IconName } from '@/ui';

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

/** O que se apagou nos últimos trinta dias, e ainda volta. */
export default function Trash() {
  const c = useColors();
  const wide = useIsWide();
  const store = useStore();
  const items: { table: TableName; id: string; label: string; icon: IconName; deleted: string }[] = [
    ...store.tasks.filter((t) => t.deleted_at && !t.parent_id).map((t) => ({ table: 'tasks' as const, id: t.id, label: t.title || 'Sem título', icon: 'ellipse-outline' as const, deleted: t.deleted_at! })),
    ...store.notes.filter((n) => n.deleted_at).map((n) => ({ table: 'notes' as const, id: n.id, label: noteTitle(n), icon: 'document-text-outline' as const, deleted: n.deleted_at! })),
    ...store.folders.filter((f) => f.deleted_at).map((f) => ({ table: 'folders' as const, id: f.id, label: f.name || 'Sem nome', icon: 'folder-outline' as const, deleted: f.deleted_at! })),
  ].sort((a, b) => b.deleted.localeCompare(a.deleted));

  // Ao fim de trinta dias, sai de vez.
  const { purge } = store;
  useEffect(() => {
    const cutoff = Date.now() - THIRTY_DAYS;
    for (const item of items) if (new Date(item.deleted).getTime() < cutoff) purge(item.table, item.id);
  }, [items, purge]);

  return (
    <Page title="Lixo" icon={<TitleIcon name="trash" tint={c.textSecondary} />} subtitle="Fica 30 dias e depois sai de vez" back={wide ? undefined : { label: 'Pastas', onPress: () => router.navigate('/browse') }}>
      {items.map((item) => (
        <ListRow
          key={item.id}
          leading={<Icon name={item.icon} size={17} color="textTertiary" />}
          title={item.label}
          detail={`Apagado ${relativeAge(item.deleted)}`}
          trailing={
            <Row gap={1}>
              <IconButton icon="arrow-undo-outline" label="Recuperar" size={17} onPress={() => store.restore(item.table, item.id)} />
              <IconButton icon="close-circle-outline" label="Apagar de vez" color="danger" size={17} onPress={() => store.purge(item.table, item.id)} />
            </Row>
          }
        />
      ))}
      {items.length === 0 && <Empty icon="trash-outline" />}
    </Page>
  );
}
