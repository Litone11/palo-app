import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { TaskSection, useSticky } from '@/components/TaskList';
import { Checkbox } from '@/components/tasks';
import { relativeAge } from '@/lib/dates';
import { folderNotes, folderTasks, lastActivity } from '@/lib/folders';
import { haptic } from '@/lib/haptics';
import { byListOrder, deadlineLabel, isInbox, isOverdue, isSomeday } from '@/lib/lists';
import { isActiveProject } from '@/lib/projects';
import { byOrder, live, useStore } from '@/lib/store';
import { ParaCategory, type Folder } from '@/lib/types';
import { space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Button, Icon, ListRow, Page, ProgressPie, Text, TitleIcon, useToast } from '@/ui';

const LAST_REVIEW = 'palo.review.last';
/** Um projeto sem mexer há mais do que isto está parado. */
const STALE_DAYS = 14;
const DAY = 86_400_000;

type StepId = 'inbox' | 'deadlines' | 'next' | 'stale' | 'areas' | 'someday';

/**
 * A revisão semanal, passo a passo: esvaziar a Entrada, ver os prazos, dar a
 * cada projeto uma próxima ação, acordar ou largar os parados, passar pelas
 * áreas e decidir o que sai de "Algum dia". Os passos que se resolvem sozinhos
 * (a Entrada vazia, nada atrasado) ficam feitos sem se tocar neles.
 */
