import { router } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { areaOf } from '@/lib/folders';
import { byOrder, live, useStore } from '@/lib/store';
import { ParaCategory, type Folder, type Task } from '@/lib/types';

import { usePlace, type PlaceMore } from '../cardState';
import { FolderForm, isArea, nameOf } from '../folders';
import { Glyph, Paw } from '../Glyphs';
import { Screen, SearchPress } from '../Header';
import { BigPress, IconPress, Press, Words } from '../kit';
import { C, toneOf } from '../look';
import { NAV_SPACE } from '../NavBar';
import { ProjectCard } from '../ProjectCard';
import { useSheet } from '../Sheet';

const where = {};
const shows = () => false;
// Aqui escolhe-se a lista: a tarefa nova já abre com os projetos à vista.
const more: PlaceMore = { menu: 'folder', byPlace: true };

/** As áreas e os projetos de cada uma. */
export default function Lists() {
  const { folders, tasks, ready } = useStore();
  const insets = useSafeAreaInsets();
  const sheet = useSheet();
  usePlace(where, shows, more);

  const byFolder = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) if (!t.deleted_at && t.folder_id) map.set(t.folder_id, [...(map.get(t.folder_id) ?? []), t]);
    return map;
  }, [tasks]);
  const all = live(folders).sort(byOrder);
  const areas = all.filter(isArea);
  const projects = all.filter((f) => f.category === ParaCategory.Projects && !f.completed_at);
  const inside = (area: Folder | null) => projects.filter((p) => (areaOf(p.id, folders)?.id ?? null) === (area?.id ?? null));
  const add = () => sheet((close) => <FolderForm onDone={close} />);
  const card = (p: Folder) => <ProjectCard key={p.id} folder={p} tasks={byFolder.get(p.id) ?? []} />;

  return (
    <Screen title="Listas" actions={<><SearchPress /><IconPress filled name="newFolder" label="Nova lista" onPress={add} /></>}>
      {!ready ? (
        <ActivityIndicator color={C.sec} style={{ marginTop: 48 }} />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.list, { paddingBottom: NAV_SPACE + insets.bottom }]}>
          {areas.map((a) => {
            const tone = toneOf(a);
            const mine = inside(a);
            return (
              <View key={a.id} style={{ gap: 6 }}>
                <Press onPress={() => router.push(`/folder/${a.id}`)} accessibilityLabel={`Abrir a área ${nameOf(a)}`} style={styles.area}>
                  <View style={[styles.square, { backgroundColor: tone.edge }]}><Paw size={15} color={tone.soft} /></View>
                  <Words weight="display" size={19} line={24} numberOfLines={1} style={{ flex: 1 }}>{nameOf(a)}</Words>
                  <Glyph name="next" size={20} color={C.sec} weight={2} />
                </Press>
                {mine.map(card)}
              </View>
            );
          })}
          {/* Afastados, para não parecerem da última área. */}
          {inside(null).length > 0 && <View style={{ gap: 6, paddingTop: areas.length ? 18 : 0 }}>{inside(null).map(card)}</View>}
          {!areas.length && !projects.length && (
            <View style={{ gap: 20, paddingHorizontal: 8, paddingTop: 8 }}>
              <Words line={21} color={C.sec}>Uma área é uma parte da tua vida, como a casa ou o trabalho. Lá dentro ficam os projetos.</Words>
              <BigPress quiet title="Criar a primeira área" onPress={add} />
            </View>
          )}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingTop: 8, gap: 10 },
  area: { height: 44, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  square: { width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
