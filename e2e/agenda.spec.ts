import type { Page } from "@playwright/test";

import { expect, test } from "./support/app";

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

/** Mesmo formato do título da visão do mês: "Dezembro 2026". */
function monthTitle(year: number, month: number): string {
  return `${MONTH_NAMES[month]} ${year}`;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** Chave local `yyyy-mm-dd`, usada no `data-date` de cada dia. */
function dateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "15 de dezembro de 2026" — rótulo acessível dos dias. */
function dayLabel(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/** "Quinta-feira, 15 de dezembro" — título da visão do dia. */
function fullDateLabel(date: Date): string {
  const text = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "15/12/26" — título compacto da visão do dia no celular. */
function shortDateLabel(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  }).format(date);
}

interface SeedEvent {
  id: string;
  title: string;
  client?: string;
  start: number;
  end: number;
  color: string;
  createdAt: number;
  expiresAt: number;
}

/** Botão flutuante de criar, presente nas duas visões. */
function createButton(page: Page) {
  return page.getByRole("button", { name: "Criar agendamento", exact: true });
}

/** Escolhe hora ou minuto de um dos lados do formulário, na lista flutuante. */
async function pickTime(
  page: Page,
  field: "start" | "end",
  part: "hour" | "minute",
  value: string,
) {
  await page.locator(`#event-${field}-${part}`).click();
  await page.getByRole("option", { name: value, exact: true }).click();
}

/** Abre a agenda e espera o primeiro carregamento terminar. */
async function openAgenda(page: Page) {
  await page.goto("/agenda");
  await expect(createButton(page)).toBeVisible();
}

/** Grava eventos direto no IndexedDB da agenda, como se fossem antigos. */
async function seedEvents(page: Page, rows: SeedEvent[]) {
  await page.evaluate(async (events: SeedEvent[]) => {
    const request = indexedDB.open("jm_agenda");
    const database: IDBDatabase = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("events", "readwrite");
      for (const event of events) transaction.objectStore("events").put(event);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    database.close();
  }, rows);
}

/** Lê os registros que sobraram no IndexedDB da agenda. */
async function storedEvents(page: Page): Promise<SeedEvent[]> {
  return page.evaluate(async () => {
    const request = indexedDB.open("jm_agenda");
    const database: IDBDatabase = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    const rows: SeedEvent[] = await new Promise((resolve, reject) => {
      const transaction = database.transaction("events", "readonly");
      const all = transaction.objectStore("events").getAll();
      all.onsuccess = () => resolve(all.result as SeedEvent[]);
      all.onerror = () => reject(all.error);
    });
    database.close();
    return rows;
  });
}

test.describe("agenda: visão do mês", () => {
  test("abre no mês atual com o dia de hoje destacado", async ({ page }) => {
    await openAgenda(page);

    const now = new Date();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      monthTitle(now.getFullYear(), now.getMonth()),
    );

    const today = page.locator(`[data-date="${dateKey(now)}"]`);
    await expect(today).toHaveAttribute("aria-label", /, hoje$/);
    await expect(page.getByRole("button", { name: /, hoje$/ })).toHaveCount(1);
  });

  test("o botão Hoje fica desabilitado no mês atual", async ({ page }) => {
    await openAgenda(page);
    const todayButton = page.getByRole("button", {
      name: "Hoje",
      exact: true,
    });

    await expect(todayButton).toBeDisabled();

    await page.getByRole("button", { name: "Próximo mês" }).click();
    await expect(todayButton).toBeEnabled();

    await todayButton.click();
    await expect(todayButton).toBeDisabled();
  });

  test("as setas mudam mês e ano, inclusive na virada de ano", async ({
    page,
  }) => {
    await openAgenda(page);
    const now = new Date();
    const title = page.getByRole("heading", { level: 1 });

    await page.getByRole("button", { name: "Próximo mês" }).click();
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    await expect(title).toHaveText(
      monthTitle(next.getFullYear(), next.getMonth()),
    );
    await expect(page.getByRole("button", { name: /, hoje$/ })).toHaveCount(0);

    await page.getByRole("button", { name: "Mês anterior" }).click();
    await expect(title).toHaveText(
      monthTitle(now.getFullYear(), now.getMonth()),
    );

    await page.getByRole("button", { name: "Ano anterior" }).click();
    await expect(title).toHaveText(
      monthTitle(now.getFullYear() - 1, now.getMonth()),
    );
    await page.getByRole("button", { name: "Próximo ano" }).click();
    await page.getByRole("button", { name: "Próximo ano" }).click();
    await expect(title).toHaveText(
      monthTitle(now.getFullYear() + 1, now.getMonth()),
    );

    await page.getByRole("button", { name: "Hoje" }).click();
    await expect(title).toHaveText(
      monthTitle(now.getFullYear(), now.getMonth()),
    );
    await expect(page.getByRole("button", { name: /, hoje$/ })).toHaveCount(1);

    for (let step = 0; step < 11 - now.getMonth(); step += 1) {
      await page.getByRole("button", { name: "Próximo mês" }).click();
    }
    await expect(title).toHaveText(`Dezembro ${now.getFullYear()}`);
    await page.getByRole("button", { name: "Próximo mês" }).click();
    await expect(title).toHaveText(`Janeiro ${now.getFullYear() + 1}`);
  });

  test("clicar em um dia abre a visão do dia e voltar retorna ao mês", async ({
    page,
  }) => {
    await openAgenda(page);
    const now = new Date();

    await page.getByRole("button", { name: "Próximo mês" }).click();
    const target = new Date(now.getFullYear(), now.getMonth() + 1, 15);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      monthTitle(target.getFullYear(), target.getMonth()),
    );

    await page
      .getByRole("button", { name: new RegExp(`^${dayLabel(target)}`) })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: fullDateLabel(target) }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Voltar ao mês" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      monthTitle(target.getFullYear(), target.getMonth()),
    );
  });

  test("no celular o cabeçalho do dia mostra a data curta", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openAgenda(page);
    const now = new Date();

    await page.locator(`[data-date="${dateKey(now)}"]`).click();
    await expect(
      page.getByRole("heading", { level: 1, name: shortDateLabel(now) }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Voltar ao mês" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Criar agendamento neste dia" }),
    ).toBeVisible();
  });

  test("os controles principais são acessíveis por teclado", async ({
    page,
  }) => {
    await openAgenda(page);
    const now = new Date();
    const cell = page.locator(`[data-date="${dateKey(now)}"]`);

    await cell.focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("button", { name: "Voltar ao mês" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Dia anterior" }).click();
    const previous = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
    );
    await expect(
      page.getByRole("heading", { level: 1, name: fullDateLabel(previous) }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Próximo dia" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: fullDateLabel(now) }),
    ).toBeVisible();
  });

  test("os botões têm tamanho confortável para toque", async ({ page }) => {
    await openAgenda(page);

    for (const name of ["Hoje", "Mês anterior", "Próximo ano"]) {
      const box = await page
        .getByRole("button", { name, exact: true })
        .boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    const fab = await createButton(page).boundingBox();
    expect(fab?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(fab?.height ?? 0).toBeGreaterThanOrEqual(44);
  });
});

test.describe("agenda: eventos", () => {
  test("cria um agendamento e ele aparece no mês e no dia", async ({
    page,
  }) => {
    await openAgenda(page);

    await createButton(page).click();
    await expect(
      page.getByRole("heading", { name: "Novo agendamento" }),
    ).toBeVisible();

    await page.locator("#event-title").fill("Reunião de teste");
    await page.locator("#event-client").fill("Ana Souza");
    await page.getByRole("button", { name: "Salvar" }).click();

    await expect(
      page.getByRole("heading", { name: "Novo agendamento" }),
    ).toHaveCount(0);
    await expect(page.getByText("Reunião de teste").first()).toBeVisible();

    const [row] = await storedEvents(page);
    expect(row.title).toBe("Reunião de teste");
    expect(row.client).toBe("Ana Souza");

    await page
      .locator(`[data-date="${dateKey(new Date(row.start))}"]`)
      .click();
    await expect(
      page.getByRole("button", { name: /^Reunião de teste,/ }),
    ).toBeVisible();
  });

  test("clicar em um horário vazio preenche início e fim", async ({ page }) => {
    await openAgenda(page);
    const now = new Date();

    await page.locator(`[data-date="${dateKey(now)}"]`).click();
    await page.getByRole("button", { name: "Criar agendamento às 14:00" }).click();

    await expect(page.locator("#event-start-hour")).toHaveText(/^14/);
    await expect(page.locator("#event-start-minute")).toHaveText(/^00/);
    await expect(page.locator("#event-end-hour")).toHaveText(/^15/);
    await expect(page.locator("#event-end-minute")).toHaveText(/^00/);
  });

  test("a lista de horários abre e escolhe o valor", async ({ page }) => {
    await openAgenda(page);
    const now = new Date();

    await page.locator(`[data-date="${dateKey(now)}"]`).click();
    await createButton(page).click();

    await page.locator("#event-start-hour").click();
    await expect(page.getByRole("listbox")).toBeVisible();
    await page.getByRole("option", { name: "08", exact: true }).click();
    await expect(page.locator("#event-start-hour")).toHaveText(/^08/);
    await expect(page.getByRole("listbox")).toHaveCount(0);

    await pickTime(page, "start", "minute", "30");
    await expect(page.locator("#event-start-minute")).toHaveText(/^30/);
  });

  test("edita e remove um agendamento existente", async ({ page }) => {
    await openAgenda(page);
    const now = new Date();
    const start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      10,
      0,
    ).getTime();

    await seedEvents(page, [
      {
        id: "consulta",
        title: "Consulta",
        start,
        end: start + 60 * 60 * 1000,
        color: "green",
        createdAt: Date.now(),
        expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
      },
    ]);
    await page.reload();
    await expect(createButton(page)).toBeVisible();

    await page.locator(`[data-date="${dateKey(now)}"]`).click();
    await page.getByRole("button", { name: /^Consulta,/ }).click();
    await expect(
      page.getByRole("heading", { name: "Editar agendamento" }),
    ).toBeVisible();
    await page.locator("#event-title").fill("Consulta médica");
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(
      page.getByRole("button", { name: /^Consulta médica,/ }),
    ).toBeVisible();

    await page.getByRole("button", { name: /^Consulta médica,/ }).click();
    await page.getByRole("button", { name: "Remover", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Remover agendamento?" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Remover", exact: true })
      .last()
      .click();
    await expect(
      page.getByRole("button", { name: /^Consulta médica,/ }),
    ).toHaveCount(0);
  });

  test("os agendamentos continuam depois de recarregar a página", async ({
    page,
  }) => {
    await openAgenda(page);

    await createButton(page).click();
    await page.locator("#event-title").fill("Persistente");
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Persistente").first()).toBeVisible();

    await page.reload();
    await expect(createButton(page)).toBeVisible();
    await expect(page.getByText("Persistente").first()).toBeVisible();

    const [row] = await storedEvents(page);
    await page
      .locator(`[data-date="${dateKey(new Date(row.start))}"]`)
      .click();
    await expect(
      page.getByRole("button", { name: /^Persistente,/ }),
    ).toBeVisible();
  });

  test("mostra as mensagens de validação do formulário", async ({ page }) => {
    await openAgenda(page);
    const now = new Date();

    await page.locator(`[data-date="${dateKey(now)}"]`).click();
    await page
      .getByRole("button", { name: "Criar agendamento às 14:00" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Novo agendamento" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.locator("#event-title-error")).toHaveText(
      "Informe o título do agendamento.",
    );

    await page.locator("#event-title").fill("Aula");
    await pickTime(page, "end", "hour", "14");
    await pickTime(page, "end", "minute", "00");
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.locator("#event-end-error")).toHaveText(
      "O fim deve ser depois do início.",
    );
  });

  test("um evento que atravessa dias aparece em todos os dias", async ({
    page,
  }) => {
    await openAgenda(page);
    const now = new Date();
    const start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      22,
      0,
    );
    const end = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 2,
      2,
      0,
    );

    await seedEvents(page, [
      {
        id: "viagem-1",
        title: "Viagem",
        start: start.getTime(),
        end: end.getTime(),
        color: "orange",
        createdAt: Date.now(),
        expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
      },
    ]);
    await page.reload();
    await expect(page.getByRole("button", { name: /, 1 agendamento/ })).toHaveCount(
      3,
    );

    await page.locator(`[data-date="${dateKey(now)}"]`).click();
    await expect(page.getByRole("button", { name: /^Viagem,/ })).toBeVisible();
    await page.getByRole("button", { name: "Próximo dia" }).click();
    await expect(page.getByRole("button", { name: /^Viagem,/ })).toBeVisible();
    await page.getByRole("button", { name: "Próximo dia" }).click();
    await expect(page.getByRole("button", { name: /^Viagem,/ })).toBeVisible();
  });
});

