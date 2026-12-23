import { LRUCache } from "lru-cache";
import { z } from "zod";
import { RuleBroken } from "@/core/fund";


/** Read-only answers can be used by any website. Nothing here depends on who asks. */
export const OPEN = { "Access-Control-Allow-Origin": "*" };

const buckets = new LRUCache<string, { tokens: number; at: number }>({ max: 20000 });

/** Token bucket per visitor and route. Kept in memory, so each server instance counts on its own. */
function allowed(key: string, perMinute: number): boolean {
  const now = Date.now();
  const b = buckets.get(key) ?? { tokens: perMinute, at: now };
  b.tokens = Math.min(perMinute, b.tokens + ((now - b.at) / 60000) * perMinute);
  b.at = now;
  buckets.set(key, b);
  if (b.tokens < 1) return false;
  b.tokens--;
  return true;
}

/** Used only to count requests in memory. Never written down. */
const visitor = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
export const within = (req: Request, name: string, perMinute: number) => allowed(`${name}:${visitor(req)}`, perMinute);
export const tooMany = () => fail(429, "Too many requests. Wait a minute and try again.", { "Retry-After": "30" });

export const fail = (status: number, message: string, headers?: Record<string, string>) =>
  Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store", ...headers } });

/** Thrown for problems the visitor can fix. The message is shown as is. */
export class UserError extends Error {
  constructor(message: string, readonly status = 422) {
    super(message);
  }
}

type Rule<T> = { name: string; perMinute: number; schema: z.ZodType<T>; cache?: number };
const MAX_BODY = 64_000;

/** Wraps a handler with rate limiting, input checks and one error shape. */
export function endpoint<T>(rule: Rule<T>, run: (input: T, req: Request) => unknown) {
  return async (req: Request): Promise<Response> => {
    if (!allowed(`${rule.name}:${visitor(req)}`, rule.perMinute)) return tooMany();

    let raw: unknown;
    if (req.method === "GET") raw = Object.fromEntries(new URL(req.url).searchParams);
    else {
      const text = await req.text();
      if (text.length > MAX_BODY) return fail(413, "That request is too large.");
      try {
        raw = JSON.parse(text);
      } catch {
        return fail(400, "The request was not valid JSON.");
      }
    }
    const input = rule.schema.safeParse(raw);
    if (!input.success) return fail(400, z.prettifyError(input.error));

    try {
      const data = await run(input.data, req);
      if (data instanceof Response) return data;
      const age = rule.cache;
      return Response.json(data, {
        headers: { "Cache-Control": age ? `public, max-age=${Math.min(age, 300)}, s-maxage=${age}, stale-while-revalidate=${age}` : "no-store", ...(req.method === "GET" ? OPEN : {}) },
      });
    } catch (e) {
      if (e instanceof UserError) return fail(e.status, e.message);
      if (e instanceof RuleBroken) return fail(409, e.message);
      console.error(`[${rule.name}]`, e);
      return fail(500, "Something broke on our side.");
    }
  };
}
