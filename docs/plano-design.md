# Plano de design do frontend

> **Nota:** o PALO passou a ser só para o computador (o browser e o Mac). O que
> este plano diz sobre o telemóvel e o iPad já não se aplica.

O objetivo é uma app calma, rápida e muito bem acabada. Inspira-se na
filosofia do Things 3, sem copiar o aspeto dele:

- pouca moldura e muito espaço;
- as tarefas no centro de tudo;
- cada gesto com uma resposta imediata e suave.

Tem de ser igualmente boa no iPhone, no iPad, no Mac, no Windows e na web.

## Direção visual atual (Juice)

O aspeto passou a seguir uma direção desenhada no Juice, que substitui o que
este plano dizia sobre cor e tipografia (o resto — movimento, teclado, modelo —
continua a valer):

- **Cor.** Grafites neutros e um só azul (`#267FD4` no claro, `#3289D9` no
  escuro) para o que se faz. As prioridades são etiquetas P1–P3 em três azuis;
  o vermelho fica para os prazos ultrapassados; o estado de um projeto tem um
  ponto cinzento, azul ou amarelo.
- **Letra.** Inter em todas as plataformas. Nos ecrãs largos a escala é densa
  (linhas de 12,5, títulos de 24); no telemóvel mantém os tamanhos do polegar.
- **Forma.** Visto quadrado de cantos suaves, linhas de lista com um fio por
  baixo, cantos de 5 a 12. Sem barra de topo: as ações de cada página ficam à
  direita do título.
- **Painel.** Nos ecrãs largos a app abre no Painel: saudação, lembrança da
  revisão, Hoje ao lado de Em breve, projetos em cartões e as últimas notas.

Os valores estão em `src/theme/tokens.ts`.

## O que está mal na versão atual

- **Demasiada moldura.** Cartões com borda à volta de tudo: o Dashboard tem
  15. O olho lê caixas em vez de conteúdo.
- **Muitos tons de cinzento** a competir, e pontos de cor em todo o lado.
- **Edição de tarefas num modal.** Tira-te do sítio onde estavas.
- **Tarefas sem planeamento.** Uma tarefa só tem data. Falta separar
  *quando a vou fazer* de *até quando tem de estar feita*.
- **Navegação no telemóvel.** É uma barra de separadores genérica, sem
  hierarquia.
- **Sem movimento.** Uma tarefa feita desaparece de repente, e não se
  consegue arrastar nem deslizar nada.
- **Sem teclado no computador** (⌘N, setas, Enter, Esc).

## Princípios

1. **O conteúdo é a interface.** As listas assentam diretamente no fundo, sem
   cartões. A separação vem do espaço e da tipografia, não de linhas.
2. **Sem cor, quase.** O acento é grafite: quase preto no tema claro, quase
   branco no escuro. Os fundos e os cinzentos são neutros, sem tom azulado.
   Os ícones são todos em contorno e do mesmo cinzento, e distinguem-se pela
   forma. A única cor é o vermelho dos prazos ultrapassados.
3. **A hierarquia vem da tipografia.** São três tamanhos que se notam: título
   da página, cabeçalho de secção e linha. O cinzento serve só para o que é
   secundário.
4. **Nada salta.** Tudo o que aparece, desaparece ou muda de sítio anima com
   uma mola curta, de 200 a 300 ms. Uma tarefa concluída fica visível cerca de
   1 s, riscada, e depois sai a deslizar.
5. **Nunca há espera.** A app abre com a cópia local, sem ecrãs de
   "a carregar". As ações destrutivas não pedem confirmação: mostram
   "Desfazer" durante alguns segundos.
6. **Cada plataforma comporta-se como tal.**
   - telemóvel: polegar, gestos e vibração ao tocar;
   - computador: teclado, hover e menus de contexto.

## Fundações (tokens)

- **Tipografia.**
  - Fonte de sistema nos aparelhos Apple; Inter na web, no Windows e no
    Android.
  - Escala: 28/34 título, 17/22 secção, 15/20 linha, 13/18 metadados,
    11 maiúsculas para etiquetas.
  - Algarismos tabulares em datas e contagens.
- **Espaçamento.** Grelha de 4 pt. Linhas de tarefa com 44 pt (alvo de toque).
  Margens de página de 20 pt no telemóvel e de 48 pt no computador. Largura
  máxima de leitura de 720 pt nas listas.
- **Cor.** Cinzentos neutros: fundo, superfície elevada, 3 tons de texto,
  1 linha, o acento grafite, e vermelho só para prazos ultrapassados.
- **Elevação.** Sombras só no que flutua: popovers, o botão + e a tarefa
  aberta. O resto é plano.
- **Movimento.** Molas do Reanimated em três presets: rápido (botões), padrão
  (listas) e suave (painéis). O sistema operativo pode pedir menos movimento,
  e a app respeita isso.

## Modelo: o que muda para suportar o design

O esquema do Supabase ganha:

- **`start_date` ("quando").** Separado do `deadline` ("prazo").
- **`when_bucket`** com os valores `today`, `evening` e `someday`, para
  "Hoje", "Esta noite" e "Algum dia".
- **`headings`.** Secções dentro de um projeto, para agrupar tarefas.
- **Checklist dentro da tarefa.** Substitui as subtarefas, que eram tarefas
  completas: passos simples, sem data.
