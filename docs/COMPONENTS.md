# Componentes

Existem três categorias, com regras diferentes:

| Categoria | Pasta | Pode conhecer documento? | Quem usa |
| --- | --- | --- | --- |
| **Reutilizável do app** | `src/components/*.tsx` | Não | Qualquer página |
| **Layout (especializado)** | `src/components/layout/**` | Não | Seções e reutilizáveis |
| **Primitiva de UI** | `src/components/ui/*.tsx` | Não | Seções, reutilizáveis e layouts |

Um **layout** é a especialização de uma primitiva (ou de um reutilizável) para uma
funcionalidade do projeto. A primitiva continua genérica; o layout sabe qual campo
do formulário editar, qual variante usar e quando mostrar erro. Regra da
especialização: a primitiva precisa de **teste vitest** da lógica que isola e de
**teste Playwright** (`e2e/`) cobrindo os estados que o layout decide.

Se o componente só existe para uma página, ele **não** pertence a
`src/components`: fica na pasta da página (ver [PAGES.md](./PAGES.md)).

## Componentes reutilizáveis

### `MoneyInput` — `money-input.tsx`

Campo de dinheiro com “R$” fixo à esquerda.

| Prop | Tipo | Obrigatória | Descrição |
| --- | --- | --- | --- |
| `value` | `string` | sim | Valor como texto (o estado guarda string). |
| `onValueChange` | `(value: string) => void` | sim | Recebe o texto digitado, sem conversão. |
| `className` | `string` | não | Aplicado ao container. |
| demais props | `ComponentProps<Input>` | não | Repassadas ao `Input` (exceto `onChange`). |

- `inputMode="decimal"`, altura `h-10` e `pl-9` para o prefixo.
- **Não** formata o número enquanto digita; a conversão é feita depois por
  `parseMoney`.

### `AutoGrowTextarea` — `auto-grow-textarea.tsx`

`Textarea` que cresce com o conteúdo.

| Prop | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `value` | `string` | — | Conteúdo controlado. |
| `maxHeight` | `number` | `160` | Altura máxima em px antes de rolar. |
| `className` | `string` | — | Somado às classes base. |

- Recalcula a altura em um efeito a cada `value`/`maxHeight`.
- `rows={1}`, `resize-none` e `overflow-hidden`.
- Usado nas descrições dos itens, observações e assinatura.

### `ProductThumb` — `product-thumb.tsx`

Miniatura quadrada da foto do produto da Digital Sat.

| Prop | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `slug` | `string \| undefined` | — | Slug do produto; o id numérico vem do fim dele. |
| `size` | `number` | `120` | Tamanho solicitado à loja via `productImageUrl`. |
| `className` | `string` | — | Somado às classes base (`size-12`). |

- Sem id no slug → retorna `null`.
- `loading="lazy"`, `decoding="async"`, `referrerPolicy="no-referrer"`.
- Em erro, troca `src` por `NO_IMAGE` (SVG cinza) uma única vez.
- A imagem da **prévia/PDF** não usa este componente: o motor baixa via `/foto/:id`
  e desenha no canvas (ver [DOCUMENT-ENGINE.md](./DOCUMENT-ENGINE.md)).

### `DateField` — `date-field.tsx`

Campo de data com o calendário da marca: o botão mostra a data escolhida e a
lista flutuante abre no mês dela. É o mesmo controle na agenda e nos documentos.

| Prop | Tipo | Obrigatória | Descrição |
| --- | --- | --- | --- |
| `id` | `string` | sim | Id do botão (o `<label htmlFor>` aponta para ele). |
| `value` | `string` | sim | Data escolhida em `yyyy-mm-dd`; vazio mostra “Escolher data”. |
| `label` | `string` | sim | Nome do campo (“Início”, “Data”), usado no `aria-label`. |
| `onSelect` | `(date: string) => void` | sim | Recebe a data clicada, ainda em `yyyy-mm-dd`. |
| `describedBy` / `invalid` | `string` / `boolean` | não | Ligação com a mensagem de erro do formulário. |
| `disabled` | `boolean` | não | Trava o campo (usado pelas origens do agendamento). |
| `className` | `string` | não | Somado ao botão (ex.: `h-11` no diálogo da agenda). |

- É um `Popover` do Base UI (`components/ui/popover.tsx`): a lista abre em portal,
  `rounded-xl`, com `sideOffset={6}` e `align="start"`, então não é recortada pelo
  card (`overflow-hidden`) nem pela rolagem do diálogo.
