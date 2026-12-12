# Páginas e seções da tela

As telas ficam em **três rotas protegidas**: `/` (orçamento e recibo),
`/historico` (documentos salvos) e `/agenda` (agenda de agendamentos). Cada rota
é composta por seções que moram na própria pasta da rota, em `src/app/(home)/`,
`src/app/historico/` e `src/app/agenda/`. O cabeçalho (marca, atalhos entre as
telas e sair) é compartilhado e vive em `src/components/app-header.tsx`, porque
não depende do documento aberto nem da rota; as abas de modo são uma seção da
página inicial. A regra de organização está em
[ARCHITECTURE.md](./ARCHITECTURE.md#onde-colocar-código-novo).

## Rotas

| Rota | Arquivo | Observação |
| --- | --- | --- |
| `/` | `src/app/(home)/page.tsx` | Carrega `AppShell` com `ssr: false` (é client component). Protegida pelo proxy. |
| — | `src/app/(home)/layout.tsx` | Layout da rota protegida: fundo da página e cabeçalho (`AppHeader`). |
| `/historico` | `src/app/historico/page.tsx` | Carrega `HistoryShell` com `ssr: false` (IndexedDB e `localStorage`). Protegida pelo proxy. |
| — | `src/app/historico/layout.tsx` | Layout da rota do histórico: o mesmo fundo e o mesmo `AppHeader`. |
| `/agenda` | `src/app/agenda/page.tsx` | Carrega `AgendaShell` com `ssr: false` (IndexedDB). Protegida pelo proxy. |
| — | `src/app/agenda/layout.tsx` | Layout da rota da agenda: o mesmo fundo e o mesmo `AppHeader`. |
| `/auth` | `src/app/auth/page.tsx` | Renderiza `LoginScreen`; grava o cookie `jm_auth` e volta para `/`. |
| — | `src/app/layout.tsx` | Layout raiz: metadados, `lang="pt-BR"`, fontes e `globals.css`. |
| — | `src/proxy.ts` | Sem o cookie `jm_auth`, redireciona para `/auth`. |

`(home)` é um **route group**: não aparece na URL. Serve para agrupar a rota e
todas as suas seções. `historico` e `agenda` são pastas normais: entram na URL
como `/historico` e `/agenda`.

## Mapa da tela

```mermaid
flowchart TD
  Proxy["proxy.ts"] -->|sem jm_auth| Auth["/auth — page.tsx"]
  Auth --> Login[login-screen]
  Login -->|credenciais válidas| Cookie["cookie jm_auth=1"]
  Cookie --> Layout
  Proxy -->|com jm_auth| Layout["(home)/layout.tsx"]
  Proxy -->|com jm_auth| HistLayout["historico/layout.tsx"]
  Proxy -->|com jm_auth| AgendaLayout["agenda/layout.tsx"]
  Layout --> Header["AppHeader<br/>BrandLogo + atalhos + Sair"]
  HistLayout --> Header
  AgendaLayout --> Header
  Layout --> Root["/ — page.tsx"]
  Root --> Shell[app-shell]
  Shell --> Hooks["hooks<br/>lib/hooks/*.ts"]
  Shell --> Tabs["abas de modo<br/>orçamento / recibo"]
  Tabs --> OrcMode["modo orçamento"]
  Tabs --> RecMode["modo recibo"]
  OrcMode --> BF["budget-form<br/>+ ProductSearch<br/>+ BudgetItems<br/>+ AddProductSplitButton"]
  BF --> CF1[client-fields]
  RecMode --> RF["receipt-form<br/>+ ReceiptItems<br/>+ SignaturePanel"]
  RF --> CF2[client-fields]
  Shell --> AB[action-bar]
  Shell --> MP["mobile-preview<br/>(recebe a prévia via children)"]
  Shell --> DP["DocumentPreview<br/>(declarado no próprio app-shell)"]
  Shell --> ID[images-dialog]
  Shell --> Store[("IndexedDB jm_history<br/>history-store")]
  HistLayout --> HistPage["/historico — page.tsx"]
  HistPage --> HistShell[history-shell]
  HistShell --> Store
  HistShell --> Card["HistoryCard<br/>(declarado no próprio history-shell)"]
  AgendaLayout --> AgendaPage["/agenda — page.tsx"]
  AgendaPage --> AgendaShell[agenda-shell]
  AgendaShell --> AgendaHooks["useCalendarEvents<br/>lib/hooks/event.ts"]
  AgendaShell --> MonthView[month-view]
  AgendaShell --> DayView[day-view]
  AgendaShell --> EventDialog[event-dialog]
  AgendaHooks --> AgendaStore[("IndexedDB jm_agenda<br/>event-store")]
```

## Seções

A pasta de cada rota tem poucos arquivos de propósito: cada componente auxiliar é
declarado **no topo do arquivo que o usa**, fora da função do componente
chamador, e não vira arquivo próprio. O que sobra são as seções da página, as
rotas (`page.tsx` / `layout.tsx`) e os componentes reaproveitados pelas duas telas
e pelos dois modos.

| Seção | Arquivo | Responsabilidade | Estado próprio |
| --- | --- | --- | --- |
| `Home` | `(home)/page.tsx` | Ponto de entrada da rota protegida; carrega `AppShell` no navegador (`ssr: false`). | nenhum |
| `AuthPage` | `auth/page.tsx` | Ponto de entrada da rota `/auth`. | nenhum |
| `HomeLayout` | `(home)/layout.tsx` | Fundo da página e cabeçalho da rota protegida; contém `AppHeader`. | nenhum |
| `AppShell` | `app-shell.tsx` | Abas de modo, validação, exportação, composição dos hooks; contém `DocumentPreview`. | aviso, ocupado, limpeza armada, imagens |
| `AppHeader` | `components/app-header.tsx` | Marca, atalhos entre `/`, `/historico` e `/agenda` (o atalho da rota aberta desaparece) e sair; usado pelos três layouts. | nenhum (lê `usePathname`) |
| `HistoryPage` | `historico/page.tsx` | Ponto de entrada de `/historico`; carrega `HistoryShell` (`ssr: false`). | nenhum |
| `HistoryLayout` | `historico/layout.tsx` | Fundo e cabeçalho da rota do histórico; contém `AppHeader`. | nenhum |
| `HistoryShell` | `historico/history-shell.tsx` | Filtro orçamento/recibo, lista de cards e ações (abrir, baixar, pedir orçamento). Contém `HistoryCard` e `HistoryList` (grade virtualizada). | filtro, aviso, card ocupado |
| `AgendaPage` | `agenda/page.tsx` | Ponto de entrada de `/agenda`; carrega `AgendaShell` (`ssr: false`). | nenhum |
| `AgendaLayout` | `agenda/layout.tsx` | Fundo e cabeçalho da rota da agenda; contém `AppHeader`. | nenhum |
| `AgendaShell` | `agenda/agenda-shell.tsx` | Estado da agenda (mês exibido, dia aberto, diálogo), aviso de falha do IndexedDB, botão flutuante de criar. Contém `MonthNavigation`. | hoje, mês, dia aberto, diálogo |
| `LoginScreen` | `auth/login-screen.tsx` | Formulário de entrada; grava o cookie e navega para `/`. | usuário, senha, “manter conectado”, erro |
| `BudgetForm` | `budget-form.tsx` | Compõe cliente, busca, itens e total do orçamento; edita os itens. Contém `ProductSearch`, `BudgetItems` e `AddProductSplitButton`. | nenhum (ref da busca) |
| `ClientFields` | `client-fields.tsx` | Nome, data e CNPJ do cliente (usado nos dois modos). | nenhum |
| `ReceiptForm` | `receipt-form.tsx` | Compõe cliente, itens, assinatura e total do recibo; edita itens e assinatura. Contém `ReceiptItems` e `SignaturePanel`. | nenhum |
| `ActionBar` | `action-bar.tsx` | Botões de PDF, PNG, copiar, limpar, aviso e versão. | nenhum |
| `MobilePreview` | `mobile-preview.tsx` | Prévia em tela cheia no celular; recebe a prévia por `children`. | nenhum (controlado) |
| `ImagesDialog` | `images-dialog.tsx` | Alternativa para salvar a imagem exportada. | nenhum (controlado) |


## Abas de modo

- São uma **seção da página**, dentro de `<main>` e acima da grade; não ficam mais
  no `<header>`.
- Controladas por `mode` (`jm_mode`) e `handleModeChange`, ambos no `AppShell`.
- “Fazer orçamento” renderiza `BudgetForm`; “Fazer recibo”, `ReceiptForm`.
- No celular ocupam a largura toda; a partir de `sm` ficam no tamanho do conteúdo.

## `AppShell` em detalhe

`AppShell` guarda o estado que precisa cruzar modos (documentos, preferências,
aviso, exportação, limpeza e diálogo de imagens) e desenha as abas de modo, mas
**não** desenha o cabeçalho: ele vem do layout da rota. O resto vem de hooks e as
mutações de cada documento ficam no próprio formulário.

### Estado

| Estado | Origem | Persistência | Para que serve |
| --- | --- | --- | --- |
| `mode` | `usePersistedState` | `jm_mode` | Aba ativa. |
| `orc` | `usePersistedState` | `jm_orc` | Documento de orçamento. |
| `rec` | `usePersistedState` | `jm_rec` | Documento de recibo. |
| `priceMemo` | `usePersistedState` | `jm_prices` | Último valor usado por produto (slug). |
| `company` | prop (vinda de `page.tsx`, que usa `useCompany`) | `jm_company` | Empresa que emite o documento. Trocar remonta o `AppShell` (`key={company}`). |
| `sigRaw` | `usePersistedState` | `jm_sig_raw` (+ sufixo da empresa) | Imagem original da assinatura (data URL). |
| `sigClean` | `usePersistedState` | `jm_sig_clean` (+ sufixo) | Remover fundo do papel. |
| `sigName` | `usePersistedState` | `jm_sig_name` (+ sufixo) | Nome impresso sob a linha; padrão é o `signer` da empresa. |
| `pendingShare` | `useState` | — | Arquivos esperando um toque para abrir o compartilhamento do celular (`ShareFilesDialog`). |
| `notice` | `useState` | — | Aviso da barra de ações. |
| `busy` | `useState` | — | Exportação em andamento. |
| `armed` | `useState` | — | “Novo documento” pedindo confirmação. |
| `images` | `useState` | — | Páginas para o diálogo de imagem. |
| `documentId` | `useDocumentId` | `jm_doc_id` | Id do documento em edição; chave da entrada no histórico. |

Os documentos e as preferências são compartilhados entre modos, então continuam
no `AppShell`; as mutações, porém, moram em quem as dispara (ver handlers).

### Hooks

Cada hook é dono de uma tarefa única e vive em `src/lib/hooks/`.

`AppShell` não declara nenhum `useEffect`; todo efeito vive no hook
correspondente.

| Hook | Arquivo | Retorno |
| --- | --- | --- |
| `usePersistedState` | `lib/hooks/persisted-state.ts` | `[valor, setValor]` espelhado no `localStorage`; `restore` define o padrão. |
| `useCatalog` | `lib/hooks/catalog.ts` | `{ products, loading, failed }` a partir de `/catalog.json`. |
| `useHeaderImage` | `lib/hooks/header-image.ts` | `LoadedImage \| null` do cabeçalho da empresa (recebe `company`). |
| `useCompany` | `lib/hooks/company.ts` | `[company, setCompany]`: empresa escolhida, compartilhada entre cabeçalho, login e tela (e entre abas) via `useSyncExternalStore`. |
| `useSignatureImage` | `lib/hooks/signature-image.ts` | `{ image, notice, setNotice }` da assinatura processada. |
| `useDesktopPreview` | `lib/hooks/desktop-preview.ts` | `{ desktop, previewOpen, setPreviewOpen }` conforme `matchMedia`. |
| `useFlash` | `lib/hooks/flash.ts` | `{ flashId, flash }` para destacar item novo por 1,5 s. |
| `useDocumentId` | `lib/hooks/document-id.ts` | `{ id, renew }` do documento em edição (cria na primeira visita, renova em “Novo documento”). |
| `useHistoryEntries` | `lib/hooks/history.ts` | `{ entries, loading, failed }` do IndexedDB, sem os expirados. |
| `useCalendarEvents` | `lib/hooks/event.ts` | `{ events, loading, failed, create, update, remove }` da agenda, sem os expirados. `events` é `null` durante a leitura inicial. |
| `useDocumentPrefill` | `lib/hooks/document-prefill.ts` | Consome uma única vez, na montagem, o pedido de documento deixado pelo agendamento (`takeDocumentPrefill`) e chama `onPrefill`. |

### Documento vindo do agendamento

- O agendamento não navega com query string: ele grava um pedido em
  `localStorage` (`jm_doc_prefill`, ver `lib/document-prefill.ts`) e faz
  `router.push("/")`. A rota nova monta outro `AppShell`, e é a montagem que lê o
  pedido.
- `useDocumentPrefill` chama `takeDocumentPrefill`, que **sempre apaga a chave**:
  o pedido vale uma vez só e não volta ao recarregar a página.
- `applyPrefill` no `AppShell` grava o cliente no documento do modo escolhido,
  troca a aba (`budget` → orçamento, `receipt` → recibo) e avisa “Cliente
  preenchido pelo agendamento. Confira os itens e exporte.”.
- O pedido só traz o cliente e o modo; os itens continuam por conta do usuário.
- O pedido passa pelo `localStorage` porque a navegação entre rotas cria uma
  árvore nova do React, sem estado compartilhado.

### Handlers

| Handler | Arquivo | Efeito |
| --- | --- | --- |
| `patch` | `budget-form.tsx` / `receipt-form.tsx` | Mescla campos no documento. |
| `addProduct` | `budget-form.tsx` | Cria item a partir do catálogo, com último preço (`priceMemo`). |
| `addCustomItem` / `addLaborItem` | `budget-form.tsx` | Cria item vazio ou “Mão de obra / serviço”. |
| `updateItem` / `moveItem` / `removeItem` | `budget-form.tsx` | Edita, reordena e remove itens do orçamento; atualiza `priceMemo` ao mudar o valor unitário. |
| `updateItem` / `removeItem` / `addItem` | `receipt-form.tsx` | Equivalentes no recibo. |
| `handleSignatureFile` / `resetSignature` | `receipt-form.tsx` | Valida, reduz e processa (ou remove) a assinatura. |
| `validate` | `app-shell.tsx` | Exige cliente e valida os itens do orçamento com zod (ao menos um item, quantidade e valor unitário maiores que zero; foco no campo inválido). |
| `formValid` (derivado) | `app-shell.tsx` | `formErrors` + `formIsValid` sobre `budgetFormSchema`/`receiptFormSchema`; alimenta o `isValid` do `ActionBar`. |
| `renderExportPages` | `app-shell.tsx` → `lib/document/export.ts` | Prepara fontes/fotos e renderiza as páginas na escala de exportação (a implementação é compartilhada com o histórico). |
| `handleDownloadPdf` / `handleDownloadPng` / `handleCopyImage` | `app-shell.tsx` | Exportações (dependem do modo e do documento validado) e gravação no histórico (`saveToHistory`). |
| `saveToHistory` | `app-shell.tsx` | Grava o documento no IndexedDB com o `documentId` atual; falha em silêncio para não quebrar a exportação. |
| `handleReset` | `app-shell.tsx` | Limpeza em dois cliques (`armed` por 4 s) e renovação do `documentId` (`renew`). |
| `handleModeChange` | `app-shell.tsx` | Troca a aba ativa e limpa aviso e limpeza armada. |
| `handleSignOut` | `components/app-header.tsx` | Limpa o cookie (`clearAuth`) e navega para `/auth`. |

### Layout responsivo

- Desktop (`>= 1024 px`): formulário à esquerda, prévia fixa à direita
  (`DocumentPreview`).
- Celular: prévia em tela cheia aberta por botão flutuante (`MobilePreview`).
- Dentro das listas, `sm:` controla variações de botões e grades.

## `AppHeader` (cabeçalho compartilhado)

- Fica em `src/components` porque os três layouts (`(home)`, `historico` e
  `agenda`) o usam; não depende do documento aberto, só da rota (`usePathname`).
- À esquerda, o seletor de empresa: a marca da empresa escolhida abre um menu com
  “J&M System” e “Vision Tech”. A troca vale na hora para a prévia e para os
  próximos PDFs; o documento em edição não muda.
- À direita, os atalhos entre as telas e “Sair”.
- Em `/historico` e `/agenda` aparece o atalho “Voltar para o orçamento”
  (ícone `FileText`) que leva a `/`.
- O atalho do histórico (ícone `History`, rótulo “Histórico”) aparece em qualquer
  rota que não seja `/historico`; o da agenda (ícone `CalendarDays`, rótulo
  “Agenda”) aparece em qualquer rota que não seja `/agenda`.

## `HistoryShell` (`/historico`)

- Lista o que está no IndexedDB (`useHistoryEntries` já descarta o que passou dos
  30 dias) e filtra por modo com as mesmas `Tabs` da tela inicial; o padrão é
  **orçamentos**.
- Cada card (`HistoryCard`, declarado no topo de `history-shell.tsx`) mostra nome
  do cliente, data, tipo, empresa e valor, e traz no extremo direito o menu de três
  pontinhos (`DropdownMenu` de `src/components/ui`).
- A lista é **virtualizada** (`HistoryList`, também no topo do arquivo) com
  `useVirtualizer` do `@tanstack/react-virtual`: só os cards visíveis, mais a
  folga de 3, são montados. A grade usa `lanes` — 1, 2 ou 3 colunas conforme a
  largura da própria lista (cortes de 600 px e 1200 px), com `gap` de 12 px — e
  a altura do card é medida (`measureElement`), partindo de 92 px.
- Por causa da virtualização, a rolagem acontece **dentro da lista**
  (`max-h-[calc(100dvh-12rem)]`), e não na página. Trocar de aba volta ao topo.
- Ações do menu:
  - **Abrir**: `restoreHistoryEntry` devolve documento, modo, assinatura, id e
    **empresa** ao `localStorage` e navega para `/`.
  - **Baixar**: redesenha as páginas com `renderExportPages` a partir de
    `entry.doc` + `entry.signature` + `entry.company` e entrega o PDF
    (`deliverFiles`: baixa no computador, compartilha no celular).
  - **Pedir orçamento** (só em orçamento): `quoteText` monta a lista
    `produto  quantidadeX` e copia para a área de transferência.
- O arquivo exportado nunca é guardado: o card redesenha o PDF quando pedido.

## `AgendaShell` (`/agenda`)

- Abre sempre na **visão do mês** do mês atual; o estado da tela é só `today`
  (o dia de hoje, fixado ao abrir), `month` (`{ year, month }`), `openDay` (dia
  aberto ou `null`) e `dialog` (criação/edição em andamento).
- Lê os agendamentos por `useCalendarEvents` e mostra “Carregando agenda…”
  enquanto o IndexedDB responde. Se o IndexedDB falhar, aparece um aviso âmbar
  (“os agendamentos não serão salvos”) e a agenda continua usável com a lista
  vazia.
- `MonthNavigation` (declarado no topo do arquivo) concentra o cabeçalho: título
  “Dezembro 2026”, botão **Hoje**, seta de ano anterior/próximo (duas pontas) e
  seta de mês anterior/próximo. Mês e ano mudam sem sair da tela; a virada de
  ano é feita por `Date`, sem tratamento especial.
- **Hoje** fica desabilitado (opacidade baixa, `pointer-events-none` do `Button`)
  quando o mês exibido já é o mês atual: o atalho não teria efeito.
- O botão flutuante **Criar agendamento** (`Plus`, 56 px, canto inferior direito)
  está sempre visível enquanto a página não estiver carregando. Ele abre o
  formulário sem restrições (`origin: "free"`).
- A **origem** do formulário define o que vem travado (`CreateOrigin`). O `key`
  do diálogo inclui a origem e o início (`create-<origem>-<início>`), então cada
  abertura monta um formulário novo.

| Origem | Como abre | Travado |
| --- | --- | --- |
| `free` | botão flutuante | nada |
| `day` | botão **Agendamento** da visão do dia | data de início |
| `hour` | clique em uma faixa de hora | data e hora de início |

- O dia proposto quando a criação vem de fora da visão do dia é hoje (se o mês
  exibido é o atual) ou o dia 1 do mês exibido.
- A visão do dia é um estado do `AgendaShell` (não é rota): voltar ao mês
  preserva o mês que estava aberto.

## `MonthView` (visão do mês)

- Grade de 7 colunas dentro de um cartão (`rounded-2xl`, `shadow-sm`) calculada
  por `monthGrid` (`src/lib/calendar.ts`): começa no domingo e completa as semanas
  com dias dos meses vizinhos, que aparecem em `bg-neutral-50/80` com o número
  em cinza claro.
- Cabeçalho dos dias da semana `D S T Q Q S S` é decorativo (`aria-hidden`) e
  usa fundo `bg-neutral-50`.
- Cada dia é um `<button>` com `data-date="yyyy-mm-dd"` e `aria-label`
  “`<dia da semana>, <sem agendamentos | N agendamentos>[, hoje]`”.
- O destaque de hoje é uma pílula na cor da marca (`bg-brand`, número branco) e
  só aparece quando a célula pertence ao mês exibido (`cell.inMonth`).
- Passar o mouse em um dia do mês abre um leve tom da marca (`bg-brand/[0.04]`).
- Agendamentos: no celular até 3 marcadores coloridos + “+N”; a partir de `sm:`
  até 2 títulos resumidos (borda esquerda na cor do agendamento, fundo suave e
  texto na cor de contraste) + “+N mais”.

## `DayView` (visão do dia)

- Cabeçalho em uma única linha, com o mínimo de 44 px de altura: **Voltar ao mês**
  (seta, separado do restante por um divisor vertical e `gap-3` para evitar
  toque acidental), dia anterior (`ChevronLeft`), a data centralizada e próximo
  dia (`ChevronRight`), além do botão de criar — só com o `Plus` no celular e
  com o texto **Agendamento** a partir de `sm:`.
- Data centralizada: `formatShortDate` (`dd/mm/aa`) no celular e
  `formatFullDate` (dia da semana capitalizado + dia + mês) a partir de `sm:`.
- Corpo: contêiner com rolagem própria (`max-h-[calc(100dvh-210px)]`, classe
  `scroll-slim` de `globals.css`) de `24 × HOUR_HEIGHT` (64 px por hora),
  recortado em 24 faixas de uma hora. Cada faixa tem o rótulo `HH:00` e um botão
  invisível “Criar agendamento às HH:00” que abre o formulário com início na hora
  e fim uma hora depois (`origin: "hour"`).
- Passar o mouse sobre a faixa (ou focá-la pelo teclado) mostra um `Plus`
  discreto no centro da faixa — é a dica visual de que o horário cria
  agendamento; ele fica atrás dos agendamentos, então só aparece nos horários
  livres.
- `scroll-slim` deixa a barra de rolagem fina (6 px) e discreta no computador e
  **esconde** a barra em telas de toque (`@media (pointer: coarse)`), onde o gesto
  já indica a rolagem.
- Os agendamentos vêm de `layoutDay`, que recorta o agendamento ao dia, converte
  início e fim em deslocamento/altura (altura mínima `MIN_EVENT_HEIGHT`) e
  distribui agendamentos sobrepostos em faixas horizontais (`lane`/`lanes`).
- O agendamento é um `<button>` com `pointer-events-auto` (o contêiner é
  `pointer-events-none`) e `aria-label`
  “`<título>, HH:MM – HH:MM. Editar agendamento`”.
- Se o dia aberto for hoje, uma linha na cor da marca marca o horário atual; o
  valor é atualizado a cada 60 s.
- Ao abrir (ou trocar de dia) a rolagem vai para `scrollMinutesForDay`: o início
  do primeiro agendamento do dia ou, se não houver, o horário atual.
- Dia sem agendamentos mostra a dica “Nenhum agendamento neste dia. Toque em um
  horário para criar.”, fixada no topo da rolagem.

## `EventDialog` (criar / editar / remover)

- É o mesmo `Dialog` para criar e editar; o alvo (`EventDialogTarget`) diz se é
  `create` (com `origin`, início e fim já preenchidos) ou `edit` (com o
  agendamento). O `DialogDescription` explica a origem quando ela trava algo.
- Campos: título, **cliente (opcional)**, data + hora de início, data + hora de
  fim e cor entre seis opções (`EVENT_COLOR_IDS`, círculos sólidos com `Check`,
  alvo de toque de 40 px).
- Data e hora são dois controles: `DateField` (`src/components/date-field.tsx`,
  compartilhado com os documentos) abre um calendário flutuante na cor da marca
  com atalhos de mês, e o par de `TimeSelect` escolhe hora e minuto. Os ids são
  `<prefixo>-date`, `<prefixo>-hour` e `<prefixo>-minute`.
- `TimeSelect` é um `Select` do Base UI (`components/ui/select.tsx`): o gatilho é
  um botão compacto com o valor atual (`role="combobox"`, `aria-label` “Hora
  (Início)”, “Minuto (Início)”…) e a lista abre flutuante, em portal, então não
  é recortada pela rolagem do diálogo. A lista tem cantos `rounded-xl`, itens com
  `py-2.5` de respiro, destaque na cor da marca no item selecionado e
  `.no-scrollbar` de `globals.css` — rola por toque, roda e teclado, mas sem
  barra visível. Escolher um valor fecha a lista na hora.
- Travas por origem (`lockStartDate`, `lockStartHour`): `day` desabilita a data
  de início e `hour` desabilita data e hora — os minutos continuam livres. A data
  e a hora de fim nunca são travadas.
- O cliente é opcional (`eventFormSchema.client`, até `EVENT_CLIENT_MAX`
  caracteres) e serve para preencher o orçamento ou o recibo depois.
- A validação é do `eventFormSchema`; as mensagens aparecem abaixo do campo
  (`FieldError`) depois de tentar salvar ou de o campo já ter sido tocado, com
  `aria-invalid` e `aria-describedby`.
- Só depois que a gravação no IndexedDB termina com sucesso o diálogo fecha e a
  lista em memória é atualizada; se falhar, o diálogo continua aberto com os
  dados e mostra o erro em `role="alert"`.
- Em agendamento existente há:
  - **Remover**, que troca o conteúdo do diálogo pela confirmação (“Remover
    agendamento?”) antes de apagar;
  - **Documento do cliente**, com os botões **Orçamento** e **Recibo**: gravam o
    pedido em `jm_doc_prefill` (cliente já preenchido, quando existe) e navegam
    para `/`.

## `LoginScreen`

- Fica em `src/app/auth`, fora do route group `(home)`.
- Valida com `checkCredentials` (ver [DATA-MODEL.md](./DATA-MODEL.md)).
- `persistAuth(keep)` grava o cookie `jm_auth=1`: cookie de sessão por padrão e,
  com “manter conectado”, com validade de 30 dias.
- Ao entrar, faz navegação completa para `/`; o proxy já vê o cookie recém-gravado
  e libera a rota.
- Tem a escolha da **empresa** (`CompanyPicker`, no topo do arquivo): dois botões
  com as marcas, `role="radio"`. A escolha é gravada na hora com `useCompany` e a
  marca no topo do cartão acompanha.
- Mostra a versão (`APP_VERSION`).
- Não é segurança real: o login apenas evita acesso casual.

## `proxy.ts`

- Roda antes das rotas que não são `/auth` nem arquivos estáticos.
- Sem `jm_auth=1`, redireciona para `/auth`.
- É uma checagem otimista de navegação, não uma sessão de servidor: credenciais,
  dados e documentos continuam no navegador.

## `BudgetForm`

Compõe, nesta ordem: `ClientFields` (`idPrefix="o"`), `ProductSearch`,
`BudgetItems` e o cartão de total.

Regras do total:

- `totMode = "auto"`: soma `qty × unit` (`budgetTotal`).
- `totMode = "man"`: usa `totManual`; ao trocar para manual com total existente, o
  valor atual é pré-preenchido.
- O botão “Adicionar produto” em `BudgetItems` só leva foco/rolagem até a busca
  (`searchRef`).
- `addProduct` impede duplicidade: se o `slug` já está em `doc.items`, mostra
  “Este produto já está adicionado ao orçamento.” e não cria outro item.
- `addedSlugs` (derivado de `doc.items`) é repassado a `ProductSearch` para marcar
  os produtos que já estão na lista.
- A exportação exige cliente, ao menos um item e, para cada item, quantidade e
  valor unitário maiores que zero (`validateBudgetItems`). Enquanto o documento
  atual tiver erro no schema, os botões de exportação do `ActionBar` ficam
  desabilitados.

## `ClientFields`

- Campos: cliente, data e CNPJ opcional (mascarado por `maskCNPJ`).
- IDs prefixados com `o` (orçamento) ou `r` (recibo); a validação do `AppShell` usa
  esses IDs para focar o campo com erro (`o-cliente`/`r-cliente`).
- Usa o contexto de formulário: `<Form schema={clientFieldsSchema}>`, `InputLayout`
  para os textos e `DateFieldLayout` para a data. Os campos continuam vindo das
  props e cada edição sobe por `onChange({ campo: valor })` — o `AppShell` segue
  dono do documento.
- A data usa o mesmo calendário da agenda (`DateField` em
  `src/components/date-field.tsx`): o botão mostra `sex., 11 de dez.` (com o ano
  quando não é o ano corrente) e o calendário abre em portal, no mês da data
  escolhida. Escolher um dia fecha a lista e grava `yyyy-mm-dd`, o mesmo formato
  que o PDF (`brDate`) e o histórico esperam.
- Erro por campo vem de `src/lib/schemas/client.ts`; o campo só aparece inválido
  depois de editado (`dirty`).
- Reutilizado pelos dois modos; não adicionar regra específica de um documento aqui
  sem verificar o outro.

## `ProductSearch` (dentro de `budget-form.tsx`)

- Fonte: `products` carregado pelo `AppShell`.
- Categoria: `catalogCategories`, com contagem por grupo.
- Busca: `searchProducts(products, query, categoria, 60)`.
- Lista suspensa em portal (`@floating-ui/react`), posicionada abaixo do campo,
  com navegação por `↑`, `↓`, `Enter` e `Escape`.
- Ao escolher, limpa o termo, fecha a lista e chama `onAdd`.
- Produtos que já estão em `doc.items` aparecem riscados, com opacidade reduzida
  e o selo “Já adicionado” (o item continua visível, mas não é adicionado de novo;
  clicar mostra o aviso de duplicidade).
- Mostra “último: R$ …” usando `priceMemo`.
- Link “ver na loja ↗” abre a página do produto na Digital Sat.
- Estado de carregamento/falha altera a mensagem de ajuda.

## `BudgetItems` (dentro de `budget-form.tsx`)

- Cabeçalho fixo (`sticky`) com contagem e ações de adicionar.
- Desktop: três botões (`Adicionar produto`, `Item personalizado`,
  `Mão de obra / serviço`). Celular: `AddProductSplitButton` + mão de obra.
- Cada item: número, miniatura (se veio do catálogo), descrição (textarea
  autoajustável), mover para cima/baixo, remover, quantidade, valor unitário
  (`MoneyInputLayout`) e subtotal (`itemSubtotal`).
- Cada linha é um `<Form schema={budgetItemSchema}>` próprio: quantidade e valor
  unitário usam `InputLayout`/`MoneyInputLayout` com `size="sm"` e ids
  `qty-<id>`/`unit-<id>` (os mesmos que o `AppShell.validate()` foca). Zerar ou
  deixar vazio marca a borda de erro (`aria-invalid`) e mostra a mensagem do
  schema embaixo do input — só depois que o campo foi editado.
- Configurações (sanfona):
  - título da coluna de descrição (`colTitle`, máx. 24);
  - mostrar coluna “UNIT.” (`unitCol`);
  - incluir fotos dos produtos (`photos`);
  - observações (`obs`).
- A lista tem altura máxima e rolagem interna.

## `AddProductSplitButton` (dentro de `budget-form.tsx`)

- Só aparece no celular (`sm:hidden` no cabeçalho dos itens).
- Parte principal foca a busca; a seta abre o menu “Item personalizado”.
- Usa portal e fecha com clique fora ou `Escape`.

## `ReceiptForm`

Compõe `ClientFields` (`idPrefix="r"`), `ReceiptItems`, `SignaturePanel` e o
cartão “Total recebido” (`receiptTotal`).

## `ReceiptItems` (dentro de `receipt-form.tsx`)

- Cada linha: descrição (`AutoGrowTextarea`), valor (`MoneyInput`) e remover.
- Dois botões de adicionar: no título e abaixo da lista.
- Recibo novo já nasce com um item vazio (`defaultReceipt`).

## `SignaturePanel` (dentro de `receipt-form.tsx`)

- Aceita clique ou arraste de imagem (`PNG`/`JPG`).
- Mostra a prévia da imagem original (`sigRaw`).
- Opção “Remover o fundo branco do papel” (`sigClean`).
- Nome de quem assina (`sigName`), máx. 40 caracteres.
- “Remover assinatura” só aparece quando há imagem.
- Mensagens de status vêm de `sigNotice`.

## `ActionBar`

- `Baixar PDF`, `Baixar imagem (PNG)`, `Copiar imagem`, `Novo documento`.
- PDF/PNG/copiar ficam desabilitados durante `busy` **e** quando o formulário do
  modo atual tem erro (`isValid` vindo do `AppShell`); nesse caso a área de status
  mostra “Complete os dados do documento para exportar.”.
- “Novo documento” continua habilitado (só depende de `busy`).
- “Novo documento” exige segundo clique (rótulo muda para “Clique de novo para limpar”).
- Área de status (`role="status"`, `aria-live="polite"`) mostra avisos.
- Exibe `v{APP_VERSION}`.

## `DocumentPreview` (dentro de `app-shell.tsx`)

- Renderiza os canvases fora do React e os anexa ao container
  (`host.replaceChildren`).
- Escala calculada pelo `clientWidth` (máx. 660 px) e `devicePixelRatio`, com piso
  1.2.
- Redesenha quando documento, cabeçalho, assinatura, nome ou `tick` mudam.
- `setPhotoListener` redesenha quando uma foto termina de carregar.
- `resize` tem debounce de 150 ms.
- Rótulo “A4 · 1 página” ou “N páginas”.

## `MobilePreview`

- Botão flutuante “Ver prévia do PDF”.
- Painel fixo em tela cheia, com `Escape` para fechar.
- Bloqueia o scroll do `body` enquanto aberto.
- Não conhece o documento: recebe a prévia pronta por `children` (o `AppShell`
  passa `<DocumentPreview fill />`).

## `ImagesDialog`

- Aberto quando a cópia/baixa automática falha ou não é suportada.
- Converte as páginas em `data:image/png` e orienta a salvar pela imagem.
- `open` é derivado de `pages !== null`.

## Como adicionar uma página nova

1. Criar `src/app/<rota>/page.tsx`.
2. Se a página tiver cabeçalho próprio, criar `src/app/<rota>/layout.tsx` com ele:
   o cabeçalho não pertence ao shell cliente.
3. Criar as seções da página **na mesma pasta** e importá-las com caminho relativo.
4. Se a página precisar de estado, criar um shell próprio na pasta e carregá-lo com
   `dynamic(..., { ssr: false })` **a partir de um client component** (o próprio
   `page.tsx` com `"use client"`), nunca de um server component.
5. Antes de criar um arquivo novo, verifique se o componente é usado por um único
   chamador: nesse caso ele deve ser declarado no topo desse arquivo.
6. Reutilizar `src/components` e `src/lib`; não duplicar formatação, totais ou
   chamadas de canvas.
7. Atualizar este documento e [ARCHITECTURE.md](./ARCHITECTURE.md) se a estrutura
   mudar.
