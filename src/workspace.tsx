import { useEffectEvent } from "react";
import { reconcile, append } from "../core/log.ts";
import { RecoveryLog } from "./log";
import { priority } from "../core/recovery.ts";
import { useState, useCallback, useEffect, useRef } from "react";
import {
  RefreshCw,
  ArrowUpRight,
  Copy,
  Sun,
  History,
  FolderGit2,
  GitPullRequest,
  ChartNoAxesColumn,
  BookOpen,
  Bookmark,
  FileText,
  Settings2,
  CircleDot,
  Compass,
  GraduationCap,
  MessagesSquare,
  ListFilter,
  UserRound,
  BriefcaseBusiness,
} from "lucide-react";
import {
  signals,
  age,
  groups,
  stats,
  slug,
  type Detail,
  type Profile,
  type Page,
  type Item,
} from "../core/model.ts";
import { api, Rows, Lookup, Modal, Message, useApi } from "./common";
import { Inbox, useDigest } from "./inbox";
import { Personal, Inspector } from "./detail";
import { usePrivate, snoozed } from "./storage";
import { Explore, Analytics, Reports, Planner, Settings } from "./tools";
const sections: Record<string, typeof Sun> = {
  Overview: UserRound,
  Today: Sun,
  Inbox: MessagesSquare,
  Recovery: History,
  "Pull requests": GitPullRequest,
  Repositories: FolderGit2,
  Issues: CircleDot,
  Reviews: MessagesSquare,
  Discover: Compass,
  Analytics: ChartNoAxesColumn,
  Portfolio: BriefcaseBusiness,
  Collections: Bookmark,
  Journal: BookOpen,
  GSoC: GraduationCap,
  Reports: FileText,
  Settings: Settings2,
};
const pub = [
  "Overview",
  "Pull requests",
  "Repositories",
  "Analytics",
  "Portfolio",
];
function useHistoryLoader(user: string) {
  const [page, set] = useState<Page>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const load = useCallback(
    async (previous?: Page) => {
      abort.current?.abort();
      const c = new AbortController();
      abort.current = c;
      wait(true);
      fail("");
      try {
        const data = await api<Page>(
          "search",
          { user, mode: "pulls", cursor: previous?.next || "" },
          c.signal,
        );
        const items = [
          ...new Map(
            [...(previous?.items || []), ...data.items].map((i) => [i.id, i]),
          ).values(),
        ];
        const next = {
          ...data,
          items,
          warning: [
            ...new Set([previous?.warning, data.warning].filter(Boolean)),
          ].join(" "),
        };
        set(next);
        try {
          sessionStorage.setItem(`history:${user}`, JSON.stringify(next));
        } catch {}
      } catch (e) {
        if (!c.signal.aborted) fail((e as Error).message);
      } finally {
        if (!c.signal.aborted) wait(false);
      }
    },
    [user],
  );
  useEffect(() => {
    const cached = JSON.parse(
      sessionStorage.getItem(`history:${user}`) || "null",
    );
    if (cached && Date.now() - Date.parse(cached.at) < 180000) set(cached);
    else load();
    return () => abort.current?.abort();
  }, [user, load]);
  return { page, error, busy, load };
}
export function Workspace({
  user,
  view,
  personal,
}: {
  user: string;
  view: string;
  personal: boolean;
}) {
  if (!slug.test(user))
    return (
      <main className="narrow paper">
        Invalid GitHub username.
        <Lookup />
      </main>
    );
  const key =
    Object.keys(sections).find(
      (s) =>
        s.toLowerCase() ===
        view.toLowerCase().replace("pulls", "pull requests"),
    ) || "Overview";
  return (
    <Body
      user={user}
      personal={personal}
      view={!personal && !pub.includes(key) ? "Overview" : key}
    />
  );
}
function Body({
  user,
  view,
  personal,
}: {
  user: string;
  view: string;
  personal: boolean;
}) {
  const base = `${(personal ? "/w/" : "/u/") + user}/`,
    params = new URLSearchParams(location.search);
  const p = usePrivate(personal ? user : ""),
    profile = useApi<Profile>("profile", { user }),
    h = useHistoryLoader(user);
  const [selected, choose] = useState<Item>(),
    [details, save] = useState<Record<string, Detail>>(() => {
      if (!personal) return {};
      try {
        const data = JSON.parse(
          sessionStorage.getItem(`checks:${user}`) || "null",
        );
        return data && Date.now() - data.at < 180000 ? data.details : {};
      } catch {
        return {};
      }
    }),
    [error, fail] = useState(""),
    [scanning, scan] = useState(false);
  const [expanded, expand] = useState<Record<string, boolean>>({});
  const [filter, set] = useState(params.get("state") || "All"),
    [scope, limit] = useState(params.get("scope") || "Any owner"),
    [q, query] = useState(params.get("q") || ""),
    [sort, order] = useState("Recent"),
    [signal, reason] = useState(params.get("signal") || "");
  const [message, say] = useState("");
  const items = h.page?.items || [],
    entries = p.store?.entries || {},
    days = p.store?.days || 14;
  useDigest(user, p, items);
  const entry = (i: Item) => entries[i.url] || {};
  const why = (i: Item) =>
    signals(details[i.url]?.item || i, details[i.url], days);
  async function read(i: Item) {
    const d = await api<Detail>("detail", {
      repo: i.repo,
      n: String(i.n),
      kind: i.kind,
    });
    save((old) => ({ ...old, [i.url]: d }));
    if (personal) {
      try {
        const key = `checks:${user}`;
        const old = JSON.parse(sessionStorage.getItem(key) || "null");
        const at = old?.at || Date.now();
        const current = Date.now() - at < 180000;
        const list = { ...(current ? old?.details : {}), [i.url]: d };
        sessionStorage.setItem(
          key,
          JSON.stringify({
            at: current ? at : Date.now(),
            details: Object.fromEntries(Object.entries(list).slice(-12)),
          }),
        );
      } catch {}
    }
  }
  async function open(i: Item) {
    choose(i);
    fail("");
    if (personal && p.store)
      p.save({
        ...p.store,
        fields: { ...p.store.fields, last: i.url },
        history: append(p.store.history, i, "Viewed"),
      });
    if (!details[i.url])
      try {
        await read(i);
      } catch (e) {
        fail((e as Error).message);
      }
  }
  const pending = items.filter((i) => i.state === "Open" && !details[i.url]);
  async function analyze() {
    scan(true);
    say("");
    try {
      for (const i of pending.slice(0, 3)) await read(i);
    } catch (e) {
      say((e as Error).message);
    } finally {
      scan(false);
    }
  }
  useEffect(() => {
    if (profile.data) {
      localStorage.last = user;
      document.title = `${view} · @${user} · PullCrumbs`;
    }
  }, [profile.data, user, view]);
  useEffect(() => {
    if (
      ![
        "Overview",
        "Today",
        "Pull requests",
        "Recovery",
        "Collections",
        "Repositories",
      ].includes(view)
    )
      return;
    const search = new URLSearchParams();
    if (filter !== "All") search.set("state", filter);
    if (scope !== "Any owner") search.set("scope", scope);
    if (q && !personal) search.set("q", q);
    if (signal) search.set("signal", signal);
    history.replaceState(
      null,
      "",
      location.pathname + (search.size ? `?${search}` : ""),
    );
  }, [filter, scope, q, signal, view, personal]);
  const a = profile.data,
    s = stats(items, user);
  const rows = items
    .filter((i) => {
      const e = entry(i),
        reasons = why(i);
      if (view === "Today" || view === "Recovery") {
        if (snoozed(i, e)) return false;
        if (view === "Today" && i.state !== "Open" && !e.remind && !e.deadline)
          return false;
        if (view === "Recovery" && !reasons.length) return false;
      }
      if (
        view === "Collections" &&
        !Object.entries(e).some(([key, v]) => key !== "node" && v)
      )
        return false;
      if (
        signal &&
        !reasons.some((r) => r.reason.toLowerCase().includes(signal)) &&
        !priority(i, details[i.url], days).label.toLowerCase().includes(signal)
      )
        return false;
      if (
        scope !== "Any owner" &&
        (scope === "Own") !==
          (i.repo.split("/")[0].toLowerCase() === user.toLowerCase())
      )
        return false;
      if (
        filter !== "All" &&
        i.state !== filter &&
        !(filter === "Draft" && i.draft) &&
        !(filter === "Inactive" && i.state === "Open" && age(i.updated) >= days)
      )
        return false;
      return [
        i.repo,
        i.title,
        `#${i.n}`,
        ...i.labels,
        ...(personal ? Object.values(e) : []),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase());
    })
    .sort((a, b) => {
      const weight = (i: Item) =>
        Number(entry(i).pin === "yes") * 100 +
        Number(!!entry(i).remind && Date.parse(entry(i).remind) <= Date.now()) *
          50 +
        (view === "Today" || view === "Recovery"
          ? priority(i, details[i.url], days).rank
          : 0);
      return (
        weight(b) - weight(a) ||
        (sort === "Oldest"
          ? a.updated.localeCompare(b.updated)
          : sort === "Created"
            ? b.created.localeCompare(a.created)
            : b.updated.localeCompare(a.updated))
      );
    });
  const last = items.find((i) => i.url === p.store?.fields.last);
  const extra = (i: Item) => {
    const e = entry(i);
    return (
      <>
        {(view === "Recovery" || view === "Today") && (
          <small>{priority(i, details[i.url], days).label}</small>
        )}
        {why(i).map((r) => (
          <small className="blue" key={r.reason + r.url}>
            {r.reason} · {r.action}
          </small>
        ))}
        {i.state === "Open" && (
          <small>
            {!details[i.url]
              ? "Open to check reviews and CI"
              : details[i.url].warnings.length
                ? "Partial review data"
                : `${details[i.url].checks.length} visible checks`}
          </small>
        )}
        {personal && (
          <small>
            {[
              e.pin === "yes" ? "Pinned" : "",
              e.collection,
              e.tags,
              e.remind ? `Reminder ${e.remind}` : "",
              e.deadline ? `Due ${e.deadline}` : "",
              e.note?.slice(0, 100),
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
        )}
      </>
    );
  };
  const saved = Object.entries(p.store?.fields || {}).filter(
    ([k, v]) =>
      v && (k === `filter-${view}` || k.startsWith(`filter-${view}:`)),
  );
  const [filterName, nameFilter] = useState("");
  const recording = !!p.store && personal;
  const record = useEffectEvent(
    (list: Item[], checks: Record<string, Detail>, threshold: number) => {
      const data = p.store;
      if (!data) return;
      const history = reconcile(
        data.history,
        list.slice(0, 200),
        threshold,
        checks,
      );
      const annotations = { ...data.entries };
      let changed = false;
      const known = new Map(
        Object.entries(annotations)
          .filter(([, e]) => e.node)
          .map(([url, e]) => [e.node, url]),
      );
      for (const item of list) {
        const was = known.get(item.id);
        if (was && was !== item.url && !annotations[item.url]) {
          annotations[item.url] = annotations[was];
          delete annotations[was];
          changed = true;
        }
        const e = annotations[item.url];
        if (e && !e.node) {
          annotations[item.url] = { ...e, node: item.id };
          changed = true;
        }
      }
      if (changed || history !== data.history)
        p.save({ ...data, entries: annotations, history });
    },
  );
  useEffect(() => {
    if (recording && h.page) record(h.page.items, details, days);
  }, [recording, h.page, details, days]);
  const coverage = h.page && (
    <div className="coverage">
      <small>
        {items.length}
        {h.page.total !== undefined ? ` of ${h.page.total}` : ""} PRs loaded ·{" "}
        {h.page.source} ·{" "}
        {h.page.next
          ? "Partial history"
          : h.page.warning || items.length !== (h.page.total ?? items.length)
            ? "Coverage limited"
            : "All returned pages"}{" "}
        · {new Date(h.page.at).toLocaleTimeString()}
      </small>
      {h.page.next && (
        <button type="button" disabled={h.busy} onClick={() => h.load(h.page)}>
          {h.busy ? "Loading…" : "Load older PRs"}
        </button>
      )}
      {h.page.warning && <p>{h.page.warning}</p>}
    </div>
  );
  const loading = !h.page && !h.error;
  return (
    <main className="shell">
      <aside>
        <Lookup personal={personal} />
        <div className="sideNav">
          {Object.entries(sections)
            .filter(([k]) => personal || pub.includes(k))
            .map(([k, Icon]) => (
              <a
                key={k}
                href={base + k}
                aria-current={view === k ? "page" : undefined}
              >
                <Icon />
                {k}
              </a>
            ))}
        </div>
      </aside>
      <div className="grow">
        <div className="line">
          <h1>{view}</h1>
          <div className="tools">
            <button
              type="button"
              aria-label="Refresh"
              disabled={h.busy}
              onClick={() => {
                profile.retry();
                h.load();
                save({});
                sessionStorage.removeItem(`checks:${user}`);
              }}
            >
              <RefreshCw />
            </button>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(
                  `${location.origin}/u/${user}`,
                );
                say("Public profile link copied.");
              }}
            >
              <Copy />
              Share
            </button>
            <a
              className="primary"
              href={personal ? `/u/${user}` : `/w/${user}/Today`}
            >
              {personal ? "Public profile" : "Open workspace"}
              <ArrowUpRight />
            </a>
          </div>
        </div>
        {a ? (
          <section className="paper profile">
            <div className="identity">
              <img src={a.avatar_url} alt="" />
              <div>
                <b>{a.name || a.login}</b>{" "}
                <a className="blue" href={a.html_url}>
                  @{a.login} ↗
                </a>
                <small>{a.bio}</small>
              </div>
            </div>
            {coverage}
          </section>
        ) : (
          <Message {...profile} />
        )}
        {personal && (
          <p className="local" aria-busy={p.saving}>
            Personal workspace · {p.saving ? "Saving to this browser…" : "Notes and reminders are local to this browser."}
          </p>
        )}
        {h.error && <Message error={h.error} retry={() => h.load(h.page)} />}
        {(message || p.error) && (
          <p role="status" className="notice">
            {message || p.error}
          </p>
        )}
        {personal && !p.store && !p.error ? (
          <div role="status">Opening local workspace…</div>
        ) : (
          <section className="paper content">
            {view === "Inbox" && p.store ? (
              <Inbox p={p} items={items} open={open} />
            ) : view === "Settings" && p.store ? (
              <Settings p={p} user={user} />
            ) : ["GSoC", "Journal"].includes(view) && p.store ? (
              <Planner p={p} view={view} items={items} />
            ) : ["Discover", "Issues", "Reviews"].includes(view) ? (
              <Explore {...{ view, user, items, open }} />
            ) : loading ? (
              <Message />
            ) : view === "Analytics" ? (
              <Analytics {...{ items, user }} />
            ) : ["Portfolio", "Reports"].includes(view) ? (
              <Reports
                {...{ items, user, open }}
                portfolio={view === "Portfolio"}
              />
            ) : (
              <>
                {view === "Overview" && (
                  <>
                    <div className="numbers">
                      {Object.entries({
                        Repositories: s.repositories,
                        "External repos": s.external,
                        Open: s.open,
                        Merged: s.merged,
                        Closed: s.closed,
                      }).map(([label, value]) => (
                        <a
                          key={label}
                          href={
                            base +
                            (label.includes("repo")
                              ? "Repositories?scope=External"
                              : label === "Repositories"
                                ? label
                                : `Pull requests?state=${label}`)
                          }
                        >
                          <small>{label}</small>
                          <strong>{value}</strong>
                        </a>
                      ))}
                    </div>
                    <a href={`/w/${user}/Recovery`} className="notice block">
                      Review unfinished work · {s.open} open PRs,{" "}
                      {
                        items.filter(
                          (i) => i.state === "Open" && age(i.updated) >= 14,
                        ).length
                      }{" "}
                      inactive for 14+ days ↗
                    </a>
                  </>
                )}
                {view === "Recovery" && p.store && (
                  <RecoveryLog history={p.store.history} />
                )}
                {view === "Today" && last && (
                  <button type="button" onClick={() => open(last)}>
                    Resume {last.repo} #{last.n}
                  </button>
                )}
                {["Today", "Recovery", "Pull requests"].includes(view) && (
                  <>
                    <p>
                      {view === "Recovery"
                        ? "Open PRs with a draft, feedback, failed check, conflict or " +
                          days +
                          " days of inactivity. "
                        : ""}
                      Reviews and checks load on demand. {pending.length} open
                      PRs still unchecked.
                    </p>
                    <div className="tools">
                      {pending.length > 0 && (
                        <button
                          type="button"
                          onClick={analyze}
                          disabled={scanning}
                        >
                          {scanning
                            ? "Checking…"
                            : "Check next " +
                              Math.min(3, pending.length) +
                              " PRs"}
                        </button>
                      )}
                      <select
                        aria-label="Attention signal"
                        value={signal}
                        onChange={(e) => reason(e.target.value)}
                      >
                        <option value="">All signals</option>
                        {[
                          "failed",
                          "requested",
                          "question",
                          "conflict",
                          "approval",
                          "unresolved",
                          "waiting",
                          "from others",
                        ].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
                {view === "Collections" && (
                  <>
                    <p>
                      Open a PR to pin it, create a collection by name, add a
                      note or change a snooze.
                    </p>
                    <div className="tools">
                      {[
                        ...new Set(
                          Object.values(entries)
                            .map((e) => e.collection)
                            .filter(Boolean),
                        ),
                      ].map((c) => (
                        <button type="button" key={c} onClick={() => query(c)}>
                          {c}
                        </button>
                      ))}
                    </div>
                    {Object.entries(entries)
                      .filter(
                        ([url, e]) =>
                          !items.some((i) => i.url === url) &&
                          Object.entries(e).some(
                            ([key, v]) => key !== "node" && v,
                          ) &&
                          [url, ...Object.values(e)]
                            .join(" ")
                            .toLowerCase()
                            .includes(q.toLowerCase()),
                      )
                      .map(([url]) => (
                        <details key={url}>
                          <summary>{url}</summary>
                          <Personal p={p} id={url} updated="" />
                        </details>
                      ))}
                  </>
                )}
                <div className="tools filters">
                  <input
                    className="grow"
                    aria-label="Filter activity"
                    type="search"
                    placeholder={
                      personal
                        ? "Search PRs, labels, notes…"
                        : "Search PRs, repositories…"
                    }
                    value={q}
                    onChange={(e) => query(e.target.value)}
                  />
                  {[
                    [
                      filter,
                      set,
                      ["All", "Open", "Merged", "Closed", "Draft", "Inactive"],
                    ],
                    [scope, limit, ["Any owner", "External", "Own"]],
                    [sort, order, ["Recent", "Oldest", "Created"]],
                  ].map(([v, change, opts], j) => (
                    <select
                      key={(opts as string[])[0]}
                      aria-label={["State", "Owner", "Sort"][j]}
                      value={v as string}
                      onChange={(e) => (change as typeof set)(e.target.value)}
                    >
                      {(opts as string[]).map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  ))}
                  {personal && (
                    <button
                      type="button"
                      aria-label="Save filter"
                      title="Save filter"
                      onClick={() => {
                        p.field(
                          `filter-${view}:${filterName.trim() || "Default"}`,
                          JSON.stringify({ q, scope, filter, signal, sort }),
                        );
                        say("Filter saved.");
                      }}
                    >
                      <ListFilter />
                    </button>
                  )}
                  {personal &&
                    (q ||
                      scope !== "Any owner" ||
                      filter !== "All" ||
                      signal ||
                      saved.length > 0) && (
                      <input
                        aria-label="Filter name"
                        placeholder="Filter name"
                        value={filterName}
                        onChange={(e) => nameFilter(e.target.value)}
                        maxLength={40}
                      />
                    )}
                  {saved.map(([key, value]) => (
                    <div className="tools" key={key}>
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            const f = JSON.parse(value);
                            query(f.q);
                            limit(f.scope);
                            set(f.filter);
                            reason(f.signal);
                            order(f.sort);
                          } catch {
                            say("Save a new filter.");
                          }
                        }}
                      >
                        {key.split(":").slice(1).join(":") || "Saved filter"}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${key}`}
                        onClick={() => p.field(key, "")}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                <p>
                  {rows.length} matching PRs · {groups(rows).length}{" "}
                  repositories
                </p>
                {view === "Repositories" ? (
                  groups(rows)
                    .sort(
                      ([a], [b]) =>
                        Number(entries[b]?.pin === "yes") -
                        Number(entries[a]?.pin === "yes"),
                    )
                    .map(([repo, list]) => (
                      <details
                        key={repo}
                        onToggle={(e) => {
                          const enabled = e.currentTarget.open;
                          expand((old) => ({ ...old, [repo]: enabled }));
                        }}
                      >
                        <summary>
                          {repo} · {list.length} PRs ·{" "}
                          {list.filter((i) => i.merged).length} merged
                        </summary>
                        {expanded[repo] && (
                          <>
                            <a className="blue" href={`/repo/${repo}`}>
                              Repository health & guidelines ↗
                            </a>
                            {personal && (
                              <Personal
                                id={repo}
                                updated={list[0].updated}
                                p={p}
                              />
                            )}
                            <Rows items={list} open={open} extra={extra} />
                          </>
                        )}
                      </details>
                    ))
                ) : (
                  <Rows items={rows} open={open} extra={extra} />
                )}
                {coverage}
              </>
            )}
          </section>
        )}
      </div>
      {selected && (
        <Modal
          title={selected.kind === "pull" ? "Pull request" : "Issue"}
          close={() => choose(undefined)}
        >
          {details[selected.url] ? (
            <Inspector d={details[selected.url]} p={personal ? p : undefined} />
          ) : (
            <Message error={error} retry={() => open(selected)} />
          )}
        </Modal>
      )}
    </main>
  );
}