- Mostra `sex., 11 de dez.` e só inclui o ano quando não é o ano corrente.
- Células de 40 px com `data-picker-date="yyyy-mm-dd"`, `aria-pressed` no dia
  escolhido e `aria-current="date"` no dia de hoje; setas “Mês anterior” /
  “Próximo mês” no topo.
- Escolher um dia fecha a lista e grava; `Escape` e o clique fora fecham sem
  gravar, devolvendo o foco ao botão.
- A grade vem de `src/lib/calendar.ts` (`monthGrid`, `WEEKDAY_LABELS`,
  `formatMonthTitle`, `formatDayLabel`) — as mesmas peças da agenda.

### `BrandLogo` — `brand-logo.tsx`

Marca da empresa para fundo escuro (cabeçalho e login).

| Prop | Tipo | Padrão | Descrição |
| --- | --- | --- | --- |
| `company` | `CompanyId` | `"jm"` | Empresa a mostrar. |
| `color` | `string` | `"#fff"` | Cor do traço/ícone do escudo (só J&M). |

- **J&M**: SVG do escudo + texto “J&M SYSTEM / SEGURANÇA E TECNOLOGIA”.
- **Vision Tech**: imagem `public/logo-vision-tech.png` (escudo + “VISION TECH /
  Instalações & Segurança”, fundo preto), 40 px de altura.
- Usado no cabeçalho do app (dentro do seletor de empresa) e na tela de login.

### `AppHeader` — `app-header.tsx`

Cabeçalho das rotas protegidas, usado por `(home)/layout.tsx`,
`historico/layout.tsx` e `agenda/layout.tsx`.

- À esquerda, o seletor de empresa (`CompanySwitcher`, declarado no topo do
  arquivo): o `BrandLogo` da empresa escolhida é o gatilho de um `DropdownMenu`
  com uma opção por empresa (`DropdownMenuRadioItem` com `closeOnClick`). Trocar
  grava a escolha com `useCompany` e o menu fecha.
- A borda inferior usa a cor `accent` da empresa (vermelho na J&M, prata na
  Vision Tech).
- À direita, os atalhos entre as telas e “Sair”.
- Não recebe props: lê a rota com `usePathname` e a empresa com `useCompany`.
  - `History` → `/historico` (rótulo “Histórico”), oculto em `/historico`.
  - `CalendarDays` → `/agenda` (rótulo “Agenda”), oculto em `/agenda`.
  - `FileText` → `/` (rótulo “Voltar para o orçamento”), só em `/historico` e
    `/agenda`.
- “Sair” chama `clearAuth()` e usa `window.location.replace(AUTH_ROUTE)` para
  descartar o cache do cliente.

### `ShareFilesDialog` — `share-files-dialog.tsx`

Janela “Arquivo pronto” com o botão **Enviar arquivo**. Aparece quando o celular
recusou abrir o compartilhamento sozinho (o arquivo demorou a ficar pronto e o
navegador exige um toque recente). Usada pela tela principal e pelo histórico.

| Prop | Tipo | Descrição |
| --- | --- | --- |
| `files` | `File[] \| null` | Arquivos esperando o toque; `null` fecha a janela. |
| `onDone` | `(result: "shared" \| "cancelled") => void` | Chamado ao enviar ou fechar. |

