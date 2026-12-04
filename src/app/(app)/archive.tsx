import { router } from 'expo-router';

import { formatShortDate } from '@/lib/dates';
import { live, useStore } from '@/lib/store';
import { ParaCategory } from '@/lib/types';
import { useColors } from '@/theme/theme';
import { tabular } from '@/theme/tokens';
import { Empty, IconButton, ListRow, Page, ProgressPie, Row, SectionHeader, Text, TitleIcon, useIsWide } from '@/ui';

/** O que já não puxa por ninguém: projetos arquivados e tarefas feitas. */
export default function Archive() {
  const c = useColors();
  const wide = useIsWide();
  const store = useStore();
  const folders = live(store.folders).filter((f) => f.category === ParaCategory.Archive);
  const done = store.tasks
    .filter((t) => !t.deleted_at && t.is_completed && !t.parent_id)
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))
    .slice(0, 200);

  return (
    <Page title="Arquivo" icon={<TitleIcon name="archive" tint={c.textSecondary} />} back={wide ? undefined : { label: 'Pastas', onPress: () => router.navigate('/browse') }}>
      {folders.length > 0 && (
        <>
          <SectionHeader title="Pastas" style={{ marginTop: 0 }} />
          {folders.map((f) => (
            <ListRow
              key={f.id}
              leading={<ProgressPie value={1} color={f.color_hex} size={16} />}
              title={f.name || 'Sem nome'}
              onPress={() => router.navigate(`/folder/${f.id}`)}
              trailing={<IconButton icon="arrow-undo-outline" label="Tirar do arquivo" size={16} color="textTertiary" onPress={() => store.updateFolder(f.id, { category: ParaCategory.Projects, is_archived: false })} />}
            />
          ))}
        </>
      )}
      <SectionHeader title="Registo" style={folders.length ? undefined : { marginTop: 0 }} />
      {done.map((t) => (
        <ListRow
          key={t.id}
          muted
          title={t.title || 'Sem título'}
          trailing={
            <Row gap={1}>
              {t.completed_at && <Text variant="meta" color="textTertiary" style={tabular}>{formatShortDate(t.completed_at)}</Text>}
              <IconButton icon="arrow-undo-outline" label="Reabrir" size={16} color="textTertiary" onPress={() => store.toggleTask(t)} />
            </Row>
          }
        />
      ))}
      {done.length === 0 && folders.length === 0 && <Empty icon="archive-outline" />}
    </Page>
  );
}
