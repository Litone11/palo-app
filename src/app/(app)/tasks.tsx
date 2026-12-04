import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { useOpenTask } from '@/components/Shell';
import { QuickAdd, TaskRow } from '@/components/tasks';
import { formatDue, inSmartList, smartListName, startOfDay, type SmartList } from '@/lib/dates';
import { byDue, useStore } from '@/lib/store';
import type { Task } from '@/lib/types';
import { space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Empty, Field, Icon, Page, Pill, SectionHeader, TitleIcon, type IconName } from '@/ui';

type List = SmartList | 'all' | 'done';
const lists: List[] = ['today', 'upcoming', 'overdue', 'noDate', 'all', 'done'];
const listName: Record<List, string> = { ...smartListName, all: 'Todas', done: 'Feitas' };
const listIcon: Record<List, IconName> = { today: 'star', upcoming: 'calendar', overdue: 'alert-circle', noDate: 'layers', all: 'file-tray-full', done: 'checkmark-done-circle' };

/** Todas as tarefas, pelas listas inteligentes. */
export default function Tasks() {
  const c = useColors();
  const params = useLocalSearchParams<{ list?: string }>();
  const list: List = lists.includes(params.list as List) ? (params.list as List) : 'today';
  const openTask = useOpenTask();
  const { tasks } = useStore();
  const [query, setQuery] = useState('');
  const tint: Record<List, string> = { today: c.today, upcoming: c.danger, overdue: c.danger, noDate: c.accent, all: c.accent, done: c.success };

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
  const grouped = !q && (list === 'upcoming' || list === 'all');
  const groups = new Map<string, Task[]>();
  for (const t of shown) {
    const key = grouped ? (t.due_date ? startOfDay(new Date(t.due_date)).toISOString() : 'none') : 'all';
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }

  return (
    <Page title={q ? 'Procurar' : listName[list]} icon={<TitleIcon name={q ? 'search' : listIcon[list]} tint={q ? c.textSecondary : tint[list]} />}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 2 }} style={{ marginBottom: space[4], marginHorizontal: -space[2] }}>
        {lists.map((l) => (
          <Pill key={l} label={listName[l]} active={l === list && !q} onPress={() => { setQuery(''); router.setParams({ list: l }); }} />
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], marginBottom: space[2] }}>
        <Icon name="search" size={15} color="textTertiary" />
        <Field bare value={query} onChangeText={setQuery} placeholder="Procurar" style={{ flex: 1 }} />
      </View>

      {[...groups.entries()].map(([key, items]) => (
        <View key={key}>
          {grouped && <SectionHeader title={key === 'none' ? 'Sem data' : formatDue(key, false)} />}
          {items.map((t) => <TaskRow key={t.id} task={t} onOpen={(x) => openTask(x.id)} />)}
        </View>
      ))}
      {list !== 'done' && !q && <QuickAdd defaultDue={list === 'today' ? startOfDay(new Date()) : null} />}
      {shown.length === 0 && <Empty icon={q ? 'search-outline' : `${listIcon[list]}-outline` as IconName} />}
    </Page>
  );
}
