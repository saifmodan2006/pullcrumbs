import { useState } from "react";
import type { Detail } from "../core/model.ts";
import { context } from "../core/recovery.ts";
import { useApi, Message } from "./common";
export function Resume({ d }: { d: Detail }) {
  const { feedback, issues } = context(d),
    i = d.item;
  const [show, set] = useState(false);
  const result = useApi<{
    files: {
      filename: string;
      status: string;
      additions: number;
      deletions: number;
    }[];
  }>(show ? "files" : "", { repo: i.repo, n: String(i.n) });
  return (
    <section>
      <h3>Where you left off</h3>
      <p>
        {d.body.trim().split("\n").filter(Boolean)[0]?.slice(0, 240) ||
          "No description provided."}
      </p>
      {feedback ? (
        <blockquote>
          <a className="blue" href={feedback.url}>
            Latest human feedback · @{feedback.by} ·{" "}
            {feedback.date.slice(0, 10)} ↗
          </a>
          <pre>{feedback.body.slice(0, 500)}</pre>
        </blockquote>
      ) : (
        <p>No visible human feedback in the inspected activity.</p>
      )}
      <div className="tools">
        {d.sha && (
          <a href={`${i.url}/commits/${d.sha}`}>
            Head commit {d.sha.slice(0, 7)} ↗
          </a>
        )}
        {issues.map((n) => (
          <a href={`https://github.com/${i.repo}/issues/${n}`} key={n}>
            Reference #{n} ↗
          </a>
        ))}
        <button type="button" aria-expanded={show} onClick={() => set(!show)}>
          {show ? "Hide" : "Inspect"} changed files
        </button>
      </div>
      {show &&
        (result.data ? (
          <>
            <p>
              Showing {result.data.files.length} of {d.files ?? "unknown"}{" "}
              files. <a href={`${i.url}/files`}>Full diff ↗</a>
            </p>
            {result.data.files.map((f) => (
              <div key={f.filename} className="line">
                <code className="grow">{f.filename}</code>
                <small>
                  {f.status} · +{f.additions} −{f.deletions}
                </small>
              </div>
            ))}
          </>
        ) : (
          <Message {...result} />
        ))}
    </section>
  );
}
