import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useOpenTask } from '@/components/Shell';
import { QuickAdd, TaskRow } from '@/components/tasks';
import { Card, Dot, Empty, IconButton, ProgressBar, Screen, Section, T, useIsWide } from '@/components/ui';
import { formatDue, inSmartList, monthLong, relativeAge } from '@/lib/dates';
import { folderTasks, progress } from '@/lib/folders';
import { byDue, byOrder, live, noteExcerpt, noteTitle, useStore } from '@/lib/store';
import { ParaCategory, statusName, type Folder } from '@/lib/types';
import { radius, space } from '@/theme/palette';
import { useColors } from '@/theme/theme';

const weekdays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

function greeting(d: Date) {
  const h = d.getHours();
  return h < 6 ? 'Boa noite' : h < 13 ? 'Bom dia' : h < 20 ? 'Boa tarde' : 'Boa noite';
}

/** Onde se aterra: o que é para hoje, os projetos em curso e as notas recentes. */
export default function Dashboard() {
  const c = useColors();
  const wide = useIsWide();
  const openTask = useOpenTask();
  const { tasks, folders, notes, addNote } = useStore();
  const now = new Date();

  const today = tasks.filter((t) => inSmartList(t, 'today', now)).sort(byDue);
  const overdue = tasks.filter((t) => inSmartList(t, 'overdue', now));
  const upcoming = tasks.filter((t) => inSmartList(t, 'upcoming', now) && !inSmartList(t, 'today', now)).sort(byDue).slice(0, 5);
  const projects = live(folders).filter((f) => f.category === ParaCategory.Projects).sort(byOrder);
  const recentNotes = live(notes).sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 4);
  const doneToday = tasks.filter((t) => t.completed_at && new Date(t.completed_at).toDateString() === now.toDateString()).length;

  const stats = [
    { label: 'Para hoje', value: today.length, icon: 'sunny-outline' as const, href: '/tasks?list=today' },
    { label: 'Atrasadas', value: overdue.length, icon: 'alert-circle-outline' as const, href: '/tasks?list=overdue', alert: overdue.length > 0 },
    { label: 'Feitas hoje', value: doneToday, icon: 'checkmark-done-outline' as const, href: '/tasks?list=done' },
    { label: 'Projetos', value: projects.length, icon: 'layers-outline' as const, href: '/browse' },
  ];

  const todayCard = (
    <Section title="Hoje" right={<T variant="caption" tone="textMuted">{today.length} por fazer</T>} style={{ marginTop: space.lg }}>
      <Card padded={false} style={{ overflow: 'hidden' }}>
        <View style={{ padding: space.sm }}>
          <QuickAdd defaultDue={new Date(now.getFullYear(), now.getMonth(), now.getDate())} placeholder="Para hoje…" />
        </View>
        {today.length === 0 ? (
          <Empty icon="sunny-outline" title="Nada para hoje" message="Escreve acima ou abre as tarefas para planear." />
        ) : (
          today.map((t) => <TaskRow key={t.id} task={t} onOpen={(x) => openTask(x.id)} />)
        )}
      </Card>
      {upcoming.length > 0 && (
        <Section title="A seguir">
          <Card padded={false} style={{ overflow: 'hidden' }}>
            {upcoming.map((t) => <TaskRow key={t.id} task={t} onOpen={(x) => openTask(x.id)} />)}
          </Card>
        </Section>
      )}
    </Section>
  );

  const side = (
    <View style={{ gap: 0 }}>
      <Section
        title="Projetos ativos"
        right={<IconButton icon="add" label="Novo projeto" size={18} onPress={() => router.navigate('/folder/new?category=0')} />}
        style={{ marginTop: space.lg }}>
        {projects.length === 0 ? (
          <Card><Empty icon="layers-outline" title="Sem projetos" message="Um projeto é trabalho com fim à vista. Cria o primeiro." /></Card>
        ) : (
          <View style={{ gap: space.sm }}>
            {projects.slice(0, 6).map((p) => <ProjectCard key={p.id} project={p} />)}
          </View>
        )}
      </Section>
      <Section
        title="Notas recentes"
        right={
          <IconButton icon="create-outline" label="Nova nota" size={18} onPress={() => router.navigate(`/note/${addNote().id}`)} />
        }>
        <Card padded={false} style={{ overflow: 'hidden' }}>
          {recentNotes.length === 0 ? (
            <Empty icon="document-text-outline" title="Sem notas" />
          ) : (
            recentNotes.map((n) => (
              <Pressable key={n.id} onPress={() => router.navigate(`/note/${n.id}`)} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.noteRow, { borderBottomColor: c.rowLine }, hovered && { backgroundColor: c.selection }]}>
                <Ionicons name="document-text-outline" size={16} color={c.textMuted} />
                <View style={{ flex: 1 }}>
                  <T variant="row" tone="textRow" numberOfLines={1}>{noteTitle(n)}</T>
                  {noteExcerpt(n) ? <T variant="caption" tone="textMuted" numberOfLines={1}>{noteExcerpt(n)}</T> : null}
                </View>
                <T variant="caption" tone="textFaint">{relativeAge(n.updated_at)}</T>
              </Pressable>
            ))
          )}
        </Card>
      </Section>
    </View>
  );

  return (
    <Screen title={`${greeting(now)}`} subtitle={`${weekdays[now.getDay()]}, ${now.getDate()} de ${monthLong[now.getMonth()]}`} maxWidth={1180}>
      <View style={[styles.stats, { marginTop: space.sm }]}>
        {stats.map((s) => (
          <Pressable key={s.label} onPress={() => router.navigate(s.href as never)} style={[styles.stat, { backgroundColor: c.card, borderColor: c.line, flexBasis: wide ? 0 : '47%' }]}>
            <Ionicons name={s.icon} size={18} color={s.alert ? c.overdue : c.accentText} />
            <T variant="display" tone={s.alert ? 'overdue' : 'text'} style={{ fontSize: 26 }}>{s.value}</T>
            <T variant="caption" tone="textMuted">{s.label}</T>
          </Pressable>
        ))}
      </View>
      {wide ? (
        <View style={{ flexDirection: 'row', gap: space.xl, alignItems: 'flex-start' }}>
          <View style={{ flex: 3 }}>{todayCard}</View>
          <View style={{ flex: 2 }}>{side}</View>
        </View>
      ) : (
        <>
          {todayCard}
          {side}
        </>
      )}
    </Screen>
  );
}

