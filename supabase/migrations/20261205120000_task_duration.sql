-- Uma tarefa com hora pode ter duração (em minutos), para ocupar o seu tempo no calendário.
alter table public.tasks
  add column if not exists duration integer check (duration is null or (duration > 0 and duration <= 1440));
