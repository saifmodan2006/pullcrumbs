import { age, type Item } from "./model.ts";
export function priorities(history: Item[], issues: Item[]) {
  const repos = new Set(history.map((i) => i.repo));
  const owners = new Set(history.map((i) => i.repo.split("/")[0]));
  const merged = new Set(history.filter((i) => i.merged).map((i) => i.repo));
  return issues
    .map((item) => {
      const reasons = [];
      let score = 0;
      if (merged.has(item.repo)) {
        score += 6;
        reasons.push("Merged here before");
      } else if (repos.has(item.repo)) {
        score += 4;
        reasons.push("Contributed here before");
      } else if (owners.has(item.repo.split("/")[0])) {
        score += 2;
        reasons.push("Familiar owner");
      }
      if (!item.assigned.length) {
        reasons.push("No listed assignee");
        score++;
      }
      if (age(item.updated) < 14) {
        reasons.push("Recently updated");
        score++;
      }
      return { item, score, reasons };
    })
    .sort((a, b) => b.score - a.score);
}
export function calendar(items: Item[], today = new Date()) {
  const counts = Object.groupBy(items, (i) => i.created.slice(0, 10));
  return Array.from({ length: 182 }, (_, index) => {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() + index - 181);
    const date = d.toISOString().slice(0, 10);
    return { date, rows: counts[date] || [] };
  });
}
