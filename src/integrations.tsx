import { useState } from "react";
import { inspectRun } from "../core/witness.ts";
import type { Detail } from "../core/model.ts";
import type { directory, health } from "../core/services.ts";
import { useApi, Message } from "./common";

export function ReviewSample({ repo }: { repo: string }) {
  const [enabled, show] = useState(false);
  const r = useApi<Awaited<ReturnType<typeof health>>>(
    enabled ? "health/repository" : "",
    { repo },
  );
  const v = r.data;
  return (
    <details onToggle={(e) => show(e.currentTarget.open)}>
      <summary>Check human review times · up to five requests</summary>
      {v ? (
        <>
          <p>
            {v.sample} recently updated PRs excluding bots identified by login
            suffix and the repository owner. Median from creation to first
            submitted human review by another user ·{" "}
            {v.medianHours === null
              ? "unknown"
              : `${v.medianHours.toFixed(1)} hours`}{" "}
            ({v.observed} observed).
          </p>
          <p>
            {v.unreviewed} open without a visible review · {v.maintainer} with a
            collaborator, member or owner review · {v.unknown} incomplete. First
            100 reviews per PR. Checked {new Date(v.at).toLocaleString()}.
          </p>
          {v.rows.map((row) => (
            <a key={row.url} href={row.review || row.url} className="cmd">
              {row.created.slice(0, 10)} · {row.url.split("/").at(-1)} ↗{" "}
              <small>
                {row.delay == null ? "Unknown" : `${row.delay.toFixed(1)} h`}
              </small>
            </a>
          ))}
        </>
      ) : (
        enabled && <Message {...r} />
      )}
    </details>
  );
}

export function Directory({
  year,
  bookmark,
  bookmarked,
}: {
  year: string;
  bookmark: (name: string) => void;
  bookmarked: string;
}) {
  const [query, set] = useState("");
  const r = useApi<Awaited<ReturnType<typeof directory>>>("programs", { year });
  const orgs = r.data?.orgs.filter((o) =>
    [o.name, o.tagline, ...(o.technologies || [])]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <details>
      <summary>
        {year} participating organizations {orgs && `· ${orgs.length}`}
      </summary>
      {orgs ? (
        <>
          <label>
            Find a program or technology
            <input value={query} onChange={(e) => set(e.target.value)} />
          </label>
          {orgs
            .toSorted(
              (a, b) =>
                Number(bookmarked.split("|").includes(b.slug)) -
                Number(bookmarked.split("|").includes(a.slug)),
            )
            .map((o) => (
              <div className="line" key={o.slug}>
                <div className="grow">
                  <a
                    href={`https://summerofcode.withgoogle.com/programs/${year}/organizations/${o.slug}`}
                  >
                    {o.name} ↗
                  </a>
                  <br />
                  <small>{o.tagline}</small>
                </div>
                <button
                  type="button"
                  aria-pressed={bookmarked.split("|").includes(o.slug)}
                  onClick={() => bookmark(o.slug)}
                >
                  Bookmark
                </button>
              </div>
            ))}
        </>
      ) : (
        <Message
          error={
            r.error
              ? "Directory unavailable for this year. Check the official archive."
              : ""
          }
          retry={r.retry}
        />
      )}
    </details>
  );
}

export function Evidence({ d }: { d: Detail }) {
  const [run, set] = useState<Awaited<ReturnType<typeof inspectRun>>>(),
    [message, say] = useState("");
  const config = useApi<{ summary?: string }>("session");
  const [summary, show] = useState("");
  return (
    <>
      <details>
        <summary>Import ShipWitness verification</summary>
        <p>
          Select run.json and run.sha256 together. The browser checks the file
          and commit locally. This cannot authenticate the author or verify
          separate artifacts.
        </p>
        <input
          type="file"
          aria-label="ShipWitness files"
          multiple
          onChange={async (e) => {
            set(undefined);
            say("");
            const files = Array.from(e.target.files || []),
              report = files.find((f) => f.name === "run.json"),
              checksum = files.find((f) => f.name === "run.sha256");
            if (
              !report ||
              !checksum ||
              report.size > 4000000 ||
              checksum.size > 128
            ) {
              say("Choose a report up to 4 MB with its checksum.");
              return;
            }
            try {
              set(
                await inspectRun(
                  await report.arrayBuffer(),
                  await checksum.text(),
                  d.sha || "",
                ),
              );
            } catch (e) {
              say((e as Error).message);
            }
          }}
        />
        <p role="status">{message}</p>
        {run && (
          <>
            <p>
              Commit and checksum match · {run.startedAt} · Policy{" "}
              {run.policy.passed ? "passed" : "failed"}
            </p>
            {run.results.map((c) => (
              <div className="line" key={c.id}>
                {c.id}
                <b>{c.status}</b>
              </div>
            ))}
          </>
        )}
      </details>
      {config.data?.summary && (
        <details>
          <summary>Optional model summary</summary>
          <p>
            Send the public description, title, check names and up to four human
            comments to {config.data.summary}. Private annotations stay here.
          </p>
          <button
            type="button"
            disabled={summary === "Reading…"}
            onClick={async () => {
              show("Reading…");
              try {
                const r = await fetch("/api/summary", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ repo: d.item.repo, n: d.item.n }),
                });
                if (!r.ok) throw Error();
                const value = await r.json();
                show([value.source, value.text].join("\n"));
              } catch {
                show("Provider unavailable. Use the GitHub evidence above.");
              }
            }}
          >
            Generate summary
          </button>
          <pre>{summary}</pre>
        </details>
      )}
    </>
  );
}
