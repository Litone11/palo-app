import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { inList, listPath, type SystemList } from '@/lib/lists';
import { byOrder, live, noteTitle, useStore } from '@/lib/store';
import { useTaskActions } from '@/lib/taskActions';
import { ParaCategory, type Task } from '@/lib/types';
import { typing } from '@/lib/web';
import { elevation, layout, radius, space } from '@/theme/tokens';
import { spring } from '@/theme/motion';
import { useColors } from '@/theme/theme';
import { Field, Icon, IconButton, Menu, MenuItem, Popover, Separator, Sheet, Text, Touchable, useIsWide, type IconName } from '@/ui';

import { DatePicker } from './DatePicker';
import { useFrame } from './editing';

const rows = () => [...document.querySelectorAll<HTMLElement>('[data-task-id]')];
const rowId = (el: Element) => el.getAttribute('data-task-id')!;

/**
 * Os atalhos do computador. Valem quando não se está a escrever num campo:
 *
 * - ↑/↓ escolhem a tarefa, ⇧ junta à seleção, ⌘↑/⌘↓ mudam-na de lugar;
 * - Enter abre, Espaço conclui, ⌫ apaga (com Desfazer), Esc larga a seleção;
 * - ⌘N escreve uma tarefa nova onde se está, ⌘T vai para Hoje, ⌘K procura.
 */
export function KeyboardShortcuts() {
  const frame = useFrame();
  const store = useStore();
  const actions = useTaskActions();
  const latest = useRef({ frame, store, actions });
  useEffect(() => {
    latest.current = { frame, store, actions };
  });

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const { frame, store, actions } = latest.current;
      const cmd = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (cmd && key === 'k') {
        e.preventDefault();
        frame.setSearchOpen(true);
        return;
      }
      if (typing() || frame.editing || frame.searchOpen || frame.menu || document.querySelector('[aria-modal="true"]')) return;

      if (cmd && key === 'n') {
        const field = document.querySelector<HTMLElement>('[data-quickadd] input, [data-quickadd] textarea');
        if (field) {
          e.preventDefault();
          field.focus();
        }
        return;
      }
      if (cmd && key === 't') {
        e.preventDefault();
        router.navigate('/today');
        return;
      }

      const all = rows();
      const sel = frame.selection;
      const current = all.findIndex((el) => rowId(el) === sel[sel.length - 1]);

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!all.length) return;
        e.preventDefault();
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        if (cmd && current >= 0) {
          // Mudar de lugar dentro da mesma secção.
          const section = all[current].getAttribute('data-section');
          const ids = all.filter((el) => el.getAttribute('data-section') === section).map(rowId);
          const from = ids.indexOf(rowId(all[current]));
          const to = from + dir;
          if (to < 0 || to >= ids.length) return;
          [ids[from], ids[to]] = [ids[to], ids[from]];
          store.reorderTasks(ids);
          return;
        }
        const next = current < 0 ? (dir > 0 ? 0 : all.length - 1) : Math.max(0, Math.min(all.length - 1, current + dir));
        const id = rowId(all[next]);
        frame.select(e.shiftKey ? [...new Set([...sel, id])] : [id]);
        all[next].scrollIntoView({ block: 'nearest' });
        return;
      }
      if (!sel.length) return;
      if (e.key === 'Enter' && sel.length === 1) {
        e.preventDefault();
        frame.open(sel[0]);
      } else if (e.key === ' ') {
        e.preventDefault();
        for (const id of sel) if (!store.tasks.find((t) => t.id === id)?.is_completed) frame.linger(id);
        actions.complete(sel);
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        actions.trash(sel);
        frame.clearSelection();
      } else if (e.key === 'Escape') {
        frame.clearSelection();
      }
    };

    // Clique direito numa tarefa: o menu dela (ou da seleção, se fizer parte).
    const onContext = (e: MouseEvent) => {
      const row = (e.target as Element | null)?.closest?.('[data-task-id]');
      if (!row) return;
      e.preventDefault();
      const { frame } = latest.current;
      const id = rowId(row);
      const ids = frame.selection.includes(id) ? frame.selection : [id];
      if (!frame.selection.includes(id)) frame.select([id]);
      frame.openMenu({ ids, at: { x: e.clientX, y: e.clientY } });
    };

    document.addEventListener('keydown', onKey);
    document.addEventListener('contextmenu', onContext);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('contextmenu', onContext);
    };
  }, []);

  return null;
}

/**
 * O menu de uma ou várias tarefas: clique direito, deslizar para a direita no
 * telemóvel, ou os botões da barra de seleção. "Quando" e "Mover" abrem no
 * próprio menu, sem saltar para outro.
 */
