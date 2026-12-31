<div align="center">

# PALO

**Tarefas e notas arrumadas por projetos e áreas.**
Uma app calma e rápida, para o Mac, para o browser e para o telemóvel.

[**Abrir o PALO →**](https://palo-app-nu.vercel.app)

<br>

[![Site](https://img.shields.io/website?url=https%3A%2F%2Fpalo-app-nu.vercel.app&label=palo-app-nu.vercel.app&up_message=online&down_message=offline&style=flat-square)](https://palo-app-nu.vercel.app)
[![Último commit](https://img.shields.io/github/last-commit/Litone11/palo-app?label=%C3%BAltimo%20commit&style=flat-square)](https://github.com/Litone11/palo-app/commits/main)
[![Commits por mês](https://img.shields.io/github/commit-activity/m/Litone11/palo-app?label=commits%2Fm%C3%AAs&style=flat-square)](https://github.com/Litone11/palo-app/pulse)
[![Linguagem principal](https://img.shields.io/github/languages/top/Litone11/palo-app?style=flat-square)](https://github.com/Litone11/palo-app)
[![Tamanho do código](https://img.shields.io/github/languages/code-size/Litone11/palo-app?label=c%C3%B3digo&style=flat-square)](https://github.com/Litone11/palo-app)
[![Estrelas](https://img.shields.io/github/stars/Litone11/palo-app?label=estrelas&style=flat-square)](https://github.com/Litone11/palo-app/stargazers)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-todos%20os%20direitos%20reservados-red?style=flat-square)](LICENSE)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React Native Web](https://img.shields.io/badge/React%20Native%20Web-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![Expo](https://img.shields.io/badge/Expo-000020?style=flat-square&logo=expo&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=flat-square&logo=vercel&logoColor=white)
![macOS](https://img.shields.io/badge/macOS-000000?style=flat-square&logo=apple&logoColor=white)

<br>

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
  fazer hoje, e um calendário com vista de dia, semana, mês ou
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
- **Supabase** — Postgres, login com email ou OAuth e sincronização em tempo real. O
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

### No telemóvel

A app do telemóvel (iPhone e Android) tem o Hoje com a Entrada, Em breve (em
lista ou em calendário), Listas, Notas e a pesquisa. O arquivo, o registo do que
está feito, a revisão e o lixo só existem no computador.

```sh
npm run phone                # no telemóvel, com a app Expo Go
npm run web:phone            # os mesmos ecrãs no browser
```

Com `npm run phone`, lê-se o código QR com o telemóvel, na mesma rede. No
iPhone é preciso ter a mesma conta da Expo no Expo Go e no computador
(`npx expo login`). Com `npm run web:phone`, abre-se
`http://localhost:8082/today?demo` numa janela estreita, e não é preciso conta.

Antes de dar uma tarefa por acabada: `npm run typecheck`,
`npm run lint` e `npm test`.

### Estrutura

- `src/app/` — os ecrãs (rotas do Expo Router). `(app)/` precisa de sessão.
- `src/phone/` — a app do telemóvel: os ecrãs, o cartão das tarefas e o seu
  próprio desenho. As rotas dela são os ficheiros `.native.tsx` de `src/app/`;
  em `(app)/(tabs)/` estão os quatro ecrãs da barra, e os outros abrem por cima.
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
  `EXPO_PUBLIC_SUPABASE_KEY`.
- **Conta** — no Supabase, em Authentication → URL Configuration, os *Redirect
  URLs* precisam de `https://<domínio>/sign-in`, `https://<domínio>/reset-password`
  e, para as apps do Mac e do telemóvel, `palo://**`. Para entrar com o Google, a Apple ou o
  GitHub basta ligar o fornecedor em Authentication → Providers: o botão
  aparece sozinho.
- **Mac** — `npm run build:mac` gera `desktop/mac/build/PALO.app`. Precisa só
  das ferramentas de linha de comandos do Xcode. A assinatura é local; para
  distribuir é preciso um Developer ID e notarização.

## Licença

© 2026 Luís Martins. Todos os direitos reservados.

O código está à vista para se poder ler, mas não é de código aberto: não pode
ser copiado, alterado, distribuído nem usado sem autorização por escrito. Ver
[`LICENSE`](LICENSE).
