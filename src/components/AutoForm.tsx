"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** A plain filter form that applies itself on change. Without scripts, its button does the same. Empty fields stay out of the address. */
export function AutoForm({ action, children, ...rest }: { action: string } & Omit<React.ComponentProps<"form">, "action">) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const go = (form: HTMLFormElement) => {
    const p = new URLSearchParams([...new FormData(form)].flatMap(([k, v]) => (typeof v === "string" && v.trim() ? [[k, v.trim()]] : [])));
    start(() => router.push(`${action}${p.size ? `?${p}` : ""}`, { scroll: false }));
  };
  return <form action={action} aria-busy={busy} style={busy ? { opacity: 0.6 } : undefined} onSubmit={(e) => { e.preventDefault(); go(e.currentTarget); }} onChange={(e) => { if (e.target instanceof HTMLSelectElement) go(e.currentTarget); }} {...rest}>{children}</form>;
}
