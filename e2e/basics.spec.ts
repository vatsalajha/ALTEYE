import { expect, test } from "./helpers";

const PAGES = ["/", "/records", "/map", "/suppliers?country=PH", "/offices", "/mps", "/signs", "/funds", "/funds/new", "/funds/try", "/log", "/report", "/report/status", "/moderate", "/about", "/developers", "/countries/in", "/countries/ph", "/countries/np", "/countries/wb", "/suppliers/ph-sunwest"];
for (const path of PAGES) test(`${path} holds together`, async ({ page }) => {
  const wrong: string[] = [];
  page.on("pageerror", (e) => wrong.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") wrong.push(m.text()); });
  expect((await page.goto(path))!.status()).toBe(200);
  await page.waitForLoadState("networkidle");
  const r = await page.evaluate(() => {
    const seen = (e: Element) => e.getClientRects().length > 0;
    const named = (e: Element) => !!(e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || e.getAttribute("title") || e.textContent?.trim() || e.querySelector("[aria-label], img[alt]:not([alt=''])"));
    return {
      wide: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll("h1").length, lang: document.documentElement.lang,
      unlabelled: [...document.querySelectorAll<HTMLInputElement>("input, select, textarea")].filter((e) => seen(e) && e.type !== "hidden" && !e.labels?.length && !e.getAttribute("aria-label")).map((e) => e.outerHTML.slice(0, 120)),
      unnamed: [...document.querySelectorAll("a, button")].filter((e) => seen(e) && !named(e)).map((e) => e.outerHTML.slice(0, 120)),
      small: [...document.querySelectorAll("button, .btn, select, input:not([type=radio], [type=checkbox])")].filter((e) => seen(e) && !e.closest(".maplibregl-map") && e.getBoundingClientRect().height < 32).map((e) => e.outerHTML.slice(0, 120)),
    };
  });
  expect(wrong).toEqual([]);
  expect(r).toEqual({ wide: expect.any(Number), h1: 1, lang: "en", unlabelled: [], unnamed: [], small: [] });
  expect(r.wide).toBeLessThanOrEqual(0);
});
test("a log that forgets is called out", async ({ page }) => {
  await page.goto("/log");
  await expect(page.getByText(/entries, signature checked|Nothing has changed|new since/).first()).toBeVisible();
  // Pretend this browser once saw a different past.
  await page.evaluate(() => { const h = JSON.parse(localStorage.getItem("alteye.head")!); h.root = "ab".repeat(32); localStorage.setItem("alteye.head", JSON.stringify(h)); });
  await page.reload();
  await expect(page.getByText("Warning: Entries you saw before have been changed or removed.").first()).toBeVisible();
});
