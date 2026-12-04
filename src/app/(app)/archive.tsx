import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Dot, Empty, IconButton, Screen, Section, T, useIsWide } from '@/components/ui';
import { formatShortDate } from '@/lib/dates';
import { live, useStore } from '@/lib/store';
import { ParaCategory } from '@/lib/types';
import { space } from '@/theme/palette';
import { useColors } from '@/theme/theme';

/** O que já não puxa por ninguém: projetos arquivados e tarefas feitas. */
export default function Archive() {
  const c = useColors();
  const wide = useIsWide();
  const store = useStore();
  const folders = live(store.folders).filter((f) => f.category === ParaCategory.Archive);
  const done = store.tasks
    .filter((t) => !t.deleted_at && t.is_completed && !t.parent_id)
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))
    .slice(0, 100);

  return (
    <Screen title="Arquivo" back={wide ? undefined : () => router.navigate('/browse')}>
      <Section title="Pastas arquivadas" style={{ marginTop: space.sm }}>
        <Card padded={false} style={{ overflow: 'hidden' }}>
          {folders.length === 0 ? <Empty icon="archive-outline" title="Nada arquivado" /> : folders.map((f) => (
            <Pressable key={f.id} onPress={() => router.navigate(`/folder/${f.id}`)} style={[styles.row, { borderBottomColor: c.rowLine }]}>
              <Dot color={f.color_hex} />
              <T variant="row" tone="textRow" style={{ flex: 1 }}>{f.name}</T>
              <IconButton icon="arrow-undo-outline" label="Tirar do arquivo" size={16} onPress={() => store.updateFolder(f.id, { category: ParaCategory.Projects, is_archived: false })} />
            </Pressable>
          ))}
        </Card>
      </Section>
      <Section title="Tarefas feitas">
        <Card padded={false} style={{ overflow: 'hidden' }}>
          {done.length === 0 ? <Empty icon="checkmark-done-outline" title="Ainda nada feito" /> : done.map((t) => (
            <View key={t.id} style={[styles.row, { borderBottomColor: c.rowLine }]}>
              <T variant="row" tone="textMuted" style={{ flex: 1, textDecorationLine: 'line-through' }}>{t.title}</T>
              {t.completed_at && <T variant="caption" tone="textFaint">{formatShortDate(t.completed_at)}</T>}
              <IconButton icon="arrow-undo-outline" label="Reabrir" size={16} onPress={() => store.toggleTask(t)} />
            </View>
          ))}
        </Card>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 8, paddingHorizontal: space.md, borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 46 },
});
