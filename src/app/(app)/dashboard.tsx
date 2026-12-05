import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, type Href } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCapture, useOpenTask } from '@/components/Shell';
import { TaskSection, useSticky } from '@/components/TaskList';
import { formatDue } from '@/lib/dates';
import { folderTasks, progress } from '@/lib/folders';
import { byListOrder, isToday, isUpcoming, when } from '@/lib/lists';
import { isActiveProject } from '@/lib/projects';
import { byOrder, live, noteTitle, useStore } from '@/lib/store';
import { ParaCategory, ProjectStatus, statusName, type Folder, type Note } from '@/lib/types';
import { layout, radius, space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Button, Icon, Page, Text, TitleIcon, Touchable, useIsWide } from '@/ui';

const LAST_REVIEW = 'palo.review.last';
const DAY = 86_400_000;
const weekdays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const months = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Quantas linhas cada secção mostra; o resto está a um clique, na lista inteira. */
const TODAY_ROWS = 7;
const UPCOMING_ROWS = 5;
const NOTE_ROWS = 5;

const greeting = (now: Date) => (now.getHours() < 12 ? 'Bom dia' : now.getHours() < 19 ? 'Boa tarde' : 'Boa noite');

/**
 * O Painel, desenhado a partir da direção do Juice: a saudação, a lembrança da
 * revisão semanal, o que é para hoje ao lado do que vem a seguir, os projetos
 * em cartões, e as últimas notas numa tabela. Nos ecrãs largos é onde a app
 * abre.
 */
export default function Dashboard() {
  const wide = useIsWide();
  const store = useStore();
  const open = useOpenTask();
  const now = new Date();
  useCapture(when.today());

  const today = useSticky(store.tasks.filter((t) => isToday(t, now))).sort(byListOrder);
  const newTask = () => {
    const task = store.addTask(when.today());
    open(task.id, { discardIfEmpty: true });
  };

  return (
    <Page
      title={greeting(now)}
      crumb="Painel"
      icon={<TitleIcon name="grid-outline" />}
      subtitle={`${weekdays[now.getDay()]}, ${now.getDate()} de ${months[now.getMonth()]}`}
      width={layout.dashboardWidth}
      actions={
        wide ? (
          <>
            <Button kind="secondary" title="Arquivo" onPress={() => router.navigate('/archive')} />
            <Button kind="primary" title="＋ Nova" onPress={newTask} />
          </>
        ) : undefined
      }>
      <View style={styles.sections}>
        <ReviewBanner />

        <View style={[styles.split, !wide && styles.stack]}>
          <View style={wide ? { flex: 1.45 } : undefined}>
            <SectionHead title="Hoje" link={{ label: 'Todas as tarefas →', href: '/today' }} />
            <ListTop />
            <TaskSection tasks={today.slice(0, TODAY_ROWS)} context="today" />
            {today.length === 0 && <Quiet>Nada para hoje.</Quiet>}
          </View>
          <View style={wide ? { flex: 1 } : undefined}>
            <SectionHead title="Em breve" link={{ label: 'Abrir →', href: '/calendar' }} />
            <ListTop />
            <Upcoming />
          </View>
        </View>

        <Projects />
        <Notes />
      </View>
    </Page>
  );
}

/** O cabeçalho de uma secção do Painel: o nome a 13 e, à direita, a ligação para a lista inteira. */
function SectionHead({ title, link }: { title: string; link?: { label: string; href: Href } }) {
  return (
    <View style={styles.sectionHead}>
      <Text variant="headline" accessibilityRole="header">{title}</Text>
      {link ? (
        <Touchable onPress={() => router.navigate(link.href)} rounded={radius.xs} style={styles.sectionLink} accessibilityRole="link">
          {({ hovered }: { hovered?: boolean }) => <Text variant="meta" color={hovered ? 'text' : 'textTertiary'}>{link.label}</Text>}
        </Touchable>
      ) : null}
    </View>
  );
}

/** O fio que abre uma lista. */
function ListTop() {
  const c = useColors();
  return <View style={{ height: 1, backgroundColor: c.border }} />;
}

function Quiet({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.quiet, { borderBottomColor: c.rowLine }]}>
      <Text variant="row" color="textTertiary">{children}</Text>
    </View>
  );
}

/**
 * A lembrança da revisão: aparece quando a última foi há mais de uma semana
 * (ou nunca houve), e fecha-se até a app voltar a abrir.
 */
