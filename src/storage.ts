import { logEntry } from "../core/log.ts";
import { get, set, del } from "idb-keyval";
import { useState, useEffect } from "react";
import { z } from "zod";
const schema = z.object({
  history: z.array(logEntry).max(300).default([]),
  days: z.number().min(1).max(3650).default(14),
  entries: z.record(z.string(), z.record(z.string(), z.string())).default({}),
  fields: z.record(z.string(), z.string()).default({}),
});
export type Store = z.infer<typeof schema>;
export function usePrivate(user: string) {
  const key = `pc:${user.toLowerCase()}`;
  const [store, update] = useState<Store>(),
    [pending, setPending] = useState(0),
    [error, fail] = useState("");
  useEffect(() => {
    if (user)
      get(key)
        .then((v) => update(schema.parse(v || {})))
        .catch(() => fail("Private storage unavailable."));
  }, [key, user]);
  function save(v: unknown) {
    try {
      if (!user) return;
      const next = schema.parse(v);
      update(next);
      setPending((n) => n + 1);
      set(key, next)
        .catch(() => fail("Cannot save to this browser."))
        .finally(() => setPending((n) => n - 1));
    } catch {
      fail("Invalid backup. Import a PullCrumbs JSON backup.");
    }
  }
  return {
    store,
    saving: pending > 0,
    error,
    save,
    erase: async () => {
      await del(key);
      location.href = "/";
    },
    edit: (id: string, k: string, v: string) =>
      save({
        ...store,
        entries: { ...store?.entries, [id]: { ...store?.entries[id], [k]: v } },
      }),
    field: (k: string, v: string) =>
      save({ ...store, fields: { ...store?.fields, [k]: v } }),
  };
}
export type Private = ReturnType<typeof usePrivate>;
export function snoozed(i: { updated: string }, e: Record<string, string>) {
  return (
    e.archive === "yes" ||
    !!(e.until && Date.parse(e.until) > Date.now()) ||
    e.activity === i.updated
  );
}
