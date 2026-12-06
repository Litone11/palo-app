-- Uma secção pode ter uma cor, só decorativa. Sem cor, usa a neutra da app.
alter table public.headings
  add column if not exists color_hex text;
