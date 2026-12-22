import { useState } from "react";
import type { Detail, Repo } from "../core/model.ts";
import { Message, useApi } from "./common";
export function Readiness({ d }: { d: Detail }) {
  const r = useApi<Repo>("repo", { repo: d.item.repo }),
    repo = r.data;
  return (
    <section>
      {repo ? (
        <>
          <p>
            {repo.archived
              ? "Archived repository. Check for an active successor before starting."
              : "Repository active status · not archived"}{" "}
            · {repo.language}
          </p>
          <div className="tools">
            {repo.guidelines ? (
              <a href={repo.guidelines}>Read contribution guidelines ↗</a>
            ) : (
              <small>Guidelines unavailable</small>
            )}
            {repo.readme && <a href={repo.readme}>Setup instructions ↗</a>}
          </div>
        </>
      ) : (
        <Message {...r} />
      )}
      <h3>Referenced pull requests</h3>
      {d.references?.map((i) => (
        <a className="cmd" key={i.url} href={i.url}>
          {i.title} ↗ <small>{i.state}</small>
        </a>
      ))}
      <p>
        {d.references?.length
          ? "Existing work detected. Compare the scope and ask before duplicating it."
          : d.references
            ? "No PR references found in the inspected timeline. Check linked work on GitHub."
            : "Timeline coverage unavailable."}
      </p>
      <p>
        Confirm assignment rules and testing requirements with maintainers. An
        unassigned issue may already have work in progress.
      </p>
    </section>
  );
}
export function Preflight() {
  const [body, set] = useState("");
  return (
    <details>
      <summary>Check a proposed PR description</summary>
      <label>
        Draft description
        <textarea value={body} onChange={(e) => set(e.target.value)} />
      </label>
      {Object.entries({
        "Linked issue": /#\d+|\/issues\/\d+/.test(body),
        "Verification steps": /test|verif|reproduc/i.test(body),
        "Documentation mentioned": /readme|docs?|documentation/i.test(body),
        "Checklist complete": /\[x\]/i.test(body) && !/\[ \]/.test(body),
      }).map(([k, v]) => (
        <div className="line" key={k}>
          {k}
          <small>{v ? "Text found" : "Needs review"}</small>
        </div>
      ))}
      <p>
        Local text checks only. Verify the actual changes before submitting.
      </p>
    </details>
  );
}
