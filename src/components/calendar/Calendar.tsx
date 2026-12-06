import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type ViewInstance } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { useCapture } from '@/components/editing';
import { EditorBody } from '@/components/tasks';
import { NO_AREA, NOTHING_HIDDEN, showAllAreas, toggleArea, useHiddenAreas } from '@/lib/areaFilter';
import { addDays, formatDue, monthLong, sameDay, startOfDay } from '@/lib/dates';
import { haptic } from '@/lib/haptics';
import { isUpcoming, listName, when } from '@/lib/lists';
import { live, useStore } from '@/lib/store';
import { ParaCategory } from '@/lib/types';
import { useTrash } from '@/lib/useTrash';
import { typing } from '@/lib/web';
import { elevation, radius, space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Anchored, Button, Icon, Menu, MenuItem, Popover, Segmented, Separator, Text, Touchable } from '@/ui';

import { EventChip } from './Chip';
import { CalendarContext, measure, useCalendar, type Drag, type Grid, type Rect, type Target } from './context';
import { clock, useCalendarDays, weekOf, whenAt, type Entry } from './model';
import { Agenda } from './Agenda';
import { MonthGrid } from './MonthGrid';
import { TimeGrid } from './TimeGrid';

export type CalendarView = 'day' | 'week' | 'month';

type Pop = { kind: 'task'; id: string; anchor: Rect; fresh: boolean; below?: boolean } | { kind: 'day'; day: Date; anchor: Rect };

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
const monthShort = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const sameTarget = (a: Target | null, b: Target | null) => a === b || (!!a && !!b && sameDay(a.day, b.day) && a.minutes === b.minutes);

/** O que fica à vista numa vista: a segunda da semana, o dia 1 do mês, ou o dia. */
function anchorFor(view: CalendarView, d: Date) {
  if (view === 'week') return weekOf(d)[0];
  if (view === 'month') return new Date(d.getFullYear(), d.getMonth(), 1);
  return startOfDay(d);
}

/** A semana do ano (ISO 8601), como nos calendários europeus. */
function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

/**
 * O calendário dos ecrãs largos, ao jeito do Fantastical e do Calendário da
 * Apple: o dia, a semana ou o mês a encher a página, e à direita um mês
 * pequeno com a agenda do dia escolhido. ‹ Hoje › anda, e o teclado também
 * (← → T, e D, S, M para a vista). Uma tarefa abre-se num popover junto
 * dela, sem sair do calendário.
 */
