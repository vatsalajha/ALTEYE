/** Downloads the live sources into .raw/. Slow and polite: one request at a time to each site, and it picks up where it stopped. */
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { RAW } from "./lib.ts";

mkdirSync(RAW, { recursive: true });
const UA = { "User-Agent": "alteye-importer/2.0 (open data)" };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function json<T>(url: string, init: RequestInit = {}): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { ...init, headers: { ...UA, ...init.headers }, signal: AbortSignal.timeout(90000) });
      if (r.ok) return (await r.json()) as T;
      if (r.status < 500 && r.status !== 429) throw Object.assign(new Error(`${url} answered ${r.status}`), { final: true });
      throw new Error(`${url} answered ${r.status}`);
    } catch (e) {
      if ((e as { final?: boolean }).final || i >= 5) throw e;
      await wait(2000 * 2 ** i);
    }
  }
}
/** Pages go to a .part file with a marker per page. The final name appears only when every page is in. */
async function pages(name: string, get: (page: number) => Promise<{ rows: unknown[]; more: boolean }>, pause: number) {
  const [done, part] = [`${RAW}${name}.jsonl`, `${RAW}${name}.part`];
  if (existsSync(done)) return console.log(`${name}: already here. Delete ${done} to fetch it again.`);
  let page = existsSync(part) ? +(/^#(\d+)$/gm[Symbol.matchAll](readFileSync(part, "utf8")).toArray().at(-1)?.[1] ?? 0) + 1 : 1;
  for (; ; page++) {
    const { rows, more } = await get(page);
    appendFileSync(part, rows.map((r) => JSON.stringify(r) + "\n").join("") + `#${page}\n`);
    if (page % 10 === 0) console.log(`${name}: page ${page}`);
    if (!more) break;
    await wait(pause);
  }
  const lines = readFileSync(part, "utf8").split("\n").filter((l) => l && !l.startsWith("#"));
  writeFileSync(done, lines.join("\n") + "\n");
  writeFileSync(`${RAW}${name}.date`, new Date().toISOString().slice(0, 10));
  rmSync(part);
  console.log(`${name}: ${lines.length} rows`);
}

const COUNTRIES = ["India", "Bangladesh", "Pakistan", "Nepal", "Sri Lanka", "Bhutan", "Maldives", "Afghanistan", "Indonesia", "Philippines", "Vietnam", "Viet Nam", "Cambodia", "Lao People's Democratic Republic", "Lao PDR", "Myanmar", "Timor-Leste", "Thailand", "Malaysia"];
const JOBS: Record<string, () => Promise<void>> = {
  dpwh: () => pages("dpwh-list", async (p) => {
    const { data } = await json<{ data: { data: unknown[]; pagination: { hasNext: boolean } } }>(`https://api.dpwh.bettergov.ph/projects?limit=5000&page=${p}`);
    return { rows: data.data, more: data.pagination.hasNext };
  }, 800),
  worldbank: async () => {
    for (const c of COUNTRIES) await pages(`wb-${c.toLowerCase().replace(/[^a-z]+/g, "-")}`, async (p) => {
      const d = await json<{ total: number | string; contract?: unknown[] }>(`https://search.worldbank.org/api/contractdata?format=json&rows=1000&os=${(p - 1) * 1000}&countryshortname_exact=${encodeURIComponent(c)}`);
      return { rows: d.contract ?? [], more: p * 1000 < +d.total };
    }, 400);
  },
  // The search stops at 10,000 rows, so each year of start dates is asked for on its own.
  usaspending: async () => {
    for (let fy = 2020; fy <= 2026; fy++) await pages(`us-${fy}`, async (p) => {
      const d = await json<{ results: unknown[]; page_metadata: { hasNext: boolean } }>("https://api.usaspending.gov/api/v2/search/spending_by_award/", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filters: { award_type_codes: ["A", "B", "C", "D"], time_period: [{ start_date: `${fy - 1}-10-01`, end_date: `${fy}-09-30`, date_type: "new_awards_only" }], psc_codes: { require: [["Service", "Y"], ["Service", "Z"]] }, award_amounts: [{ lower_bound: 1000000 }] },
          fields: ["Award ID", "Recipient Name", "Award Amount", "Total Outlays", "Start Date", "End Date", "Base Obligation Date", "Awarding Agency", "Awarding Sub Agency", "Description", "Place of Performance State Code", "Place of Performance City Code", "PSC", "generated_internal_id"],
          limit: 100, page: p, sort: "Award Amount", order: "desc",
        }),
      });
      return { rows: d.results, more: d.page_metadata.hasNext && p < 100 };
    }, 250);
  },
};
// India's MP fund portal: works recommended, sanctioned and completed, and every payment with the vendor paid.
JOBS.mplads = async () => {
  const base = "https://mplads.mospi.gov.in";
  const first = await fetch(`${base}/digigov/dashboard.html`, { headers: UA });
  const headers = { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest", Referer: `${base}/digigov/dashboard.html`, Cookie: first.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") };
  const post = <T>(path: string, body: unknown) => json<T>(`${base}/rest/PreLoginDashboardData/${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  const states = await post<{ STATE_NAME: string; STATE_ID: number }[]>("getStateData", {});
  const kinds = { recommended: "Works Recommended", sanctioned: "Works Sanctioned", completed: "Works Completed", paid: "Expenditure on Completed and On-going Works as on Date" };
  for (const [house, tail] of [["ls", "2,7"], ["rs", "1"]]) for (const [kind, key] of Object.entries(kinds)) await pages(`mplads-${house}-${kind}`, async (p) => {
    const s = states[p - 1]!;
    const d = await post<Record<string, string>>("getTilesReportData", { combo: `${s.STATE_ID},0,0,${tail}`, key });
    const rows = (Object.values(d).flatMap((v) => JSON.parse(v)) as Record<string, unknown>[]).filter((r) => r.STATE_NAME || r.MP_NAME);
    return { rows, more: p < states.length };
  }, 1000);
};

const names = process.argv.slice(2);
for (const n of names.length ? names : Object.keys(JOBS)) {
  if (!JOBS[n]) throw new Error(`Unknown source "${n}". Choose from: ${Object.keys(JOBS).join(", ")}`);
  await JOBS[n]();
}