test.describe("agenda: origem do formulário", () => {
  test("o botão do mês libera data e hora de início", async ({ page }) => {
    await openAgenda(page);

    await createButton(page).click();
    await expect(
      page.getByRole("heading", { name: "Novo agendamento" }),
    ).toBeVisible();
    await expect(page.locator("#event-start-date")).toBeEnabled();
    await expect(page.locator("#event-start-hour")).toBeEnabled();
    await expect(page.locator("#event-start-minute")).toBeEnabled();
  });

  test("o botão do dia trava só a data de início", async ({ page }) => {
    await openAgenda(page);
    const now = new Date();

    await page.locator(`[data-date="${dateKey(now)}"]`).click();
    await page
      .getByRole("button", { name: "Criar agendamento neste dia" })
      .click();

    await expect(
      page.getByRole("heading", { name: "Novo agendamento" }),
    ).toBeVisible();
    await expect(page.locator("#event-start-date")).toBeDisabled();
    await expect(page.locator("#event-start-hour")).toBeEnabled();
    await expect(page.locator("#event-start-minute")).toBeEnabled();
    await expect(page.locator("#event-end-date")).toBeEnabled();
  });

  test("a faixa de horário trava data e hora de início", async ({ page }) => {
    await openAgenda(page);
    const now = new Date();

    await page.locator(`[data-date="${dateKey(now)}"]`).click();
    await page
      .getByRole("button", { name: "Criar agendamento às 14:00" })
      .click();

    await expect(page.locator("#event-start-date")).toBeDisabled();
    await expect(page.locator("#event-start-hour")).toBeDisabled();
    await expect(page.locator("#event-start-minute")).toBeEnabled();
    await expect(page.locator("#event-end-hour")).toBeEnabled();
  });
});