export default function Review() {
  const c = useColors();
  const toast = useToast();
  const { tasks, folders, notes } = useStore();
  const now = new Date();
  const [checked, setChecked] = useState<Set<StepId>>(new Set());
  // null: o primeiro passo por fazer fica aberto; 'none': fechou-se tudo.
  const [open, setOpen] = useState<StepId | 'none' | null>(null);
  const [last, setLast] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(LAST_REVIEW).then(setLast).catch(() => {});
  }, []);

  const inbox = useSticky(tasks.filter(isInbox)).sort(byListOrder);
  const overdue = useSticky(tasks.filter((t) => isOverdue(t, now))).sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''));
  const someday = useSticky(tasks.filter(isSomeday)).sort(byListOrder);

  const liveFolders = live(folders);
  const projects = liveFolders.filter((f) => f.category === ParaCategory.Projects && isActiveProject(f) && !f.is_archived).sort(byOrder);
  const areas = liveFolders.filter((f) => f.category === ParaCategory.Areas && !f.is_archived).sort(byOrder);
  const openIn = (f: Folder) => folderTasks(f, folders, tasks).filter((t) => !t.is_completed);
  const dueSoon = projects.filter((p) => p.deadline && (new Date(p.deadline).getTime() - now.getTime()) / DAY < 7);
  const noNext = projects.filter((p) => openIn(p).length === 0);
  const stale = projects
    .map((p) => ({ p, idle: Math.floor((now.getTime() - new Date(lastActivity(p, folderTasks(p, folders, tasks), folderNotes(p, folders, notes))).getTime()) / DAY) }))
    .filter((s) => s.idle >= STALE_DAYS);

  const folderRow = (f: Folder, detail?: string) => (
    <ListRow
      key={f.id}
      leading={<View style={[styles.dot, { backgroundColor: f.color_hex }]} />}
      title={f.name || 'Sem nome'}
      detail={detail}
      trailing={<Icon name="chevron-forward" size={15} color="textQuaternary" />}
      onPress={() => router.navigate(`/folder/${f.id}`)}
    />
  );

  // Cada passo: o que há para ver, e se se resolve sozinho quando fica vazio.
  const steps: { id: StepId; title: string; hint: string; count: number; auto?: boolean; body: ReactNode }[] = [
    {
      id: 'inbox',
      title: 'Esvaziar a Entrada',
      hint: 'Dá a cada coisa um sítio ou um dia.',
      count: inbox.length,
      auto: true,
      body: <TaskSection tasks={inbox} context="inbox" />,
    },
    {
      id: 'deadlines',
      title: 'Ver os prazos',
      hint: 'O que já passou, e os projetos que acabam esta semana.',
      count: overdue.length + dueSoon.length,
      auto: true,
      body: (
        <>
          {overdue.length > 0 && <TaskSection tasks={overdue} context="anytime" />}
          {dueSoon.map((p) => folderRow(p, `Prazo: ${deadlineLabel(p.deadline!, now).toLowerCase()}`))}
        </>
      ),
    },
    {
      id: 'next',
      title: 'Uma próxima ação por projeto',
      hint: 'Um projeto sem tarefas abertas não avança.',
      count: noNext.length,
      auto: true,
      body: noNext.map((p) => folderRow(p, 'Sem tarefas por fazer')),
    },
    {
      id: 'stale',
      title: 'Acordar os projetos parados',
      hint: `Sem mexer há mais de ${STALE_DAYS} dias. Continuar, ou concluir?`,
      count: stale.length,
      auto: true,
      body: stale.map(({ p, idle }) => folderRow(p, `Parado há ${idle} dias`)),
    },
    {
      id: 'areas',
      title: 'Passar pelas áreas',
      hint: 'Falta alguma coisa em alguma delas?',
      count: areas.length,
      body: areas.map((a) => {
        const own = projects.filter((p) => p.parent_area_id === a.id).length;
        const todo = openIn(a).length;
        const detail = [own && `${own} projeto${own > 1 ? 's' : ''}`, todo && `${todo} por fazer`].filter(Boolean).join('  ·  ');
        return folderRow(a, detail || 'Vazia');
      }),
    },
    {
      id: 'someday',
      title: 'Rever "Algum dia"',
      hint: 'Alguma coisa já é para agora? Alguma já não é para nunca?',
      count: someday.length,
      body: <TaskSection tasks={someday} context="someday" />,
    },
  ];

  const isDone = (s: (typeof steps)[number]) => checked.has(s.id) || (!!s.auto && s.count === 0);
  const done = steps.filter(isDone).length;
  const current = open === null ? (steps.find((s) => !isDone(s))?.id ?? null) : open === 'none' ? null : open;

  const toggle = (id: StepId) => {
    const next = new Set(checked);
    if (next.has(id)) next.delete(id);
    else {
      next.add(id);
      // Ao marcar o passo aberto, passa-se ao seguinte por fazer.
      if (current === id) setOpen(null);
    }
    setChecked(next);
  };

  const finish = () => {
    const at = new Date().toISOString();
    AsyncStorage.setItem(LAST_REVIEW, at).catch(() => {});
    setLast(at);
    setChecked(new Set());
    setOpen(null);
    haptic('drop');
    toast('Revisão feita. Até para a semana.');
  };

  return (
    <Page
      title="Revisão"
      icon={<TitleIcon name="grid" tint={c.accent} />}
      subtitle={last ? `Última revisão ${relativeAge(last)}` : 'Uma vez por semana, para pôr tudo em ordem.'}
      actions={<ProgressPie value={done / steps.length} color={c.accent} size={20} />}>
      {steps.map((s, i) => {
        const finished = isDone(s);
        const expanded = current === s.id;
        return (
          <View key={s.id} style={[styles.step, i > 0 && { borderTopColor: c.separator, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <View style={styles.head}>
              <Checkbox checked={finished} size={20} onPress={() => toggle(s.id)} />
              <Pressable
                style={styles.headText}
                onPress={() => setOpen(expanded ? 'none' : s.id)}
                accessibilityRole="button"
                accessibilityState={{ expanded }}>
                <View style={{ flex: 1 }}>
                  <Text variant="headline" color={finished ? 'textTertiary' : 'text'}>{s.title}</Text>
                  {expanded && <Text variant="meta" color="textSecondary">{s.hint}</Text>}
                </View>
                {s.count > 0 && <Text variant="meta" color="textTertiary" style={tabular}>{s.count}</Text>}
                <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={15} color="textQuaternary" />
              </Pressable>
            </View>
            {expanded && (
              <Animated.View entering={FadeIn.duration(180)} style={styles.body}>
                {s.count === 0 ? <Text variant="meta" color="textTertiary" style={styles.nothing}>{s.auto ? 'Nada aqui. Este passo está feito.' : 'Nada para rever.'}</Text> : s.body}
                {!s.auto && !finished && (
                  <View style={styles.seen}>
                    <Button title="Visto" onPress={() => toggle(s.id)} />
                  </View>
                )}
              </Animated.View>
            )}
          </View>
        );
      })}
      <View style={styles.finish}>
        <Button kind={done === steps.length ? 'primary' : 'secondary'} title={done === steps.length ? 'Concluir a revisão' : `Concluir a revisão · ${done} de ${steps.length}`} onPress={finish} />
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  step: { paddingVertical: space[2] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 44 },
  headText: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[1] },
  body: { paddingLeft: 20 + space[3], paddingBottom: space[2], gap: space[1] },
  nothing: { paddingVertical: space[2] },
  seen: { alignItems: 'flex-start', marginTop: space[2] },
  dot: { width: 8, height: 8, borderRadius: 4, marginHorizontal: 4 },
  finish: { marginTop: space[8], alignItems: 'flex-start' },
});
