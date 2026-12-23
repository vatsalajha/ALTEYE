import { FLAGS } from "@/core/flags";
import { endpoint } from "@/server/api";
import { querySchema } from "@/server/query";
import { search } from "@/server/records";

// A cell that starts with = + - or @ would run as a formula in a spreadsheet. A leading quote keeps it as text.
const cell = (v: unknown) => { const s = String(v ?? ""); const t = typeof v === "string" && /^[=+\-@\t]/.test(s) ? `'${s}` : s; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export const GET = endpoint({ name: "csv", perMinute: 10, cache: 3600, schema: querySchema }, (q) => {
  const rows = search({ ...q, page: 1 }, 5000);
  const head = ["id", "country", "region", "office", "title", "category", "stage", "currency", "estimate", "contract_price", "paid", "progress_percent", "announced_or_started", "due", "contractor", "warning_signs"];
  const body = rows.map((r) => [r.id, r.country, r.region, r.officeName, r.title, r.category, r.stage, r.currency, r.reserved, r.awarded, r.paid, r.progress, r.announced, r.due, r.supplierName, r.flags.map((f) => FLAGS[f].name).join("; ")].map(cell).join(","));
  return new Response(`\uFEFF${[head.join(","), ...body].join("\r\n")}\r\n`, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="alteye-records.csv"', "Cache-Control": "public, max-age=300" } });
});
