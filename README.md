<div align="center">

# PALO

**Tarefas e notas arrumadas por projetos e áreas.**
Uma app de secretária, calma e rápida, para o Mac e para o browser.

![O Painel do PALO](docs/imagens/painel.png)

</div>

O PALO junta as tarefas e as notas num só sítio, arrumadas pelo método
**P.A.R.A.**: projetos (com fim à vista), áreas (contínuas), recursos e
arquivo. Os dados vivem no Supabase e ficam sincronizados entre o Mac e o
browser.

## O que faz

- **Painel** — o dia num relance: o que é para hoje, o que vem aí, os
  projetos a correr e as últimas notas.
- **Entrada, Hoje e Em breve** — o que ainda não foi arrumado, o que se decidiu
  fazer hoje (e esta noite), e um calendário com vista de dia, semana, mês ou
  lista.
- **Projetos e áreas** — cada projeto com secções, progresso e as notas dele;
  as áreas juntam os projetos e têm a sua cor.
- **Notas** — escritas por blocos (carrega em `/`), com tarefas lá dentro que
  continuam a ser tarefas a sério.
- **Escrever depressa** — "ligar à Ana amanhã 15h p1 #casa" cria a tarefa com a
  data, a hora, a prioridade e a pasta.
- **Tarefas recorrentes** — todos os dias, dias úteis, todas as semanas ou
  todos os meses; ao fechar uma, nasce a seguinte.
- **Revisão semanal**, **Registo** do que se fez, **Arquivo** e **Lixo** com 30
  dias para recuperar.
- **Feito para o teclado e o rato** — arrastar tarefas entre listas e para a
  barra lateral, selecionar várias com ⌘ ou ⇧, clique direito em tudo, e
  desfazer com ⌘Z.

| | |
|---|---|
| ![O calendário](docs/imagens/calendario.png) | ![As notas](docs/imagens/notas.png) |

### Atalhos

| Atalho | Faz |
|---|---|
| `⌘K` | Procurar em tudo |
| `⌘N` | Escrever uma tarefa nova |
| `⌘T` | Ir para Hoje |
| `↑` `↓` | Andar pelas tarefas |
| `Enter` | Abrir a tarefa |
| `Espaço` | Concluir |
| `⌫` | Apagar |
| `⌘Z` | Desfazer |
| `Esc` | Fechar |

## Stack

- **Expo + Expo Router**, com o **react-native-web**: uma app web em
  TypeScript.
- **Supabase** — Postgres, login com email e sincronização em tempo real. O
  esquema está em [`supabase/migrations/`](supabase/migrations); cada linha tem
  dono e o RLS só deixa cada utilizador ver as suas.
- **Mac** — a build web numa janela nativa com o WebKit do sistema
  ([`desktop/mac/`](desktop/mac)), sem Electron.

## Desenvolvimento

```sh
npm install
cp .env.example .env.local   # e preencher com o URL e a chave publishable do Supabase
npm run web                  # abre no browser
```

Para ver a app sem conta, abrir `http://localhost:8081/?demo`: entra com dados
de exemplo em memória e nada vai para o Supabase. Só existe em
desenvolvimento.

Antes de dar uma tarefa por acabada: `npm run typecheck` e `npm run lint`.

### Estrutura

- `src/app/` — os ecrãs (rotas do Expo Router). `(app)/` precisa de sessão.
- `src/ui/` — os componentes base: texto, controlos, página, popover, janela,
  toast, progresso. Só usam os tokens.
- `src/components/` — a moldura (`Shell`, com a barra lateral), as listas, o
  calendário e o editor de tarefas.
- `src/lib/` — o armazém de dados (`store.tsx`), datas e recorrência, a escrita
  rápida em linguagem natural e o cliente Supabase.
- `src/theme/` — os tokens (cor, tipografia, espaço, elevação) e o movimento.

## Publicar

- **Web** — `npm run build:web` gera `dist/`. Na Vercel, o `vercel.json` já
  está pronto: basta definir `EXPO_PUBLIC_SUPABASE_URL` e
  `EXPO_PUBLIC_SUPABASE_KEY`, e acrescentar o domínio aos *Redirect URLs* do
  Supabase (Authentication → URL Configuration).
- **Mac** — `npm run build:mac` gera `desktop/mac/build/PALO.app`. Precisa só
  das ferramentas de linha de comandos do Xcode. A assinatura é local; para
  distribuir é preciso um Developer ID e notarização.