test.describe("agenda: prazo de 1 mês", () => {
  test("eventos vencidos são apagados ao abrir e não aparecem", async ({
    page,
  }) => {
    await openAgenda(page);
    const now = Date.now();

    await seedEvents(page, [
      {
        id: "vencido",
        title: "Evento vencido",
        start: now + 60 * 60 * 1000,
        end: now + 2 * 60 * 60 * 1000,
        color: "red",
        createdAt: now - 40 * 24 * 60 * 60 * 1000,
        expiresAt: now - 24 * 60 * 60 * 1000,
      },
      {
        id: "valido",
        title: "Evento válido",
        start: now + 60 * 60 * 1000,
        end: now + 2 * 60 * 60 * 1000,
        color: "green",
        createdAt: now,
        expiresAt: now + 30 * 24 * 60 * 60 * 1000,
      },
    ]);

    await page.reload();
    await expect(page.getByText("Evento válido").first()).toBeVisible();
    await expect(page.getByText("Evento vencido")).toHaveCount(0);

    const rows = await storedEvents(page);
    expect(rows.map((row) => row.id)).toEqual(["valido"]);
  });

  test("editar um evento não renova a validade", async ({ page }) => {
    await openAgenda(page);
    const now = Date.now();
    const createdAt = now - 10 * 24 * 60 * 60 * 1000;
    const expiresAt = createdAt + 30 * 24 * 60 * 60 * 1000;

    await seedEvents(page, [
      {
        id: "mantem-prazo",
        title: "Consulta",
        start: now,
        end: now + 60 * 60 * 1000,
        color: "blue",
        createdAt,
        expiresAt,
      },
    ]);
    await page.reload();

    const today = new Date();
    await page.locator(`[data-date="${dateKey(today)}"]`).click();
    await page.getByRole("button", { name: /^Consulta,/ }).click();
    await page.locator("#event-title").fill("Consulta médica");
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(
      page.getByRole("button", { name: /^Consulta médica,/ }),
    ).toBeVisible();

    const [row] = await storedEvents(page);
    expect(row.title).toBe("Consulta médica");
    expect(row.createdAt).toBe(createdAt);
    expect(row.expiresAt).toBe(expiresAt);
  });

  test("registros inválidos no IndexedDB são ignorados", async ({ page }) => {
    await openAgenda(page);

    await page.evaluate(async () => {
      const request = indexedDB.open("jm_agenda");
      const database: IDBDatabase = await new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction("events", "readwrite");
        transaction.objectStore("events").put({ id: "quebrado", title: "" });
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
      database.close();
    });

    await page.reload();
    await expect(createButton(page)).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      monthTitle(new Date().getFullYear(), new Date().getMonth()),
    );
  });
});

