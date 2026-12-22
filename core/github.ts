import { z } from "zod";
import {
  repoPattern,
  slug,
  similar,
  type Detail,
  type Item,
  type Page,
  type Repo,
  type Event,
} from "./model.ts";
const cache = new Map<string, { time: number; etag: string; value: unknown }>(),
  pending = new Map<string, Promise<unknown>>();
let running = 0;
const cooldowns = new Map<string, number>();
export function budget(
  resource: string,
  remaining: number,
  reset: number,
  cost = 1,
) {
  if (
    Number.isFinite(remaining) &&
    Number.isFinite(reset) &&
    remaining < cost &&
    reset > Date.now()
  )
    cooldowns.set(resource, reset);
}

const queue: (() => void)[] = [];
export class RemoteError extends Error {
  status = 502;
}
async function request(path: string, query?: string, variables?: object) {
  const key = JSON.stringify([path, query, variables]),
    old = cache.get(key);
  if (old && Date.now() - old.time < 180000) return old.value;
  if (pending.has(key)) return pending.get(key);
  const resource = query
    ? "graphql"
    : path.startsWith("search/")
      ? "search"
      : "core";
  const until = cooldowns.get(resource) || 0;
  if (Date.now() < until || pending.size >= 80) {
    const error = new RemoteError(
      until > Date.now()
        ? `GitHub quota exhausted. Retry after ${new Date(until).toUTCString()}`
        : "Request queue busy. Retry shortly.",
    );
    error.status = 429;
    throw error;
  }
  const job = (async () => {
    if (running >= 5) await new Promise<void>((resolve) => queue.push(resolve));
    running++;
    try {
      for (let attempt = 0; attempt < 3; attempt++) {
        const headers: Record<string, string> = {
          "User-Agent": "PullCrumbs/0.1",
          Accept: "application/vnd.github+json",
        };
        if (query)
          headers.Authorization = `Bearer ${process.env.PUBLIC_GITHUB_TOKEN}`;
        if (old?.etag) headers["If-None-Match"] = old.etag;
        const r = await fetch(`https://api.github.com/${path}`, {
          headers,
          signal: AbortSignal.timeout(15000),
          ...(query
            ? { method: "POST", body: JSON.stringify({ query, variables }) }
            : {}),
        }).catch(() => null);
        if (!r || r.status >= 500) {
          await new Promise((resolve) =>
            setTimeout(resolve, 250 * 2 ** attempt + Math.random() * 150),
          );
          continue;
        }
        if (r.headers.has("x-ratelimit-remaining"))
          budget(
            resource,
            Number(r.headers.get("x-ratelimit-remaining")),
            Number(r.headers.get("x-ratelimit-reset")) * 1000,
          );
        if (r.headers.has("retry-after"))
          budget(
            resource,
            0,
            Date.now() + Number(r.headers.get("retry-after")) * 1000,
          );
        if (r.status === 304 && old) {
          old.time = Date.now();
          return old.value;
        }
        if (!r.ok) {
          const limit = [403, 429].includes(r.status);
          const e = new RemoteError(
            limit
              ? "GitHub limited this request. Try again " +
                  (r.headers.get("retry-after")
                    ? `in ${r.headers.get("retry-after")} seconds`
                    : r.headers.get("x-ratelimit-reset")
                      ? "after " +
                        new Date(
                          Number(r.headers.get("x-ratelimit-reset")) * 1000,
                        ).toUTCString()
                      : "later") +
                  "."
              : r.status === 404
                ? "No public result found. Check the GitHub address."
                : r.status === 422
                  ? "GitHub could not run that search. Check the username or search terms."
                  : "GitHub could not complete this request.",
          );
          e.status = limit ? 429 : r.status;
          throw e;
        }
        const raw = await r.json();
        const quota = query && raw.data?.rateLimit;
        if (quota)
          budget(
            resource,
            quota.remaining,
            Date.parse(quota.resetAt),
            Math.max(1, quota.cost),
          );
        if (query && raw.errors) throw new RemoteError("GraphQL unavailable.");
        // GraphQL selections are filtered below before shared caching.
        if (!query) {
          const first = cache.keys().next();
          if (cache.size >= 240 && !first.done) cache.delete(first.value);
          cache.set(key, {
            value: raw,
            time: Date.now(),
            etag: r.headers.get("etag") || "",
          });
        }
        return raw;
      }
      throw new RemoteError(
        "GitHub is temporarily unavailable. Retry shortly.",
      );
    } finally {
      running--;
      queue.shift()?.();
    }
  })();
  pending.set(key, job);
  try {
    return await job;
  } finally {
    pending.delete(key);
  }
}
const url = z.string().startsWith("https://github.com/");
const actor = z
  .object({ login: z.string(), type: z.string().optional() })
  .nullish();