export function TaskMenuHost() {
  const frame = useFrame();
  const store = useStore();
  const actions = useTaskActions();
  const window = useWindowDimensions();
  const menu = frame.menu;
  const [page, setPage] = useState<'all' | 'when' | 'move'>('all');
  const [lastMenu, setLastMenu] = useState(menu);
  if (menu !== lastMenu) {
    setLastMenu(menu);
    setPage(menu?.mode ?? 'all');
  }

  const ids = menu?.ids ?? [];
  const list = ids.map((id) => store.tasks.find((t) => t.id === id)).filter((t): t is Task => !!t);
  const allDone = list.length > 0 && list.every((t) => t.is_completed);
  const folders = live(store.folders).filter((f) => f.category !== ParaCategory.Archive && !f.completed_at).sort(byOrder);
  const anchor = menu ? (menu.at ? { x: menu.at.x, y: menu.at.y, width: 0, height: 0 } : { x: window.width / 2 - 140, y: window.height / 3, width: 0, height: 0 }) : null;
  const done = (f: () => void) => () => {
    f();
    frame.closeMenu();
  };
  // Mudar várias de "quando" ou de pasta tira-as da vista: a seleção acaba aí.
  const doneAll = (f: () => void) => done(() => {
    f();
    if (ids.length > 1) frame.clearSelection();
  });

  return (
    <Popover anchor={anchor} onClose={frame.closeMenu} width={260}>
      {ids.length > 1 && (
        <Text variant="label" color="textTertiary" style={styles.menuLabel}>{ids.length} tarefas</Text>
      )}
      {page === 'when' ? (
        <>
          <Menu>
            <MenuItem icon="star" label="Hoje" onPress={doneAll(() => actions.setWhen(ids, 'today'))} />
            <MenuItem icon="moon" label="Esta noite" onPress={doneAll(() => actions.setWhen(ids, 'evening'))} />
            <MenuItem icon="sunny-outline" label="Amanhã" onPress={doneAll(() => actions.setWhen(ids, 'tomorrow'))} />
          </Menu>
          <Separator />
          <View style={{ padding: space[3] }}>
            <DatePicker value={null} onChange={(d) => doneAll(() => actions.setWhenDate(ids, d))()} />
          </View>
          <Separator />
          <Menu>
            <MenuItem icon="archive-outline" label="Algum dia" onPress={doneAll(() => actions.setWhen(ids, 'someday'))} />
            <MenuItem icon="close-circle-outline" label="Tirar data" onPress={doneAll(() => actions.setWhen(ids, 'clear'))} />
          </Menu>
        </>
      ) : page === 'move' ? (
        <ScrollView style={{ maxHeight: 360 }}>
          <Menu>
            <MenuItem icon="file-tray-outline" label="Entrada (sem pasta)" onPress={doneAll(() => actions.move(ids, null))} />
            {folders.map((f) => (
              <MenuItem key={f.id} tint={f.color_hex} label={f.name || 'Sem nome'} onPress={doneAll(() => actions.move(ids, f.id))} />
            ))}
          </Menu>
        </ScrollView>
      ) : (
        <>
          <Menu>
            <MenuItem icon="calendar-outline" label="Quando…" onPress={() => setPage('when')} />
            <MenuItem icon="folder-outline" label="Mover para…" onPress={() => setPage('move')} />
          </Menu>
          <Separator />
          <Menu>
            {ids.length === 1 && <MenuItem icon="open-outline" label="Abrir" onPress={done(() => frame.open(ids[0]))} />}
            <MenuItem icon={allDone ? 'arrow-undo-outline' : 'checkmark-circle-outline'} label={allDone ? 'Reabrir' : 'Concluir'} onPress={done(() => {
              if (!allDone) list.filter((t) => !t.is_completed).forEach((t) => frame.linger(t.id));
              actions.complete(ids);
            })} />
            <MenuItem icon="trash-outline" label="Apagar" destructive onPress={done(() => {
              actions.trash(ids);
              frame.clearSelection();
            })} />
          </Menu>
        </>
      )}
    </Popover>
  );
}

/**
 * A barra que aparece com duas ou mais tarefas selecionadas (ou depois de um
 * toque longo no telemóvel): as ações valem para todas.
 */
export function SelectionBar() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const frame = useFrame();
  const actions = useTaskActions();
  const { selection, selecting } = frame;
  if (selection.length < 2 && !selecting) return null;
  const ids = selection;
  const button = (icon: IconName, label: string, onPress: () => void) => (
    <IconButton icon={icon} label={label} color="text" onPress={onPress} />
  );
  return (
    <View pointerEvents="box-none" style={[styles.barHost, { bottom: insets.bottom + space[5] + (Platform.OS === 'web' ? 0 : 64) }]}>
      <Animated.View entering={FadeInDown.springify().damping(spring.standard.damping).stiffness(spring.standard.stiffness).mass(spring.standard.mass)} exiting={FadeOutDown.duration(140)} style={[styles.bar, { backgroundColor: c.raised, borderColor: c.border, ...elevation(3, c) }]}>
        <Text variant="control" style={{ paddingHorizontal: space[2] }}>
          {ids.length === 0 ? 'Escolher tarefas' : ids.length === 1 ? '1 selecionada' : `${ids.length} selecionadas`}
        </Text>
        {ids.length > 0 && (
          <>
            {button('calendar-outline', 'Quando', () => frame.openMenu({ ids, at: null, mode: 'when' }))}
            {button('folder-outline', 'Mover', () => frame.openMenu({ ids, at: null, mode: 'move' }))}
            {button('checkmark-circle-outline', 'Concluir', () => {
              ids.forEach((id) => frame.linger(id));
              actions.complete(ids);
              frame.clearSelection();
            })}
            {button('trash-outline', 'Apagar', () => {
              actions.trash(ids);
              frame.clearSelection();
            })}
          </>
        )}
        <View style={[styles.barDivider, { backgroundColor: c.separator }]} />
        <IconButton icon="close" label="Largar a seleção" color="textTertiary" onPress={frame.clearSelection} />
      </Animated.View>
    </View>
  );
}

