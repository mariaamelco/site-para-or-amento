import { describe, expect, test } from "bun:test";

import {
  catalogCategories,
  highlightSegments,
  parseCatalog,
  searchProducts,
} from "@/lib/catalog";
import { COMPANY_IDS, getCompany } from "@/lib/companies";
import { documentName } from "@/lib/document/download";
import { companyIdSchema, parseCompanyId } from "@/lib/schemas/company";
import { documentPrefillSchema } from "@/lib/schemas/document-prefill";
import { queueDocumentPrefill, takeDocumentPrefill } from "@/lib/document-prefill";
import { signatureKeys, STORAGE_KEYS } from "@/lib/storage";
import { defaultBudget, defaultReceipt } from "@/lib/documents";
import { brDate, fmt, maskCNPJ, parseMoney, productId } from "@/lib/format";
import { historyEntryFrom, quoteText } from "@/lib/history";
import {
  HISTORY_TTL_DAYS,
  HISTORY_TTL_MS,
  historyEntryExpired,
  historyEntrySchema,
} from "@/lib/schemas/history";
import {
  addedProductSlugs,
  budgetFormSchema,
  canAddBudgetProduct,
  validateBudgetItems,
} from "@/lib/schemas/budget";
import { receiptFormSchema } from "@/lib/schemas/receipt";
import { formErrors, formIsValid } from "@/lib/form";
import { budgetTotal, receiptTotal } from "@/lib/totals";
import {
  addMonthsClamped,
  dateKey,
  parseDateTimeLocal,
  toDateTimeLocal,
} from "@/lib/dates";
import {
  HOUR_HEIGHT,
  eventCountLabel,
  eventsOnDay,
  formatShortDate,
  hourRange,
  layoutDay,
} from "@/lib/events";
import { formatMonthTitle, monthGrid } from "@/lib/calendar";
import {
  calendarEventSchema,
  EVENT_CLIENT_MAX,
  eventExpired,
  eventExpiresAt,
  eventFormSchema,
} from "@/lib/schemas/event";
import type { BudgetDoc, BudgetItem, CalendarEvent } from "@/lib/types";

describe("parseMoney", () => {
  test("aceita os formatos digitados pelo usuário", () => {
    expect(parseMoney("R$ 1.234,56")).toBeCloseTo(1234.56);
    expect(parseMoney("1234,56")).toBeCloseTo(1234.56);
    expect(parseMoney("1,5")).toBeCloseTo(1.5);
    expect(parseMoney("1.234")).toBe(1234);
    expect(parseMoney("89.90")).toBeCloseTo(89.9);
    expect(parseMoney(" 250 ")).toBe(250);
  });

  test("devolve NaN para entradas vazias ou inválidas", () => {
    expect(parseMoney("")).toBeNaN();
    expect(parseMoney("   ")).toBeNaN();
    expect(parseMoney(null)).toBeNaN();
    expect(parseMoney("abc")).toBeNaN();
  });
});

describe("formatadores", () => {
  test("fmt usa o padrão brasileiro", () => {
    expect(fmt(1234.5)).toBe("1.234,50");
    expect(fmt(0.1 + 0.2)).toBe("0,30");
  });

  test("brDate converte ISO em dd/mm/aaaa", () => {
    expect(brDate("2026-02-09")).toBe("09/02/2026");
    expect(brDate("")).toBe("");
  });

  test("maskCNPJ formata progressivamente", () => {
    expect(maskCNPJ("12345678000199")).toBe("12.345.678/0001-99");
    expect(maskCNPJ("123")).toBe("12.3");
    expect(maskCNPJ("12.345.678/0001-99")).toBe("12.345.678/0001-99");
    expect(maskCNPJ("123456789012345678")).toBe("12.345.678/9012-34");
  });

  test("productId extrai o id do fim do slug", () => {
    expect(productId("camera-vhd-1120-1234")).toBe("1234");
    expect(productId("sem-numero")).toBeNull();
    expect(productId(undefined)).toBeNull();
  });
});

