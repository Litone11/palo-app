import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { ScrollView, StyleSheet, Text as RNText, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFrame } from '@/components/editing';
import { useCapture } from '@/components/Shell';
import { TaskSection, useSticky } from '@/components/TaskList';
import { sameDay } from '@/lib/dates';
import { byListOrder, isInbox, isToday, when } from '@/lib/lists';
import { useStore } from '@/lib/store';
import { useColors } from '@/theme/theme';
import { hue, layout, radius, space } from '@/theme/tokens';
import { Icon, IconButton, Text, Touchable, useIsWide } from '@/ui';

const weekdays = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const months = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/**
 * O separador Hoje do telemóvel: uma frase com o resumo do dia, o que há
 * para fazer hoje num cartão com o progresso, e a Entrada por arrumar.
 * Nos ecrãs largos a barra lateral já mostra as listas: abre no Painel.
 */
export default function Home() {
  const wide = useIsWide();
  if (wide) return <Redirect href="/dashboard" />;
  return <HomeToday />;
}

function HomeToday() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { tasks } = useStore();
  const { setSearchOpen } = useFrame();
  const now = new Date();
  useCapture(when.today());

  const all = useSticky(tasks.filter((t) => isToday(t, now))).sort(byListOrder);
  const day = all.filter((t) => t.when_bucket !== 'evening');
  const evening = all.filter((t) => t.when_bucket === 'evening');
  const inbox = useSticky(tasks.filter(isInbox)).sort(byListOrder);
  const done = tasks.filter((t) => !t.deleted_at && t.is_completed && t.completed_at && sameDay(new Date(t.completed_at), now)).length;
  const habits = all.filter((t) => t.recurrence).length;
  const left = all.length;
  const total = left + done;

  const h = now.getHours();
  const greet = h < 6 ? 'Boa noite.' : h < 13 ? 'Bom dia.' : h < 20 ? 'Boa tarde.' : 'Boa noite.';
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={[styles.page, { paddingTop: insets.top + space[4], paddingBottom: insets.bottom + 140 }]} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <Text variant="meta" color="textTertiary">{`${weekdays[now.getDay()]}, ${now.getDate()} de ${months[now.getMonth()]}`}</Text>
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <IconButton icon="search" label="Procurar" onPress={() => setSearchOpen(true)} />
          <IconButton icon="settings-outline" label="Definições" onPress={() => router.navigate('/settings')} />
        </View>
      </View>

      {/* A frase do dia: o que conta vem a claro, com o seu ícone de cor; o resto fica cinzento. */}
      <RNText style={[styles.summary, { color: c.textQuaternary }]} accessibilityRole="header">
        {greet}{' '}
        {left === 0 ? (
          <>Hoje <Hi>não tens nada</Hi> por fazer.</>
        ) : (
          <>
            Hoje tens <Glyph name="checkbox-outline" color={hue.blue} /><Hi> {plural(left - habits, 'tarefa', 'tarefas')}</Hi>
            {habits > 0 ? <> e <Glyph name="repeat" color={hue.purple} /><Hi> {plural(habits, 'hábito', 'hábitos')}</Hi></> : null}.
          </>
        )}
        {inbox.length > 0 ? <> Há <Glyph name="file-tray-outline" color={hue.orange} /><Hi> {inbox.length} na Entrada</Hi> por arrumar.</> : null}
      </RNText>

      <View style={styles.stats}>
        <Stat n={done} label={done === 1 ? 'feita' : 'feitas'} />
        <Stat n={left} label="por fazer" />
        {evening.length > 0 && <Stat n={evening.length} label="esta noite" />}
      </View>

      <Panel title="Tarefas de hoje" subtitle={left === 0 ? 'Tudo feito' : `Faltam ${left}`}>
        {total > 0 && <Progress done={done} total={total} />}
        <TaskSection tasks={day} context="today" zone={{ id: 'today:day', patch: when.today() }} add={when.today()} />
        {evening.length > 0 && (
          <TaskSection title="Esta noite" trailing={<Icon name="moon-outline" size={15} color="textTertiary" />} tasks={evening} context="today" zone={{ id: 'today:evening', patch: when.evening() }} />
        )}
      </Panel>

      <Panel title="Entrada" subtitle={inbox.length === 0 ? 'Nada por arrumar' : `${inbox.length} por arrumar`} onOpen={() => router.navigate('/inbox')}>
        <TaskSection tasks={inbox.slice(0, 6)} context="inbox" add={{}} />
      </Panel>
    </ScrollView>
  );
}

/** Palavras que contam, a claro. */
function Hi({ children }: { children: ReactNode }) {
  const c = useColors();
  return <RNText style={{ color: c.text }}>{children}</RNText>;
}

function Glyph({ name, color }: { name: ComponentProps<typeof Ionicons>['name']; color: string }) {
  return <Ionicons name={name} size={24} color={color} />;
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <Text variant="meta" color="textTertiary">
      <Text variant="meta" style={{ fontWeight: '600' }}>{n}</Text> {label}
    </Text>
  );
}

/** Um cartão com título, subtítulo e o conteúdo por baixo de um fio. */
function Panel({ title, subtitle, onOpen, children }: { title: string; subtitle: string; onOpen?: () => void; children: ReactNode }) {
  const c = useColors();
  const head = (
    <View style={styles.panelHead}>
      <View style={{ flex: 1 }}>
        <Text variant="headline">{title}</Text>
        <Text variant="meta" color="textTertiary" style={{ marginTop: 2 }}>{subtitle}</Text>
      </View>
      {onOpen && <Icon name="chevron-forward" size={16} color="textQuaternary" />}
    </View>
  );
  return (
    <View style={[styles.panel, { backgroundColor: c.card, borderColor: c.border }]}>
      {onOpen ? <Touchable onPress={onOpen} accessibilityRole="link" accessibilityLabel={title}>{head}</Touchable> : head}
      <View style={[styles.rule, { backgroundColor: c.border }]} />
      {children}
    </View>
  );
}

/** Uma barra aos bocados, um por tarefa (até 10; mais do que isso, contínua). */
function Progress({ done, total }: { done: number; total: number }) {
  const c = useColors();
  const pct = Math.round((done / total) * 100);
  const segments = total <= 10 ? Array.from({ length: total }, (_, i) => i < done) : null;
  return (
    <View style={styles.progress}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="meta" color="textTertiary"><Text variant="meta">{`${done} de ${total}`}</Text> feitas</Text>
        <Text variant="meta" color="textTertiary">{`${pct}%`}</Text>
      </View>
      <View style={styles.bar}>
        {segments ? (
          segments.map((on, i) => <View key={i} style={[styles.seg, { backgroundColor: on ? hue.green : c.chip }]} />)
        ) : (
          <View style={[styles.seg, { backgroundColor: c.chip }]}>
            <View style={{ width: `${pct}%`, height: '100%', borderRadius: 4, backgroundColor: hue.green }} />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: layout.pageInsetPhone, gap: space[5] },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  summary: { fontFamily: 'Inter_500Medium', fontWeight: '500', fontSize: 30, lineHeight: 38, letterSpacing: -0.8 },
  stats: { flexDirection: 'row', gap: space[4], marginTop: -space[2] },
  panel: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', paddingBottom: space[1] },
  panelHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14 },
  rule: { height: StyleSheet.hairlineWidth },
  progress: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 6, gap: 10 },
  bar: { flexDirection: 'row', gap: 5 },
  seg: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
});
