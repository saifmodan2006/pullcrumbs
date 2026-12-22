import { detail, repository, search, profile } from "./github.ts";
import { signals, stats, groups, age, report, similar } from "./model.ts";
export const actions = {
  get_contribution_summary: "scan",
  list_authored_pull_requests: "prs",
  list_contributed_repositories: "repos",
  get_repository_history: "history",
  get_pull_request_context: "resume",
  find_forgotten_prs: "forgotten",
  get_pending_actions: "pending",
  get_failed_checks: "failed",
  get_unresolved_reviews: "unresolved",
  find_related_issues: "related",
  discover_contribution_opportunities: "opportunities",
  get_repository_health: "health",
  generate_contribution_report: "report",
  get_gsoc_progress: "gsoc",
  get_contribution_timeline: "timeline",
};
export async function run(
  command: string,
  options: {
    user?: string;
    repo?: string;
    number?: number;
    q?: string;
    cursor?: string;
    days?: number;
    state?: string;
    external?: boolean;
    weekly?: boolean;
    pages?: number;
  },
) {
  const { user, repo, number, q, cursor, days } = options;
  if (command === "resume" && repo && number) {
    const d = await detail(repo, number);
    return {
      item: d.item,
      signals: signals(d.item, d, days),
      checks: d.checks.slice(0, 20),
      events: d.events
        .slice(-8)
        .map((e) => ({ ...e, body: e.body.slice(0, 600) })),
      warnings: d.warnings,
      checkout: `gh pr checkout ${number} --repo ${repo}`,
    };
  }
  if (command === "health" && repo)
    return { ...(await repository(repo)), url: `https://github.com/${repo}` };
  if (command === "profile" && user) return profile(user);
  if (!user && !["opportunities", "related"].includes(command))
    throw Error("Supply a GitHub username.");
  if (
    ["health", "history", "resume", "related", "gsoc"].includes(command) &&
    !repo
  )
    throw Error("Supply owner/repo.");
  if (command === "resume") throw Error("Supply a pull request number.");
  if (command === "related" && !q) throw Error("Supply a search phrase.");
  const mode =
    command === "opportunities"
      ? "discover"
      : command === "related"
        ? "related"
        : command === "issues"
          ? "issues"
          : command === "reviews"
            ? "reviews"
            : [
                  "failed",
                  "pending",
                  "today",
                  "unresolved",
                  "forgotten",
                ].includes(command)
              ? "open"
              : "pulls";
  const args = {
    mode,
    user,
    repo,
    q,
    cursor,
    label: mode === "discover" && !q ? "good first issue" : "",
  } as const;
  const pages = options.pages ?? 1;
  if (!Number.isInteger(pages) || pages < 1 || pages > 100)
    throw Error("Use between 1 and 100 pages.");
  const first = await search(args);
  const { items: initial, ...coverage } = first;
  const unique = new Map(initial.map((i) => [i.id, i]));
  for (let page = 1; page < pages && coverage.next; page++) {
    try {
      const result = await search({ ...args, cursor: coverage.next });
      for (const item of result.items) unique.set(item.id, item);
      coverage.next = result.next;
      coverage.warning = coverage.warning || result.warning;
    } catch {
      coverage.warning =
        "Partial history. Retry from the supplied next cursor.";
      break;
    }
  }
  const items = Array.from(unique.values());
  const login = user || "";
  const rows = items.filter(
    (i) =>
      (!options.external ||
        i.repo.split("/")[0].toLowerCase() !== login.toLowerCase()) &&
      (!options.state ||
        i.state.toLowerCase() === options.state.toLowerCase()) &&
      (!options.weekly || age(i.updated) < 7),
  );
  const meta = { ...coverage, loaded: items.length };
  if (command === "scan") return { ...meta, ...stats(rows, login) };
  if (command === "repos")
    return {
      ...meta,
      repositories: groups(rows).map(([name, list]) => ({
        name,
        url: `https://github.com/${name}`,
        prs: list.length,
        merged: stats(list, login).merged,
      })),
    };
  if (command === "related")
    return {
      ...meta,
      matches: rows
        .map((i) => ({
          url: i.url,
          title: i.title,
          words: similar(q || "", i.title),
        }))
        .filter((i) => i.words.length)
        .sort((a, b) => b.words.length - a.words.length),
    };
  if (command === "report" || command === "gsoc")
    return {
      ...meta,
      summary: stats(rows, login),
      markdown: report(rows, "md"),
    };
  if (command === "forgotten")
    return {
      ...meta,
      rows: rows.filter((i) => age(i.updated) >= (days || 14)),
    };
  if (["failed", "pending", "today", "unresolved"].includes(command)) {
    const inspected = [];
    for (const i of rows.slice(0, 3)) {
      const d = await detail(i.repo, i.n);
      const reasons = signals(i, d, days).filter((r) =>
        command === "failed"
          ? r.reason.endsWith("failed")
          : command === "unresolved"
            ? /requested|question|thread/.test(r.reason)
            : true,
      );
      inspected.push({
        url: i.url,
        title: i.title,
        reasons,
        warnings: d.warnings,
        threadCoverage: d.unresolved
          ? d.warnings.includes("Incomplete review threads")
            ? "partial"
            : "all returned pages"
          : "unknown",
      });
    }
    return {
      ...meta,
      inspected,
      coverage:
        "First three matching open PRs on this page. Inspect any other PR with resume.",
    };
  }
  return {
    ...meta,
    rows: rows.map((i) => ({ ...i, labels: i.labels.slice(0, 10) })),
  };
}
