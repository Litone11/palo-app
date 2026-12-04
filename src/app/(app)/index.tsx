import { router } from 'expo-router';
import { useWindowDimensions, View } from 'react-native';

import { useOpenTask } from '@/components/Shell';
import { QuickAdd, TaskRow } from '@/components/tasks';
import { formatDue, inSmartList, monthLong, relativeAge } from '@/lib/dates';
import { folderTasks, progress } from '@/lib/folders';
import { byDue, byOrder, live, noteExcerpt, noteTitle, useStore } from '@/lib/store';
import { ParaCategory } from '@/lib/types';
import { space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Empty, Icon, IconButton, ListRow, Page, ProgressPie, SectionHeader, Text } from '@/ui';

const weekdays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

function greeting(d: Date) {
  const h = d.getHours();
  return h < 6 ? 'Boa noite' : h < 13 ? 'Bom dia' : h < 20 ? 'Boa tarde' : 'Boa noite';
}

/** Onde se aterra: o que é para hoje, os projetos em curso e as notas recentes. */
export default function Dashboard() {
  const c = useColors();
  // Duas colunas só quando cabem as duas com folga, depois da sidebar.
  const twoColumns = useWindowDimensions().width >= 1180;
  const openTask = useOpenTask();
  const { tasks, folders, notes, addNote } = useStore();
  const now = new Date();

  const today = tasks.filter((t) => inSmartList(t, 'today', now)).sort(byDue);
  const overdue = tasks.filter((t) => inSmartList(t, 'overdue', now)).length;
  const upcoming = tasks.filter((t) => inSmartList(t, 'upcoming', now) && !inSmartList(t, 'today', now)).sort(byDue).slice(0, 6);
  const projects = live(folders).filter((f) => f.category === ParaCategory.Projects).sort(byOrder);
  const recentNotes = live(notes).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 5);
  const doneToday = tasks.filter((t) => t.completed_at && new Date(t.completed_at).toDateString() === now.toDateString()).length;

  // O resumo do dia numa linha, em vez de quatro cartões com números.
  const summary = [
    `${weekdays[now.getDay()]}, ${now.getDate()} de ${monthLong[now.getMonth()]}`,
    today.length ? `${today.length} para hoje` : null,
    overdue ? `${overdue} atrasada${overdue > 1 ? 's' : ''}` : null,
    doneToday ? `${doneToday} feita${doneToday > 1 ? 's' : ''}` : null,
  ].filter(Boolean).join('  ·  ');

  const main = (
    <View>
      <SectionHeader title="Hoje" color="text" style={{ marginTop: 0 }} trailing={<Icon name="star" size={16} tint={c.today} />} />
      {today.map((t) => <TaskRow key={t.id} task={t} onOpen={(x) => openTask(x.id)} />)}
      <QuickAdd defaultDue={new Date(now.getFullYear(), now.getMonth(), now.getDate())} />
      {today.length === 0 && <Empty icon="star-outline" />}

      {upcoming.length > 0 && (
        <>
          <SectionHeader title="A seguir" />
          {upcoming.map((t) => <TaskRow key={t.id} task={t} onOpen={(x) => openTask(x.id)} />)}
        </>
      )}
    </View>
  );

  const side = (
    <View>
      <SectionHeader
        title="Projetos"
        style={{ marginTop: twoColumns ? 0 : space[8] }}
        trailing={<IconButton icon="add" label="Novo projeto" size={17} color="textTertiary" onPress={() => router.navigate('/folder/new?category=0')} />}
      />
      {projects.length === 0 && <Text variant="meta" color="textTertiary" style={{ paddingVertical: space[3], paddingHorizontal: space[2] }}>Ainda sem projetos.</Text>}
      {projects.slice(0, 8).map((p) => {
        const own = folderTasks(p, folders, tasks);
        const pr = progress(own);
        const next = own.filter((t) => !t.is_completed).sort(byDue)[0];
        return (
          <ListRow
            key={p.id}
            leading={<ProgressPie value={pr.ratio} color={p.color_hex} size={16} />}
            title={p.name || 'Novo projeto'}
            detail={next ? next.title : pr.total ? 'Tudo feito' : undefined}
            trailing={p.deadline ? <Text variant="meta" color="textTertiary" style={tabular}>{formatDue(p.deadline, false)}</Text> : undefined}
            onPress={() => router.navigate(`/folder/${p.id}`)}
          />
        );
      })}

      <SectionHeader
        title="Notas recentes"
        trailing={<IconButton icon="create-outline" label="Nova nota" size={17} color="textTertiary" onPress={() => router.navigate(`/note/${addNote().id}`)} />}
      />
      {recentNotes.length === 0 && <Text variant="meta" color="textTertiary" style={{ paddingVertical: space[3], paddingHorizontal: space[2] }}>Ainda sem notas.</Text>}
      {recentNotes.map((n) => (
        <ListRow
          key={n.id}
          leading={<Icon name="document-text-outline" size={17} color="textTertiary" />}
          title={noteTitle(n)}
          detail={noteExcerpt(n) || undefined}
          trailing={<Text variant="meta" color="textTertiary">{relativeAge(n.updated_at)}</Text>}
          onPress={() => router.navigate(`/note/${n.id}`)}
        />
      ))}
    </View>
  );

  return (
    <Page title={greeting(now)} subtitle={summary} width={twoColumns ? 1040 : undefined}>
      {twoColumns ? (
        <View style={{ flexDirection: 'row', gap: space[12], alignItems: 'flex-start' }}>
          <View style={{ flex: 3 }}>{main}</View>
          <View style={{ flex: 2 }}>{side}</View>
        </View>
      ) : (
        <>
          {main}
          {side}
        </>
      )}
    </Page>
  );
}
