import { router, useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View, type TextInputInstance, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { areaOf } from '@/lib/folders';
import { rememberRecent, useRecent } from '@/lib/recent';
import { excerpt, fold, hitKey, ranges, search, type Hit, type Kind } from '@/lib/search';
import { live, noteTitle, useStore } from '@/lib/store';

import { useCard, usePlace } from '../cardState';
import { isArea, nameOf, Pill } from '../folders';
import { Glyph, Paw } from '../Glyphs';
import { goBack } from '../Header';
import { IconPress, Press, TickBox, Words } from '../kit';
import { C, font, toneOf, web } from '../look';
import { ago } from '../noteText';
import { shortDayOf } from '../rows';

const where = {};
const shows = () => true;
const kinds: { kind: Kind; title: string }[] = [
  { kind: 'task', title: 'Tarefas' },
  { kind: 'folder', title: 'Listas' },
  { kind: 'note', title: 'Notas' },
];
const FEW = 5;
const MANY = 60;

/** Procurar em tudo: tarefas, listas e notas. Sem nada escrito, o que se abriu há pouco. */
export default function Search() {
  const { only } = useLocalSearchParams<{ only?: Kind }>();
  const store = useStore();
  const insets = useSafeAreaInsets();
  const recent = useRecent();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Kind | ''>(only ?? '');
  const [withDone, setWithDone] = useState(false);
  const field = useRef<TextInputInstance>(null);
  usePlace(where, shows);

  // Depois de o ecrã entrar: antes disso o Android não abre o teclado.
  useEffect(() => {
    const timer = setTimeout(() => field.current?.focus(), 80);
    return () => clearTimeout(timer);
  }, []);

  const asked = useDeferredValue(query);
  const words = useMemo(() => fold(asked.trim()).split(/\s+/).filter(Boolean), [asked]);
  const { folders, tasks, notes, headings, checklist_items } = store;
  const hits = useMemo(() => search({ folders, tasks, notes, headings, checklist_items }, asked, withDone), [folders, tasks, notes, headings, checklist_items, asked, withDone]);
  const groups = kinds.map((k) => ({ ...k, hits: hits.filter((h) => h.kind === k.kind) })).filter((g) => g.hits.length && (!filter || filter === g.kind));

  const lately = recent.flatMap((r): Hit[] => {
    if (r.kind === 'task') return live(tasks).filter((t) => t.id === r.id).map((task) => ({ kind: 'task', task, score: 0 }));
    if (r.kind === 'folder') return live(folders).filter((f) => f.id === r.id).map((folder) => ({ kind: 'folder', folder, score: 0 }));
    return live(notes).filter((n) => n.id === r.id).map((note) => ({ kind: 'note', note, score: 0 }));
  });

  return (
    <View style={{ flex: 1, paddingTop: insets.top || 12 }}>
      <View style={styles.bar}>
        <IconPress name="back" label="Voltar" size={24} onPress={() => goBack('/today')} />
        <View style={styles.field}>
          <Glyph name="search" size={18} color={C.sec} />
          <TextInput
            ref={field}
            value={query}
            onChangeText={setQuery}
            placeholder={filter === 'note' ? 'Procurar nas notas' : 'Procurar'}
            accessibilityLabel="Procurar"
            maxFontSizeMultiplier={1.3}
            placeholderTextColor={C.sec}
            keyboardAppearance="dark"
            selectionColor={C.acc}
            cursorColor={C.acc}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            style={styles.input}
          />
          {!!query && <IconPress name="close" label="Limpar" size={18} color={C.sec} onPress={() => { setQuery(''); field.current?.focus(); }} />}
        </View>
      </View>
      <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.chips}>
        <Pill title="Tudo" bg={C.card} on={!filter} onPress={() => setFilter('')} />
        {kinds.map((k) => <Pill key={k.kind} title={k.title} bg={C.card} on={filter === k.kind} onPress={() => setFilter(k.kind)} />)}
        <Pill title="Com as feitas" bg={C.card} on={withDone} onPress={() => setWithDone(!withDone)} />
      </ScrollView>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32 + insets.bottom }}>
        {!words.length && lately.length > 0 && <Group title="Abertas há pouco">{lately.map((h) => <Result key={hitKey(h)} hit={h} words={words} />)}</Group>}
        {words.length > 0 && !groups.length && <Words line={21} color={C.sec} style={{ padding: 8 }}>{filter && hits.length ? 'Nada aqui. Vê em Tudo.' : withDone ? 'Nada tem isso.' : 'Nada tem isso. As tarefas feitas não estão a contar.'}</Words>}
        {words.length > 0 && groups.map((g) => (
          <Group key={g.kind} title={g.title}>
            {g.hits.slice(0, filter ? MANY : FEW).map((h) => <Result key={hitKey(h)} hit={h} words={words} />)}
            {!filter && g.hits.length > FEW && (
              <Press onPress={() => setFilter(g.kind)} style={styles.more}><Words size={14} weight="medium" color={C.acc}>{`Ver ${g.hits.length === FEW + 1 ? 'mais 1' : `mais ${g.hits.length - FEW}`}`}</Words></Press>
            )}
          </Group>
        ))}
      </ScrollView>
    </View>
  );
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <View style={{ paddingTop: 8, paddingBottom: 6 }}>
    <Words accessibilityRole="header" weight="display" size={19} line={24} style={{ paddingHorizontal: 8, paddingBottom: 4 }}>{title}</Words>
    {children}
  </View>
);

