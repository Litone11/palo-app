import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';

import { fold } from '@/lib/search';
import { useStore } from '@/lib/store';
import type { Task } from '@/lib/types';

import { useCard, type InNote, type Menu } from './cardState';
import { readText, shortDay } from './draft';
import { Glyph, type GlyphName } from './Glyphs';
import { GrowingInput, holdFocus, IconPress, Press, RoundPress, Tick, TickBox, Words } from './kit';
import { C, font, toneOf, web } from './look';
import { Picker, repeatShort } from './Pickers';
import { Rise } from './Rise';
import { byDay, shortDayOf } from './rows';

/**
 * O cartão da tarefa: um só, encostado ao teclado, igual para criar e para
 * editar. A lista por trás não se mexe. Tocar fora dele guarda.
 */
export function TaskCard() {
  const { open } = useCard();
  return open ? <Card key={open.id || 'nova'} /> : null;
}

function Card() {
  const card = useCard();
  const { draft, folders, leave } = card;
  const { id, menu, step, text } = card.open!;
  const [asked, setAsked] = useState<{ notes?: boolean; step?: boolean }>({});
  const title = useRef<TextInputInstance>(null);
  // Pode ser de um projeto já concluído, que não está entre os que se escolhem.
  const store = useStore();
  const folder = store.folders.find((f) => f.id === draft.folder);
  const tone = toneOf(folder);

  // Ao abrir e sempre que se guarda e fica pronto para outra.
  useEffect(() => {
    const timer = setTimeout(() => title.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [card.focus]);

  const marks = id
    ? []
    : readText(text, folders).marks.map((m) => ({ ...m, color: m.kinds[0] === 'priority' ? C.markPriority : m.kinds[0] === 'folder' ? tone.edge : C.markWhen }));
  const showNotes = !!draft.notes || !!asked.notes;
  const showStep = !!step || !!asked.step;
  const found = card.open!.note ? alike(store.tasks, card.open!.note, draft.title, draft.folder) : [];
  const adds = menu !== 'day' && menu !== 'hour' && !(showNotes && showStep);
  const setStepAt = (i: number, patch: { title?: string; done?: boolean }) =>
    card.put({ steps: draft.steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) }, true);

  return (
    <Rise color={tone.fill} label="Guardar e fechar" onClose={leave} field {...holdFocus}>
      {(room) => (
        <>
          <ScrollView keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false} style={styles.scroll}>
            {found.length > 0 && (
              <View style={styles.found}>
                <Words size={13} line={17} color={tone.soft}>Ligar a uma tarefa que já existe</Words>
                {found.map((t) => (
                  <Press key={t.id} onPress={() => card.link(t)} accessibilityLabel={`Ligar a ${t.title}`} style={styles.link}>
                    <Glyph name="link" size={18} color={tone.ring} />
                    <Words line={20} numberOfLines={1} style={{ flex: 1 }}>{t.title}</Words>
                    <Words size={14} line={20} color={tone.soft}>{shortDayOf(t)}</Words>
                  </Press>
                ))}
              </View>
            )}
            <View style={styles.head}>
              {id ? (
                <Tick on={draft.done} ring={tone.ring} label={`Concluir ${draft.title}`} onPress={() => card.put({ done: !draft.done }, true)} />
              ) : (
                <View style={styles.box}><TickBox ring={tone.ring} /></View>
              )}
              <GrowingInput
                ref={title}
                autoFocus
                value={id ? draft.title : text}
                onChangeText={card.type}
                onEnter={id ? leave : card.save}
                marks={marks}
                accessibilityLabel="Nome da tarefa"
                placeholder={card.open!.note?.existing ? 'Procurar uma tarefa' : 'Nova tarefa'}
                returnKeyType={id ? 'done' : 'next'}
                minHeight={26}
                textStyle={styles.title}
                style={{ flex: 1, marginTop: 9, marginBottom: 9 }}
              />
              {id ? (
                <>
                  <IconPress name="trash" label="Apagar a tarefa" size={19} color={C.danger} onPress={card.remove} />
                  <RoundPress name="check" label="Guardar e fechar" onPress={leave} />
                </>
              ) : text.trim() ? (
                <RoundPress name="up" label="Adicionar tarefa" onPress={card.save} />
              ) : (
                <IconPress name="close" label="Fechar a tarefa nova" size={18} color="#D6D7DA" onPress={leave} />
              )}
            </View>

            <View style={styles.more}>
              {showNotes && (
                <GrowingInput
                  autoFocus={asked.notes}
                  value={draft.notes}
                  onChangeText={(notes) => card.put({ notes }, true)}
                  onBlur={() => setAsked((a) => ({ ...a, notes: false }))}
                  accessibilityLabel="Descrição"
                  placeholder="Adicionar descrição"
                  minHeight={20}
                  color={tone.soft}
                  textStyle={styles.notes}
                  style={{ marginTop: 6, marginBottom: 8 }}
                />
              )}
              {draft.steps.map((s, i) => (
                <View key={s.id ?? `n${i}`} style={styles.step}>
                  <Tick small on={s.done} ring={tone.ring} label={`Concluir ${s.title}`} onPress={() => setStepAt(i, { done: !s.done })} style={styles.stepTick} />
                  <StepInput
                    accessibilityLabel="Subtarefa"
                    value={s.title}
                    onChangeText={(t) => setStepAt(i, { title: t })}
                    style={s.done && { color: tone.soft, textDecorationLine: 'line-through' }}
                  />
                </View>
              ))}
              {showStep && (
                <View style={styles.step}>
                  <View style={[styles.stepTick, styles.center]}><Glyph name="plus" size={18} color={tone.soft} weight={2} /></View>
                  <StepInput
                    autoFocus={asked.step}
                    accessibilityLabel="Adicionar subtarefa"
                    placeholder="Adicionar subtarefa"
                    value={step}
                    onChangeText={card.setStep}
                    onSubmitEditing={() => step.trim() && card.addStep()}
                    onBlur={() => setAsked((a) => ({ ...a, step: false }))}
                  />
                </View>
              )}
              {adds && (
                <View style={styles.adds}>
                  {!showNotes && <Add title="Descrição" color={tone.soft} onPress={() => setAsked((a) => ({ ...a, notes: true }))} />}
                  {!showStep && <Add title="Subtarefa" color={tone.soft} onPress={() => setAsked((a) => ({ ...a, step: true }))} />}
                </View>
              )}
            </View>
          </ScrollView>

          <Picker tone={tone} tight={room > 0 && room < 500} />

          <View style={styles.chips}>
            <Chip menu="day" icon="calendar" label="Dia" value={draft.day && shortDay(draft.day)} />
            <Chip menu="hour" icon="clock" label="Hora" value={draft.hour} />
            <Chip menu="priority" icon="flag" label="Prioridade" value={draft.priority < 4 ? `P${draft.priority}` : ''} />
            <Chip menu="repeat" icon="repeat" label="Repetir" value={repeatShort(draft.repeat)} />
            <Chip menu="folder" icon="folder" label="Projeto" value={folder ? folder.name || 'Sem nome' : ''} bg={folder && tone.edge} shrink />
          </View>
        </>
      )}
    </Rise>
  );
}

