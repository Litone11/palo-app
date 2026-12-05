import { Platform } from 'react-native';

import { addDays, startOfDay } from './dates';
import type { Data } from './store';
import { ParaCategory, ProjectStatus, type ChecklistItem, type Folder, type Heading, type Note, type Task } from './types';

/**
 * O modo de demonstração: dados de exemplo em memória, sem conta e sem rede.
 * Serve para trabalhar o design no browser. Só existe em desenvolvimento e só
 * se liga com `?demo` no endereço; fica ligado até se fechar o separador.
 */
export function isDemo(): boolean {
  if (!__DEV__ || Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const param = new URLSearchParams(window.location.search).get('demo');
  if (param !== null) window.sessionStorage.setItem('palo.demo', param === 'big' ? 'big' : '1');
  return !!window.sessionStorage.getItem('palo.demo');
}

/** `?demo=big` junta centenas de tarefas, para ver a app com uma lista a sério. */
const isBig = () => typeof window !== 'undefined' && window.sessionStorage.getItem('palo.demo') === 'big';

export function demoData(): Data {
  const now = new Date();
  const today = startOfDay(now);
  const iso = (d: Date) => d.toISOString();
  const stamp = iso(now);
  let n = 0;
  const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

  const folder = (name: string, category: ParaCategory, color: string, extra: Partial<Folder> = {}): Folder => ({
    id: id(), name, category, color_hex: color, icon_name: 'folder', sort_order: n, is_archived: false,
    status: ProjectStatus.NotStarted, deadline: null, parent_area_id: null, notes: '', completed_at: null, created_at: stamp, updated_at: stamp, deleted_at: null, ...extra,
  });
  const casa = folder('Casa', ParaCategory.Areas, '#5E9478');
  const trabalho = folder('Trabalho', ParaCategory.Areas, '#5B74C4');
  const mudanca = folder('Mudança de casa', ParaCategory.Projects, '#B08A3E', { parent_area_id: casa.id, status: ProjectStatus.InProgress, deadline: iso(addDays(today, 18)) });
  const site = folder('Novo site do estúdio', ParaCategory.Projects, '#3F8C94', {
    parent_area_id: trabalho.id,
    status: ProjectStatus.InProgress,
    notes: 'Site novo em português e inglês, pronto antes da feira de março.',
  });
  const passaporte = folder('Renovar o passaporte', ParaCategory.Projects, '#8A6FB8', { completed_at: iso(addDays(now, -1)) });
  const ferias = folder('Férias de verão', ParaCategory.Projects, '#C0657A');
  const receitas = folder('Receitas', ParaCategory.Resources, '#7C7F88');

  const headings: Heading[] = [
    { id: id(), folder_id: site.id, title: 'Design', sort_order: 0, created_at: stamp, updated_at: stamp },
    { id: id(), folder_id: site.id, title: 'Conteúdo', sort_order: 1, created_at: stamp, updated_at: stamp },
  ];
  const [design, conteudo] = headings;

  const task = (title: string, extra: Partial<Task> = {}): Task => ({
    id: id(), title, notes: '', when_date: null, has_when_time: false, when_bucket: null, deadline: null, priority: 4,
    is_completed: false, completed_at: null, sort_order: 0, recurrence: null, folder_id: null, heading_id: null, note_id: null,
    created_at: stamp, updated_at: stamp, deleted_at: null, ...extra,
  });
  const tasks: Task[] = [
    task('Ligar ao senhorio sobre a caução', { when_date: iso(today), folder_id: mudanca.id, priority: 1 }),
    task('Rever o orçamento da transportadora', { when_date: iso(today), folder_id: mudanca.id, notes: 'Comparar com a segunda proposta.' }),
    task('Responder ao email da Ana', { when_date: iso(new Date(today.getFullYear(), today.getMonth(), today.getDate(), 15)), has_when_time: true }),
    task('Ir ao ginásio', { when_date: iso(today), recurrence: { kind: 'weekdays' } }),
    task('Ler um capítulo', { when_date: iso(today), when_bucket: 'evening' }),
    task('Enviar faturas de novembro', { deadline: iso(addDays(today, -2)), folder_id: trabalho.id }),
    task('Wireframes da página inicial', { when_date: iso(addDays(today, 1)), folder_id: site.id, heading_id: design.id, deadline: iso(addDays(today, 5)) }),
    task('Escolher tipografia', { when_date: iso(addDays(today, 3)), folder_id: site.id, heading_id: design.id }),
    task('Escrever textos da secção Sobre', { folder_id: site.id, heading_id: conteudo.id }),
    task('Pedir fotografias à equipa', { folder_id: site.id, heading_id: conteudo.id }),
    task('Reunião com o cliente', { when_date: iso(new Date(addDays(today, 2).setHours(10))), has_when_time: true, folder_id: site.id }),
    task('Pedir orçamentos de caixas', { folder_id: mudanca.id, is_completed: true, completed_at: stamp }),
    task('Ver voos para os Açores', { folder_id: ferias.id, when_date: iso(addDays(today, 6)) }),
    task('Aprender a fazer pão', { when_bucket: 'someday' }),
    task('Comprar lâmpadas'),
    task('Marcar dentista'),
    task('Tirar fotografia tipo passe', { folder_id: passaporte.id, is_completed: true, completed_at: iso(addDays(now, -2)) }),
    task('Marcar ida à loja do cidadão', { folder_id: passaporte.id, is_completed: true, completed_at: iso(addDays(now, -1)) }),
  ];
  if (isBig()) {
    const places = [mudanca.id, site.id, ferias.id, trabalho.id, casa.id, null];
    for (let i = 0; i < 640; i++) {
      const kind = i % 8;
      tasks.push(
        task(`Tarefa de ensaio ${i + 1}`, {
          folder_id: places[i % places.length],
          sort_order: i,
          // Um oitavo para hoje, outro para os próximos dias, um feito; o resto sem data.
          when_date: kind === 0 ? iso(today) : kind === 1 ? iso(addDays(today, 1 + (i % 40))) : null,
          deadline: i % 13 === 0 ? iso(addDays(today, (i % 20) - 5)) : null,
          is_completed: kind === 2,
          completed_at: kind === 2 ? iso(addDays(now, -(i % 30))) : null,
          notes: i % 5 === 0 ? 'Notas de ensaio.' : '',
        }),
      );
    }
  }
  const checklist_items: ChecklistItem[] = [
    { id: id(), task_id: tasks[1].id, title: 'Pedir NIF da empresa', is_done: true, sort_order: 0, created_at: stamp, updated_at: stamp },
    { id: id(), task_id: tasks[1].id, title: 'Confirmar data', is_done: false, sort_order: 1, created_at: stamp, updated_at: stamp },
  ];

  const note = (title: string, body: string, folderId: string | null, ago: number): Note => ({
    id: id(), title, body, deadline: null, owner: '', folder_id: folderId,
    created_at: stamp, updated_at: new Date(now.getTime() - ago * 60000).toISOString(), deleted_at: null,
  });
  const notes = [
    note('Briefing do site', '# Objetivo\nUm site simples que mostre o portefólio e leve a contactos.\n\n- Três páginas\n- Formulário de contacto', site.id, 40),
    note('Checklist da mudança', 'Coisas a não esquecer no dia da mudança.\n\n## No dia\n- [ ] Ler os contadores\n- [x] Chaves da caixa do correio\n\n> Pedir ajuda ao Rui com a carrinha.', mudanca.id, 180),
    note('Bolo de laranja', 'Receita da avó, a que nunca falha.', receitas.id, 60 * 26),
    note('Ideias soltas', 'Aprender a fazer pão. Ler mais ensaios.', null, 60 * 72),
  ];
  return { folders: [casa, trabalho, mudanca, site, ferias, passaporte, receitas], tasks, notes, headings, checklist_items };
}
