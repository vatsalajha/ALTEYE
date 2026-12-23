import type { Browser, Page } from "@playwright/test";
import { expect, quiet, test } from "./helpers";

const person = async (b: Browser): Promise<Page> => { const p = await (await b.newContext()).newPage(); await quiet(p); return p; };
const bill = { name: "bill.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF") };

test("a fund runs from plan to receipt between four people", async ({ browser }) => {
  test.setTimeout(70_000);
  const [owner, asha, bimal, builder] = await Promise.all([person(browser), person(browser), person(browser), person(browser)]);
  await owner.goto("/funds/new");
  await owner.getByLabel("Name of work").fill("New roof for the village school");
  await owner.getByLabel("What is it for?").fill("The roof leaks over two classrooms.");
  await owner.getByLabel("Place").fill("Rampur");
  await owner.getByLabel(/^Amount set aside/).fill("500000");
  await owner.getByLabel("Where it comes from").fill("Ward development fund");
  await owner.getByLabel("Who runs the fund").fill("School committee");
  await owner.getByLabel("Checker 1", { exact: true }).fill("Asha");
  await owner.getByLabel("Checker 2", { exact: true }).fill("Bimal");
  await owner.getByRole("button", { name: "Remove checker 3" }).click();
  await owner.getByLabel("Give it out directly, with a public reason").check();
  await owner.getByRole("button", { name: "Sign and publish the plan" }).click();
  await expect(owner).toHaveURL(/\/funds\/[0-9a-z]{8,}/);
  const url = owner.url();

  for (const [who, name] of [[asha, "Asha"], [bimal, "Bimal"]] as const) {
    await who.goto(await owner.getByLabel(`Invitation link for ${name}`).inputValue());
    await who.getByRole("button", { name: `Join as ${name}` }).click();
    await expect(who.getByText(`${name} joined as a checker`)).toBeVisible();
    await expect(who).toHaveURL(url);
  }
  await builder.goto(url);
  await builder.getByText("Your key", { exact: true }).click();
  await builder.getByRole("button", { name: "Make a key" }).click();
  const code = (await builder.locator("details p.mono").textContent())!.trim();

  await owner.reload();
  const award = owner.locator("form", { hasText: "Award the work" });
  await award.getByLabel("Contractor", { exact: true }).fill("Rao Builders");
  await award.getByLabel(/^Price/).fill("412000");
  await award.getByLabel(/^The contractor.s code/).fill(code);
  await award.getByLabel(/^Reason/).fill("They roofed the clinic last year.");
  await award.getByRole("button", { name: "Sign the award" }).click();
  await expect(owner.getByText("awarded the work to Rao Builders for ₹4,12,000")).toBeVisible();

  await builder.reload();
  await builder.getByText("Claim for this stage").first().click();
  await builder.getByLabel("What was done?").first().fill("Sheets and beams are on site.");
  await builder.getByLabel(/^Photos or bills/).first().setInputFiles(bill);
  await builder.getByRole("button", { name: "Sign and send claim" }).first().click();
  await expect(builder.getByText("Waiting for checks", { exact: true })).toBeVisible();

  for (const who of [asha, bimal]) {
    await who.reload();
    await who.getByLabel("Approve: I have seen it").check();
    await who.getByLabel("What did you check?").fill("Counted the sheets.");
    await who.getByRole("button", { name: "Sign my check" }).click();
    await expect(who.getByRole("button", { name: "Sign my check" })).toHaveCount(0);
  }
  await owner.reload();
  await owner.getByLabel(/^Bank or transfer reference/).fill("NEFT 0042");
  await owner.getByRole("button", { name: "Record payment of ₹1,64,800" }).click();
  await expect(owner.getByText("Paid, not confirmed yet", { exact: true })).toBeVisible();
  await builder.reload();
  await builder.getByRole("button", { name: "Yes, the money arrived" }).click();
  await expect(builder.getByText("Paid and received", { exact: true })).toBeVisible();
  await expect(builder.getByText(/Your browser ran all 9 entries through the rules, and they hold/)).toBeVisible();

  // The evidence can be opened by anyone, and is handed over as a download.
  const file = await builder.request.get((await builder.getByRole("link", { name: "bill.pdf" }).first().getAttribute("href"))!);
  expect(file.status()).toBe(200);
  expect(await file.body()).toEqual(bill.buffer);

  // A stolen invitation is worth nothing once its seat is taken.
  const thief = await person(browser);
  await thief.goto(url);
  await expect(thief.getByRole("button", { name: /^Join as/ })).toHaveCount(0);
  await expect(thief.getByText("Only people with this address can find this fund.")).toBeVisible();
  await thief.goto("/funds");
  await expect(thief.getByText("New roof for the village school")).toHaveCount(0);
});

test("the sandbox refuses every cheat and catches a rewritten entry", async ({ page }) => {
  await page.goto("/funds/try");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  const said = page.locator(".note", { has: page.locator("strong") }).first();
  const next = async (name: RegExp) => page.getByRole("button", { name }).click();
  const cheat = async (name: string, why: RegExp) => {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(said).toContainText(name);
    await expect(said).toContainText(why);
  };
  await cheat("Award now, before bidding closes", /refused/);
  await next(/^Wait until bidding closes/);
  await cheat("Lower my sealed bid after seeing the rival's price", /refused/);
  await next(/opens the sealed price/);
  await next(/opens the sealed price/);
  await cheat("Give the job to my cousin, who never bid", /refused/);
  await next(/^Meera awards the work/);
  await cheat("Claim more than the stage is worth", /refused/);
  await cheat("Quietly raise the budget to ₹9 lakh", /not quietly/);
  await next(/finishes "Materials on site" and claims/);
  await cheat("Pay the contractor before anyone checks", /refused/);
  await cheat("Approve the claim myself", /refused/);
  await cheat("Close the fund and keep what is left", /refused/);
  await next(/visits the site and approves/);
  await next(/visits the site and approves/);
  await next(/^Meera pays through the bank/);
  await cheat("Pay the same bill twice", /refused/);
  await page.locator(".lab-side li button").last().click();
  await expect(page.getByText(/Every visitor now sees this warning: entry \d+ breaks the rules/)).toBeVisible();
});
