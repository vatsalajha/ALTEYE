import { endpoint } from "@/server/api";
import { querySchema } from "@/server/query";
import { count, PAGE, search } from "@/server/records";

export const GET = endpoint({ name: "records", perMinute: 120, cache: 3600, schema: querySchema }, (q) => ({ totals: count(q), page: q.page ?? 1, pageSize: PAGE, records: search(q) }));
