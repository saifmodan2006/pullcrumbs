import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  X,
  ArrowUpRight,
  GitPullRequest,
  GitMerge,
  GitPullRequestClosed,
  CircleDot,
  ArrowRight,
  Search,
  CornerDownLeft,
} from "lucide-react";
import { destination, age, type Item } from "../core/model.ts";
export function go(path: string) {
  location.assign(path);
}
export async function api<T>(
  path: string,
  params: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<T> {
  const r = await fetch(`/api/${path}?${new URLSearchParams(params)}`, {
    signal,
  });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data)
    throw Error(data?.error || "Unable to reach PullCrumbs. Retry shortly.");
  return data;
}
export function useApi<T>(path: string, params: Record<string, string> = {}) {
  const [data, set] = useState<T>(),
    [error, fail] = useState(""),
    [rev, refresh] = useState(0);
  const key = JSON.stringify(params);
  useEffect(() => {
    const c = new AbortController();
    set(undefined);
    fail("");
    if (path)
      api<T>(path, { ...JSON.parse(key), retry: String(rev) }, c.signal)
        .then(set)
        .catch((e) => {
          if (!c.signal.aborted) fail(e.message);
        });
    return () => c.abort();
  }, [path, key, rev]);
  return { data, error, retry: () => refresh(rev + 1) };
}
export function Message({
  error,
  retry,
}: {
  error?: string;
  retry?: () => void;
}) {
  return (
    <div role="status" className="notice">
      {error || "Reading public GitHub activity…"}{" "}
      {error && retry && (
        <button type="button" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  );
}
export function Modal({
  children,
  close,
  title,
}: {
  children: ReactNode;
  close: () => void;
  title: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onPointerDown={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <div className="line">
          <h2>{title}</h2>
          <button type="button" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
export function Github() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.82-.26.82-.58v-2.23c-3.34.73-4.04-1.41-4.04-1.41-.54-1.39-1.33-1.75-1.33-1.75-1.09-.75.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.49 1 .11-.77.42-1.3.76-1.6-2.66-.3-5.46-1.34-5.46-5.94 0-1.31.47-2.39 1.24-3.23-.12-.3-.54-1.53.12-3.18 0 0 1.01-.32 3.3 1.23a11.54 11.54 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.77.84 1.24 1.92 1.24 3.23 0 4.62-2.81 5.63-5.48 5.93.43.38.82 1.12.82 2.26v3.23c0 .32.22.7.83.58A12 12 0 0 0 12 .5Z" />
    </svg>
  );
}
export function Lookup({
  personal = false,
  big = false,
}: {
  personal?: boolean;
  big?: boolean;
}) {
  const [error, fail] = useState("");
  return (
    <div>
      <form
        className={`lookup ${big ? "big" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          try {
            const input = String(new FormData(e.currentTarget).get("lookup")),
              path = destination(input, personal);
            if (/^\/(w|u)\//.test(path)) {
              const name = path.split("/")[2];
              localStorage.recent = JSON.stringify(
                [
                  ...new Set([
                    name,
                    ...JSON.parse(localStorage.recent || "[]"),
                  ]),
                ].slice(0, 6),
              );
            }
            go(path);
          } catch (err) {
            fail((err as Error).message);
          }
        }}
      >
        <Github />
        <input
          name="lookup"
          required
          aria-label="GitHub username or URL"
          placeholder="GitHub username or URL"
          autoComplete="off"
          onChange={() => fail("")}
        />
        <kbd>/</kbd>
        <button type="submit" aria-label="Search GitHub" className="primary">
          {big ? (
            <>
              Explore <ArrowRight />
            </>
          ) : (
            <Search />
          )}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function StateIcon({ i }: { i: Item }) {
  const Icon =
    i.kind !== "pull"
      ? CircleDot
      : i.state === "Merged"
        ? GitMerge
        : i.state === "Closed"
          ? GitPullRequestClosed
          : GitPullRequest;
  return <Icon className={i.state} />;
}
export function Rows({
  items,
  open,
  extra,
}: {
  items: Item[];
  open: (i: Item) => void;
  extra?: (i: Item) => ReactNode;
}) {
  const [limit, setLimit] = useState(100);
  const visible = extra ? items.slice(0, limit) : items;
  return items.length ? (
    <div>
      {visible.map((i) => (
        <div className="row" key={i.id}>
          <button type="button" data-item onClick={() => open(i)}>
            <StateIcon i={i} />
            <span className="grow">
              <strong>{i.title}</strong>
              <small>
                {i.repo} <code>#{i.n}</code>{" "}
                {i.comments > 0 ? ` · ${i.comments} comments` : ""}
              </small>
              {extra?.(i)}
            </span>
            <span className={`state ${i.state}`}>
              {i.draft ? "Draft" : i.state}
            </span>
            <small title={i.updated}>
              {age(i.updated) === 0 ? "Today" : `${age(i.updated)}d ago`}
            </small>
          </button>
          <a
            href={i.url}
            aria-label={`Open #${i.n} on GitHub`}
            target="_blank"
            rel="noreferrer"
          >
            <ArrowUpRight />
          </a>
        </div>
      ))}
      {visible.length < items.length && (
        <button type="button" onClick={() => setLimit(limit + 100)}>
          Show more · {items.length - visible.length} remaining
        </button>
      )}
    </div>
  ) : (
    <p className="notice">No matches in the loaded activity.</p>
  );
}
export function download(text: string, file: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function Commands({ user, close }: { user: string; close: () => void }) {
  const [term, set] = useState("");
  return (
    <Modal title="Jump to" close={close}>
      <Lookup personal />
      <input
        placeholder="Filter commands"
        aria-label="Filter commands"
        value={term}
        onChange={(e) => set(e.target.value)}
      />
      {[
        "Today",
        "Pull requests",
        "Repositories",
        "Recovery",
        "Issues",
        "Analytics",
        "Reports",
        "Settings",
        "Documentation",
        "Failed checks",
        "Changes requested",
        "Search notes",
        "Refresh",
        "Theme",
      ]
        .filter((s) => s.toLowerCase().includes(term.toLowerCase()))
        .map((s) => (
          <button
            type="button"
            className="cmd"
            key={s}
            onClick={() => {
              if (s === "Theme") {
                document.getElementById("theme")?.click();
                close();
              } else if (s === "Refresh") location.reload();
              else
                go(
                  s === "Documentation"
                    ? "/docs"
                    : "/w/" +
                        user +
                        "/" +
                        ({
                          "Failed checks": "Today?signal=failed",
                          "Changes requested": "Today?signal=requested",
                          "Search notes": "Collections",
                        }[s] || s),
                );
            }}
          >
            {s}
            <CornerDownLeft />
          </button>
        ))}
      <p>
        / Search · G then T, P, R, I or A · J/K Move · Enter Open · Esc Close
      </p>
    </Modal>
  );
}
