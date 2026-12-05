import { expect, type Page, test } from "@playwright/test";

const CATALOG_URL = "https://books.example/opds";
const PASSWORD = "open-sesame";

async function openApp(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/e2e/app/index.html");
  return errors;
}

async function connect(page: Page, password = PASSWORD) {
  await page.getByLabel("Catalog URL").fill(CATALOG_URL);
  await page.getByLabel("Username (optional)").fill("reader");
  await page.getByLabel("Password (optional)").fill(password);
  await page.getByRole("button", { name: "Connect", exact: true }).click();
}

/** A publication card, found by its title. */
function card(page: Page, title: string) {
  return page
    .locator("article")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
}

async function unhandledCommands(page: Page): Promise<string[]> {
  return page.evaluate(
    () => (window as unknown as { __E2E_UNHANDLED__: string[] }).__E2E_UNHANDLED__,
  );
}

test.afterEach(async ({ page }) => {
  expect(await unhandledCommands(page)).toEqual([]);
});

test("connects, browses a navigation feed, and returns through the breadcrumb", async ({
  page,
}) => {
  const errors = await openApp(page);
  await connect(page);

  await expect(page.getByRole("heading", { name: "Example Library" })).toBeVisible();
  await page.getByRole("button", { name: /New Releases/ }).click();

  await expect(page.getByRole("heading", { name: "New Releases" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dune", exact: true })).toBeVisible();

  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("button", { name: "Catalog" })
    .click();
  await expect(page.getByRole("heading", { name: "Example Library" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("explains rejected credentials", async ({ page }) => {
  await openApp(page);
  await connect(page, "wrong");

  const alert = page.getByRole("alert").filter({ hasText: "Unable to load catalog" });
  await expect(alert).toContainText("credentials rejected");
});

test("searches the catalog", async ({ page }) => {
  await openApp(page);
  await connect(page);

  await page.getByRole("searchbox", { name: "Search this catalog" }).fill("emma");
  await page.getByRole("button", { name: "Search", exact: true }).click();

  await expect(page.getByRole("heading", { name: 'Search results for "emma"' })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Emma", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Dune", exact: true })).toHaveCount(0);
});

test("downloads a book, finds it in the Library tab, and deletes it", async ({ page }) => {
  const errors = await openApp(page);
  await connect(page);
  await page.getByRole("button", { name: /New Releases/ }).click();

  const dune = card(page, "Dune");
  await dune.getByRole("button", { name: "Select download format" }).click();
  await dune.getByRole("option", { name: /EPUB/ }).click();
  await dune.getByRole("button", { name: "Download Dune as EPUB" }).click();
  await expect(dune.getByText("Downloaded: Dune.epub")).toBeVisible();

  await page.getByRole("button", { name: "Library", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Dune", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Delete Dune from this device" }).click();
  await page.getByRole("button", { name: "Confirm deleting Dune from this device" }).click();
  await expect(page.getByRole("heading", { name: "Dune", exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Catalog", exact: true }).click();
  await expect(
    card(page, "Dune").getByRole("button", {
      name: "Delete local copy of Dune",
    }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});
