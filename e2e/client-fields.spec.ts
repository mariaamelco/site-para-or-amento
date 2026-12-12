import { budget, expect, openBudget, test } from "./support/app";

/** "yyyy-mm-dd" da data local. */
function dateKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "sex., 15 de dez." — o rótulo que o campo de data mostra. */
function fieldLabel(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).format(date);
}

/** "Janeiro 2027" — título do mês no calendário. */
function monthTitle(date: Date): string {
  const month = new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(date);
  return `${month.charAt(0).toUpperCase()}${month.slice(1)} ${date.getFullYear()}`;
}

test.describe("calendário da data do documento", () => {
  test("escolher um dia no calendário preenche o campo", async ({ page }) => {
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth(), 15);
    await openBudget(page, budget({ data: dateKey(now) }));
    const field = page.locator("#o-data");

    await expect(field).toHaveAttribute("aria-expanded", "false");
    await field.click();
    await expect(field).toHaveAttribute("aria-expanded", "true");

    await page.locator(`[data-picker-date="${dateKey(target)}"]`).click();

    await expect(field).toHaveAttribute("aria-expanded", "false");
    await expect(field).toContainText(String(target.getDate()));
    await expect(field).toHaveAttribute("aria-label", `Data: ${fieldLabel(target)}`);
    await expect(page.locator(`[data-picker-date="${dateKey(target)}"]`)).toHaveCount(0);
  });

  test("as setas trocam o mês exibido no calendário", async ({ page }) => {
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    await openBudget(page, budget({ data: dateKey(now) }));
    await page.locator("#o-data").click();

    await expect(page.getByText(monthTitle(now))).toBeVisible();
    await page.getByRole("button", { name: "Próximo mês" }).click();
    await expect(page.getByText(monthTitle(next))).toBeVisible();

    await page.getByRole("button", { name: "Mês anterior" }).click();
    await expect(page.getByText(monthTitle(now))).toBeVisible();
  });

  test("o recibo usa o mesmo calendário", async ({ page }) => {
    await openBudget(page);
    await page.getByRole("tab", { name: "Fazer recibo" }).click();

    const field = page.locator("#r-data");
    await field.click();

    const today = new Date();
    await page.locator(`[data-picker-date="${dateKey(today)}"]`).click();
    await expect(field).toHaveAttribute("aria-label", `Data: ${fieldLabel(today)}`);
  });
});

test.describe("validação dos campos do cliente", () => {
  test("campo intocado não mostra erro, mesmo inválido", async ({ page }) => {
    await openBudget(page, budget({ cliente: "" }));

    const cliente = page.locator("#o-cliente");
    await expect(cliente).toHaveValue("");
    await expect(cliente).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#o-cliente-error")).toHaveCount(0);
  });

  test("nome vazio fica inválido, com mensagem, e bloqueia a exportação", async ({
    page,
  }) => {
    await openBudget(page);
    const cliente = page.locator("#o-cliente");

    await cliente.fill("");
    await expect(cliente).toHaveAttribute("aria-invalid", "true");
    await expect(cliente).toHaveAttribute("aria-describedby", "o-cliente-error");
    await expect(page.locator("#o-cliente-error")).toHaveText(
      "Informe o nome do cliente.",
    );
    await expect(page.getByRole("button", { name: "Baixar PDF" })).toBeDisabled();

    await cliente.fill("Padaria Aurora");
    await expect(cliente).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#o-cliente-error")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Baixar PDF" })).toBeEnabled();
  });

  test("CNPJ mascarado só vale com os 14 dígitos", async ({ page }) => {
    await openBudget(page, budget({ cnpjOn: true }));

    const cnpj = page.locator("#o-cnpj-val");
    await expect(cnpj).toBeVisible();
    await expect(cnpj).not.toHaveAttribute("aria-invalid", "true");

    await cnpj.fill("1234567890123");
    await expect(cnpj).toHaveValue("12.345.678/9012-3");
    await expect(cnpj).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#o-cnpj-val-error")).toHaveText(
      "Informe os 14 dígitos do CNPJ.",
    );

    await cnpj.fill("12345678901234");
    await expect(cnpj).toHaveValue("12.345.678/9012-34");
    await expect(cnpj).not.toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#o-cnpj-val-error")).toHaveCount(0);
  });
});
