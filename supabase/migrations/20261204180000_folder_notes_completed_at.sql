-- Fase 4: um projeto tem notas próprias (por baixo do título) e pode ser
-- concluído, indo para o Registo com a data em que acabou.
alter table public.folders
  add column if not exists notes text not null default '',
  add column if not exists completed_at timestamptz;
