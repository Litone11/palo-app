import { router } from 'expo-router';
import { useState } from 'react';

import { folderIcon } from '@/lib/folders';
import { byOrder, live, useStore } from '@/lib/store';
import { ParaCategory, type Note } from '@/lib/types';
import { useTrash } from '@/lib/useTrash';
import { Menu, MenuItem, Separator } from '@/ui';

import { ContextMenu } from './ContextMenu';

/**
 * O menu de uma nota, igual onde quer que ela apareça: abrir, mudar de pasta,
 * duplicar e apagar. Dentro da própria nota (`inside`) não há "Abrir", e
 * apagar volta às notas.
 */
export function NoteMenu({ note, close, inside }: { note: Note; close: () => void; inside?: boolean }) {
  const store = useStore();
  const trash = useTrash();
  const [page, setPage] = useState<'menu' | 'move'>('menu');

  if (page === 'move') {
    const folders = live(store.folders)
      .filter((f) => (f.category === ParaCategory.Projects || f.category === ParaCategory.Areas) && !f.completed_at)
      .sort(byOrder);
    const move = (folder_id: string | null) => {
      store.updateNote(note.id, { folder_id });
      close();
    };
    return (
      <Menu>
        <MenuItem icon="file-tray-outline" label="Sem pasta" checked={!note.folder_id} onPress={() => move(null)} />
        {folders.map((f) => (
          <MenuItem key={f.id} icon={folderIcon(f)} label={f.name || 'Sem nome'} checked={note.folder_id === f.id} onPress={() => move(f.id)} />
        ))}
      </Menu>
    );
  }

  return (
    <>
      <Menu>
        {!inside && <MenuItem icon="open-outline" label="Abrir" onPress={() => { close(); router.navigate(`/note/${note.id}`); }} />}
        <MenuItem icon="folder-outline" label="Mover para…" onPress={() => setPage('move')} />
        <MenuItem
          icon="copy-outline"
          label="Duplicar"
          onPress={() => {
            close();
            const copy = store.addNote({ title: note.title ? `${note.title} (cópia)` : '', body: note.body, folder_id: note.folder_id });
            if (inside) router.navigate(`/note/${copy.id}`);
          }}
        />
      </Menu>
      <Separator />
      <Menu>
        <MenuItem
          icon="trash-outline"
          label="Apagar nota"
          destructive
          onPress={() => {
            close();
            trash('notes', note.id);
            if (inside) router.navigate('/notes');
          }}
        />
      </Menu>
    </>
  );
}

/** Clique direito sobre uma nota, onde quer que ela esteja na app. */
export function NoteContextMenu({ note, children, style }: { note: Note; children: React.ReactNode; style?: React.ComponentProps<typeof ContextMenu>['style'] }) {
  return (
    <ContextMenu style={style} width={240} menu={(close) => <NoteMenu note={note} close={close} />}>
      {children}
    </ContextMenu>
  );
}
