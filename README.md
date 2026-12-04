# PALO

Tarefas e notas arrumadas pelo método P.A.R.A (projetos, áreas, recursos,
arquivo). Um só código em TypeScript para iPhone, iPad, Android, web, Mac e
Windows, com os dados no Supabase e sincronizados entre todos.

É a sucessora da app SwiftUI em `todoapp`, com o mesmo modelo de dados, a
mesma paleta azul e neutra, e as mesmas regras: listas inteligentes, tarefas
recorrentes que se clonam ao fechar, lixo com 30 dias.

## Stack

- **Expo (React Native) + Expo Router** — iOS, iPadOS e Android nativos, e a
  web através do react-native-web.
- **Supabase** — Postgres, login com email e sincronização em tempo real. O
  esquema está em `supabase/migrations/`; cada linha tem dono e o RLS só deixa
  cada utilizador ver as suas.
- **Mac e Windows** — a fazer (fase 4): a build web dentro do Tauri.

## Desenvolvimento

```sh
npm install
cp .env.example .env.local   # e preencher com o URL e a chave publishable
npm run web                  # browser
npm run ios                  # simulador do iPhone (precisa de uma development build)
```

Antes de dar uma tarefa por acabada: `npm run typecheck` e `npm run lint`.

## Estrutura

- `src/app/` — os ecrãs (rotas do Expo Router). `(app)/` precisa de sessão.
- `src/components/` — a moldura (`Shell`: sidebar nos ecrãs largos, separadores
  no telemóvel), as linhas e o editor de tarefas, componentes base.
- `src/lib/` — o armazém de dados (`store.tsx`), datas e recorrência,
  quick-add em linguagem natural, cliente Supabase.
- `src/theme/` — a paleta, clara e escura.

## Deploy

- **Web** — `npm run build:web` gera `dist/`. O `vercel.json` já está pronto:
  importar o repositório na Vercel e definir `EXPO_PUBLIC_SUPABASE_URL` e
  `EXPO_PUBLIC_SUPABASE_KEY`. Depois, acrescentar o domínio aos *Redirect URLs*
  do Supabase (Authentication → URL Configuration).
- **iPhone e iPad** — `npx eas-cli@latest build -p ios` e
  `npx eas-cli@latest submit -p ios`. Precisa de uma conta Expo e do Apple
  Developer Program (99 €/ano).
- **Android** — `npx eas-cli@latest build -p android`.
