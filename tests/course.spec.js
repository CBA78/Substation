import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("course renders without browser errors and lesson navigation works", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await expect(
    page.getByRole("heading", { name: "Ремонт блоков ABS", exact: true }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Неисправности" }).click();
  await expect(
    page.getByRole("heading", { name: "Карта неисправностей", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("C0035", { exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "Bench Testing" }).click();
  await expect(
    page.getByText("Точная распиновка пока не определена."),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("progress and practice checklist persist", async ({ page }) => {
  await page.getByRole("button", { name: "Изучено. Следующий модуль" }).click();
  await page.getByLabel("Идентификация", { exact: false }).check();
  await page.reload();
  await expect(page.getByText("1 из 5", { exact: true })).toBeVisible();
  await expect(
    page.getByLabel("Идентификация", { exact: false }),
  ).toBeChecked();
});

test("block identifier is saved without unlocking pinout", async ({ page }) => {
  await page.getByRole("button", { name: "Указать модель блока" }).click();
  await page
    .getByLabel("Номер и ревизия блока")
    .fill("ATE MK60EC1 · учебный объект");
  await page.getByRole("button", { name: "Сохранить рабочий объект" }).click();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "ATE MK60EC1 · учебный объект" }),
  ).toBeVisible();
  await expect(
    page.getByText("Распиновка — после идентификации"),
  ).toBeVisible();
});

test("notes persist and export downloads text", async ({ page }) => {
  await page.getByRole("button", { name: "Мои заметки" }).click();
  await page
    .getByRole("textbox", { name: "Заметки мастера" })
    .fill("Питание не подавалось. Требуется схема.");
  await page.reload();
  await page.getByRole("button", { name: "Мои заметки" }).click();
  await expect(
    page.getByRole("textbox", { name: "Заметки мастера" }),
  ).toHaveValue("Питание не подавалось. Требуется схема.");
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Скачать журнал и справочник" })
    .click();
  expect((await downloadPromise).suggestedFilename()).toBe(
    "substation-abs-skill.txt",
  );
});

test("search opens matching lesson", async ({ page }) => {
  await page.getByRole("button", { name: "Поиск по курсу" }).click();
  await page.getByRole("textbox", { name: "Поисковый запрос" }).fill("01276");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Карта неисправностей/ })
    .click();
  await expect(
    page.getByRole("tab", { name: "Неисправности" }),
  ).toHaveAttribute("aria-selected", "true");
});

test("quiz gives feedback for wrong and correct answers", async ({ page }) => {
  await page.getByRole("tab", { name: "Безопасность", exact: true }).click();
  await page
    .getByRole("button", { name: "Завершить и проверить себя" })
    .click();
  await page.getByRole("button", { name: /Сразу заменить MOSFET/ }).click();
  await expect(page.getByText(/Пока нет. Код ошибки/)).toBeVisible();
  await page.getByRole("button", { name: /Сохранить подтип DTC/ }).click();
  await expect(page.getByText(/Верно. Сначала проверяем/)).toBeVisible();
});

test("desktop and mobile have no horizontal overflow", async ({ page }) => {
  for (const width of [1440, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      `viewport ${width}`,
    ).toBe(true);
  }
  await page.getByRole("button", { name: "Открыть меню" }).click();
  await page.getByRole("button", { name: "Мои заметки" }).click();
  await expect(
    page.getByRole("heading", { name: "Заметки мастера" }),
  ).toBeVisible();
});