export function Calendar({ view: shownAs, onView, list }: { view: CalendarView | 'list'; onView: (v: CalendarView | 'list') => void; list?: ReactNode }) {
  // A lista vive aqui dentro para ter o mesmo painel que o dia: por dentro
  // conta como a vista de um dia (as setas e o mês pequeno escolhem o dia da
  // agenda), e por fora mostra a lista em vez da grelha.
  const isList = shownAs === 'list';
  const view: CalendarView = isList ? 'day' : shownAs;
  const c = useColors();
  const store = useStore();
  const trash = useTrash();
  const today = startOfDay(new Date());
  // O que está à vista: o primeiro dia (semana e dia) ou o dia 1 do mês.
  const [anchor, setAnchor] = useState(() => anchorFor(view, today));
  const [selected, setSelected] = useState(today);
  const [pop, setPop] = useState<Pop | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [shownView, setShownView] = useState(view);
  const grid = useRef<Grid | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const grab = useRef({ dx: 0, dy: 0 });
  const root = useRef<ViewInstance>(null);
  const rootRect = useRef<Rect>({ x: 0, y: 0, width: 0, height: 0 });
  const weekScroll = useRef<number | null>(null);
  const [width, setWidth] = useState(0);
  const [mini, setMini] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [miniFor, setMiniFor] = useState(`${today.getFullYear()}-${today.getMonth()}`);
  // As áreas escondidas valem na semana, no mês e na lista; o dia mostra tudo.
  const hiddenAreas = useHiddenAreas();
  const hidden = shownAs === 'day' ? NOTHING_HIDDEN : hiddenAreas;
  const ghostX = useSharedValue(0);
  const ghostY = useSharedValue(0);
  useCapture(isList ? when.tomorrow() : when.on(selected));

  // Ao trocar de vista, a semana, o dia ou o mês abrem no dia escolhido.
  if (view !== shownView) {
    setShownView(view);
    setAnchor(anchorFor(view, selected));
  }
  // O mês pequeno acompanha o calendário quando este muda de mês (na semana,
  // o mês do meio dela: a de 30 nov a 6 dez é de dezembro).
  const focus = view === 'week' ? addDays(anchor, 3) : anchor;
  const anchorMonth = `${focus.getFullYear()}-${focus.getMonth()}`;
  if (anchorMonth !== miniFor) {
    setMiniFor(anchorMonth);
    setMini(new Date(focus.getFullYear(), focus.getMonth(), 1));
  }

  const shift = useCallback(
    (n: number) => {
      setAnchor((a) => (view === 'month' ? new Date(a.getFullYear(), a.getMonth() + n, 1) : addDays(a, (view === 'week' ? 7 : 1) * n)));
      // Na vista de um dia, o dia escolhido é o que se vê.
      if (view === 'day') setSelected((s) => addDays(s, n));
    },
    [view],
  );
  const goToday = useCallback(() => {
    const t = startOfDay(new Date());
    setAnchor(anchorFor(view, t));
    setSelected(t);
  }, [view]);
  // O scroll diz o que passou a estar à vista; no dia, é também o escolhido.
  const onVisible = useCallback(
    (d: Date) => {
      setAnchor(d);
      if (view === 'day') setSelected(d);
    },
    [view],
  );

  // ← e → andam, T volta a hoje. Não quando se escreve ou há um popover aberto.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (typing() || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[aria-modal="true"]')) return;
      const k = e.key.toLowerCase();
      if (e.key === 'ArrowLeft') shift(-1);
      else if (e.key === 'ArrowRight') shift(1);
      else if (k === 't') goToday();
      else if (k === 'd') onView('day');
      else if (k === 's') onView('week');
      else if (k === 'm') onView('month');
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [shift, goToday, onView]);

  const openEntry = useCallback((entry: Entry, rect: Rect) => {
    setPop({ kind: 'task', id: entry.task.id, anchor: rect, fresh: false });
  }, []);
  const openDay = useCallback((day: Date, rect: Rect) => setPop({ kind: 'day', day, anchor: rect }), []);
  const create = useCallback(
    (day: Date, minutes: number | null, rect: Rect, duration?: number) => {
      const task = store.addTask({ ...whenAt(day, minutes), duration: minutes !== null ? (duration ?? null) : null });
      setPop({ kind: 'task', id: task.id, anchor: rect, fresh: true });
    },
    [store],
  );
  // O botão Nova tarefa e a tecla N: uma tarefa no dia escolhido, aberta junto ao botão.
  const addButton = useRef<ViewInstance>(null);
  const addOnSelected = useCallback(() => {
    measure(addButton.current).then((r) => {
      create(selected, null, r);
      // Do botão, abre por baixo dele; nas tarefas, ao lado.
      setPop((p) => p && p.kind === 'task' ? { ...p, below: true } : p);
    });
  }, [create, selected]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'n' || typing() || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      addOnSelected();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [addOnSelected]);

  const dragStart = useCallback((entry: Entry, x: number, y: number, rect: Rect) => {
    grab.current = { dx: x - rect.x, dy: y - rect.y };
    grid.current?.prepare();
    // O alvo conta logo: um arrasto rápido pode largar sem outro movimento.
    const d = { entry, target: grid.current?.hit(x, y, y - grab.current.dy) ?? null, width: rect.width, height: rect.height };
    dragRef.current = d;
    setDrag(d);
    setPop(null);
    measure(root.current).then((r) => {
      rootRect.current = r;
      ghostX.set(x - grab.current.dx - r.x);
      ghostY.set(y - grab.current.dy - r.y);
    });
  }, [ghostX, ghostY]);
  const dragMove = useCallback((x: number, y: number) => {
    const d = dragRef.current;
    if (!d) return;
    ghostX.set(x - grab.current.dx - rootRect.current.x);
    ghostY.set(y - grab.current.dy - rootRect.current.y);
    const target = grid.current?.hit(x, y, y - grab.current.dy) ?? null;
    if (sameTarget(target, d.target)) return;
    const next = { ...d, target };
    dragRef.current = next;
    setDrag(next);
  }, [ghostX, ghostY]);
  const dragEnd = useCallback(() => {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    const task = d?.entry.task;
    const t = d?.target;
    if (!d || !task || !t) return;
    const minutes = t.keepTime ? (d.entry.minutes ?? null) : t.minutes;
    const before = task.when_date ? new Date(task.when_date) : null;
    const unchanged = before && sameDay(before, t.day) && (minutes === null ? !task.has_when_time : task.has_when_time && before.getHours() * 60 + before.getMinutes() === minutes);
    if (unchanged) return;
    store.updateTask(task.id, whenAt(t.day, minutes));
    haptic('drop');
  }, [store]);
  const registerGrid = useCallback((g: Grid | null) => {
    grid.current = g;
  }, []);

  const context = useMemo(
    () => ({ selected, select: setSelected, openKey: pop?.kind === 'task' ? pop.id : null, openEntry, openDay, create, drag, dragStart, dragMove, dragEnd, registerGrid, hidden }),
    [selected, pop, openEntry, openDay, create, drag, dragStart, dragMove, dragEnd, registerGrid, hidden],
  );

  // Dois cliques num dia com uma tarefa aberta: o primeiro fechou-a, o
  // segundo (que cai no fundo do popover) cria a tarefa nesse dia.
  const doubleOutside = useCallback(
    (x: number, y: number) => {
      if (Platform.OS !== 'web') return false;
      const cell = document.elementsFromPoint(x, y).find((el) => !el.closest('[aria-modal]'))?.closest('[data-day]');
      const key = cell?.getAttribute('data-day');
      if (!cell || !key) return false;
      const [year, month, day] = key.split('-').map(Number);
      const r = cell.getBoundingClientRect();
      create(new Date(year, month, day), null, { x: r.left, y: r.top, width: r.width, height: r.height });
      return true;
    },
    [create],
  );

  const closePop = () => {
    if (pop?.kind === 'task' && pop.fresh) {
      const task = store.tasks.find((t) => t.id === pop.id);
      // Criada e nada escrito: a tarefa não chega a existir.
      if (task && !task.title.trim() && !task.notes.trim()) store.purge('tasks', task.id);
    }
    setPop(null);
  };
  const popTask = pop?.kind === 'task' ? store.tasks.find((t) => t.id === pop.id && !t.deleted_at) : undefined;

  const ghost = useAnimatedStyle(() => ({ transform: [{ translateX: ghostX.get() }, { translateY: ghostY.get() }] }));
  // Na grelha das horas, quem mostra onde cai é a pré-visualização encaixada.
  const showGhost = !!drag && !(view === 'week' && drag.target?.minutes != null);

  const week = Array.from({ length: 7 }, (_, i) => addDays(anchor, i));
  // O título: o mês (ou os dois meses de uma semana que os atravessa) e o ano.
  const titleMonth =
    view === 'week' && week[0].getMonth() !== week[6].getMonth()
      ? `${capital(monthShort[week[0].getMonth()])} – ${capital(monthShort[week[6].getMonth()])}`
      : capital(monthLong[(view === 'week' ? week[0] : anchor).getMonth()]);
  const titleYear = (view === 'week' ? week[6] : anchor).getFullYear();
  const days = useCalendarDays(hidden);
  const monthOpen = view === 'month'
    ? Array.from({ length: new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate() }, (_, i) => days(new Date(anchor.getFullYear(), anchor.getMonth(), i + 1)))
        .reduce((n, d) => n + [...d.allDay, ...d.timed].filter((e) => !e.done).length, 0)
    : 0;
  const subtitle =
    view === 'month'
      ? monthOpen ? `${monthOpen} ${monthOpen === 1 ? 'tarefa' : 'tarefas'} por fazer` : 'Nada por fazer este mês'
      : view === 'week'
        ? `Semana ${isoWeek(week[0])}  ·  ${week[0].getDate()} ${monthShort[week[0].getMonth()]} – ${week[6].getDate()} ${monthShort[week[6].getMonth()]}`
        : `${capital(formatDue(anchor.toISOString(), false))}${sameDay(anchor, today) ? '' : `  ·  ${anchor.getDate()} de ${monthLong[anchor.getMonth()]}`}`;
  // O mês pequeno e a agenda só na lista e no dia; a semana e o mês já mostram os dias todos.
  const panel = width >= 1000 && view === 'day';
  const upcomingOpen = isList ? store.tasks.filter((t) => isUpcoming(t) && !t.is_completed).length : 0;
  const inView = (d: Date) => (view === 'month' ? d.getMonth() === anchor.getMonth() && d.getFullYear() === anchor.getFullYear() : view === 'week' ? week.some((w) => sameDay(w, d)) : sameDay(d, anchor));
  const pick = (d: Date) => {
    setSelected(d);
    if (!inView(d)) setAnchor(anchorFor(view, d));
  };

  return (
    <CalendarContext.Provider value={context}>
      <View ref={root} style={styles.root} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {/* A barra vai de ponta a ponta; o seletor de vista fica na ponta direita, como na lista. */}
        <CalendarBar
          title={
            isList ? (
              <Text variant="title" numberOfLines={1} accessibilityRole="header" style={styles.title}>{listName.upcoming}</Text>
            ) : (
              <Animated.View key={`${titleMonth}${titleYear}`} entering={FadeIn.duration(180)}>
                <Text variant="title" numberOfLines={1} accessibilityRole="header" style={styles.title}>{`${titleMonth} ${titleYear}`}</Text>
              </Animated.View>
            )
          }
          subtitle={isList ? (upcomingOpen ? `${upcomingOpen} ${upcomingOpen === 1 ? 'tarefa' : 'tarefas'} por fazer` : 'Nada marcado') : subtitle}
          view={shownAs}
          onView={onView}
          filter={shownAs !== 'day'}>
          {!isList && (
          <>
          <View ref={addButton} collapsable={false}>
            <Button kind="primary" icon="add" title="Nova tarefa" onPress={addOnSelected} />
          </View>
          {/* ‹ Hoje ›: uma caixa só, com o Hoje entre dois fios. */}
          <View style={[styles.nav, { backgroundColor: c.surface, borderColor: c.border }]}>
            <NavButton icon="chevron-back" label="Anterior" onPress={() => shift(-1)} />
            <Pressable
              onPress={goToday}
              accessibilityRole="button"
              accessibilityLabel="Hoje"
              style={(state) => [styles.today, { borderColor: c.border }, (state as { hovered?: boolean }).hovered && { backgroundColor: c.well }]}>
              <Text variant="control">Hoje</Text>
            </Pressable>
            <NavButton icon="chevron-forward" label="Seguinte" onPress={() => shift(1)} />
          </View>
          </>
          )}
        </CalendarBar>

        {/* A grelha vai de margem a margem: da barra lateral ao painel. */}
        <View style={styles.body}>
          <Animated.View key={shownAs} entering={FadeIn.duration(160)} style={styles.grid}>
            {isList ? (
              <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">{list}</ScrollView>
            ) : view === 'month' ? (
              <MonthGrid anchor={anchor} onVisible={setAnchor} />
            ) : (
              <TimeGrid anchor={anchor} count={view === 'week' ? 7 : 1} scrollRef={weekScroll} onVisible={onVisible} />
            )}
          </Animated.View>
          {panel && (
            <Agenda
              month={mini}
              onMonth={(n) => setMini((m) => new Date(m.getFullYear(), m.getMonth() + n, 1))}
              onPick={pick}
            />
          )}
        </View>

        {showGhost && drag && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.ghost,
              { width: Math.max(drag.width, 120), height: drag.height, backgroundColor: c.raised, borderColor: c.borderHover, ...elevation(2, c) },
              ghost,
            ]}>
            <View style={[styles.ghostRing, { borderColor: c.control }]} />
            <Text variant="control" numberOfLines={1} style={styles.ghostText}>{drag.entry.title || 'Nova tarefa'}</Text>
            {drag.entry.minutes !== undefined && <Text variant="small" color="textTertiary" style={styles.ghostText}>{clock(drag.entry.minutes)}</Text>}
          </Animated.View>
        )}
      </View>

      <Popover anchor={pop?.kind === 'task' && popTask ? pop.anchor : null} onClose={closePop} onDoubleOutside={doubleOutside} width={400} beside={!(pop?.kind === 'task' && pop.below)}>
        {popTask && <EditorBody pop task={popTask} onClose={closePop} onTrash={() => { trash('tasks', popTask.id); setPop(null); }} />}
      </Popover>
      <Popover anchor={pop?.kind === 'day' ? pop.anchor : null} onClose={closePop} onDoubleOutside={doubleOutside} width={280} beside>
        {pop?.kind === 'day' && <DayList day={pop.day} />}
      </Popover>
    </CalendarContext.Provider>
  );
}

