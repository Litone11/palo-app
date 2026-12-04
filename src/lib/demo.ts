import { Platform } from 'react-native';

import { addDays, startOfDay } from './dates';
import { ParaCategory, ProjectStatus, type Folder, type Note, type Task } from './types';

/**
 * O modo de demonstração: dados de exemplo em memória, sem conta e sem rede.
 * Serve para trabalhar o design no browser. Só existe em desenvolvimento e só
 * se liga com `?demo` no endereço; fica ligado até se fechar o separador.
 */
export function isDemo(): boolean {
  if (!__DEV__ || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).has('demo')) window.sessionStorage.setItem('palo.demo', '1');
  return window.sessionStorage.getItem('palo.demo') === '1';
}

export function demoData(): { folders: Folder[]; tasks: Task[]; notes: Note[] } {
  const now = new Date();
  const today = startOfDay(now);
  const iso = (d: Date) => d.toISOString();
  const stamp = iso(now);
  let n = 0;
  const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

  const folder = (name: string, category: ParaCategory, color: string, extra: Partial<Folder> = {}): Folder => ({
    id: id(), name, category, color_hex: color, icon_name: 'folder', sort_order: n, is_archived: false,
    status: ProjectStatus.NotStarted, deadline: null, parent_area_id: null, created_at: stamp, updated_at: stamp, deleted_at: null, ...extra,
  });
  const casa = folder('Casa', ParaCategory.Areas, '#5E9478');
  const trabalho = folder('Trabalho', ParaCategory.Areas, '#5B74C4');
  const mudanca = folder('Mudança de casa', ParaCategory.Projects, '#B08A3E', { parent_area_id: casa.id, status: ProjectStatus.InProgress, deadline: iso(addDays(today, 18)) });
  const site = folder('Novo site do estúdio', ParaCategory.Projects, '#3F8C94', { parent_area_id: trabalho.id, status: ProjectStatus.InProgress });
  const ferias = folder('Férias de verão', ParaCategory.Projects, '#C0657A');
  const receitas = folder('Receitas', ParaCategory.Resources, '#7C7F88');

  const task = (title: string, extra: Partial<Task> = {}): Task => ({
    id: id(), title, notes: '', due_date: null, has_due_time: false, priority: 4, is_completed: false, completed_at: null, sort_order: 0,
    recurrence: null, parent_id: null, folder_id: null, note_id: null, created_at: stamp, updated_at: stamp, deleted_at: null, ...extra,
  });
  const tasks: Task[] = [
    task('Ligar ao senhorio sobre a caução', { due_date: iso(today), folder_id: mudanca.id, priority: 1 }),
    task('Rever o orçamento da transportadora', { due_date: iso(today), folder_id: mudanca.id, notes: 'Comparar com a segunda proposta.' }),
    task('Responder ao email da Ana', { due_date: iso(new Date(today.getFullYear(), today.getMonth(), today.getDate(), 15)), has_due_time: true }),
    task('Ir ao ginásio', { due_date: iso(today), recurrence: { kind: 'weekdays' } }),
    task('Enviar faturas de novembro', { due_date: iso(addDays(today, -2)), folder_id: trabalho.id, priority: 2 }),
    task('Wireframes da página inicial', { due_date: iso(addDays(today, 1)), folder_id: site.id }),
    task('Escolher tipografia', { due_date: iso(addDays(today, 3)), folder_id: site.id, is_completed: false }),
    task('Escrever textos da secção Sobre', { folder_id: site.id }),
    task('Reunião com o cliente', { due_date: iso(new Date(addDays(today, 2).setHours(10))), has_due_time: true, folder_id: site.id, priority: 3 }),
    task('Pedir orçamentos de caixas', { folder_id: mudanca.id, is_completed: true, completed_at: stamp }),
    task('Ver voos para Açores', { folder_id: ferias.id, due_date: iso(addDays(today, 6)) }),
    task('Comprar lâmpadas', {}),
  ];
  const parent = tasks[1];
  tasks.push(task('Pedir NIF da empresa', { parent_id: parent.id, is_completed: true }), task('Confirmar data', { parent_id: parent.id }));

  const note = (title: string, body: string, folderId: string | null, ago: number): Note => ({
    id: id(), title, body, deadline: null, owner: '', folder_id: folderId,
    created_at: stamp, updated_at: new Date(now.getTime() - ago * 60000).toISOString(), deleted_at: null,
  });
  const notes = [
    note('Briefing do site', '# Objetivo\nUm site simples que mostre o portefólio e leve a contactos.\n\n- Três páginas\n- Formulário de contacto', site.id, 40),
    note('Checklist da mudança', 'Coisas a não esquecer no dia da mudança.\n\n- Contadores\n- Chaves da caixa do correio', mudanca.id, 180),
    note('Bolo de laranja', 'Receita da avó, a que nunca falha.', receitas.id, 60 * 26),
    note('Ideias soltas', 'Aprender a fazer pão. Ler mais ensaios.', null, 60 * 72),
  ];
  return { folders: [casa, trabalho, mudanca, site, ferias, receitas], tasks, notes };
}
