import { z } from "zod";
import { endpoint, UserError } from "@/server/api";
import { decide, funds, isAdmin, listFund, reports } from "@/server/civic";
import { titles } from "@/server/records";

const guard = (req: Request) => {
  if (!process.env.ADMIN_KEY) throw new UserError("No moderator key is set on this server. Set ADMIN_KEY and restart it.", 503);
  if (!isAdmin(req)) throw new UserError("This is not the moderator key.", 403);
};
const schema = z.discriminatedUnion("do", [
  z.object({ do: z.literal("list") }),
  z.object({ do: z.literal("report"), id: z.string(), show: z.boolean(), reason: z.string().trim().min(3, "Give a reason. It is published.").max(500) }),
  z.object({ do: z.literal("fund"), id: z.string(), listed: z.boolean() }),
]);
export const POST = endpoint({ name: "admin", perMinute: 30, schema }, async (x, req) => {
  guard(req);
  if (x.do === "report") await decide(x.id, x.show, x.reason);
  if (x.do === "fund") await listFund(x.id, x.listed);
  const [waiting, shown, all] = await Promise.all([reports({ status: "waiting" }), reports({ status: "shown", limit: 30 }), funds(true)]);
  const names = titles([...waiting, ...shown].flatMap((r) => (r.record ? [r.record] : [])));
  return { waiting, shown, names: Object.fromEntries(names), funds: all.map((f) => ({ id: f.id, title: f.title, listed: f.listed, at: f.at })) };
});
