import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useOpenTask } from '@/components/Shell';
import { QuickAdd, TaskRow } from '@/components/tasks';
import { Card, Chip, Empty, Field, Screen, Section, T } from '@/components/ui';
import { formatDue, inSmartList, smartListName, startOfDay, type SmartList } from '@/lib/dates';
import { byDue, useStore } from '@/lib/store';
import type { Task } from '@/lib/types';
import { space } from '@/theme/palette';

type List = SmartList | 'all' | 'done';
const lists: List[] = ['today', 'upcoming', 'overdue', 'noDate', 'all', 'done'];
const listName: Record<List, string> = { ...smartListName, all: 'Todas', done: 'Feitas' };

/** Todas as tarefas, pelas listas inteligentes da app Swift. */
export default function Tasks() {
  const params = useLocalSearchParams<{ list?: string }>();
  const list: List = lists.includes(params.list as List) ? (params.list as List) : 'today';
  const openTask = useOpenTask();
  const { tasks } = useStore();
  const [query, setQuery] = useState('');

  const top = tasks.filter((t) => !t.deleted_at && !t.parent_id);
  let shown: Task[] =
    list === 'all'
      ? top.filter((t) => !t.is_completed)
      : list === 'done'
        ? top.filter((t) => t.is_completed).sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))
        : top.filter((t) => inSmartList(t, list));
  if (list !== 'done') shown = shown.sort(byDue);
  const q = query.trim().toLowerCase();
  if (q) shown = top.filter((t) => t.title.toLowerCase().includes(q) || t.notes.toLowerCase().includes(q)).sort(byDue);

  // Agrupar por dia quando a lista atravessa vários dias.
  const groups = new Map<string, Task[]>();
  const grouped = !q && (list === 'upcoming' || list === 'all');
  for (const t of shown) {
    const key = grouped ? (t.due_date ? startOfDay(new Date(t.due_date)).toISOString() : 'none') : 'all';
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const defaultDue = list === 'today' ? startOfDay(new Date()) : null;

  return (
    <Screen title="Tarefas" subtitle={q ? `${shown.length} resultados` : `${listName[list]} · ${shown.length}`}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: 2 }}>
        {lists.map((l) => (
          <Chip key={l} label={listName[l]} active={l === list && !q} onPress={() => { setQuery(''); router.setParams({ list: l }); }} />
        ))}
      </ScrollView>
      <View style={{ marginTop: space.md, gap: space.sm }}>
        <Field value={query} onChangeText={setQuery} placeholder="Procurar tarefas" />
        {list !== 'done' && !q && <QuickAdd defaultDue={defaultDue} />}
      </View>
      {shown.length === 0 ? (
        <Card style={{ marginTop: space.lg }}>
          <Empty icon={q ? 'search-outline' : 'checkmark-done-outline'} title={q ? 'Nada encontrado' : 'Nada aqui'} message={q ? undefined : 'Uma lista vazia é uma boa lista.'} />
        </Card>
      ) : (
        [...groups.entries()].map(([key, items]) => (
          <Section key={key} title={grouped ? (key === 'none' ? 'Sem data' : formatDue(key, false)) : listName[list]} right={<T variant="caption" tone="textMuted">{items.length}</T>} style={{ marginTop: space.lg }}>
            <Card padded={false} style={{ overflow: 'hidden' }}>
              {items.map((t) => <TaskRow key={t.id} task={t} onOpen={(x) => openTask(x.id)} />)}
            </Card>
          </Section>
        ))
      )}
    </Screen>
  );
}