const catalog = parseCatalog([
  ["Câmera VHD 1120", "camera-vhd-1120-1234", "Câmeras"],
  ["Câmera Intelbras VIP", "camera-intelbras-vip-5678", "Câmeras"],
  ["Cabo HDMI 2m", "cabo-hdmi-2m-9012", "Cabos"],
  ["Fonte 12V", "fonte-12v-3456", "Fontes"],
]);

describe("searchProducts", () => {
  test("sem termo e sem categoria não retorna nada", () => {
    expect(searchProducts(catalog, "", "")).toEqual({ results: [], total: 0 });
  });

  test("todas as palavras precisam aparecer", () => {
    const { results } = searchProducts(catalog, "camera vhd", "");
    expect(results.map((p) => p.slug)).toEqual(["camera-vhd-1120-1234"]);
  });

  test("ignora acentos e maiúsculas", () => {
    const { results } = searchProducts(catalog, "CÂMERA", "");
    expect(results).toHaveLength(2);
  });

  test("filtra por categoria", () => {
    const { results } = searchProducts(catalog, "camera", "Câmeras");
    expect(results).toHaveLength(2);
    expect(searchProducts(catalog, "camera", "Cabos").total).toBe(0);
  });

  test("o limite corta a lista mas não a contagem", () => {
    const { results, total } = searchProducts(catalog, "camera", "", 1);
    expect(results).toHaveLength(1);
    expect(total).toBe(2);
  });

  test("catalogCategories vem ordenado e sem repetição", () => {
    expect(catalogCategories(catalog)).toEqual(["Cabos", "Câmeras", "Fontes"]);
  });
});

describe("highlightSegments", () => {
  test("marca os trechos encontrados mantendo o texto original", () => {
    const segments = highlightSegments("Câmera VHD", ["camera"]);
    expect(segments.map((s) => s.text).join("")).toBe("Câmera VHD");
    expect(segments[0]).toEqual({ text: "Câmera", hit: true });
    expect(segments[1]).toEqual({ text: " VHD", hit: false });
  });

  test("acentos não deslocam as posições", () => {
    const segments = highlightSegments("Câmera", ["mera"]);
    expect(segments).toEqual([
      { text: "Câ", hit: false },
      { text: "mera", hit: true },
    ]);
  });

  test("termos curtos são ignorados", () => {
    expect(highlightSegments("Cabo", ["a"])).toEqual([
      { text: "Cabo", hit: false },
    ]);
  });
});

describe("totais", () => {
  const base = (patch: Partial<BudgetDoc>): BudgetDoc => ({
    ...defaultBudget(),
    ...patch,
  });

  test("orçamento soma quantidade x unitário", () => {
    const doc = base({
      items: [
        { id: "1", desc: "Cabo", qty: "2", unit: "10,50" },
        { id: "2", desc: "Fonte", qty: "", unit: "R$ 89,90" },
      ],
    });
    expect(budgetTotal(doc)).toBeCloseTo(110.9);
  });

  test("quantidade inválida conta como 1", () => {
    const doc = base({
      items: [{ id: "1", desc: "X", qty: "abc", unit: "50" }],
    });
    expect(budgetTotal(doc)).toBe(50);
  });

  test("modo manual ignora os itens", () => {
    const doc = base({
      totMode: "man",
      totManual: "1.500,00",
      items: [{ id: "1", desc: "X", qty: "2", unit: "10" }],
    });
    expect(budgetTotal(doc)).toBe(1500);
    expect(budgetTotal(base({ totMode: "man", totManual: "" }))).toBe(0);
  });

  test("recibo soma os valores lançados", () => {
    const doc = defaultReceipt();
    doc.items = [
      { id: "1", desc: "Instalação", valor: "300,00" },
      { id: "2", desc: "Material", valor: "150,50" },
      { id: "3", desc: "", valor: "" },
    ];
    expect(receiptTotal(doc)).toBeCloseTo(450.5);
  });
});