/** Uma linha encontrada: a cor do sítio, o nome e onde está o que se procurou. */
function Result({ hit, words }: { hit: Hit; words: string[] }) {
  const { folders } = useStore();
  const { edit } = useCard();
  const place = folders.find((f) => f.id === (hit.kind === 'folder' ? hit.folder.id : hit.kind === 'task' ? hit.task.folder_id : hit.note.folder_id));
  const tone = toneOf(place);
  const done = hit.kind === 'task' && hit.task.is_completed;
  const title = hit.kind === 'task' ? hit.task.title || 'Sem nome' : hit.kind === 'folder' ? nameOf(hit.folder) : noteTitle(hit.note);
  const about =
    hit.kind === 'task' ? [place?.name, shortDayOf(hit.task)].filter(Boolean).join(', ') || 'Entrada'
    : hit.kind === 'folder' ? (isArea(hit.folder) ? 'Área' : (areaOf(hit.folder.id, folders)?.name ?? 'Projeto'))
    : [place?.name, ago(hit.note.updated_at)].filter(Boolean).join(', ');
  const go = () => {
    if (hit.kind === 'task') {
      rememberRecent({ kind: 'task', id: hit.task.id });
      edit(hit.task.id);
    } else router.push(hit.kind === 'folder' ? `/folder/${hit.folder.id}` : `/note/${hit.note.id}`);
  };
  return (
    <Press onPress={go} accessibilityLabel={`${title}, ${about}`} style={styles.result}>
      <View style={styles.icon}>
        {hit.kind === 'task' ? <TickBox on={done} ring={tone.ring} /> : (
          <View style={[styles.square, { backgroundColor: tone.edge }]}>{hit.kind === 'note' ? <Glyph name="note" size={16} color={tone.soft} /> : <Paw size={15} color={tone.soft} />}</View>
        )}
      </View>
      <View style={styles.words}>
        <Marked text={title} words={words} color={done ? C.sec : C.ink} />
        <Words size={13} line={17} color={C.sec} numberOfLines={1}>{about}</Words>
        {hit.where && <Marked small text={excerpt(hit.where.text, words, 24)} words={words} color={C.sec} />}
      </View>
    </Press>
  );
}

function Marked({ text, words, color, small }: { text: string; words: string[]; color: string; small?: boolean }) {
  const out: ReactNode[] = [];
  let at = 0;
  for (const [a, b] of ranges(text, words)) {
    out.push(text.slice(at, a), <Text key={a} style={{ backgroundColor: 'rgba(92, 199, 156, 0.3)', color: C.ink }}>{text.slice(a, b)}</Text>);
    at = b;
  }
  out.push(text.slice(at));
  return <Words size={small ? 13 : 16} line={small ? 18 : 21} weight={small ? 'regular' : 'medium'} color={color} numberOfLines={2}>{out}</Words>;
}

const styles = StyleSheet.create({
  bar: { height: 60, paddingLeft: 8, paddingRight: 16, flexDirection: 'row', alignItems: 'center', gap: 4 },
  field: { flex: 1, height: 48, borderRadius: 24, paddingLeft: 16, paddingRight: 2, backgroundColor: C.card, flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, minWidth: 0, height: 48, padding: 0, color: C.ink, fontFamily: font.regular, fontSize: 16, ...(web ? ({ outlineStyle: 'none' } as object) : null) },
  chips: { gap: 8, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 },
  more: { height: 44, paddingLeft: 52, justifyContent: 'center' },
  result: { minHeight: 56, flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 8, paddingRight: 8 },
  icon: { width: 52, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, minWidth: 0, gap: 2 },
  square: { width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