/** As tarefas que já existem e batem com o que se escreve numa nota. A procurar uma, começa pelas do mesmo projeto. */
function alike(tasks: Task[], note: InNote, title: string, folder: string | null): Task[] {
  const q = fold(title).trim();
  if (q.length < 3 && !note.existing) return [];
  const free = tasks.filter((t) => !t.deleted_at && !t.is_completed && t.title && t.note_id !== note.id && !note.taken.includes(t.id));
  const hits = q.length > 1 ? free.filter((t) => q.split(/\s+/).every((w) => fold(t.title).includes(w))) : free;
  const near = (t: Task) => (q.length > 1 ? Number(!fold(t.title).startsWith(q)) : Number(t.folder_id !== folder));
  return hits.sort((a, b) => near(a) - near(b) || byDay(a, b)).slice(0, 3);
}

/** Com valor, o botão diz o valor; sem ele, só o ícone. */
function Chip({ menu, icon, label, value, bg = C.soft, shrink }: { menu: Menu; icon: GlyphName; label: string; value: string; bg?: string; shrink?: boolean }) {
  const { open, toggleMenu } = useCard();
  const on = open!.menu === menu;
  const ink = on ? C.onInk : C.ink;
  return (
    <Press onPress={() => toggleMenu(menu)} accessibilityLabel={value ? `${label}: ${value}` : label} accessibilityState={{ expanded: on }} style={[styles.chip, shrink && { flexShrink: 1 }]}>
      <View style={[styles.pill, { backgroundColor: on ? C.ink : bg }]}>
        {value ? <Words size={14} line={20} weight="medium" color={ink} numberOfLines={1} maxFontSizeMultiplier={1.15}>{value}</Words> : <Glyph name={icon} size={18} color={ink} />}
      </View>
    </Press>
  );
}

function Add({ title, color, onPress }: { title: string; color: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} hitSlop={{ top: 5, bottom: 5 }} accessibilityLabel={`Adicionar ${title.toLowerCase()}`} style={styles.add}>
      <Glyph name="plus" size={14} color={color} weight={2.2} />
      <Words size={14} line={18} color={color}>{title}</Words>
    </Press>
  );
}

function StepInput({ style, ...rest }: React.ComponentProps<typeof TextInput>) {
  return (
    <TextInput
      maxFontSizeMultiplier={1.3}
      placeholderTextColor={C.sec}
      keyboardAppearance="dark"
      selectionColor={C.acc}
      cursorColor={C.acc}
      returnKeyType="next"
      submitBehavior="submit"
      {...rest}
      style={[styles.stepInput, style]}
    />
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  found: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 2 },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  head: { flexDirection: 'row', alignItems: 'flex-start', paddingRight: 6 },
  box: { width: 48, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: font.medium, fontSize: 17, lineHeight: 26 },
  notes: { fontFamily: font.regular, fontSize: 15, lineHeight: 20 },
  more: { paddingLeft: 48, paddingRight: 16 },
  step: { flexDirection: 'row', alignItems: 'center', height: 40 },
  stepTick: { width: 44, height: 44, marginLeft: -13 },
  stepInput: { flex: 1, height: 40, padding: 0, color: C.ink, fontFamily: font.regular, fontSize: 15, ...(web ? ({ outlineStyle: 'none' } as object) : null) },
  adds: { flexDirection: 'row', alignItems: 'center', height: 34 },
  add: { height: 34, paddingRight: 14, flexDirection: 'row', alignItems: 'center', gap: 5 },
  chips: { flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingTop: 4 },
  chip: { height: 44, minWidth: 44, justifyContent: 'center' },
  pill: { height: 36, minWidth: 44, borderRadius: 12, paddingHorizontal: 11, alignItems: 'center', justifyContent: 'center' },
});