- **`sort_order` usado a sério.** Ordem manual por arrastar.

## Navegação

**Listas do sistema:**
- Entrada: o que ainda não foi arrumado.
- Hoje, com "Esta noite" em baixo.
- Em breve: os próximos dias, agrupados por dia.
- Qualquer altura.
- Algum dia.
- Registo: o que foi concluído.

Depois vêm as **áreas**, com os seus projetos, e por fim **Notas** e **Lixo**.

- **Computador e iPad.** Sidebar discreta, sem cabeçalhos em caixa, com as
  listas, as áreas e os projetos, cada projeto com o seu círculo de
  progresso. Pesquisa com ⌘K e "Nova lista" no fundo.
- **Telemóvel.** O ecrã inicial é a própria lista de navegação, sem barra de
  separadores. Tocar empurra a lista com a transição nativa, e o gesto de
  voltar funciona. Há um botão + flutuante em todos os ecrãs.
- **O Dashboard P.A.R.A.** Passa a ser a vista "Revisão", acessível pela
  sidebar. Sai do ecrã de entrada porque mistura informação demais para o
  dia a dia.
- **O Calendário** fica dentro de "Em breve", como vista de mês opcional.

## Componentes

- **Linha de tarefa.**
  - Círculo à esquerda, que se preenche com uma pequena animação.
  - Título, e à direita só ícones discretos: prazo (vermelho se passou),
    etiquetas, checklist, notas.
  - Sem bordas: as linhas separam-se pelo espaço.
- **Tarefa aberta.** Abre no próprio sítio, a crescer para um cartão
  elevado, e a lista à volta afasta-se.
  - Lá dentro: título, notas, checklist, etiquetas, e os botões "Quando" e
    "Prazo".
  - Fecha com Esc, com um clique fora, ou com o gesto de baixar no
    telemóvel.
- **Escolher "Quando".** Um popover com Hoje, Esta noite, Amanhã, um mini
  calendário e Algum dia. O "Prazo" é um campo à parte.
- **Entrada rápida.** O botão + abre uma linha nova onde se está, com o
  contexto certo: no projeto vai para o projeto, em "Hoje" fica para hoje.
  - No computador, ⌘N faz o mesmo; uma janela global de captura fica para a
    versão Tauri.
  - A linguagem natural continua, e os tokens reconhecidos (amanhã, p1,
    #projeto) ficam realçados enquanto se escreve.
- **Projeto.**
  - Cabeçalho: círculo de progresso e título editável no sítio.
  - Por baixo, as notas do projeto, e depois as tarefas por secção.
  - "Concluir projeto" anima e manda o projeto para o registo.
- **Área.** A lista dos seus projetos, com progresso, e as tarefas soltas da
  área.
- **Notas.**
  - Editor limpo, com o título grande e o corpo em markdown renderizado
    enquanto se escreve: títulos, listas e caixas de visto que viram tarefas.
  - Lista de notas a uma coluna, com título e primeira linha, e sem cartões.
- **Estados vazios.** Um ícone grande, quase transparente, ao centro. Sem
  frases a explicar.
- **Desfazer.** Uma pílula flutuante em baixo, "Tarefa apagada · Desfazer",
  que dura 5 s. No computador também funciona com ⌘Z.

## Interação

- **Arrastar para reordenar** tarefas, projetos e secções, e **arrastar
  tarefas para a sidebar** para as mudar de projeto ou para "Hoje".
- **Gestos no telemóvel.**
  - Deslizar para a direita: escolher "Quando".
  - Deslizar para a esquerda: apagar.
  - Toque longo: selecionar várias tarefas.
- **Teclado no computador.**
  - ⌘N nova tarefa, Enter abrir, Esc fechar.
  - ↑/↓ para navegar e ⌘↑/↓ para mover.
  - ⌘T hoje, ⌘K procurar, ⌘Z desfazer.
  - Espaço para concluir.
- **Seleção múltipla**, com ações em lote: quando, mover e apagar.
- **Vibração** (expo-haptics) ao concluir, ao largar um arrasto e nas ações
  destrutivas.
- **Menus de contexto** com clique direito no computador e toque longo no
  telemóvel.

## Fases

1. **Fundações.** Tokens, fontes, primitivas novas (Text, Row, Popover,
   Sheet, Toast) e presets de movimento. Tirar os cartões.
2. **Modelo e navegação.** Migração do Supabase (quando, algum dia, secções,
   checklist), as listas do sistema, a sidebar nova e a navegação em pilha
   no telemóvel.
3. **Tarefas.** Linha nova, abertura no sítio, popover "Quando", conclusão
   animada, desfazer.
4. **Projetos e áreas.** Páginas novas, círculos de progresso, secções,
   título editável no sítio.
5. **Interação.** Arrastar, gestos, teclado, seleção múltipla, vibração.
6. **Notas, Em breve e Revisão.** Editor com markdown vivo, vista de mês, a
   revisão P.A.R.A.
7. **Acabamento.**
   - Revisão ecrã a ecrã em telemóvel, iPad, computador estreito e
     computador largo, nos temas claro e escuro.
   - Acessibilidade: VoiceOver, texto dinâmico e contraste.
   - Desempenho: listas com mais de 500 tarefas a 60 fps.

Cada fase deixa a app a funcionar e entra num commit próprio.