- O botão chama `shareFiles(files)` (ver [DOCUMENT-ENGINE.md](./DOCUMENT-ENGINE.md#entrega-baixar-ou-compartilhar)).

## Componentes de layout (`src/components/layout`)

Componentes que pegam uma primitiva e a especializam para o app. Nunca recebem
`value`/`onChange`: leem e gravam no contexto do formulário.

### `Form` + `useFormContext` — `layout/Form/form.layout.tsx`

Contexto de formulário tipado por um schema zod. `values` continua sendo do
chamador; o contexto calcula `dirty` e `errors`.

| Prop | Tipo | Obrigatória | Descrição |
| --- | --- | --- | --- |
| `schema` | `z.ZodType<T>` | sim | Tipa `values` e define o erro de cada campo. |
| `values` | `T` | sim | Valores atuais, sem cópia interna. |
| `onValuesChange` | `(patch: Partial<T>) => void` | sim | Recebe só o campo alterado. |
| `idPrefix` | `string` | não | Prefixo dos ids gerados (`<prefixo>-<campo>`). |
| `children` | `ReactNode` | sim | Campos do formulário. |

O que `useFormContext<T>()` expõe:

| Membro | Tipo | Descrição |
| --- | --- | --- |
| `values` | `T` | Valores atuais. |
| `dirty` | `Partial<Record<keyof T, boolean>>` | Campos já editados. |
| `errors` | `Partial<Record<keyof T, string>>` | Primeiro erro de cada campo. |
| `isValid` | `boolean` | `true` quando nenhum campo tem erro (independe de `dirty`). |
| `idPrefix` | `string \| undefined` | Prefixo dos ids gerados. |
| `setField` | `(name, value) => void` | Grava um campo e marca como editado. |
| `isInvalid` | `(name) => boolean` | Editado **e** com erro no schema. |

- `useFormValidity()` devolve só o `isValid`, para quem não precisa do resto
  (ex.: habilitar botões de exportação).
- A lógica pura (erros, `dirty`, campo inválido, formulário válido) está em
  `src/lib/form.ts` e é coberta por `src/lib/unit/form.test.ts`.
- O contexto não persiste nada: quem grava no `localStorage` continua sendo
  `AppShell` via `usePersistedState`.
- Cada seção cria o seu: `ClientFields` (`clientFieldsSchema`) e cada item de
  `BudgetItems` (`budgetItemSchema`). Contextos aninhados não se misturam — o
  input usa sempre o `Form` mais próximo.

### `useFieldBinding` + `FieldError` — `layout/Form/field.tsx`

Ligação de um campo ao contexto, compartilhada pelos layouts de input: devolve
`fieldId` (respeitando `idPrefix` ou um `id` explícito), `errorId`, `invalid`,
`error`, `value` e `setValue`. `FieldError` renderiza a mensagem em `role="alert"`
abaixo do input. `TextField<T>` (chaves com valor `string`) também mora aqui.

### `InputLayout` — `layout/Form/input/input.layout.tsx`

`Input` especializado para o formulário.

| Prop | Tipo | Obrigatória | Descrição |
| --- | --- | --- | --- |
| `name` | `keyof T` (valor `string`) | sim | Campo editado por este input. |
| `label` | `string` | sim | Rótulo do campo. |
| `size` | `"default" \| "sm"` | não | Altura do input (`h-10`/`h-9`) e tamanho do rótulo. |
| `id` | `string` | não | Sobrescreve o id gerado. |
| `format` | `(value: string) => string` | não | Transforma o texto antes de gravar (ex.: `maskCNPJ`). |
| `className` | `string` | não | Aplicado ao container. |
| demais props | `ComponentProps<"input">` | não | Repassadas ao `Input` (`type`, `inputMode`, `placeholder`, `autoComplete`). |

- Variantes: `default` e `invalid` (`data-variant` no container). A variante
  `invalid` aplica `aria-invalid`, `aria-describedby` e mostra a mensagem do schema
  em `role="alert"` — só depois que o campo foi editado.
- Perde o foco visual de erro ao corrigir: o erro vem do schema, não de estado
  local do input.

### `MoneyInputLayout` — `layout/Form/input/money-input.layout.tsx`

`MoneyInput` (primitiva com o `R$` fixo) especializado para o formulário. Mesmas
props de `InputLayout` (sem `format`/`type`), com o mesmo comportamento de erro:
`aria-invalid` chega ao `input` interno e a mensagem aparece embaixo. É o que os
itens do orçamento usam no valor unitário.

### `DateFieldLayout` — `layout/Form/input/date-field.layout.tsx`

`DateField` (reutilizável com o calendário) especializado para o formulário.

| Prop | Tipo | Obrigatória | Descrição |
| --- | --- | --- | --- |
| `name` | `keyof T` (valor `string`) | sim | Campo de data (`yyyy-mm-dd`) editado. |
| `label` | `string` | sim | Rótulo do campo. |
| `size` | `"default" \| "sm"` | não | Altura do botão (`h-10`/`h-9`) e tamanho do rótulo. |
| `id` | `string` | não | Sobrescreve o id gerado. |
| `className` | `string` | não | Aplicado ao container. |

- Mesmo comportamento de erro do `InputLayout`: `aria-invalid` e
  `aria-describedby` no botão, com a mensagem do schema em `role="alert"`
  embaixo — só depois que o campo foi editado.
- É o campo de data do `ClientFields` (orçamento e recibo), ao lado do
  `InputLayout` do nome do cliente.

## Primitivas de UI (`src/components/ui`)

Geradas pelo shadcn/ui no estilo **`base-nova`**, sobre **Base UI**
(`@base-ui/react`). Não têm regra de negócio; podem receber ajustes visuais pontuais.

Componentes instalados hoje:

| Arquivo | Exporta |
| --- | --- |
| `badge.tsx` | `Badge`, `badgeVariants` |
| `button.tsx` | `Button`, `buttonVariants` |
| `card.tsx` | `Card`, `CardHeader`, `CardTitle`, `CardContent`, `CardFooter`, `CardDescription`, `CardAction` |
| `checkbox.tsx` | `Checkbox` |
| `dialog.tsx` | `Dialog`, `DialogTrigger`, `DialogContent`, `DialogHeader`, `DialogFooter`, `DialogTitle`, `DialogDescription`, `DialogClose`, `DialogOverlay`, `DialogPortal` |
| `dropdown-menu.tsx` | `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`, `DropdownMenuGroup`, `DropdownMenuLabel`, `DropdownMenuSeparator`, `DropdownMenuCheckboxItem`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem`, `DropdownMenuShortcut`, `DropdownMenuSub`, `DropdownMenuSubTrigger`, `DropdownMenuSubContent` |
| `input.tsx` | `Input` |
| `label.tsx` | `Label` |
| `popover.tsx` | `Popover`, `PopoverTrigger`, `PopoverContent`, `PopoverHeader`, `PopoverTitle`, `PopoverDescription` |
| `select.tsx` | `Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem`, `SelectGroup`, `SelectLabel`, `SelectSeparator`, `SelectScrollUpButton`, `SelectScrollDownButton` |
| `separator.tsx` | `Separator` |
| `tabs.tsx` | `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent`, `tabsListVariants` |
| `textarea.tsx` | `Textarea` |

### Adicionar uma primitiva

```bash
bunx shadcn@latest add <nome>
```

- A configuração está em `components.json` (alias `@/components`, `@/lib/utils`).
- O arquivo entra em `src/components/ui/` e os estilos globais em
  `src/app/globals.css`.
- Depois de adicionar, **atualize a tabela acima** neste documento.
- Se a primitiva for especializada por um layout, cubra com um teste em `e2e/` os
  estados que o layout expõe (válido, inválido, mensagem de erro).

### Variantes do `Button`

- `variant`: `default`, `outline`, `secondary`, `ghost`, `destructive`, `link`.
- `size`: `default` (`h-8`), `xs` (`h-6`), `sm` (`h-7`), `lg` (`h-9`), `icon`
  (`size-8`), `icon-xs`, `icon-sm`, `icon-lg`.
- O código costuma ajustar altura com `className` (`h-9`, `h-10`, `h-12`) em
  botões de ação principais.
- Classes de cor da marca usam o token `brand` (`text-brand`, `bg-brand/10`).

## Convenções

- Todo componente interativo novo começa com `"use client"` (o app já é client-side).
- Props tipadas com `interface Props` logo acima do componente.
- Callbacks nomeados como `onAlgo`; handlers internos como `handleAlgo`.
- Combinar classes com `cn()`; não montar string de classe condicional manualmente
  (exceção histórica: `receipt-form.tsx` e `app-shell.tsx`).
- Ícones do `lucide-react` sem tamanho explícito herdam `size-4` do botão; fora de
  botões, use `className="size-4"` (ou similar).
- Textos visíveis, `aria-label` e mensagens em português.
- Não colocar `parseMoney`, totais, `localStorage` ou chamadas ao canvas dentro de
  componentes de UI.
- Componentes de layout não recebem `value`/`onChange`: leem e gravam pelo
  `useFormContext`.
- Toda primitiva especializada por um layout precisa de cobertura em `e2e/`
  (Playwright), com os estados que o layout decide.

## Promover um componente de seção para reutilizável

Só promova (`src/app/**` → `src/components`) quando:

1. Ele já é usado (ou será usado) em **mais de uma página**; e
2. Ele não depende de tipos/props específicos de um documento além do necessário; e
3. O nome e as props fizerem sentido fora do contexto original.

Ao mover, atualize os imports nos arquivos de página e registre o componente na
tabela de [COMPONENTS.md](./COMPONENTS.md) (este arquivo) e, se a estrutura de
pastas mudar, em [ARCHITECTURE.md](./ARCHITECTURE.md).
