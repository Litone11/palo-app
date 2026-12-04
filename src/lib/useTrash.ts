import { useCallback } from 'react';

import { useToast } from '@/ui';

import { haptic } from './haptics';
import { useStore } from './store';
import type { TableName } from './types';

const noun: Record<TableName, string> = { tasks: 'Tarefa apagada', notes: 'Nota apagada', folders: 'Pasta apagada' };

/** Apagar sem perguntar, com "Desfazer" durante cinco segundos. */
export function useTrash() {
  const { trash, restore } = useStore();
  const toast = useToast();
  return useCallback(
    (table: TableName, id: string) => {
      trash(table, id);
      haptic('destructive');
      toast(noun[table], { label: 'Desfazer', onPress: () => restore(table, id) });
    },
    [trash, restore, toast],
  );
}
