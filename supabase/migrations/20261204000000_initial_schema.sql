-- Esquema inicial do PALO, portado do SwiftData (V10).
--
-- Uma "folder" é a mesma entidade para área, projeto, recurso e arquivo, como
-- na app Swift: muda a categoria, não a tabela. Os ids são gerados no cliente
-- para a app conseguir criar coisas sem rede e sincronizar depois.
--
-- Cada linha pertence a um utilizador e o RLS só deixa cada um ver o seu.

create table public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null default '',
  color_hex text not null default '#5B74C4',
  icon_name text not null default 'folder',
  sort_order integer not null default 0,
  is_archived boolean not null default false,
  -- 0 projects, 1 areas, 2 resources, 3 archive
  category smallint not null default 0 check (category between 0 and 3),
  -- 0 not started, 1 in progress, 2 review
  status smallint not null default 0 check (status between 0 and 2),
  deadline timestamptz,
  parent_area_id uuid references public.folders on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null default '',
  body text not null default '',
  deadline timestamptz,
  owner text not null default '',
  folder_id uuid references public.folders on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null default '',
  notes text not null default '',
  due_date timestamptz,
  has_due_time boolean not null default false,
  priority smallint not null default 4 check (priority between 1 and 4),
  is_completed boolean not null default false,
  completed_at timestamptz,
  sort_order integer not null default 0,
  -- {"kind":"daily"} | {"kind":"weekly","weekday":1-7} | {"kind":"monthly","day":1-31} | {"kind":"weekdays"}
  recurrence jsonb,
  parent_id uuid references public.tasks on delete cascade,
  folder_id uuid references public.folders on delete set null,
  note_id uuid references public.notes on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null default '',
  color_hex text not null default '#7C7F88',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.task_tags (
  task_id uuid not null references public.tasks on delete cascade,
  tag_id uuid not null references public.tags on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (task_id, tag_id)
);

create table public.note_tags (
  note_id uuid not null references public.notes on delete cascade,
  tag_id uuid not null references public.tags on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  primary key (note_id, tag_id)
);

create index folders_user_idx on public.folders (user_id);
create index folders_parent_area_idx on public.folders (parent_area_id);
create index notes_user_idx on public.notes (user_id);
create index notes_folder_idx on public.notes (folder_id);
create index tasks_user_idx on public.tasks (user_id);
create index tasks_folder_idx on public.tasks (folder_id);
create index tasks_parent_idx on public.tasks (parent_id);
create index tasks_note_idx on public.tasks (note_id);
create index tasks_due_idx on public.tasks (user_id, due_date) where deleted_at is null;
create index tags_user_idx on public.tags (user_id);
create index task_tags_tag_idx on public.task_tags (tag_id);
create index task_tags_user_idx on public.task_tags (user_id);
create index note_tags_tag_idx on public.note_tags (tag_id);
create index note_tags_user_idx on public.note_tags (user_id);

-- updated_at mexe-se sozinho, para a sincronização saber o que é mais recente.
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger folders_touch before update on public.folders
  for each row execute function public.touch_updated_at();
create trigger notes_touch before update on public.notes
  for each row execute function public.touch_updated_at();
create trigger tasks_touch before update on public.tasks
  for each row execute function public.touch_updated_at();
create trigger tags_touch before update on public.tags
  for each row execute function public.touch_updated_at();

-- RLS: cada um só vê e mexe no que é seu.
do $$
declare t text;
begin
  foreach t in array array['folders','notes','tasks','tags','task_tags','note_tags'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Tempo real: as outras janelas e aparelhos recebem as mudanças.
alter publication supabase_realtime add table public.folders, public.notes, public.tasks, public.tags;
