import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { folderIcon } from '@/lib/folders';
import { byOrder, live, useStore } from '@/lib/store';
import { useTaskActions } from '@/lib/taskActions';
import { ParaCategory, type Task } from '@/lib/types';
import { typing } from '@/lib/web';
import { elevation, layout, radius, space } from '@/theme/tokens';
import { spring } from '@/theme/motion';
import { useColors } from '@/theme/theme';
import { IconButton, Menu, MenuItem, Popover, Separator, Text, type IconName } from '@/ui';

import { openTaskWhereItLives } from './Search';
import { WhenPicker } from './WhenPicker';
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
  // Uma tarefa metida no texto de uma nota não se abre ali: vai-se ao sítio dela.
  const openTask = (id: string) => {
    const inNote = Platform.OS === 'web' && !!document.querySelector(`[data-task-id="${id}"][data-note-embed]`);
    const task = store.tasks.find((t) => t.id === id);
    if (inNote && task) openTaskWhereItLives(frame, task);
    else frame.open(id);
  };
  // Mudar várias de "quando" ou de pasta tira-as da vista: a seleção acaba aí.
  const doneAll = (f: () => void) => done(() => {
    f();
    if (ids.length > 1) frame.clearSelection();
  });

  return (
    <Popover anchor={anchor} onClose={frame.closeMenu} width={page === 'when' ? 300 : 260}>
      {ids.length > 1 && (
        <Text variant="label" color="textTertiary" style={styles.menuLabel}>{ids.length} tarefas</Text>
      )}
      {page === 'when' ? (
        <WhenPicker
          value={list.length === 1 ? list[0] : null}
          onChange={(patch) => list.forEach((t) => store.updateTask(t.id, patch))}
          onClose={doneAll(() => {})}
        />
      ) : page === 'move' ? (
        <ScrollView style={{ maxHeight: 360 }}>
          <Menu>
            <MenuItem icon="file-tray-outline" label="Entrada (sem pasta)" onPress={doneAll(() => actions.move(ids, null))} />
            {folders.map((f) => (
              <MenuItem key={f.id} icon={folderIcon(f)} label={f.name || 'Sem nome'} onPress={doneAll(() => actions.move(ids, f.id))} />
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
            {ids.length === 1 && <MenuItem icon="open-outline" label="Abrir" onPress={done(() => openTask(ids[0]))} />}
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

export { SearchPalette } from './Search';

const styles = StyleSheet.create({
  menuLabel: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 2 },
  barHost: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: space[2], height: 48, borderRadius: radius.full, borderWidth: StyleSheet.hairlineWidth, maxWidth: layout.readingWidth },
  barDivider: { width: StyleSheet.hairlineWidth, height: 22, marginHorizontal: space[1] },
});