test.describe("agenda: documento do cliente", () => {
  const now = new Date();
  const start = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    10,
    0,
  ).getTime();

  const appointment: SeedEvent = {
    id: "instalacao-doc",
    title: "Instalação",
    client: "Ana Souza",
    start,
    end: start + 60 * 60 * 1000,
    color: "blue",
    createdAt: Date.now(),
    expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
  };

  /** Abre o agendamento existente no formulário de edição. */
  async function openAppointment(page: Page) {
    await openAgenda(page);
    await seedEvents(page, [appointment]);
    await page.reload();
    await expect(createButton(page)).toBeVisible();
    await page.locator(`[data-date="${dateKey(now)}"]`).click();
    await page.getByRole("button", { name: /^Instalação,/ }).click();
    await expect(
      page.getByRole("heading", { name: "Editar agendamento" }),
    ).toBeVisible();
  }

  test("gera um orçamento com o cliente do agendamento", async ({ page }) => {
    await openAppointment(page);

    await page.getByRole("button", { name: "Orçamento" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("#o-cliente")).toHaveValue("Ana Souza");
    await expect(
      page.getByText(
        "Cliente preenchido pelo agendamento. Confira os itens e exporte.",
      ),
    ).toBeVisible();
  });

  test("gera um recibo com o cliente do agendamento", async ({ page }) => {
    await openAppointment(page);

    await page.getByRole("button", { name: "Recibo" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("#r-cliente")).toHaveValue("Ana Souza");
  });

  test("o pedido de documento é consumido uma única vez", async ({ page }) => {
    await openAppointment(page);

    await page.getByRole("button", { name: "Orçamento" }).click();
    await expect(page.locator("#o-cliente")).toHaveValue("Ana Souza");

    await page.locator("#o-cliente").fill("Outro cliente");
    await page.reload();
    await expect(page.locator("#o-cliente")).toHaveValue("Outro cliente");
  });
});

test.describe("agenda: falha do IndexedDB", () => {
  test("a agenda abre vazia, avisa o usuário e mantém o formulário no erro", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", {
        configurable: true,
        get() {
          throw new Error("indexedDB indisponível");
        },
      });
    });

    await page.goto("/agenda");
    await expect(createButton(page)).toBeVisible();
    await expect(
      page.getByText(
        "O armazenamento do navegador não está disponível. A agenda continua funcionando, mas os agendamentos não serão salvos.",
      ),
    ).toBeVisible();

    await createButton(page).click();
    await page.locator("#event-title").fill("Sem banco");
    await page.getByRole("button", { name: "Salvar" }).click();

    await expect(
      page.getByText("Não foi possível salvar o agendamento. Tente novamente."),
    ).toBeVisible();
    await expect(page.locator("#event-title")).toHaveValue("Sem banco");
  });
});
