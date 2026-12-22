import { append } from "../core/log.ts";
import { ReviewSample, Evidence } from "./integrations";
import { Resume } from "./resume";
import { Readiness, Preflight } from "./readiness";
import { useState } from "react";
import { ArrowUpRight, Copy } from "lucide-react";
import {
  signals,
  similar,
  age,
  type Detail,
  type Repo,
  type Page,
  type Item,
} from "../core/model.ts";
import { useApi, Message, Rows, go } from "./common";
import type { Private } from "./storage";
export function Personal({
  p,
  id,
  updated,
}: {
  p: Private;
  id: string;
  updated: string;
}) {
  const e = p.store?.entries[id] || {};
  return (
    <section className="personal">
      <h3>Private workspace</h3>
      <div className="tools">
        {(id.startsWith("https://")
          ? ["Pin", "Favorite", "Archive"]
          : ["Pin", "Follow", "Mute"]
        ).map((k) => (
          <button
            type="button"
            aria-pressed={e[k.toLowerCase()] === "yes"}
            key={k}
            onClick={() =>
              p.edit(
                id,
                k.toLowerCase(),
                e[k.toLowerCase()] === "yes" ? "" : "yes",
              )
            }
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={e.activity === updated}
          onClick={() =>
            p.edit(id, "activity", e.activity === updated ? "" : updated)
          }
        >
          Snooze until activity
        </button>
      </div>
      <label>
        Private note
        <textarea
          value={e.note || ""}
          onChange={(ev) => p.edit(id, "note", ev.target.value)}
        />
      </label>
      <div className="tools">
        {["Collection", "Tags", "Remind me", "Deadline", "Snooze until"].map(
          (k, j) => {
            const key = ["collection", "tags", "remind", "deadline", "until"][
              j
            ];
            return (
              <label key={k}>
                {k}
                <input
                  type={j > 1 ? "date" : "text"}
                  value={e[key] || ""}
                  onChange={(ev) => p.edit(id, key, ev.target.value)}
                />
              </label>
            );
          },
        )}
      </div>
    </section>
  );
}
export function inspect(i: Item) {
  go(
    "/repo/" +
      i.repo +
      "/" +
      (i.kind === "pull" ? "pull" : "issue") +
      "/" +
      i.n,
  );
}
export function Related({
  repo,
  title = "",
  omit = "",
}: {
  repo: string;
  title?: string;
  omit?: string;
}) {
  const [q, change] = useState(title),
    [text, submit] = useState(title);
  const r = useApi<Page>(text ? "search" : "", {
    mode: "related",
    repo,
    q: text.slice(0, 175),
  });
  const matches = r.data?.items
    .filter((i) => i.url !== omit && similar(text, i.title).length)
    .sort(
      (a, b) => similar(text, b.title).length - similar(text, a.title).length,
    );
  return (
    <section>
      <h3>Check for related work</h3>
      <form
        className="tools"
        onSubmit={(e) => {
          e.preventDefault();
          submit(q);
        }}
      >
        <input
          className="grow"
          required
          aria-label="Proposed change"
          placeholder="Proposed change or issue title"
          value={q}
          onChange={(e) => change(e.target.value)}
        />
        <button type="submit">Compare</button>
      </form>
      {text &&
        (!matches ? (
          <Message {...r} />
        ) : (
          <>
            <p>
              Possible matches by shared words across {r.data?.items.length}{" "}
              search results. Check linked discussions before starting.
            </p>
            <Rows
              items={matches.slice(0, 8)}
              open={inspect}
              extra={(i) => (
                <small>
                  Shared words · {similar(text, i.title).join(", ")}
                </small>
              )}
            />
          </>
        ))}
    </section>
  );
}
export function Inspector({ d, p }: { d: Detail; p?: Private }) {
  const i = d.item,
    pr = i.kind === "pull",
    reasons = signals(i, d, p?.store?.days);
  const [copied, set] = useState(false);
  return (
    <article>
      <a className="blue" href={`/repo/${i.repo}`}>
        {i.repo}
      </a>{" "}
      · #{i.n} · {i.state}
      <h2>{i.title}</h2>
      <p>
        @{i.author} · Updated {new Date(i.updated).toLocaleDateString()}{" "}
        {i.labels.join(" · ")}
      </p>
      <div className="tools">
        <a className="primary" target="_blank" rel="noreferrer" href={i.url}>
          Open on GitHub <ArrowUpRight />
        </a>
        {pr && (
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(
                `gh pr checkout ${i.n} --repo ${i.repo}`,
              );
              set(true);
            }}
          >
            <Copy />
            {copied ? "Copied" : "Copy checkout"}
          </button>
        )}
      </div>
      {reasons.map((r) => (
        <a
          className="notice block"
          key={r.url + r.reason}
          href={r.url}
          target="_blank"
          rel="noreferrer"
        >
          <strong>{r.reason}</strong>
          <br />
          {r.action} ↗
        </a>
      ))}
      {pr && p?.store && (
        <div className="tools">
          {["Resume work", "Dismiss recommendation"].map((action, j) => (
            <button
              type="button"
              key={action}
              onClick={() => {
                if (!p.store) return;
                const fields = { ...p.store.fields, last: i.url };
                const entry = {
                  ...p.store.entries[i.url],
                  archive: j ? "yes" : "",
                  node: i.id,
                };
                p.save({
                  ...p.store,
                  fields,
                  entries: { ...p.store.entries, [i.url]: entry },
                  history: append(
                    p.store.history,
                    i,
                    j ? "Dismissed" : "Resumed",
                  ),
                });
              }}
            >
              {action}
            </button>
          ))}
          <small>{p.store.history.find((e) => e.id === i.id)?.action}</small>
        </div>
      )}
      {pr && <Resume d={d} />}
      {p?.store && <Personal p={p} id={i.url} updated={i.updated} />}
      {pr ? (
        <>
          <h3>Review & checks</h3>
          <p>
            {d.branch} → {d.base} · {d.files} files · +{d.plus} −{d.minus} ·{" "}
            {d.commits} commits
          </p>
          <p>
            Requested reviewers · {d.requested.join(", ") || "None listed"}
            <br />
            Conflicts ·{" "}
            {d.conflict === undefined
              ? "Unknown"
              : d.conflict
                ? "Detected"
                : "None reported"}
            <br />
            Unresolved threads ·{" "}
            {d.unresolved?.length ?? "Unknown without GraphQL"}
          </p>
          <code>{d.sha?.slice(0, 12)}</code>
          {d.checks.map((c) => (
            <a key={c.url + c.name} className="cmd" href={c.url}>
              {c.name} <b>{c.state}</b>
            </a>
          ))}
          {!d.checks.length && <p>No visible checks. Status unknown.</p>}
          <Evidence d={d} />
          <h3>Submission checklist</h3>
          {Object.entries({
            "Description present": !!d.body.trim(),
            "Issue reference": /#\d+|\/issues\/\d+/.test(d.body),
            "Testing mentioned": /test|verif|reproduc/i.test(d.body),
            "No unchecked boxes in description":
              !!d.body && !/\[ \]/.test(d.body),
          }).map(([k, v]) => (
            <div key={k} className="line">
              {k}
              <small>{v ? "Passed" : "Needs review"}</small>
            </div>
          ))}
          <p>
            Text checks only. Confirm actual test results and repository
            requirements.
          </p>
        </>
      ) : (
        <>
          <h3>
            {i.state !== "Open"
              ? "Issue closed"
              : i.assigned.length
                ? "Existing assignment"
                : "Check the discussion before starting"}
          </h3>
          <p>Assigned · {i.assigned.join(", ") || "Nobody listed"}</p>
          <Readiness d={d} />
          <Related repo={i.repo} title={i.title} omit={i.url} />
        </>
      )}
      {d.warnings.map((w) => (
        <p key={w}>{w}</p>
      ))}
      <details>
        <summary>Description</summary>
        <pre>{d.body || "No description"}</pre>
      </details>
      <h3>Discussion & review history</h3>
      {!d.events.length && <p>No visible feedback.</p>}
      {d.events
        .slice()
        .reverse()
        .map((e) => (
          <div className="event" key={e.url + e.date}>
            <a href={e.url}>
              @{e.by} · {e.state} · {e.date.slice(0, 10)} ↗
            </a>
            <pre>{e.body}</pre>
          </div>
        ))}
    </article>
  );
}
export function DetailPage({
  repo,
  n,
  kind,
}: {
  repo: string;
  n: string;
  kind: string;
}) {
  const r = useApi<Detail>("detail", { repo, n, kind });
  return (
    <main className="paper narrow">
      {r.data ? <Inspector d={r.data} /> : <Message {...r} />}
    </main>
  );
}
export function RepoPage({ repo }: { repo: string }) {
  const r = useApi<Repo>("repo", { repo }),
    s = useApi<Page>("search", { mode: "repo", repo }),
    v = r.data;
  const [mode, set] = useState("repo");
  const t = useApi<Page>(mode === "repo" ? "" : "search", {
    mode: "discover",
    label: mode,
    repo,
  });
  const page = mode === "repo" ? s : t,
    items = s.data?.items || [],
    times = items
      .flatMap((i) =>
        i.merged
          ? [(Date.parse(i.merged) - Date.parse(i.created)) / 86400000]
          : [],
      )
      .sort((a, b) => a - b);
  return (
    <main className="paper narrow">
      <h1>{repo}</h1>
      {v ? (
        <>
          <p>{v.description}</p>
          <p>
            {v.language} · {v.stargazers_count} stars · {v.forks_count} forks ·{" "}
            {v.license?.name || "Unknown license"} ·{" "}
            {v.archived
              ? "Archived"
              : v.pushed_at
                ? `Last push ${age(v.pushed_at)}d ago`
                : "Last push unknown"}
          </p>
          <div className="tools">
            <a href={`https://github.com/${repo}`}>GitHub ↗</a>
            {Object.entries({
              "Contribution guidelines": v.guidelines,
              README: v.readme,
              "Code of conduct": v.conduct,
            }).map(([k, url]) =>
              url ? (
                <a key={k} href={url}>
                  {k} ↗
                </a>
              ) : (
                <small key={k}>{k} unavailable</small>
              ),
            )}
          </div>
        </>
      ) : (
        <Message {...r} />
      )}
      <Related repo={repo} />
      <Preflight />
      <ReviewSample repo={repo} />
      <h3>Repository activity</h3>
      {s.data && (
        <p>
          Median time from creation to merge ·{" "}
          {times.length
            ? `${(
                (times[Math.floor(times.length / 2)] +
                  times[Math.ceil(times.length / 2) - 1]) /
                2
              ).toFixed(1)} days`
            : "Unavailable"}{" "}
          ({times.length} merged among {items.length} recently updated PRs,{" "}
          {items.at(-1)?.updated.slice(0, 10)} –{" "}
          {items[0]?.updated.slice(0, 10)}). Checked{" "}
          {new Date(s.data.at).toLocaleString()}.
        </p>
      )}
      <div className="tools">
        {["repo", "good first issue", "help wanted"].map((m) => (
          <button
            type="button"
            key={m}
            aria-pressed={mode === m}
            onClick={() => set(m)}
          >
            {m === "repo" ? "Recent PRs" : m}
          </button>
        ))}
      </div>
      {page.data ? (
        <Rows items={page.data.items} open={inspect} />
      ) : (
        <Message {...page} />
      )}
    </main>
  );
}