function ReviewBanner() {
  const c = useColors();
  // undefined enquanto se lê; null quando nunca houve revisão.
  const [days, setDays] = useState<number | null | undefined>(undefined);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(LAST_REVIEW)
      .then((last) => setDays(last ? Math.floor((Date.now() - new Date(last).getTime()) / DAY) : null))
      .catch(() => setDays(null));
  }, []);

  if (days === undefined || dismissed) return null;
  if (days !== null && days < 7) return null;

  return (
    <View style={[styles.banner, { backgroundColor: c.surface, borderColor: c.border }]}>
      <View style={styles.bannerLeft}>
        <View style={[styles.bannerIcon, { backgroundColor: c.accentSoft }]}>
          <Icon name="refresh-outline" size={15} color="accentText" />
        </View>
        <View style={styles.bannerText}>
          <Text variant="rowStrong" style={{ fontSize: 13 }}>Fazer a revisão semanal</Text>
          <Text variant="meta" color="textTertiary" style={{ fontSize: 12 }}>
            {days === null ? 'Ainda não fizeste nenhuma' : `Última revisão: há ${days} dias`}
          </Text>
        </View>
      </View>
      <View style={styles.bannerActions}>
        <Button kind="subtle" title="Começar revisão" onPress={() => router.navigate('/review')} style={{ minHeight: 26, paddingHorizontal: 10, borderRadius: radius.sm }} />
        <Touchable onPress={() => setDismissed(true)} rounded={radius.sm} style={styles.dismiss} accessibilityRole="button" accessibilityLabel="Fechar a lembrança da revisão">
          {({ hovered }: { hovered?: boolean }) => <Icon name="close" size={14} color={hovered ? 'text' : 'textTertiary'} />}
        </Touchable>
      </View>
    </View>
  );
}

/**
 * O que vem a seguir: as próximas tarefas com dia marcado, com o fio da cor da
 * pasta e a hora à direita. Abrir uma leva à lista de "Em breve", aberta nela.
 */
function Upcoming() {
  const c = useColors();
  const wide = useIsWide();
  const open = useOpenTask();
  const { tasks, folders } = useStore();
  const now = new Date();
  const next = tasks
    .filter((t) => isUpcoming(t, now))
    .sort((a, b) => (a.when_date ?? '').localeCompare(b.when_date ?? '') || byListOrder(a, b))
    .slice(0, UPCOMING_ROWS);
  const colorOf = (folderId: string | null) => {
    const f = folders.find((x) => x.id === folderId);
    const area = f?.category === ParaCategory.Areas ? f : folders.find((x) => x.id === f?.parent_area_id);
    return area?.color_hex || c.accentText;
  };

  if (next.length === 0) return <Quiet>Nada marcado.</Quiet>;
  return (
    <View>
      {next.map((t) => (
        <Touchable
          key={t.id}
          rounded={0}
          onPress={() => {
            if (wide) router.navigate('/upcoming?view=list');
            open(t.id);
          }}
          style={[styles.eventRow, { borderBottomColor: c.rowLine }]}
          accessibilityRole="button"
          accessibilityLabel={`${t.title || 'Nova tarefa'}, ${formatDue(t.when_date!, t.has_when_time)}`}>
          <View style={styles.eventLeft}>
            <View style={[styles.eventBar, { backgroundColor: colorOf(t.folder_id) }]} />
            <Text variant="row" numberOfLines={1} style={{ flexShrink: 1 }}>{t.title || 'Nova tarefa'}</Text>
          </View>
          <Text variant="meta" color="textTertiary" numberOfLines={1} style={[tabular, { flexShrink: 0 }]}>{formatDue(t.when_date!, t.has_when_time)}</Text>
        </Touchable>
      ))}
    </View>
  );
}

const statusTone = (s: ProjectStatus): 'statusActive' | 'statusReview' | 'statusIdle' =>
  s === ProjectStatus.InProgress ? 'statusActive' : s === ProjectStatus.Review ? 'statusReview' : 'statusIdle';