const entry = z.object({
  node_id: z.string(),
  number: z.number(),
  title: z.string(),
  html_url: url,
  state: z.string(),
  draft: z.boolean().optional(),
  created_at: z.string(),
  updated_at: z.string(),
  merged_at: z.string().nullish(),
  pull_request: z.object({ merged_at: z.string().nullish() }).optional(),
  user: actor,
  assignees: z.array(actor),
  comments: z.number(),
  labels: z.array(z.object({ name: z.string() })),
  body: z.string().nullish(),
});
function normalize(v: z.infer<typeof entry>): Item {
  const [, , , owner, name, kind] = v.html_url.split("/");
  return {
    id: v.node_id,
    repo: `${owner}/${name}`,
    n: v.number,
    title: v.title,
    url: v.html_url,
    state:
      v.merged_at || v.pull_request?.merged_at
        ? "Merged"
        : v.state === "open"
          ? "Open"
          : "Closed",
    draft: !!v.draft,
    created: v.created_at,
    updated: v.updated_at,
    merged: v.merged_at || v.pull_request?.merged_at || undefined,
    author: v.user?.login || "ghost",
    labels: v.labels.map((l) => l.name),
    comments: v.comments,
    assigned: v.assignees.map((a) => a?.login || "ghost"),
    kind,
  };
}
export const profile = (user: string) =>
  request(`users/${z.string().regex(slug).parse(user)}`).then((v) =>
    z
      .object({
        login: z.string(),
        name: z.string().nullable(),
        bio: z.string().nullable(),
        avatar_url: z
          .string()
          .startsWith("https://avatars.githubusercontent.com/"),
        created_at: z.string(),
        public_repos: z.number(),
        html_url: url,
      })
      .parse(v),
  );
