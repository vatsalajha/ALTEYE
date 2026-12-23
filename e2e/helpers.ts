import { test as base, expect, type Page } from "@playwright/test";

const STYLE = { version: 8, sources: {}, glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf", layers: [{ id: "background", type: "background", paint: { "background-color": "#e8ecf2" } }] };
/** The map background is a donated service, so tests never load it. */
export const quiet = (p: Page) => p.context().route("https://tiles.openfreemap.org/**", (r) => (r.request().url().includes("/styles/") ? r.fulfill({ json: STYLE }) : r.fulfill({ status: 200, body: "" })));
export const test = base.extend<{ calm: void }>({ calm: [async ({ page }, use) => { await quiet(page); await use(); }, { auto: true }] });
export { expect };
