import { signals, type Item, type Detail } from "./model.ts";

export function priority(item: Item, detail?: Detail, days = 14) {
  const i = detail?.item || item;
  if (i.state !== "Open") return { label: "Completed", rank: 0 };
  const reasons = signals(i, detail, days);
  const has = (suffix: string) =>
    reasons.some((r) => r.reason.endsWith(suffix));
  if (has("requested changes") || has("Merge conflict") || has("failed"))
    return { label: "High priority", rank: 4 };
  if (
    has("Unresolved thread") ||
    reasons.some((r) => r.reason.startsWith("Possible unanswered")) ||
    i.draft
  )
    return { label: "Review when available", rank: 3 };
  if (
    detail?.checks.some((c) =>
      ["queued", "in_progress", "pending", "waiting"].includes(c.state),
    )
  )
    return { label: "Waiting for automation", rank: 1 };
  if (detail?.requested.length)
    return { label: "Review requested from others", rank: 1 };
  if (reasons.length) return { label: "Review when available", rank: 2 };
  return { label: detail ? "No action identified" : "Unchecked", rank: 0 };
}

export function context(d: Detail) {
  const feedback = d.events
    .filter((e) => !e.bot && e.by !== d.item.author && e.body.trim())
    .at(-1);
  const issues = [
    ...new Set(
      [...d.body.matchAll(/(?:^|\s)#([1-9]\d{0,9})\b/g)].map((m) => m[1]),
    ),
  ].slice(0, 10);
  return { feedback, issues };
}