const VIEWS = [
  { value: 'day', label: 'Dia' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mês' },
  { value: 'list', label: 'Lista' },
] as const;

/**
 * A barra de cima do Em breve, igual no calendário e na lista: o título à
 * esquerda, os controlos da vista a seguir, e o seletor Dia, Semana, Mês,
 * Lista sempre na ponta direita, para não mudar de sítio ao trocar.
 */
export function CalendarBar({
  title,
  subtitle,
  view,
  onView,
  filter,
  children,
}: {
  title: ReactNode;
  subtitle: string;
  view: CalendarView | 'list';
  onView: (v: CalendarView | 'list') => void;
  /** Mostra o filtro das áreas (na semana, no mês e na lista). */
  filter?: boolean;
  children?: ReactNode;
}) {
  const c = useColors();
  return (
    <View style={[styles.toolbar, { borderBottomColor: c.border }]}>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        {title}
        <Text variant="meta" color="textTertiary" style={[styles.subtitle, tabular]}>{subtitle}</Text>
      </View>
      {children}
      {filter && <AreaFilter />}
      {/* Os controlos com 28 de altura, alinhados ao centro uns dos outros. */}
      <View style={styles.control}>
        <Segmented value={view} options={[...VIEWS]} onChange={(v) => onView(v)} />
      </View>
    </View>
  );
}

/** Uma seta do ‹ Hoje ›, à medida do resto da barra. */
function NavButton({ icon, label, onPress }: { icon: 'chevron-back' | 'chevron-forward'; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={(state) => [styles.arrow, (state as { hovered?: boolean }).hovered && { backgroundColor: c.well }]}>
      {({ hovered }: { pressed: boolean; hovered?: boolean }) => <Icon name={icon} size={13} color={hovered ? 'text' : 'textSecondary'} />}
    </Pressable>
  );
}

/**
 * Que áreas aparecem no calendário, cada uma com a sua cor. Tocar mostra ou
 * esconde, sem fechar; fica guardado. O que não tem área conta como uma.
 */
function AreaFilter() {
  const c = useColors();
  const { folders } = useStore();
  const hidden = useHiddenAreas();
  const areas = live(folders)
    .filter((f) => f.category === ParaCategory.Areas && !f.is_archived)
    .sort((a, b) => a.sort_order - b.sort_order);
  const options = [
    ...areas.map((a) => ({ id: a.id, name: a.name || 'Sem nome', color: a.color_hex || c.textTertiary })),
    { id: NO_AREA, name: 'Sem área', color: c.textTertiary },
  ];
  const off = options.filter((o) => hidden.has(o.id)).length;
  return (
    <Anchored
      width={240}
      trigger={(open) => (
        <Pressable
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={off ? `Áreas, ${off} ${off === 1 ? 'escondida' : 'escondidas'}` : 'Áreas'}
          style={(state) => [
            styles.filter,
            off
              ? { backgroundColor: c.accentSoft, borderColor: 'transparent' }
              : { backgroundColor: (state as { hovered?: boolean }).hovered ? c.well : c.surface, borderColor: c.border },
          ]}>
          {({ hovered }: { pressed: boolean; hovered?: boolean }) => {
            const ink = off ? 'accentText' : hovered ? 'text' : 'textSecondary';
            return (
              <>
                <Icon name={off ? 'funnel' : 'funnel-outline'} size={12} color={ink} />
                <Text variant="control" color={ink} style={tabular}>{off ? `Áreas · ${options.length - off}/${options.length}` : 'Áreas'}</Text>
              </>
            );
          }}
        </Pressable>
      )}>
      {() => (
        <Menu>
          <Text variant="label" color="textQuaternary" style={styles.filterHead}>Mostrar no calendário</Text>
          {options.map((o) => (
            <AreaOption key={o.id} name={o.name} color={o.color} on={!hidden.has(o.id)} onPress={() => toggleArea(o.id)} />
          ))}
          {off > 0 && (
            <>
              <Separator />
              <MenuItem icon="eye-outline" label="Mostrar todas" onPress={showAllAreas} />
            </>
          )}
        </Menu>
      )}
    </Anchored>
  );
}

/** Uma área no filtro: a caixa cheia com a cor dela quando aparece, vazia quando não. */
function AreaOption({ name, color, on, onPress }: { name: string; color: string; on: boolean; onPress: () => void }) {
  return (
    <Touchable onPress={onPress} rounded={radius.sm} style={styles.option} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={name}>
      <View style={[styles.box, { borderColor: color, backgroundColor: on ? color : 'transparent' }]}>
        {on && <Icon name="checkmark" size={11} color="onAccent" />}
      </View>
      <Text variant="row" color={on ? 'text' : 'textTertiary'} numberOfLines={1} style={{ flex: 1 }}>{name}</Text>
    </Touchable>
  );
}

/** Tudo o que há num dia, quando não cabe na célula. */
function DayList({ day }: { day: Date }) {
  const { hidden } = useCalendar();
  const dayOf = useCalendarDays(hidden);
  const { allDay, timed } = dayOf(day);
  return (
    <View style={styles.dayList}>
      <Text variant="headline" style={{ paddingHorizontal: 6, paddingBottom: space[2] }}>{formatDue(day.toISOString(), false)}</Text>
      {[...allDay, ...timed].map((e) => <EventChip key={e.key} entry={e} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flex: 1, flexDirection: 'row' },
  // O título e os controlos numa faixa com um fio por baixo, colada à grelha.
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: space[5], paddingTop: space[4], paddingBottom: 14, borderBottomWidth: 1 },
  title: { letterSpacing: -0.45, lineHeight: 24 },
  subtitle: { fontSize: 12, lineHeight: 16 },
  control: { height: 28, justifyContent: 'center' },
  nav: { flexDirection: 'row', alignItems: 'stretch', height: 28, borderRadius: radius.button, borderWidth: 1, overflow: 'hidden' },
  arrow: { width: 28, alignItems: 'center', justifyContent: 'center' },
  today: { paddingHorizontal: 10, justifyContent: 'center', borderLeftWidth: 1, borderRightWidth: 1 },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingHorizontal: 10, borderRadius: radius.button, borderWidth: 1 },
  filterHead: { paddingHorizontal: 10, paddingTop: 4, paddingBottom: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34, paddingHorizontal: 10 },
  box: { width: 15, height: 15, borderRadius: 4, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  grid: { flex: 1 },
  ghost: { position: 'absolute', left: 0, top: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 7, borderRadius: radius.sm, borderWidth: 1, zIndex: 20 },
  ghostRing: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
  ghostText: { flexShrink: 1 },
  dayList: { padding: space[2], gap: 2 },
});
