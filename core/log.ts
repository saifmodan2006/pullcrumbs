import { z } from "zod";
import { type Item, type Detail, signals } from "./model.ts";
export const logEntry = z.object({
  id: z.string(),
  url: z.string().startsWith("https://github.com/"),
  title: z.string(),
  at: z.string(),
  action: z.string(),
  evidence: z.array(z.string()),
});
export type LogEntry = z.infer<typeof logEntry>;
export function append(
  history: LogEntry[],
  i: Item,
  action: string,
  evidence: string[] = [],
) {
  const previous = history.find((e) => e.id === i.id);
  if (
    previous?.action === action &&
    previous.url === i.url &&
    previous.evidence.join("|") === evidence.join("|")
  )
    return history;
  return [
    {
      id: i.id,
      url: i.url,
      title: i.title,
      at: new Date().toISOString(),
      action,
      evidence,
    },
    ...history,
  ].slice(0, 300);
}
export function reconcile(
  history: LogEntry[],
  items: Item[],
  days: number,
  details: Record<string, Detail>,
) {
  let next = history;
  for (const i of items) {
    const d = details[i.url];
    const fresh = d?.item.updated === i.updated ? d : undefined;
    const prior = next.find((e) => e.id === i.id);
    if (i.state !== "Open") {
      if (prior && prior.action !== i.state) next = append(next, i, i.state);
      continue;
    }
    const why = signals(i, fresh, days).map((r) =>
      r.reason.replace(/^\d+ days/, "Multiple days"),
    );
    if (
      why.length &&
      (!prior ||
        (fresh && prior.action !== "Dismissed" && prior.action !== "Resumed"))
    )
      next = append(next, i, "Detected", why);
    else if (
      prior &&
      prior.action !== "Dismissed" &&
      !why.length &&
      fresh &&
      !fresh.warnings.length &&
      (!prior.evidence.includes("Unresolved thread") || fresh.unresolved)
    )
      next = append(next, i, "No current signal");
  }
  return next;
}