export const historyQuery = `query($login:String!,$cursor:String){user(login:$login){pullRequests(first:50,after:$cursor,orderBy:{field:CREATED_AT,direction:DESC}){pageInfo{hasNextPage endCursor} nodes{id number title url state isDraft createdAt updatedAt mergedAt author{login} repository{nameWithOwner visibility} labels(first:30){nodes{name}} comments{totalCount} assignees(first:30){nodes{login}}}}} rateLimit{remaining cost resetAt}}`;
async function history(user: string, cursor: string): Promise<Page> {
  const connection = z
    .object({
      data: z.object({
        user: z.object({
          pullRequests: z.object({
            pageInfo: z.object({
              hasNextPage: z.boolean(),
              endCursor: z.string().nullable(),
            }),
            nodes: z.array(
              z.object({
                id: z.string(),
                number: z.number(),
                title: z.string(),
                url,
                state: z.string(),
                isDraft: z.boolean(),
                createdAt: z.string(),
                updatedAt: z.string(),
                mergedAt: z.string().nullable(),
                author: actor,
                repository: z.object({
                  visibility: z.string(),
                  nameWithOwner: z.string(),
                }),
                labels: z.object({
                  nodes: z.array(z.object({ name: z.string() })),
                }),
                comments: z.object({ totalCount: z.number() }),
                assignees: z.object({ nodes: z.array(actor) }),
              }),
            ),
          }),
        }),
      }),
    })
    .parse(
      await request("graphql", historyQuery, {
        login: user,
        cursor: cursor.slice(2) || null,
      }),
    ).data.user.pullRequests;
  return {
    source: "GitHub GraphQL",
    at: new Date().toISOString(),
    next: connection.pageInfo.hasNextPage
      ? `g:${connection.pageInfo.endCursor}`
      : undefined,
    items: connection.nodes
      .filter((n) => n.repository.visibility === "PUBLIC")
      .map((n) => ({
        id: n.id,
        n: n.number,
        title: n.title,
        url: n.url,
        state:
          n.state === "MERGED"
            ? "Merged"
            : n.state === "OPEN"
              ? "Open"
              : "Closed",
        draft: n.isDraft,
        repo: n.repository.nameWithOwner,
        created: n.createdAt,
        updated: n.updatedAt,
        merged: n.mergedAt || undefined,
        author: n.author?.login || user,
        labels: n.labels.nodes.map((x) => x.name),
        comments: n.comments.totalCount,
        assigned: n.assignees.nodes.map((x) => x?.login || "ghost"),
        kind: "pull",
      })),
  };
}
export const searchInput = z.object({
  mode: z.enum([
    "pulls",
    "issues",
    "assigned",
    "commented",
    "reviews",
    "requested",
    "discover",
    "related",
    "repo",
    "open",
  ]),
  user: z.string().regex(slug).optional(),
  repo: z.string().regex(repoPattern).optional(),
  cursor: z.string().max(500).default(""),
  q: z.string().max(180).default(""),
  language: z.string().max(30).default(""),
  label: z.string().max(60).default(""),
});
export async function search(
  input: z.input<typeof searchInput>,
): Promise<Page> {
  const { mode, user, repo, cursor, q, language, label } =
    searchInput.parse(input);
  if (!user && !["discover", "related", "repo"].includes(mode))
    throw Error("Username required");
  if (["related", "repo"].includes(mode) && !repo)
    throw Error("Repository required");
  let warning = "";
  if (
    mode === "pulls" &&
    user &&
    !repo &&
    process.env.PUBLIC_GITHUB_TOKEN &&
    (!cursor || cursor.startsWith("g:"))
  ) {
    try {
      return await history(user, cursor);
    } catch (e) {
      if (cursor) throw e;
      warning = "GraphQL unavailable. Showing search results.";
    }
  }
  const [pageKey, before, initial] = cursor.split("|");
  if (before) {
    z.iso.datetime().parse(before);
    z.coerce.number().int().positive().parse(initial);
  }
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(20)
    .parse(pageKey || 1);
  const terms = {
    pulls: `type:pr author:${user}`,
    open: `type:pr is:open author:${user}`,
    issues: `type:issue author:${user}`,
    assigned: `type:issue assignee:${user}`,
    commented: `type:issue commenter:${user}`,
    reviews: `type:pr reviewed-by:${user}`,
    requested: `type:pr is:open review-requested:${user}`,
    discover: "type:issue is:open no:assignee archived:false",
    related: "",
    repo: "type:pr",
  }[mode];
  const clean = (s: string) => s.replace(/[^\p{L}\d ._+#-]/gu, " ").trim();
  const keywords =
    mode === "related"
      ? similar(q, q)
          .sort((a, b) => b.length - a.length)
          .slice(0, 3)
          .map((w) => `(${w} repo:${repo})`)
          .join(" OR ")
      : clean(q);
  const query = [
    terms,
    before && mode === "pulls" ? `created:<=${before}` : "",
    repo ? `repo:${repo}` : "",
    keywords,
    language ? `language:"${clean(language)}"` : "",
    label ? `label:"${clean(label)}"` : "",
    "is:public",
  ]
    .filter(Boolean)
    .join(" ");
  const result = z
    .object({
      items: z.array(entry),
      total_count: z.number(),
      incomplete_results: z.boolean(),
    })
    .parse(
      await request(
        "search/issues?q=" +
          encodeURIComponent(query) +
          "&per_page=50&page=" +
          page +
          "&sort=" +
          (mode === "pulls" ? "created" : "updated") +
          "&order=desc",
      ),
    );
  const total = result.total_count;
  if (result.incomplete_results)
    warning += " GitHub returned incomplete results.";
  let next =
    page * 50 < Math.min(total, 1000)
      ? [page + 1, ...(before ? [before, initial] : [])].join("|")
      : undefined;
  if (total > 1000 && mode !== "pulls")
    warning += " Search covers the first 1,000 results.";
  if (total > 1000 && mode === "pulls" && page === 20) {
    const last = result.items.at(-1)?.created_at;
    if (last && last !== before) next = [1, last, initial || total].join("|");
    else
      warning +=
        " Search could not move beyond this timestamp. Use public GraphQL for full history.";
  }
  return {
    source: "GitHub Search",
    items: result.items
      .map(normalize)
      .filter(
        (i) =>
          mode !== "related" || i.repo.toLowerCase() === repo?.toLowerCase(),
      ),
    total: initial ? Number(initial) : total,
    next,
    warning,
    at: new Date().toISOString(),
  };
}
export async function repository(repo: string): Promise<Repo> {
  const path = `repos/${z.string().regex(repoPattern).parse(repo)}`;
  const data = z
    .object({
      private: z.literal(false),
      full_name: z.string(),
      description: z.string().nullable(),
      language: z.string().nullable(),
      stargazers_count: z.number(),
      forks_count: z.number(),
      pushed_at: z.string().nullable(),
      archived: z.boolean(),
      default_branch: z.string(),
      topics: z.array(z.string()),
      license: z.object({ name: z.string().nullable() }).nullable(),
    })
    .parse(await request(path));
  const files = await request(`${path}/community/profile`)
    .then(
      (v) =>
        z
          .object({
            files: z.record(
              z.string(),
              z
                .object({ html_url: z.string().nullable().optional() })
                .nullable(),
            ),
          })
          .parse(v).files,
    )
    .catch(() => undefined);
  return {
    ...data,
    language: data.language || "Unknown",
    description: data.description || "",
    pushed_at: data.pushed_at || "",
    license: data.license?.name ? { name: data.license.name } : undefined,
    guidelines: files?.contributing?.html_url || undefined,
    readme: files?.readme?.html_url || undefined,
    conduct: files?.code_of_conduct?.html_url || undefined,
  };
}
export async function detail(
  repo: string,
  n: number,
  kind = "pull",
): Promise<Detail> {
  const root = `repos/${z.string().regex(repoPattern).parse(repo)}`,
    pr = kind === "pull",
    path =
      root +
      (pr ? "/pulls/" : "/issues/") +
      z.number().int().positive().parse(n);
  const v = entry
    .extend({
      head: z
        .object({ ref: z.string(), sha: z.string(), repo: z.unknown() })
        .optional(),
      base: z.object({ ref: z.string() }).optional(),
      mergeable: z.boolean().nullable().optional(),
      changed_files: z.number().optional(),
      additions: z.number().optional(),
      deletions: z.number().optional(),
      commits: z.number().optional(),
      requested_reviewers: z.array(actor).optional(),
    })
    .parse(await request(path));
  const d: Detail = {
    item: normalize(v),
    body: v.body || "",
    branch: v.head?.ref,
    base: v.base?.ref,
    sha: v.head?.sha,
    files: v.changed_files,
    plus: v.additions,
    minus: v.deletions,
    commits: v.commits,
    conflict: v.mergeable === null ? undefined : v.mergeable === false,
    missing: v.head?.repo === null,
    checks: [],
    events: [],
    warnings: [],
    requested: v.requested_reviewers?.map((r) => r?.login || "ghost") || [],
  };
  async function pages<T>(
    label: string,
    fetchPage: (page: number) => Promise<{ rows: T[]; more?: boolean }>,
  ) {
    const all: T[] = [];
    for (let page = 1; page <= 10; page++) {
      try {
        const { rows, more } = await fetchPage(page);
        all.push(...rows);
        if (!(more ?? rows.length === 100)) return all;
      } catch (e) {
        if (!all.length) throw e;
        break;
      }
    }
    d.warnings.push(`${label} incomplete after ${all.length} entries`);
    return all;
  }
  async function events(suffix: string) {
    const rows = await pages(suffix, async (page) => {
      const a = z
        .array(
          z.object({
            user: actor,
            html_url: url,
            body: z.string().nullish(),
            submitted_at: z.string().nullish(),
            created_at: z.string().optional(),
            state: z.string().optional(),
          }),
        )
        .parse(await request(`${suffix}?per_page=100&page=${page}`));
      return { rows: a };
    });
    for (const e of rows) {
      const event: Event = {
        by: e.user?.login || "ghost",
        bot: e.user?.type === "Bot",
        url: e.html_url,
        date: e.submitted_at || e.created_at || "",
        body: (e.body || "").slice(0, 4000),
        state: e.state || "Comment",
      };
      d.events.push(event);
    }
  }
  async function checks() {
    const base = `${root}/commits/${v.head?.sha}`;
    const checks = await pages("Check runs", async (page) => {
      const runs = z
        .object({
          total_count: z.number(),
          check_runs: z.array(
            z.object({
              name: z.string(),
              conclusion: z.string().nullable(),
              status: z.string(),
              html_url: url,
            }),
          ),
        })
        .parse(await request(`${base}/check-runs?per_page=100&page=${page}`));
      return { rows: runs.check_runs, more: runs.total_count > page * 100 };
    });
    d.checks = checks.map((c) => ({
      name: c.name,
      state: c.conclusion || c.status,
      url: c.html_url,
    }));
  }
  async function statuses() {
    const statusRows = await pages("Commit statuses", async (page) => {
      const combined = z
        .object({
          statuses: z.array(
            z.object({ context: z.string(), state: z.string() }),
          ),
        })
        .parse(
          await request(
            `${root}/commits/${v.head?.sha}/status?per_page=100&page=${page}`,
          ),
        );
      return { rows: combined.statuses };
    });
    return statusRows.map((c) => ({
      name: c.context,
      state: c.state,
      url: `${d.item.url}/checks`,
    }));
  }
  const tasks: Record<string, Promise<unknown>> = {};
  if (!pr)
    tasks.timeline = request(`${path}/timeline?per_page=100`).then((raw) => {
      const events = z
        .array(z.object({ event: z.string(), source: z.unknown().optional() }))
        .parse(raw);
      if (events.length === 100)
        d.warnings.push("First 100 timeline events only.");
      d.references = [];
      for (const event of events) {
        if (event.event !== "cross-referenced") continue;
        const result = z
          .object({
            issue: z.object({
              title: z.string(),
              html_url: url,
              state: z.string(),
              pull_request: z.object({ merged_at: z.string().nullish() }),
            }),
          })
          .safeParse(event.source);
        if (result.success) {
          const i = result.data.issue;
          if (!d.references.some((r) => r.url === i.html_url))
            d.references.push({
              title: i.title,
              url: i.html_url,
              state: i.pull_request.merged_at ? "merged" : i.state,
            });
        }
      }
    });
  if (v.comments) tasks.discussion = events(`${root}/issues/${n}/comments`);
  if (pr) {
    tasks.reviews = events(`${path}/reviews`);
    tasks.inline = events(`${path}/comments`);
    tasks.checks = checks();
    const status = statuses();
    tasks.status = status;
    if (process.env.PUBLIC_GITHUB_TOKEN) {
      const [owner, name] = repo.split("/");
      tasks.threads = (async () => {
        let after: string | null = null;
        const links: string[] = [];
        for (let page = 1; page <= 10; page++) {
          const raw: unknown = await request(
            "graphql",
            "query($owner:String!,$name:String!,$n:Int!,$after:String){repository(owner:$owner,name:$name){visibility pullRequest(number:$n){reviewThreads(first:100,after:$after){pageInfo{hasNextPage endCursor} nodes{isResolved comments(first:1){nodes{url}}}}}}}",
            { owner, name, n, after },
          );
          const data = z
            .object({
              data: z.object({
                repository: z.object({
                  visibility: z.literal("PUBLIC"),
                  pullRequest: z.object({
                    reviewThreads: z.object({
                      pageInfo: z.object({
                        hasNextPage: z.boolean(),
                        endCursor: z.string().nullable(),
                      }),
                      nodes: z.array(
                        z.object({
                          isResolved: z.boolean(),
                          comments: z.object({
                            nodes: z.array(z.object({ url })),
                          }),
                        }),
                      ),
                    }),
                  }),
                }),
              }),
            })
            .parse(raw);
          const connection = data.data.repository.pullRequest.reviewThreads;
          links.push(
            ...connection.nodes.flatMap((t) =>
              t.isResolved ? [] : t.comments.nodes.map((c) => c.url),
            ),
          );
          if (!connection.pageInfo.hasNextPage) {
            d.unresolved = links;
            return;
          }
          after = connection.pageInfo.endCursor;
          if (!after) break;
        }
        d.unresolved = links;
        d.warnings.push("Incomplete review threads");
      })();
    }
  }
  await Promise.all(
    Object.entries(tasks).map(async ([key, p]) => {
      try {
        await p;
      } catch {
        d.warnings.push(`${key} unavailable`);
      }
    }),
  );
  if (pr)
    d.checks.push(
      ...(await (tasks.status as Promise<Detail["checks"]>).catch(() => [])),
    );
  d.events.sort((a, b) => a.date.localeCompare(b.date));
  return d;
}
export async function changedFiles(repo: string, n: number) {
  const path =
    "repos/" +
    z.string().regex(repoPattern).parse(repo) +
    "/pulls/" +
    z.number().int().positive().parse(n) +
    "/files?per_page=100";
  const files = z
    .array(
      z.object({
        filename: z.string(),
        status: z.string(),
        additions: z.number(),
        deletions: z.number(),
      }),
    )
    .parse(await request(path));
  return { files };
}
export async function publicReviews(repo: string, n: number) {
  const endpoint = `repos/${z.string().regex(repoPattern).parse(repo)}/pulls/${z.number().int().positive().parse(n)}/reviews?per_page=100&page=1`;
  return z
    .array(
      z.object({
        user: actor,
        submitted_at: z.string().nullish(),
        author_association: z.string().optional(),
        html_url: url,
      }),
    )
    .parse(await request(endpoint));
}