describe("documentName", () => {
  test("monta o nome com cliente e data", () => {
    const doc = {
      ...defaultBudget(),
      cliente: "João da Silva",
      data: "2026-02-09",
    };
    expect(documentName("orc", doc, "pdf", 1, 1)).toBe(
      "Orçamento - João da Silva - 09-02-2026.pdf",
    );
  });

  test("remove caracteres inválidos e adiciona a página", () => {
    const doc = {
      ...defaultBudget(),
      cliente: 'Loja A/B: "Centro"',
      data: "2026-02-09",
    };
    expect(documentName("rec", doc, "png", 2, 3)).toBe(
      "Recibo - Loja A B Centro - 09-02-2026 (página 2).png",
    );
  });

  test("sem cliente o nome continua válido", () => {
    const doc = { ...defaultBudget(), cliente: "  ", data: "2026-02-09" };
    expect(documentName("rec", doc, "pdf", 1, 1)).toBe("Recibo - 09-02-2026.pdf");
  });
});

const budgetItem = (patch: Partial<BudgetItem> = {}): BudgetItem => ({
  id: "i1",
  desc: "Cabo",
  qty: "1",
  unit: "10",
  ...patch,
});

describe("validação do orçamento (zod)", () => {
  test("exige pelo menos um item", () => {
    const result = validateBudgetItems([]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toBe("Adicione pelo menos um item ao orçamento.");
  });

  test("quantidade precisa ser maior que zero", () => {
    const result = validateBudgetItems([budgetItem({ qty: "0" })]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toBe("Item 1: Quantidade deve ser maior que zero.");
    expect(result.fieldId).toBe("qty-i1");
  });

  test("valor unitário precisa ser maior que zero", () => {
    const result = validateBudgetItems([
      budgetItem({ id: "i1", unit: "10" }),
      budgetItem({ id: "i2", unit: "0" }),
    ]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toBe(
      "Item 2: Valor unitário deve ser maior que zero.",
    );
    expect(result.fieldId).toBe("unit-i2");
  });

  test("aceita valores positivos no formato brasileiro", () => {
    expect(
      validateBudgetItems([budgetItem({ qty: "1,5", unit: "R$ 89,90" })]),
    ).toEqual({ ok: true });
  });
});

describe("validade do documento", () => {
  test("orçamento com cliente e item válido", () => {
    const doc: BudgetDoc = {
      ...defaultBudget(),
      cliente: "Padaria Aurora",
      items: [budgetItem({ qty: "2", unit: "R$ 89,90" })],
    };

    expect(formErrors(budgetFormSchema, doc)).toEqual({});
    expect(formIsValid(formErrors(budgetFormSchema, doc))).toBe(true);
  });

  test("orçamento vazio fica inválido", () => {
    const errors = formErrors(budgetFormSchema, defaultBudget());

    expect(errors.cliente).toBe("Informe o nome do cliente.");
    expect(errors.items).toBe("Adicione pelo menos um item ao orçamento.");
    expect(formIsValid(errors)).toBe(false);
  });

  test("quantidade zerada invalida o documento", () => {
    const doc: BudgetDoc = {
      ...defaultBudget(),
      cliente: "Padaria Aurora",
      items: [budgetItem({ qty: "0" })],
    };
    const errors = formErrors(budgetFormSchema, doc);

    expect(errors.items).toBe("Quantidade deve ser maior que zero.");
    expect(formIsValid(errors)).toBe(false);
  });

  test("recibo sem itens fica inválido", () => {
    const doc = { ...defaultReceipt(), cliente: "Padaria Aurora", items: [] };

    expect(formErrors(receiptFormSchema, doc).items).toBe(
      "Adicione pelo menos um item ao recibo.",
    );
  });

  test("recibo com cliente e item fica válido", () => {
    const doc = { ...defaultReceipt(), cliente: "Padaria Aurora" };

    expect(formIsValid(formErrors(receiptFormSchema, doc))).toBe(true);
  });
});

describe("regra de produto já adicionado", () => {
  test("o mesmo slug não pode entrar duas vezes", () => {
    const items = [budgetItem({ slug: "camera-1" })];
    expect(canAddBudgetProduct("camera-1", items)).toBe(false);
    expect(canAddBudgetProduct("camera-2", items)).toBe(true);
    expect(canAddBudgetProduct("camera-1", [])).toBe(true);
  });

  test("itens personalizados não bloqueiam produtos do catálogo", () => {
    expect(canAddBudgetProduct("camera-1", [budgetItem()])).toBe(true);
  });

  test("addedProductSlugs lista só os itens vindos do catálogo", () => {
    const slugs = addedProductSlugs([
      budgetItem({ slug: "camera-1" }),
      budgetItem(),
      budgetItem({ slug: "cabo-2" }),
    ]);
    expect([...slugs]).toEqual(["camera-1", "cabo-2"]);
  });
});

describe("histórico: entrada salva", () => {
  const signature = { raw: null, clean: true, name: "Maria" };

  test("orçamento guarda o total calculado", () => {
    const doc = {
      ...defaultBudget(),
      cliente: "Padaria Aurora",
      items: [
        { id: "1", desc: "Cabo", qty: "2", unit: "10,50" },
        { id: "2", desc: "Fonte", qty: "1", unit: "89,90" },
      ],
    };
    const entry = historyEntryFrom({
      id: "doc-1",
      mode: "orc",
      doc,
      signature,
      company: "jm",
    });

    expect(entry.mode).toBe("orc");
    expect(entry.cliente).toBe("Padaria Aurora");
    expect(entry.total).toBeCloseTo(110.9);
    expect(entry.signature).toEqual(signature);
  });

  test("recibo guarda o total dos valores lançados", () => {
    const doc = defaultReceipt();
    doc.cliente = "Mercado Bom Preço";
    doc.items = [{ id: "1", desc: "Instalação", valor: "300,00" }];
    const entry = historyEntryFrom({
      id: "doc-2",
      mode: "rec",
      doc,
      signature,
      company: "vision",
    });

    expect(entry.mode).toBe("rec");
    expect(entry.company).toBe("vision");
    expect(entry.total).toBe(300);
  });

  test("a data de gravação pode ser injetada", () => {
    const entry = historyEntryFrom(
      { id: "doc-3", mode: "orc", doc: defaultBudget(), signature, company: "jm" },
      "2026-01-01T00:00:00.000Z",
    );
    expect(entry.savedAt).toBe("2026-01-01T00:00:00.000Z");
    expect(historyEntrySchema.safeParse(entry).success).toBe(true);
  });
});

describe("empresa emissora", () => {
  test("aceita só as empresas cadastradas", () => {
    expect(companyIdSchema.safeParse("jm").success).toBe(true);
    expect(companyIdSchema.safeParse("vision").success).toBe(true);
    expect(companyIdSchema.safeParse("outra").success).toBe(false);
  });

  test("valor salvo ausente ou desconhecido volta para a J&M", () => {
    expect(parseCompanyId("vision")).toBe("vision");
    expect(parseCompanyId(null)).toBe("jm");
    expect(parseCompanyId(undefined)).toBe("jm");
    expect(parseCompanyId("xyz")).toBe("jm");
  });

  test("cada empresa tem cabeçalho e dados de rodapé próprios", () => {
    for (const id of COMPANY_IDS) {
      const company = getCompany(id);
      expect(company.id).toBe(id);
      expect(company.headerSrc).toMatch(/^\/.+\.png$/);
      expect(company.phone && company.cnpj && company.signer).toBeTruthy();
    }
    expect(getCompany("jm").headerSrc).not.toBe(getCompany("vision").headerSrc);
    // A Vision Tech não imprime e-mail no rodapé.
    expect(getCompany("vision").email).toBe("");
  });

  test("J&M mantém as chaves antigas da assinatura; Vision Tech tem as suas", () => {
    expect(signatureKeys("jm")).toEqual({
      raw: "jm_sig_raw",
      clean: "jm_sig_clean",
      name: "jm_sig_name",
    });
    expect(signatureKeys("vision")).toEqual({
      raw: "jm_sig_raw_vision",
      clean: "jm_sig_clean_vision",
      name: "jm_sig_name_vision",
    });
  });

  test("entrada antiga do histórico, sem empresa, continua válida", () => {
    const entry = historyEntryFrom(
      {
        id: "doc-4",
        mode: "orc",
        doc: defaultBudget(),
        signature: { raw: null, clean: true, name: "" },
        company: "jm",
      },
      "2026-01-01T00:00:00.000Z",
    );
    const legacy: Record<string, unknown> = { ...entry };
    delete legacy.company;
    expect(historyEntrySchema.safeParse(legacy).success).toBe(true);
    expect(historyEntrySchema.safeParse({ ...entry, company: "outra" }).success).toBe(false);
  });
});

describe("histórico: texto do pedido de orçamento", () => {
  test("alinha a quantidade à direita de cada item", () => {
    const doc = {
      ...defaultBudget(),
      items: [
        { id: "1", desc: "Acionador manual", qty: "2", unit: "" },
        { id: "2", desc: "Amplificador SLIM 2500", qty: "1", unit: "" },
      ],
    };
    const lines = quoteText(doc).split("\n");

    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe("Acionador manual         2x");
    expect(lines[1]).toBe("Amplificador SLIM 2500   1x");
  });

  test("quantidade vazia conta como 1 e aceita decimais", () => {
    const doc = {
      ...defaultBudget(),
      items: [
        { id: "1", desc: "Cabo", qty: "", unit: "" },
        { id: "2", desc: "Fonte", qty: "2,5", unit: "" },
      ],
    };
    const lines = quoteText(doc).split("\n");

    expect(lines[0]).toBe("Cabo    1x");
    expect(lines[1]).toBe("Fonte   2,5x");
  });

  test("ignora itens sem descrição e devolve vazio sem itens", () => {
    expect(quoteText({ ...defaultBudget(), items: [] })).toBe("");
    expect(
      quoteText({
        ...defaultBudget(),
        items: [{ id: "1", desc: "   ", qty: "1", unit: "" }],
      }),
    ).toBe("");
  });
});

describe("histórico: prazo de 30 dias", () => {
  test("a constante representa 30 dias", () => {
    expect(HISTORY_TTL_DAYS).toBe(30);
    expect(HISTORY_TTL_MS).toBe(30 * 24 * 60 * 60 * 1000);
  });

  test("vence só depois de 30 dias", () => {
    const savedAt = "2026-01-01T00:00:00.000Z";
    const saved = Date.parse(savedAt);

    expect(historyEntryExpired({ savedAt }, saved + HISTORY_TTL_MS)).toBe(false);
    expect(historyEntryExpired({ savedAt }, saved + HISTORY_TTL_MS + 1)).toBe(
      true,
    );
  });

  test("data inválida conta como vencida", () => {
    expect(historyEntryExpired({ savedAt: "ontem" })).toBe(true);
  });
});

describe("agenda: datas", () => {
  test("soma meses sem estourar o fim do mês", () => {
    expect(dateKey(addMonthsClamped(new Date(2026, 0, 31).getTime(), 1))).toBe(
      "2026-02-28",
    );
    expect(dateKey(addMonthsClamped(new Date(2026, 11, 15).getTime(), 1))).toBe(
      "2027-01-15",
    );
  });

  test("datetime-local vai e volta sem perder o horário", () => {
    const time = new Date(2026, 11, 10, 9, 30).getTime();
    expect(toDateTimeLocal(time)).toBe("2026-12-10T09:30");
    expect(parseDateTimeLocal("2026-12-10T09:30")).toBe(time);
    expect(parseDateTimeLocal("")).toBeNaN();
    expect(parseDateTimeLocal("10/12/2026 09:30")).toBeNaN();
  });
});

describe("agenda: prazo de 1 mês", () => {
  test("expira 1 mês depois da criação", () => {
    const createdAt = new Date(2026, 0, 31, 12, 0).getTime();
    expect(dateKey(eventExpiresAt(createdAt))).toBe("2026-02-28");
  });

  test("vence a partir do instante de expiração", () => {
    const expiresAt = new Date(2026, 1, 28, 12, 0).getTime();
    expect(eventExpired({ expiresAt }, expiresAt - 1)).toBe(false);
    expect(eventExpired({ expiresAt }, expiresAt)).toBe(true);
    expect(eventExpired({ expiresAt }, expiresAt + 1)).toBe(true);
  });
});

describe("agenda: validação do formulário (zod)", () => {
  const valid = {
    title: "Reunião com o cliente",
    client: "",
    start: "2026-12-10T09:00",
    end: "2026-12-10T10:00",
    color: "blue",
  };

  test("aceita um agendamento completo", () => {
    expect(eventFormSchema.safeParse(valid).success).toBe(true);
    expect(formIsValid(formErrors(eventFormSchema, valid))).toBe(true);
  });

  test("aceita sem cliente e limpa os espaços do nome", () => {
    const withoutClient = eventFormSchema.safeParse({
      title: "Dentista",
      start: "2026-12-10T09:00",
      end: "2026-12-10T10:00",
      color: "green",
    });
    expect(withoutClient.success).toBe(true);
    expect(withoutClient.data?.client).toBe("");

    const trimmed = eventFormSchema.safeParse({ ...valid, client: "  Ana  " });
    expect(trimmed.data?.client).toBe("Ana");
  });

  test("recusa nome de cliente longo demais", () => {
    const errors = formErrors(eventFormSchema, {
      ...valid,
      client: "a".repeat(EVENT_CLIENT_MAX + 1),
    });
    expect(errors.client).toBe("O nome do cliente é muito longo.");
  });

  test("exige título", () => {
    const errors = formErrors(eventFormSchema, { ...valid, title: "   " });
    expect(errors.title).toBe("Informe o título do agendamento.");
  });

  test("exige início e fim", () => {
    const errors = formErrors(eventFormSchema, {
      ...valid,
      start: "",
      end: "",
    });
    expect(errors.start).toBe("Informe o início do agendamento.");
    expect(errors.end).toBe("Informe o fim do agendamento.");
  });

  test("recusa fim anterior ou igual ao início", () => {
    expect(
      formErrors(eventFormSchema, {
        ...valid,
        start: "2026-12-10T10:00",
        end: "2026-12-10T09:00",
      }).end,
    ).toBe("O fim deve ser depois do início.");
    expect(
      formErrors(eventFormSchema, {
        ...valid,
        start: "2026-12-10T10:00",
        end: "2026-12-10T10:00",
      }).end,
    ).toBe("O fim deve ser depois do início.");
  });
});

describe("agenda: leitura tolerante do IndexedDB", () => {
  const row = {
    id: "e1",
    title: "Dentista",
    start: new Date(2026, 11, 10, 9, 0).getTime(),
    end: new Date(2026, 11, 10, 10, 0).getTime(),
    color: "green",
    createdAt: new Date(2026, 11, 1, 8, 0).getTime(),
    expiresAt: new Date(2027, 0, 1, 8, 0).getTime(),
  };

  test("aceita um registro completo", () => {
    const parsed = calendarEventSchema.safeParse(row);
    expect(parsed.success).toBe(true);
  });

  test("ignora registros incompletos ou inválidos", () => {
    expect(calendarEventSchema.safeParse({ ...row, id: "" }).success).toBe(
      false,
    );
    expect(calendarEventSchema.safeParse({ ...row, title: "" }).success).toBe(
      false,
    );
    expect(
      calendarEventSchema.safeParse({ ...row, start: undefined }).success,
    ).toBe(false);
    expect(
      calendarEventSchema.safeParse({ ...row, end: row.start }).success,
    ).toBe(false);
    expect(
      calendarEventSchema.safeParse({ ...row, color: "rosa" }).success,
    ).toBe(false);
  });
});

describe("agenda: grade do mês", () => {
  test("começa no domingo e completa as semanas", () => {
    const cells = monthGrid(2026, 11);
    expect(cells).toHaveLength(35);
    expect(cells[0].key).toBe("2026-11-29");
    expect(cells[0].inMonth).toBe(false);
    expect(cells[2].key).toBe("2026-12-01");
    expect(cells[2].inMonth).toBe(true);
    expect(cells[cells.length - 1].key).toBe("2027-01-02");
    expect(cells[cells.length - 1].inMonth).toBe(false);
    expect(formatMonthTitle(2026, 11)).toBe("Dezembro 2026");
  });

  test("data curta do dia usa dd/mm/aa", () => {
    expect(formatShortDate(new Date(2026, 11, 1).getTime())).toBe("01/12/26");
    expect(formatShortDate(new Date(2027, 0, 25).getTime())).toBe("25/01/27");
  });
});

describe("agenda: eventos por dia", () => {
  const event: CalendarEvent = {
    id: "e1",
    title: "Viagem",
    start: new Date(2026, 11, 30, 22, 0).getTime(),
    end: new Date(2027, 0, 2, 2, 0).getTime(),
    color: "orange",
    createdAt: new Date(2026, 11, 1, 8, 0).getTime(),
    expiresAt: new Date(2027, 0, 1, 8, 0).getTime(),
  };

  test("um evento de vários dias aparece em todos os dias que ocupa", () => {
    const days = [30, 31].map((day) =>
      eventsOnDay([event], new Date(2026, 11, day).getTime()),
    );
    expect(days[0]).toHaveLength(1);
    expect(days[1]).toHaveLength(1);
    expect(
      eventsOnDay([event], new Date(2027, 0, 1).getTime()),
    ).toHaveLength(1);
    expect(eventsOnDay([event], new Date(2027, 0, 2).getTime())).toHaveLength(
      1,
    );
    expect(eventsOnDay([event], new Date(2027, 0, 3).getTime())).toHaveLength(
      0,
    );
  });

  test("eventos sobrepostos ficam lado a lado", () => {
    const day = new Date(2026, 11, 10).getTime();
    const early: CalendarEvent = {
      ...event,
      id: "a",
      title: "A",
      start: new Date(2026, 11, 10, 9, 0).getTime(),
      end: new Date(2026, 11, 10, 10, 0).getTime(),
    };
    const middle: CalendarEvent = {
      ...event,
      id: "b",
      title: "B",
      start: new Date(2026, 11, 10, 9, 30).getTime(),
      end: new Date(2026, 11, 10, 10, 30).getTime(),
    };
    const later: CalendarEvent = {
      ...event,
      id: "c",
      title: "C",
      start: new Date(2026, 11, 10, 10, 30).getTime(),
      end: new Date(2026, 11, 10, 11, 0).getTime(),
    };

    const layout = layoutDay([early, middle, later], day);
    expect(layout).toHaveLength(3);
    expect(layout[0].lane).toBe(0);
    expect(layout[0].lanes).toBe(2);
    expect(layout[1].lane).toBe(1);
    expect(layout[1].lanes).toBe(2);
    expect(layout[2].lane).toBe(0);
    expect(layout[2].lanes).toBe(1);
  });

  test("a altura é proporcional à duração", () => {
    const day = new Date(2026, 11, 10).getTime();
    const [segment] = layoutDay(
      [
        {
          id: "e1",
          title: "Curto",
          start: new Date(2026, 11, 10, 9, 0).getTime(),
          end: new Date(2026, 11, 10, 9, 30).getTime(),
          color: "blue",
          createdAt: day,
          expiresAt: day + 1000,
        },
      ],
      day,
    );
    expect(segment.top).toBe(9 * HOUR_HEIGHT);
    expect(segment.height).toBe(HOUR_HEIGHT / 2);
  });

  test("o intervalo de uma hora cheia do dia é o esperado", () => {
    const day = new Date(2026, 11, 10).getTime();
    expect(hourRange(day, 0).start).toBe(day);
    expect(hourRange(day, 9).start).toBe(
      new Date(2026, 11, 10, 9, 0).getTime(),
    );
    expect(hourRange(day, 23).end).toBe(
      new Date(2026, 11, 11, 0, 0).getTime(),
    );
  });

  test("rótulo de quantidade de agendamentos", () => {
    expect(eventCountLabel(0)).toBe("sem agendamentos");
    expect(eventCountLabel(1)).toBe("1 agendamento");
    expect(eventCountLabel(2)).toBe("2 agendamentos");
  });
});

describe("agenda: cliente e geração de documento", () => {
  test("o registro guarda o cliente quando existe", () => {
    const parsed = calendarEventSchema.safeParse({
      id: "e1",
      title: "Corte de cabelo",
      client: "Ana",
      start: new Date(2026, 11, 10, 9, 0).getTime(),
      end: new Date(2026, 11, 10, 10, 0).getTime(),
      color: "blue",
      createdAt: new Date(2026, 11, 1, 8, 0).getTime(),
      expiresAt: new Date(2027, 0, 1, 8, 0).getTime(),
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.client).toBe("Ana");
  });

  test("registro antigo sem cliente continua válido", () => {
    const parsed = calendarEventSchema.safeParse({
      id: "e2",
      title: "Corte de cabelo",
      start: new Date(2026, 11, 10, 9, 0).getTime(),
      end: new Date(2026, 11, 10, 10, 0).getTime(),
      color: "blue",
      createdAt: new Date(2026, 11, 1, 8, 0).getTime(),
      expiresAt: new Date(2027, 0, 1, 8, 0).getTime(),
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.client).toBeUndefined();
  });

  test("cliente estragado não derruba o agendamento", () => {
    const parsed = calendarEventSchema.safeParse({
      id: "e3",
      title: "Corte de cabelo",
      client: 42,
      start: new Date(2026, 11, 10, 9, 0).getTime(),
      end: new Date(2026, 11, 10, 10, 0).getTime(),
      color: "blue",
      createdAt: new Date(2026, 11, 1, 8, 0).getTime(),
      expiresAt: new Date(2027, 0, 1, 8, 0).getTime(),
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.client).toBeUndefined();
  });

  test("o pedido de documento aceita orçamento e recibo", () => {
    expect(documentPrefillSchema.safeParse({ mode: "budget" }).success).toBe(
      true,
    );
    expect(
      documentPrefillSchema.safeParse({ mode: "receipt", client: " Ana " })
        .data?.client,
    ).toBe("Ana");
    expect(documentPrefillSchema.safeParse({ mode: "outro" }).success).toBe(
      false,
    );
  });

  test("a fila do pedido é de uma posição e some ao ser lida", () => {
    const store = new Map<string, string>();
    const previous = globalThis.localStorage;
    globalThis.localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    } as Storage;

    try {
      queueDocumentPrefill({ mode: "budget", client: "Ana" });
      queueDocumentPrefill({ mode: "receipt", client: "Bia" });
      const taken = takeDocumentPrefill();
      expect(taken).toEqual({ mode: "receipt", client: "Bia" });
      expect(takeDocumentPrefill()).toBeNull();
      expect(store.has(STORAGE_KEYS.prefill)).toBe(false);
    } finally {
      globalThis.localStorage = previous;
    }
  });
});
