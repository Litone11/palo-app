import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { areaOf } from '@/lib/folders';
import { byOrder, live, useStore } from '@/lib/store';
import { ParaCategory, folderColors, type Folder } from '@/lib/types';

import { BigPress, LineInput, Press, Words } from './kit';
import { C, toneOf } from './look';
import { SheetItem, SheetTitle } from './Sheet';
import { Glyph } from './Glyphs';

export const isArea = (f: Folder) => f.category === ParaCategory.Areas;
export const nameOf = (f: Folder) => f.name || 'Sem nome';
const usable = (f: Folder) => !f.completed_at && (isArea(f) || f.category === ParaCategory.Projects);

/** Cada área com os projetos dela a seguir; no fim, o que não tiver área. `keep` fica mesmo que já esteja concluído. */
export function byArea(folders: Folder[], keep: string | null = null): Folder[] {
  const list = live(folders).filter((f) => f.id === keep || usable(f)).sort(byOrder);
  const areas = list.filter(isArea);
  const inside = (f: Folder) => (isArea(f) ? null : areaOf(f.id, folders)?.id);
  return [...areas.flatMap((a) => [a, ...list.filter((f) => inside(f) === a.id)]), ...list.filter((f) => !isArea(f) && !inside(f))];
}

/** Escolher o projeto de uma coisa. */
export function ChooseFolder({ title, value, onPick }: { title: string; value: string | null; onPick: (id: string | null) => void }) {
  const { folders } = useStore();
  return (
    <>
      <SheetTitle>{title}</SheetTitle>
      <SheetItem title="Sem projeto" mark={C.up} on={!value} onPress={() => onPick(null)} />
      {byArea(folders, value).map((f) => <SheetItem key={f.id} title={nameOf(f)} mark={toneOf(f).dot} inset={!isArea(f) && !!areaOf(f.id, folders)} on={value === f.id} onPress={() => onPick(f.id)} />)}
    </>
  );
}

/** Escolher a área de um projeto. */
export function ChooseArea({ folder, onDone }: { folder: Folder; onDone: () => void }) {
  const { folders, updateFolder } = useStore();
  return (
    <>
      <SheetTitle>Mudar de área</SheetTitle>
      {live(folders).filter(isArea).sort(byOrder).map((a) => (
        <SheetItem
          key={a.id}
          title={nameOf(a)}
          mark={toneOf(a).dot}
          on={folder.parent_area_id === a.id}
          onPress={() => {
            updateFolder(folder.id, { parent_area_id: a.id });
            onDone();
          }}
        />
      ))}
    </>
  );
}

const colorNames = ['Azul', 'Azul-petróleo', 'Verde', 'Ocre', 'Rosa', 'Cinzento'];

/** Criar uma lista ou mudar o nome e a cor de uma. Um projeto está sempre dentro de uma área. */
export function FolderForm({ folder, inArea, onDone }: { folder?: Folder; inArea?: string; onDone: (id: string) => void }) {
  const store = useStore();
  const areas = live(store.folders).filter(isArea).sort(byOrder);
  const [name, setName] = useState(folder?.name ?? '');
  const [project, setProject] = useState(!!inArea || areas.length > 0);
  const [area, setArea] = useState(inArea ?? areas[0]?.id ?? '');
  const [picked, setPicked] = useState(folder?.color_hex ?? '');
  // Sem se escolher, um projeto nasce com a cor da área, e uma área com a cor a seguir.
  const next = folderColors[areas.length % folderColors.length];
  const color = picked || (project ? areas.find((a) => a.id === area)?.color_hex : '') || next;
  const ready = !!name.trim() && (!!folder || !project || !!area);

  const save = () => {
    if (!ready) return;
    if (folder) {
      store.updateFolder(folder.id, { name: name.trim(), color_hex: color });
      return onDone(folder.id);
    }
    const made = store.addFolder({ name: name.trim(), color_hex: color, category: project ? ParaCategory.Projects : ParaCategory.Areas, parent_area_id: project ? area : null });
    onDone(made.id);
  };

  return (
    <View style={styles.form}>
      <SheetTitle>{folder ? 'Nome e cor' : inArea ? 'Novo projeto' : 'Nova lista'}</SheetTitle>
      {!folder && !inArea && areas.length > 0 && (
        <View style={styles.kinds}>
          <Pill title="Projeto" on={project} onPress={() => setProject(true)} />
          <Pill title="Área" on={!project} onPress={() => setProject(false)} />
        </View>
      )}
      <View style={styles.pad}>
        <View style={{ borderRadius: 18, backgroundColor: C.up }}>
          <LineInput autoFocus value={name} onChangeText={setName} placeholder={project && !folder ? 'Nome do projeto' : folder ? 'Nome' : 'Nome da área'} accessibilityLabel="Nome" returnKeyType="done" onSubmitEditing={save} />
        </View>
      </View>
      {!folder && project && !inArea && (
        <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} accessibilityLabel="Área" contentContainerStyle={styles.kinds}>
          {areas.map((a) => <Pill key={a.id} title={nameOf(a)} bg={toneOf(a).edge} on={area === a.id} onPress={() => setArea(a.id)} />)}
        </ScrollView>
      )}
      <View style={styles.colors}>
        {folderColors.map((c, i) => (
          <Press key={c} onPress={() => setPicked(c)} accessibilityRole="radio" accessibilityLabel={colorNames[i]} accessibilityState={{ checked: c === color }} style={styles.color}>
            <View style={[styles.swatch, { backgroundColor: c }]}>{c === color && <Glyph name="check" size={18} weight={2.4} />}</View>
          </Press>
        ))}
      </View>
      <View style={styles.pad}>
        <BigPress title={folder ? 'Guardar' : project ? 'Criar projeto' : 'Criar área'} disabled={!ready} onPress={save} />
      </View>
    </View>
  );
}

/** Uma escolha de uma fila: a escolhida fica clara. */
export function Pill({ title, on, bg = C.up, onPress }: { title: string; on: boolean; bg?: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} accessibilityState={{ selected: on }} style={[styles.pill, { backgroundColor: on ? C.ink : bg }]}>
      <Words size={14} line={20} weight="medium" color={on ? C.onInk : C.ink} numberOfLines={1}>{title}</Words>
    </Press>
  );
}

const styles = StyleSheet.create({
  form: { gap: 10 },
  pad: { paddingHorizontal: 16 },
  kinds: { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
  pill: { height: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center' },
  colors: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, maxWidth: 360 },
  color: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
