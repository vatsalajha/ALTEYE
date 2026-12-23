import { expect, test } from "./helpers";
import { bytesToHex } from "../src/core/canonical";
import { leafHash, root } from "../src/core/merkle";

test("a search leads to a record that proves itself", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("combobox").first();
  await box.fill("seawall romblon");
  await expect(page.getByRole("option").first()).toBeVisible();
  await box.press("Enter");
  await expect(page).toHaveURL(/\/records\?q=seawall/);
  await page.locator(".item h3 a").first().click();
  await expect(page.locator(".board h1")).toBeVisible();
  await page.getByRole("button", { name: "Check it now" }).click();
  await expect(page.getByText("All four checks passed in your browser.")).toBeVisible();
});

test("filters narrow the list and come off again", async ({ page }) => {
  await page.goto("/records?country=IN");
  await page.locator("select[name=flag]").selectOption("rivals-out");
  await expect(page).toHaveURL(/flag=rivals-out/);
  const status = page.getByRole("main").getByRole("status");
  await expect(status).toContainText(/^\d{2,3} records/);
  await expect(page.locator(".item .tag", { hasText: "Every rival disqualified" })).toHaveCount(25);
  await page.getByRole("link", { name: "Remove filter: Every rival disqualified" }).click();
  await expect(status).toContainText(/^\d{2,3},\d{3} records/);
  await page.goto("/records?q=zzzqqqxxx");
  await expect(page.getByRole("heading", { name: "Nothing matches" })).toBeVisible();
});

test("a record becomes a letter to the office", async ({ page }) => {
  await page.goto("/records?country=IN&flag=near-estimate");
  await page.locator(".item h3 a").first().click();
  const letter = page.locator("textarea.letter");
  await expect(letter).toHaveValue(/Right to Information Act, 2005/);
  await expect(letter).toHaveValue(/Was the estimate published with the tender/);
});

test("contractors show who they bid against", async ({ page }) => {
  await page.goto("/suppliers?country=PH&sort=losing");
  await page.getByRole("table").getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "Who it bids against" })).toBeVisible();
  await expect(page.getByText("Contests entered")).toBeVisible();
});

test("an MP's page adds up to their works", async ({ page }) => {
  await page.goto("/mps");
  await page.getByRole("table").getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "Where the money stands" })).toBeVisible();
  await page.getByRole("link", { name: /^All [\d,]+ works$/ }).click();
  await expect(page.getByRole("link", { name: /^Remove filter/ })).toHaveCount(1);
});

test("the map lists what it shows", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 14.5995, longitude: 120.9842 });
  await page.goto("/map");
  await expect(page.getByRole("heading", { name: /[\d,]+ works in view/ })).toBeVisible();
  const before = await page.getByRole("heading", { name: /works in view/ }).textContent();
  await page.getByRole("button", { name: "Show works near me" }).click();
  await expect(page.getByRole("heading", { name: /works in view/ })).not.toHaveText(before!);
  await expect(page.locator(".list .entry").first()).toBeVisible();
});

test("anyone can rebuild a whole snapshot and get the same root", async ({ request }) => {
  const text = await (await request.get("/api/v1/snapshots/us-federal")).text();
  const lines = text.trimEnd().split("\n");
  const log = (await (await request.get("/api/v1/log?size=50")).json()) as { entries: { body: { type: string; source?: string; root?: string; records?: number } }[] };
  const said = log.entries.find((e) => e.body.source === "us-federal")!.body;
  expect(lines.length).toBe(said.records);
  expect(bytesToHex(root(lines.map((l) => leafHash(l))))).toBe(said.root);
});

test("the spreadsheet matches the search", async ({ request }) => {
  const csv = await (await request.get("/api/v1/records.csv?country=NP&flag=barred")).text();
  const j = (await (await request.get("/api/v1/records?country=NP&flag=barred")).json()) as { totals: { n: number }[] };
  expect(csv.trim().split(/\r?\n/).length - 1).toBe(j.totals.reduce((a, t) => a + t.n, 0));
});

test("nonsense gets a plain answer, not a crash", async ({ page, request }) => {
  for (const path of ["/r/in-assam/nope", "/r/x/%E0%A4%A", "/suppliers/none", "/offices/none", "/mps/none", "/countries/zz", "/funds/none"]) expect((await page.goto(path))!.status(), path).toBe(404);
  await expect(page.getByRole("main")).toBeVisible();
  for (const path of ["/records?page=-5&min=abc&flag=x&box=1,2", '/records?q="*)(OR', "/suppliers?country=XX&sort=nope&page=9999"]) expect((await page.goto(path))!.status(), path).toBe(200);
  expect((await request.get("/api/v1/map?box=1,2&zoom=3")).status()).toBe(400);
  expect((await request.get("/api/v1/log/proof?seq=99999999")).status()).toBeGreaterThanOrEqual(400);
});
