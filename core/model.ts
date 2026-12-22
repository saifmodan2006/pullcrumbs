export const slug = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
export const repoPattern =
  /^[a-z\d][a-z\d-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/i;
export function destination(input: string, personal = false) {
  const v = input
    .trim()
    .replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, "")
    .split(/[?#]/)[0]
    .replace(/\/$/, "")
    .replace(/^@/, "");
  if (slug.test(v)) return `/${personal ? "w" : "u"}/${v}`;
  const [owner, name, kind, num, ...rest] = v.split("/");
  if (
    repoPattern.test(`${owner}/${name || ""}`) &&
    !rest.length &&
    (!kind || (/^(pull|issues?)$/.test(kind) && /^\d{1,10}$/.test(num)))
  )
    return (
      "/repo/" +
      owner +
      "/" +
      name +
      (kind ? `/${kind.replace("issues", "issue")}/${num}` : "")
    );
  throw Error(
    "Enter a GitHub username, repository, pull request or issue URL.",
  );
}
export type Item = {
  id: string;
  repo: string;
  n: number;
  title: string;
  url: string;
  state: string;
  draft: boolean;
  created: string;
  updated: string;
  merged?: string;
  author: string;
  labels: string[];
  comments: number;
  assigned: string[];
  kind: string;
};
export type Profile = {
  login: string;
  name: string | null;
  bio: string | null;
  avatar_url: string;
  created_at: string;
  public_repos: number;
  html_url: string;
};
export type Page = {
  items: Item[];
  total?: number;
  next?: string;
  warning?: string;
  at: string;
  source: string;
};
export type Event = {
  by: string;
  body: string;
  url: string;
  date: string;
  state: string;
  bot: boolean;
};
export type Detail = {
  item: Item;
  body: string;
  branch?: string;
  base?: string;
  sha?: string;
  files?: number;
  plus?: number;
  minus?: number;
  commits?: number;
  conflict?: boolean;
  missing?: boolean;
  checks: { name: string; state: string; url: string }[];
  events: Event[];
  warnings: string[];
  requested: string[];
  unresolved?: string[];
  references?: { title: string; url: string; state: string }[];
};
export type Repo = {
  full_name: string;
  description: string;
  language: string;
  stargazers_count: number;
  forks_count: number;
  pushed_at: string;
  archived: boolean;
  default_branch: string;
  topics: string[];
  license?: { name: string };
  guidelines?: string;
  readme?: string;
  conduct?: string;
};
export const age = (date: string) =>
  Math.max(0, Math.floor((Date.now() - Date.parse(date)) / 86400000));
export function signals(i: Item, d?: Detail, days = 14) {
  const reasons: { reason: string; action: string; url: string }[] = [];
  const add = (reason: string, action: string, url = i.url) =>
    reasons.push({ reason, action, url });
  if (i.state !== "Open") return reasons;
  if (d) {
    for (const check of d.checks)
      if (
        [
          "failure",
          "timed_out",
          "error",
          "action_required",
          "startup_failure",
        ].includes(check.state)
      )
        add(
          `${check.name} failed`,
          "Inspect the latest run and reproduce the failure",
          check.url,
        );
    if (d.conflict)
      add(
        "Merge conflict",
        "Compare the base and head branches",
        `${i.url}/files`,
      );
    if (d.missing)
      add(
        "Source repository unavailable",
        "Check whether the branch can be restored",
      );
    const latest = new Map<string, Event>();
    let question: Event | undefined;
    for (const e of d.events) {
      if (e.bot) continue;
      if (e.by === i.author) question = undefined;
      else if (e.body.includes("?")) question = e;
      if (["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(e.state))
        latest.set(e.by, e);
    }
    for (const e of latest.values())
      if (e.state === "CHANGES_REQUESTED")
        add(
          `@${e.by} requested changes`,
          "Review the feedback and update your branch",
          e.url,
        );
    if (question)
      add(
        `Possible unanswered question from @${question.by}`,
        "Check the discussion before replying",
        question.url,
      );
    for (const url of d.unresolved || [])
      add("Unresolved thread", "Read the review conversation", url);
    if (
      !reasons.length &&
      [...latest.values()].some((e) => e.state === "APPROVED")
    )
      add(
        "Approval recorded",
        "Confirm required checks and outstanding reviews",
      );
  }
  if (age(i.updated) >= days)
    add(
      `${age(i.updated)} days without an update`,
      i.draft
        ? "Resume the draft and check outstanding work"
        : "Check whether the change is still needed",
    );
  else if (i.draft)
    add("Draft", "Review the remaining work before requesting review");
  return reasons;
}
export function groups(items: Item[]) {
  return Object.entries(
    Object.groupBy(items, (i) => i.repo) as Record<string, Item[]>,
  ).sort((a, b) => b[1].length - a[1].length);
}
export function stats(items: Item[], login: string) {
  const repos = groups(items),
    merged = items.filter((i) => i.state === "Merged").length,
    closed = items.filter((i) => i.state === "Closed").length,
    own = repos.filter(
      ([r]) => r.split("/")[0].toLowerCase() === login.toLowerCase(),
    ).length;
  return {
    pulls: items.length,
    repositories: repos.length,
    external: repos.length - own,
    own,
    open: items.length - merged - closed,
    merged,
    closed,
    drafts: items.filter((i) => i.draft).length,
    mergeRate:
      closed + merged
        ? `${Math.round((100 * merged) / (closed + merged))}%`
        : "—",
  };
}
export function similar(a: string, b: string) {
  const words = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .match(/[\p{L}\d_]{3,}/gu)
        ?.filter(
          (w) =>
            !["the", "and", "for", "from", "with", "that", "this"].includes(w),
        ),
    );
  return [...words(a)].filter((w) => words(b).has(w));
}
export function report(items: Item[], format: string) {
  const rows = items.map(({ repo, n, title, state, url, updated }) => ({
    repo,
    n,
    title,
    state,
    url,
    updated,
  }));
  if (format === "json") return JSON.stringify(rows, null, 2);
  if (format === "md")
    return rows
      .map(
        (r) =>
          "- [" +
          r.repo +
          " #" +
          r.n +
          "](" +
          r.url +
          ") · " +
          r.state +
          " · " +
          r.title.replace(/[<>[\]]/g, ""),
      )
      .join("\n");
  return [
    "repo,number,title,state,url,updated",
    ...rows.map((r) =>
      Object.values(r)
        .map(
          (v) =>
            '"' +
            String(v)
              .replace(/^[\s]*[=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    ),
  ].join("\r\n");
}
