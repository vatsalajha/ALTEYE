import { expect, test } from "./helpers";

/** A small real JPEG made in the page, with a fake EXIF block holding a phone name and a place spliced in. */
async function photo(page: import("@playwright/test").Page): Promise<Buffer> {
  const b64 = await page.evaluate(async () => {
    const c = Object.assign(document.createElement("canvas"), { width: 320, height: 240 });
    const g = c.getContext("2d")!; g.fillStyle = "#7a8"; g.fillRect(0, 0, 320, 240); g.fillStyle = "#543"; g.fillRect(40, 90, 200, 60);
    return c.toDataURL("image/jpeg").split(",")[1]!;
  });
  const jpg = Buffer.from(b64, "base64");
  const body = Buffer.concat([Buffer.from("Exif\0\0"), Buffer.from("SECRETPHONE GPS 26.1445 91.7362")]);
  const head = Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]);
  return Buffer.concat([jpg.subarray(0, 2), head, body, jpg.subarray(2)]);
}

test("a report is hidden until read, then shown, then taken back by its sender", async ({ page, browser }) => {
  await page.goto("/records?country=PH&stage=underway&flag=overdue");
  await page.locator(".item h3 a").nth(3).click();
  await expect(page.locator(".board h1")).toBeVisible();
  const record = new URL(page.url()).pathname;
  await page.getByRole("main").getByRole("link", { name: "Report what you saw" }).click();
  await expect(page).toHaveURL(/\/report\?record=/);
  const pic = await photo(page);
  expect(pic.includes("SECRETPHONE")).toBe(true);
  await page.getByLabel("Left unfinished").check();
  await page.getByLabel("Describe it").fill("The wall stops after about forty metres. <script>alert(1)</script> No workers were there.");
  await page.getByLabel(/^Photos/).setInputFiles({ name: "IMG_1.jpg", mimeType: "image/jpeg", buffer: pic });
  await expect(page.getByAltText("Photo 1 to be sent")).toBeVisible();
  await page.getByRole("button", { name: /^Send report/ }).click();
  const code = (await page.locator(".code").textContent())!.trim();
  expect(code).toMatch(/^[A-Z0-9-]{16,}$/);

  await page.goto(record);
  await expect(page.getByText("Nobody has reported on this work yet.")).toBeVisible();

  const desk = await (await browser.newContext()).newPage();
  await desk.goto("/moderate");
  await desk.getByLabel("Moderator key").fill("wrong key");
  await desk.getByRole("button", { name: "Open" }).click();
  await expect(desk.locator("p[role=alert]")).toBeVisible();
  await desk.getByLabel("Moderator key").fill("e2e-moderator");
  await desk.getByRole("button", { name: "Open" }).click();
  const item = desk.locator("article", { hasText: "The wall stops after about forty metres" });
  await expect(item.getByAltText("Photo sent with this report")).toBeVisible();
  await item.getByLabel("Reason (published)").fill("First-hand, no private details");
  await item.getByRole("button", { name: "Publish" }).click();
  await expect(desk.getByRole("heading", { name: /^Published \([1-9]/ })).toBeVisible();

  await page.goto(record);
  await expect(page.getByText("The wall stops after about forty metres.")).toBeVisible();
  const src = await page.locator("#reports img").first().getAttribute("src");
  const kept = await (await page.request.get(src!)).body();
  expect(kept.subarray(0, 2).toString("hex")).toBe("ffd8");
  expect(kept.includes("SECRETPHONE")).toBe(false);

  await page.goto("/report/status");
  await page.getByLabel("Receipt code").fill(code.toLowerCase());
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByRole("heading", { name: "Published." })).toBeVisible();
  await page.getByRole("button", { name: "Take this report back" }).click();
  await page.getByRole("button", { name: "Delete it for good" }).click();
  await expect(page.getByRole("heading", { name: /^Withdrawn/ })).toBeVisible();
  await page.goto(record);
  await expect(page.getByText("The wall stops after about forty metres.")).toHaveCount(0);
  expect((await page.request.get(src!)).status()).toBe(404);
});

test("the server strips a photo even when the page did not", async ({ page }) => {
  await page.goto("/report");
  const pic = await photo(page);
  const r = await page.request.post("/api/reports", { multipart: { kind: "other", body: "Sent straight to the address, without the page.", place: "Majuli", photo: { name: "a.jpg", mimeType: "image/jpeg", buffer: pic } } });
  expect(r.status()).toBe(200);
  const desk = (await (await page.request.post("/api/admin", { headers: { "x-admin-key": "e2e-moderator" }, data: { do: "list" } })).json()) as { waiting: { body: string; files: string[] }[] };
  const hash = desk.waiting.find((w) => w.body.startsWith("Sent straight"))!.files[0]!;
  expect((await page.request.get(`/api/files/${hash}`)).status()).toBe(404);
  const kept = await (await page.request.get(`/api/files/${hash}`, { headers: { "x-admin-key": "e2e-moderator" } })).body();
  expect(kept.includes("SECRETPHONE")).toBe(false);
});