function ProjectCard({ project }: { project: Folder }) {
  const c = useColors();
  const { tasks, folders } = useStore();
  const own = folderTasks(project, folders, tasks);
  const p = progress(own);
  const next = own.filter((t) => !t.is_completed).sort(byDue)[0];
  const area = folders.find((f) => f.id === project.parent_area_id);
  return (
    <Pressable onPress={() => router.navigate(`/folder/${project.id}`)}>
      {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
        <Card style={[{ gap: space.sm }, hovered && { borderColor: c.lineStrong }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Dot color={project.color_hex} />
            <T variant="heading" numberOfLines={1} style={{ flex: 1 }}>{project.name || 'Sem nome'}</T>
            <View style={[styles.pill, { backgroundColor: c.iconWell }]}>
              <T variant="caption" tone="textSecondary">{statusName[project.status]}</T>
            </View>
          </View>
          {area && <T variant="caption" tone="textMuted">{area.name}</T>}
          <ProgressBar value={p.ratio} color={project.color_hex} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
            <T variant="caption" tone="textMuted" numberOfLines={1} style={{ flex: 1 }}>
              {next ? `A seguir: ${next.title}` : p.total ? 'Tudo feito' : 'Sem tarefas'}
            </T>
            <T variant="caption" tone="textMuted">
              {project.deadline ? `até ${formatDue(project.deadline, false)}` : `${p.done}/${p.total}`}
            </T>
          </View>
        </Card>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  stat: { flexGrow: 1, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.lg, gap: 4 },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 11, paddingHorizontal: space.md, borderBottomWidth: StyleSheet.hairlineWidth },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
});
