import { router } from 'expo-router';

import { live, useStore } from '@/lib/store';
import { ParaCategory } from '@/lib/types';
import { useColors } from '@/theme/theme';
import { Empty, IconButton, ListRow, Page, ProgressPie, TitleIcon } from '@/ui';

/** As pastas postas de lado. As tarefas feitas e os projetos concluídos estão no Registo. */
export default function Archive() {
  const c = useColors();
  const store = useStore();
  const folders = live(store.folders).filter((f) => f.category === ParaCategory.Archive);

  return (
    <Page title="Arquivo" icon={<TitleIcon name="archive" tint={c.textSecondary} />}>
      {folders.length > 0 && (
        <>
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
      {folders.length === 0 && <Empty icon="archive-outline" />}
    </Page>
  );
}
