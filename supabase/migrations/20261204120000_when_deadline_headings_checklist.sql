-- Fase 2 do design: separar "quando" de "prazo", "Algum dia" e "Esta noite",
-- secções dentro de projetos, e uma checklist por tarefa em vez de subtarefas.

-- A data que existia era usada como "quando a vou fazer": passa a chamar-se
-- assim, e o prazo nasce vazio.
alter table public.tasks rename column due_date to when_date;
alter table public.tasks rename column has_due_time to has_when_time;
alter table public.tasks add column deadline timestamptz;
-- 'evening' só faz sentido com when_date = hoje; 'someday' só sem when_date.
alter table public.tasks add column when_bucket text check (when_bucket in ('evening', 'someday'));

drop index if exists public.tasks_due_idx;
create index tasks_when_idx on public.tasks (user_id, when_date) where deleted_at is null;

-- Secções dentro de um projeto ou área.
create table public.headings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  folder_id uuid not null references public.folders on delete cascade,
  title text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index headings_user_idx on public.headings (user_id);
create index headings_folder_idx on public.headings (folder_id);
alter table public.tasks add column heading_id uuid references public.headings on delete set null;
create index tasks_heading_idx on public.tasks (heading_id);

-- Os passos de uma tarefa: só texto e visto, sem data nem pasta.
create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  task_id uuid not null references public.tasks on delete cascade,
  title text not null default '',
  is_done boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index checklist_items_user_idx on public.checklist_items (user_id);
create index checklist_items_task_idx on public.checklist_items (task_id);

-- As subtarefas que existam passam a passos da tarefa-mãe, e saem das tarefas.
insert into public.checklist_items (user_id, task_id, title, is_done, sort_order, created_at)
select user_id, parent_id, title, is_completed, sort_order, created_at
from public.tasks
where parent_id is not null and deleted_at is null;
delete from public.tasks where parent_id is not null;
drop index if exists public.tasks_parent_idx;
alter table public.tasks drop column parent_id;

create trigger headings_touch before update on public.headings
  for each row execute function public.touch_updated_at();
create trigger checklist_items_touch before update on public.checklist_items
  for each row execute function public.touch_updated_at();

alter table public.headings enable row level security;
alter table public.checklist_items enable row level security;
create policy "own rows" on public.headings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows" on public.checklist_items for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

alter publication supabase_realtime add table public.headings, public.checklist_items;