/** Os projetos ativos em cartões: o nome, a área, o estado e o progresso. */
function Projects() {
  const { folders, tasks } = useStore();
  const wide = useIsWide();
  const [width, setWidth] = useState(0);
  const all = live(folders);
  const projects = all.filter((f) => f.category === ParaCategory.Projects && isActiveProject(f)).sort(byOrder);
  if (projects.length === 0) return null;
  // Quatro por linha, dois quando o espaço aperta, um no telemóvel.
  const columns = !wide ? 1 : width >= 760 ? 4 : 2;
  const gap = 12;
  const cardWidth = width ? (width - gap * (columns - 1)) / columns : undefined;
  return (
    <View>
      <SectionHead title="Projetos" />
      <View style={[styles.grid, { gap }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {projects.map((p) => (
          <View key={p.id} style={{ width: cardWidth ?? '100%' }}>
            <ProjectCard project={p} area={all.find((a) => a.id === p.parent_area_id)} ratio={progress(folderTasks(p, folders, tasks)).ratio} />
          </View>
        ))}
      </View>
    </View>
  );
}

function ProjectCard({ project, area, ratio }: { project: Folder; area?: Folder; ratio: number }) {
  const c = useColors();
  const tone = statusTone(project.status);
  const fill = project.status === ProjectStatus.InProgress ? c.accentText : c[tone];
  const pct = Math.round(ratio * 100);
  return (
    <Pressable
      onPress={() => router.navigate(`/folder/${project.id}`)}
      accessibilityRole="link"
      accessibilityLabel={`${project.name || 'Novo projeto'}, ${statusName[project.status]}, ${pct}% feito`}
      style={(state) => {
        const on = (state as { hovered?: boolean }).hovered || state.pressed;
        return [styles.card, { backgroundColor: on ? c.surface : c.card, borderColor: on ? c.borderHover : c.border }];
      }}>
      <View>
        <Text variant="rowStrong" numberOfLines={2}>{project.name || 'Novo projeto'}</Text>
        <Text variant="small" color="textTertiary" numberOfLines={1} style={{ marginTop: 2 }}>{area?.name || 'Sem área'}</Text>
      </View>
      <View style={styles.status}>
        <View style={[styles.statusDot, { backgroundColor: c[tone] }]} />
        <Text variant="small" color="textSecondary">{statusName[project.status]}</Text>
      </View>
      <View style={styles.progress}>
        <View style={[styles.track, { backgroundColor: c.track }]}>
          <View style={{ width: `${pct}%`, height: '100%', borderRadius: 2, backgroundColor: fill }} />
        </View>
        <Text variant="small" color="textTertiary" style={[tabular, styles.pct]}>{pct}%</Text>
      </View>
    </Pressable>
  );
}

/** As últimas notas mexidas, numa tabela: nota, projeto, área e há quanto tempo. */
function Notes() {
  const c = useColors();
  const wide = useIsWide();
  const { notes, folders } = useStore();
  const recent = live(notes)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, NOTE_ROWS);
  const where = (n: Note) => {
    const f = folders.find((x) => x.id === n.folder_id);
    if (!f) return { project: '—', area: '—' };
    if (f.category === ParaCategory.Areas) return { project: '—', area: f.name || 'Sem nome' };
    const area = folders.find((x) => x.id === f.parent_area_id);
    return { project: f.name || 'Novo projeto', area: area?.name || '—' };
  };

  return (
    <View>
      <SectionHead title="Notas" link={{ label: 'Todas as notas →', href: '/notes' }} />
      <View style={[styles.tableRow, styles.tableHead, { borderTopColor: c.border, borderTopWidth: 1, borderBottomColor: c.border }]}>
        <Text variant="label" color="textQuaternary" style={styles.colNote}>Nota</Text>
        {wide && <Text variant="label" color="textQuaternary" style={styles.col}>Projeto</Text>}
        {wide && <Text variant="label" color="textQuaternary" style={styles.col}>Área</Text>}
        <Text variant="label" color="textQuaternary" style={styles.colEdited}>Editada</Text>
      </View>
      {recent.length === 0 && <Quiet>Ainda não há notas.</Quiet>}
      {recent.map((n) => {
        const w = where(n);
        return (
          <Touchable key={n.id} rounded={0} onPress={() => router.navigate(`/note/${n.id}`)} style={[styles.tableRow, styles.tableCell, { borderBottomColor: c.rowLine }]} accessibilityRole="link">
            <Text variant="row" numberOfLines={1} style={styles.colNote}>{noteTitle(n)}</Text>
            {wide && <Text variant="row" color="textSecondary" numberOfLines={1} style={styles.col}>{w.project}</Text>}
            {wide && <Text variant="row" color="textSecondary" numberOfLines={1} style={styles.col}>{w.area}</Text>}
            <Text variant="meta" color="textTertiary" numberOfLines={1} style={[tabular, styles.colEdited]}>{relative(n.updated_at)}</Text>
          </Touchable>
        );
      })}
    </View>
  );
}

/** "2 min", "3 h", "5 d": a idade curta da tabela das notas. */
function relative(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'agora';
  if (mins < 60) return `${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.round(hours / 24)} d`;
}

const styles = StyleSheet.create({
  sections: { gap: 26 },
  split: { flexDirection: 'row', gap: 28, alignItems: 'flex-start' },
  stack: { flexDirection: 'column', alignItems: 'stretch', gap: 22 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, minHeight: 18 },
  sectionLink: { paddingHorizontal: 4, paddingVertical: 2, marginRight: -4 },
  quiet: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  banner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[4], paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1, borderRadius: radius.banner, flexWrap: 'wrap' },
  bannerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 },
  bannerIcon: { width: 28, height: 28, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  bannerText: { flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', flexShrink: 1 },
  bannerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dismiss: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
  eventRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 36, paddingVertical: 6, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  eventLeft: { flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1 },
  eventBar: { width: 2.5, height: 14, borderRadius: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  card: { padding: 14, gap: 10, borderWidth: 1, borderRadius: radius.md, minHeight: 118 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 'auto' },
  track: { flex: 1, height: 3, borderRadius: 2, overflow: 'hidden' },
  pct: { minWidth: 26, textAlign: 'right' },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  tableHead: { paddingVertical: 8, borderBottomWidth: 1 },
  tableCell: { paddingVertical: 9, minHeight: 36, borderBottomWidth: StyleSheet.hairlineWidth },
  colNote: { flex: 2.2 },
  col: { flex: 1.3 },
  colEdited: { width: 54, textAlign: 'right' },
});
