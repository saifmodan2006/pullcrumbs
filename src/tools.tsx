import { priorities, calendar } from "../core/discovery.ts";
import { Directory } from "./integrations";
import { useState } from "react";
import { clear } from "idb-keyval";
import {
  age,
  report,
  stats,
  groups,
  type Item,
  type Page,
} from "../core/model.ts";
import { Rows, useApi, Message, download } from "./common";
import type { Private } from "./storage";
export function Explore({
  view,
  user,
  open,
  items,
}: {
  view: string;
  user: string;
  open: (i: Item) => void;
  items: Item[];
}) {
  const modes =
    view === "Issues"
      ? { issues: "Created", assigned: "Assigned", commented: "Commented" }
      : view === "Reviews"
        ? { reviews: "Reviewed", requested: "Review requested" }
        : { discover: "Unassigned issues" };
  const [mode, set] = useState(Object.keys(modes)[0]),
    [params, submit] = useState<Record<string, string>>(
      mode === "discover" ? { label: "good first issue" } : {},
    ),
    [cursor, page] = useState("");
  const r = useApi<Page>("search", { user, mode, ...params, cursor });
  const matches = priorities(items, r.data?.items || []);
  const rationale = new Map(
    matches.map((v) => [v.item.id, v.reasons.join(" · ")]),
  );
  return (
    <>
      <div className="tabs">
        {Object.entries(modes).map(([m, label]) => (
          <button
            type="button"
            key={m}
            aria-pressed={mode === m}
            onClick={() => {
              set(m);
              page("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <form
        className="tools"
        onSubmit={(e) => {
          e.preventDefault();
          submit(
            Object.fromEntries(new FormData(e.currentTarget)) as Record<
              string,
              string
            >,
          );
          page("");
        }}
      >
        <input
          name="q"
          className="grow"
          aria-label="Keywords"
          placeholder="Keywords"
        />
        <input
          name="repo"
          aria-label="Repository"
          placeholder="owner/repository"
          list="known"
        />
        <datalist id="known">
          {groups(items).map(([repo]) => (
            <option key={repo}>{repo}</option>
          ))}
        </datalist>
        {mode === "discover" && (
          <>
            <input
              name="language"
              aria-label="Language"
              placeholder="Language"
            />
            <input
              name="label"
              aria-label="Label"
              defaultValue="good first issue"
              placeholder="Label"
            />
          </>
        )}
        <button type="submit" className="primary">
          Search
        </button>
      </form>
      {r.data ? (
        <>
          <p>
            {r.data.total} results · Page {cursor || 1} {r.data.warning}
          </p>
          <Rows
            items={
              mode === "discover" ? matches.map((v) => v.item) : r.data.items
            }
            open={open}
            extra={(i) => (
              <small>
                {i.labels.join(" · ")}{" "}
                {i.assigned.length
                  ? `Assigned to ${i.assigned.join(", ")}`
                  : ""}{" "}
                {mode === "discover" ? rationale.get(i.id) : ""}
              </small>
            )}
          />
          <div className="tools">
            {Number(cursor) > 1 && (
              <button
                type="button"
                onClick={() => page(String(Number(cursor) - 1))}
              >
                Previous
              </button>
            )}
            {r.data.next && (
              <button
                type="button"
                onClick={() => r.data?.next && page(r.data.next)}
              >
                Next
              </button>
            )}
          </div>
        </>
      ) : (
        <Message {...r} />
      )}
    </>
  );
}
export function Analytics({ items, user }: { items: Item[]; user: string }) {
  const s = stats(items, user);
  const [day, chooseDay] = useState("");
  const history = calendar(items);
  const months = Object.entries(
    Object.groupBy(items, (i) => i.created.slice(0, 7)),
  ).sort(([a], [b]) => b.localeCompare(a));
  const max = Math.max(...months.map(([, list]) => list?.length ?? 0));
  return (
    <>
      <div className="numbers">
        {Object.entries(s).map(([k, v]) => (
          <div key={k}>
            <small>{k === "mergeRate" ? "Merge rate" : k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <p>
        Merge rate uses completed PRs only. External means the owner differs
        from @{user}. Counts reflect {s.pulls} loaded PRs{" "}
        {items.length
          ? "from " +
            items.at(-1)?.created.slice(0, 10) +
            " to " +
            items[0].created.slice(0, 10)
          : ""}
        .
      </p>
      <h3>PRs created over 26 weeks</h3>
      <p>
        Loaded activity by UTC day. Select a day to see the linked PRs. A darker
        blue indicates more PRs.
      </p>
      <div className="activityMap">
        {history.map((d) =>
          d.rows.length ? (
            <button
              type="button"
              key={d.date}
              aria-label={`${d.date} · ${d.rows.length} PRs`}
              title={`${d.date} · ${d.rows.length} PRs`}
              aria-pressed={day === d.date}
              data-count={Math.min(d.rows.length, 4)}
              onClick={() => chooseDay(d.date)}
            />
          ) : (
            <span key={d.date} title={`${d.date} · 0 loaded`} />
          ),
        )}
      </div>
      {history
        .find((d) => d.date === day)
        ?.rows.map((i) => (
          <a className="cmd" key={i.id} href={i.url}>
            {day} · {i.title} ↗
          </a>
        ))}
      <h3>PRs created by month</h3>
      {months.map(([m, list]) => (
        <div className="line" key={m}>
          <code>{m}</code>
          <div className="grow">
            <div
              className="bar"
              style={{ width: `${((list?.length ?? 0) / max) * 100}%` }}
            />
          </div>
          <b>{list?.length}</b>
        </div>
      ))}
      <h3>Repository owners</h3>
      {Object.entries(Object.groupBy(items, (i) => i.repo.split("/")[0])).map(
        ([owner, list]) => (
          <div key={owner} className="line">
            <a href={`https://github.com/${owner}`}>{owner} ↗</a>
            {list?.length} PRs
          </div>
        ),
      )}
    </>
  );
}
export function Reports({
  items,
  user,
  open,
  portfolio,
}: {
  items: Item[];
  user: string;
  open: (i: Item) => void;
  portfolio: boolean;
}) {
  const [intro, describe] = useState("");
  const [period, choose] = useState(portfolio ? "Merged" : "All"),
    [chosen, set] = useState(
      (new URLSearchParams(location.search).get("ids") || "")
        .split(",")
        .filter(Boolean),
    );
  const rows = items.filter(
    (i) =>
      period === "All" ||
      (period === "Week" && age(i.updated) < 7) ||
      (period === "Merged" && i.merged) ||
      i.created.startsWith(period),
  );
  const selection = chosen.length
    ? rows.filter((i) => chosen.includes(i.id))
    : rows;
  const s = stats(selection, user);
  const url =
    location.origin +
    "/u/" +
    user +
    "/Portfolio" +
    (chosen.length ? `?ids=${chosen.join(",")}` : "");
  const summary =
    "@" +
    user +
    " · " +
    s.merged +
    " merged PRs across " +
    stats(
      selection.filter((i) => i.merged),
      user,
    ).repositories +
    " repositories";
  return (
    <>
      <h3>{summary}</h3>
      {!portfolio && (
        <details>
          <summary>Customize Markdown introduction</summary>
          <label>
            Personal introduction
            <textarea
              maxLength={500}
              value={intro}
              onChange={(e) => describe(e.target.value)}
            />
          </label>
          <p>This text appears only in your Markdown download.</p>
        </details>
      )}
      <p>
        Based on {selection.length} loaded public contributions. No private
        annotations.
      </p>
      <div className="tools">
        {!portfolio && (
          <select
            aria-label="Period"
            value={period}
            onChange={(e) => {
              choose(e.target.value);
              set([]);
            }}
          >
            {[
              "All",
              "Week",
              "Merged",
              ...new Set(items.map((i) => i.created.slice(0, 4))),
            ].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        )}
        {["json", "csv", "md"].map((f) => (
          <button
            type="button"
            key={f}
            onClick={() =>
              download(
                (f === "md" && intro ? `${intro}\n\n` : "") +
                  report(selection, f),
                `pullcrumbs.${f}`,
              )
            }
          >
            {f.toUpperCase()}
          </button>
        ))}
        <button type="button" onClick={() => window.print()}>
          Print / PDF
        </button>
        <button
          type="button"
          onClick={() =>
            download(
              '<svg xmlns="http://www.w3.org/2000/svg" width="620" height="86"><rect width="100%" height="100%" rx="14" fill="#101932"/><text x="20" y="30" fill="#91b2ff" font-family="sans-serif">PullCrumbs</text><text x="20" y="59" fill="white" font-family="sans-serif">' +
                summary +
                "</text></svg>",
              "pullcrumbs.svg",
            )
          }
        >
          SVG card
        </button>
        <a href={url}>Public portfolio ↗</a>
        <a href={`/api/badge/${user}.svg`}>Live SVG card ↗</a>
      </div>
      <details>
        <summary>Embed in a GitHub README</summary>
        <p>
          The live card shows the latest page of public activity. Use a publicly
          reachable installation for remote displays.
        </p>
        <pre>{`[![PullCrumbs](${location.origin}/api/badge/${user}.svg)](${url})`}</pre>
      </details>
      {period === "Merged" && (
        <details>
          <summary>Choose featured merged PRs</summary>
          {rows.map((i) => (
            <label className="check" key={i.id}>
              <input
                type="checkbox"
                checked={chosen.includes(i.id)}
                onChange={(e) =>
                  set(
                    e.target.checked
                      ? [...chosen, i.id]
                      : chosen.filter((v) => v !== i.id),
                  )
                }
              />
              {i.repo} #{i.n} · {i.title}
            </label>
          ))}
          <p>
            Open the public portfolio link to share this selection. Older
            selections may require loading more history.
          </p>
        </details>
      )}
      <Rows items={selection} open={open} />
    </>
  );
}
export function Planner({
  p,
  view,
  items,
}: {
  p: Private;
  view: string;
  items: Item[];
}) {
  const f = p.store?.fields ?? {},
    program = view === "GSoC",
    [year, set] = useState(String(new Date().getFullYear())),
    [org, choose] = useState("");
  const prefix = program ? `gsoc-${year}-${org}-` : "journal-";
  const fields = program
    ? [
        "Project ideas",
        "Mentor conversations",
        "Proposal milestones",
        "Evidence links",
        "Deadline",
      ]
    : ["Weekly goal", "Journal"];
  const date = f[`${prefix}Deadline`],
    repos = items.filter((i) => i.repo.startsWith(`${org}/`));
  return (
    <>
      {program && (
        <>
          <div className="tools">
            <select
              aria-label="Program year"
              value={year}
              onChange={(e) => set(e.target.value)}
            >
              {Array.from(
                { length: 8 },
                (_, i) => new Date().getFullYear() + 1 - i,
              ).map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
            <a
              href={
                "https://summerofcode.withgoogle.com/programs/" +
                year +
                "/organizations"
              }
            >
              Official organization directory ↗
            </a>
          </div>
          <Directory
            year={year}
            bookmarked={f[`directory-${year}`] || ""}
            bookmark={(slug) => {
              const k = `directory-${year}`;
              const bookmarks = new Set(
                (f[k] || "").split("|").filter(Boolean),
              );
              if (bookmarks.has(slug)) bookmarks.delete(slug);
              else bookmarks.add(slug);
              p.field(k, [...bookmarks].join("|"));
            }}
          />
          <p>
            Confirm participation in the official directory. Repository owners
            below come from your activity.
          </p>
          <label>
            GitHub organization
            <input
              value={org}
              onChange={(e) => choose(e.target.value)}
              list="owners"
            />
          </label>
          <datalist id="owners">
            {[...new Set(items.map((i) => i.repo.split("/")[0]))].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </datalist>
          <button
            type="button"
            aria-pressed={!!f[`${prefix}bookmark`]}
            onClick={() =>
              p.field(`${prefix}bookmark`, f[`${prefix}bookmark`] ? "" : org)
            }
          >
            Bookmark organization
          </button>
          <div className="tools">
            {Object.entries(f)
              .filter(
                ([k, v]) =>
                  k.startsWith(`gsoc-${year}`) && k.endsWith("-bookmark") && v,
              )
              .map(([k, v]) => (
                <button type="button" key={k} onClick={() => choose(v)}>
                  {v}
                </button>
              ))}
          </div>
          {[
            "Read guidelines",
            "Discuss idea",
            "Prepare proposal",
            "Submit application",
          ].map((k) => (
            <label className="check" key={k}>
              <input
                type="checkbox"
                checked={!!f[prefix + k]}
                onChange={(e) =>
                  p.field(prefix + k, e.target.checked ? "yes" : "")
                }
              />
              {k}
            </label>
          ))}
        </>
      )}
      {fields.map((k) => (
        <label key={k} htmlFor={k}>
          {k}
          {k === "Deadline" ? (
            <input
              id={k}
              type="date"
              value={date || ""}
              onChange={(e) => p.field(prefix + k, e.target.value)}
            />
          ) : (
            <textarea
              id={k}
              value={f[prefix + k] || ""}
              onChange={(e) => p.field(prefix + k, e.target.value)}
            />
          )}
        </label>
      ))}
      {program && (
        <div className="tools">
          {date && (
            <button
              type="button"
              onClick={() =>
                download(
                  [
                    "BEGIN:VCALENDAR",
                    "VERSION:2.0",
                    "PRODID:-//PullCrumbs//EN",
                    "BEGIN:VEVENT",
                    `UID:${crypto.randomUUID()}@pullcrumbs`,
                    "DTSTAMP:" +
                      new Date()
                        .toISOString()
                        .replace(/[-:]/g, "")
                        .split(".")[0] +
                      "Z",
                    `DTSTART;VALUE=DATE:${date.replaceAll("-", "")}`,
                    "SUMMARY:GSoC proposal deadline",
                    "END:VEVENT",
                    "END:VCALENDAR",
                    "",
                  ].join("\r\n"),
                  "deadline.ics",
                )
              }
            >
              Calendar export
            </button>
          )}
          <button
            type="button"
            onClick={() => download(report(repos, "md"), "evidence.md")}
          >
            Export {repos.length} PRs
          </button>
        </div>
      )}
    </>
  );
}
export function Settings({ p, user }: { p: Private; user: string }) {
  const session = useApi<{ auth: boolean; user?: string }>("session"),
    [message, say] = useState(""),
    [revision, set] = useState(0);
  async function sync(method: string) {
    if (
      method !== "PUT" &&
      !confirm(
        method === "DELETE"
          ? "Delete your server backup?"
          : "Replace local workspace with account backup?",
      )
    )
      return;
    try {
      const r = await fetch(`/api/sync?workspace=${encodeURIComponent(user)}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body:
          method === "PUT"
            ? JSON.stringify({ revision, payload: p.store })
            : undefined,
      });
      const result = await r.json();
      if (!r.ok) throw Error(result.error);
      if (result.payload) p.save(result.payload);
      set(result.revision || 0);
      say(
        method === "GET" && !result.payload
          ? "No account backup yet."
          : "Account backup updated.",
      );
    } catch (e) {
      say((e as Error).message);
    }
  }
  return (
    <>
      <label>
        Flag inactivity after {p.store?.days ?? 14} days
        <input
          type="range"
          min={1}
          max={365}
          value={p.store?.days ?? 14}
          onChange={(e) => p.save({ ...p.store, days: Number(e.target.value) })}
        />
      </label>
      <p>
        Private data stays in this browser unless you upload a backup. Anyone
        sharing this browser profile can see it.
      </p>
      <div className="tools">
        <button
          type="button"
          onClick={() =>
            download(JSON.stringify(p.store), "private-backup.json")
          }
        >
          Export private backup
        </button>
        <button
          type="button"
          onClick={() => {
            localStorage.removeItem("recent");
            say("History cleared.");
          }}
        >
          Clear history
        </button>
        <button
          type="button"
          onClick={() => {
            localStorage.removeItem("theme");
            location.reload();
          }}
        >
          Use system theme
        </button>
      </div>
      <label>
        Import private backup
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            try {
              const file = e.target.files?.[0];
              if (file && confirm("Replace the current workspace?"))
                p.save(JSON.parse(await file.text()));
            } catch {
              say("Cannot read backup.");
            }
          }}
        />
      </label>
      <button
        type="button"
        onClick={async () => {
          if (confirm("Delete all PullCrumbs data in this browser?")) {
            await clear();
            localStorage.clear();
            sessionStorage.clear();
            location.href = "/";
          }
        }}
      >
        Delete all local data
      </button>
      <h3>Account backup</h3>
      {session.data?.user ? (
        <div className="tools">
          <button type="button" onClick={() => sync("GET")}>
            Download
          </button>
          <button type="button" onClick={() => sync("PUT")}>
            Upload
          </button>
          <button type="button" onClick={() => sync("DELETE")}>
            Delete backup
          </button>
          <button
            type="button"
            onClick={async () => {
              if ((await fetch("/api/logout", { method: "POST" })).ok) {
                sessionStorage.clear();
                location.href = "/";
              } else say("Sign-out failed. Retry.");
            }}
          >
            Sign out
          </button>
        </div>
      ) : session.data?.auth ? (
        <a href="/api/login">Sign in with GitHub ↗</a>
      ) : (
        <p>GitHub OAuth is not configured on this server.</p>
      )}
      <p role="status">{message}</p>
    </>
  );
}
