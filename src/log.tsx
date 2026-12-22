import type { LogEntry } from "../core/log.ts";
import { useState } from "react";
export function RecoveryLog({ history }: { history: LogEntry[] }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details onToggle={(event) => setExpanded(event.currentTarget.open)}>
      <summary>Recovery history · {history.length}</summary>
      <p>
        Local observations from loaded activity. A change of state does not
        establish why it happened.
      </p>
      {expanded &&
        history.map((e) => (
          <div key={e.id + e.action + e.at} className="event">
            <small>
              {new Date(e.at).toLocaleString()} · {e.action}
            </small>
            <br />
            <a href={e.url}>{e.title} ↗</a>
            <p>{e.evidence.join(" · ")}</p>
          </div>
        ))}
    </details>
  );
}