type Result = { key: string; icon: IconName; tint?: string; title: string; detail?: string; go: () => void };

/** ⌘K: procurar em tarefas, pastas e notas, e ir lá com Enter. */
export function SearchPalette() {
  const frame = useFrame();
  const store = useStore();
  const wide = useIsWide();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const open = frame.searchOpen;
  const close = () => {
    frame.setSearchOpen(false);
    setQuery('');
    setActive(0);
  };

  const q = query.trim().toLowerCase();
  const has = (s: string) => s.toLowerCase().includes(q);
  const results: Result[] = !q
    ? []
    : [
        ...live(store.folders)
          .filter((f) => has(f.name))
          .map((f): Result => ({
            key: f.id,
            icon: f.category === ParaCategory.Areas ? 'cube-outline' : f.category === ParaCategory.Resources ? 'bookmark-outline' : 'ellipse-outline',
            tint: f.color_hex,
            title: f.name || 'Sem nome',
            detail: f.completed_at ? 'Concluído' : undefined,
            go: () => router.navigate(`/folder/${f.id}`),
          })),
        ...store.tasks
          .filter((t) => !t.deleted_at && (has(t.title) || has(t.notes)))
          .sort((a, b) => Number(a.is_completed) - Number(b.is_completed))
          .map((t): Result => {
            const list = (['today', 'upcoming', 'anytime', 'someday', 'inbox', 'logbook'] as SystemList[]).find((l) => inList(t, l));
            const folder = store.folders.find((f) => f.id === t.folder_id);
            return {
              key: t.id,
              icon: t.is_completed ? 'checkmark-circle' : 'ellipse-outline',
              title: t.title || 'Nova tarefa',
              detail: folder?.name,
              go: () => {
                router.navigate((folder ? `/folder/${folder.id}` : listPath[list ?? 'inbox']) as never);
                frame.select([t.id]);
                setTimeout(() => frame.open(t.id), 50);
              },
            };
          }),
        ...live(store.notes)
          .filter((n) => has(n.title) || has(n.body))
          .map((n): Result => ({ key: n.id, icon: 'document-text-outline', title: noteTitle(n), go: () => router.navigate(`/note/${n.id}`) })),
      ].slice(0, 12);

  const pick = (r: Result | undefined) => {
    if (!r) return;
    close();
    r.go();
  };

  return (
    <Sheet open={open} onClose={close} width={560}>
      <View style={[styles.searchHead, { paddingTop: wide ? space[3] : space[2] }]}>
        <Icon name="search" size={18} color="textTertiary" />
        <Field
          bare
          autoFocus
          value={query}
          onChangeText={(v) => {
            setQuery(v);
            setActive(0);
          }}
          placeholder="Procurar tarefas, projetos e notas"
          onSubmitEditing={() => pick(results[active])}
          onKeyPress={(e) => {
            const k = e.nativeEvent.key;
            if (k === 'ArrowDown') setActive((i) => Math.min(results.length - 1, i + 1));
            else if (k === 'ArrowUp') setActive((i) => Math.max(0, i - 1));
            else if (k === 'Escape') close();
          }}
          style={{ flex: 1, fontSize: 17 }}
        />
      </View>
      {results.length > 0 && <Separator />}
      <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space[2] }}>
        {results.map((r, i) => (
          <Touchable key={r.key} selected={i === active} onPress={() => pick(r)} style={styles.result}>
            <Icon name={r.icon} size={16} color="textTertiary" tint={r.tint} />
            <Text variant="row" numberOfLines={1} style={{ flex: 1 }}>{r.title}</Text>
            {r.detail ? <Text variant="meta" color="textTertiary" numberOfLines={1}>{r.detail}</Text> : null}
          </Touchable>
        ))}
        {!!q && results.length === 0 && <Text variant="meta" color="textTertiary" style={{ padding: space[3] }}>Nada encontrado.</Text>}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  menuLabel: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 2 },
  barHost: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: space[2], height: 48, borderRadius: radius.full, borderWidth: StyleSheet.hairlineWidth, maxWidth: layout.readingWidth },
  barDivider: { width: StyleSheet.hairlineWidth, height: 22, marginHorizontal: space[1] },
  searchHead: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[5], paddingBottom: space[3] },
  result: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 40, paddingHorizontal: space[3] },
});
