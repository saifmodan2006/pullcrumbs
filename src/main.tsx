import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  Moon,
  Sun,
  Command,
  GitPullRequest,
  GitMerge,
  GitPullRequestClosed,
  FolderGit2,
  LockKeyhole,
  Menu,
  Star,
} from "lucide-react";
import { stats, type Profile, type Page } from "../core/model.ts";
import { Trail } from "./Trail";
import {
  Lookup,
  api,
  Github,
  Rows,
  Modal,
  Message,
  Commands,
  go,
  useApi,
} from "./common";
import { DetailPage, RepoPage, inspect } from "./detail";
import { Workspace } from "./workspace";
import "./styles.css";
const [_, route, name, view, kind, num] = location.pathname
  .split("/")
  .map((s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return "";
    }
  });
const sample = "antfu";
const workspace = route === "w",
  user = workspace || route === "u" ? name : localStorage.last || sample;
const docs: Record<string, string[]> = {
  "How it works": [
    "Search by GitHub username or paste a repository, issue or PR URL. Public profiles show accessible authored pull requests, newest first. Load older pages for wider coverage.",
    "Open a personal workspace and visit Recovery. Inactive work is flagged after 14 days by default. Inspect a PR to check reviews, comments and current CI. A question mark can signal a possible unanswered question. Always read the linked thread.",
    "Pin work, add a private note, or snooze until activity. These live in this browser unless you explicitly sync. Share a public portfolio from Reports.",
  ],
  Documentation: [
    "Use / to focus search and Ctrl or Cmd + K for commands. Press G then T for Today, P for pull requests, R for repositories, I for issues or A for analytics. J and K move between results.",
    "Counts cover loaded public pull requests only. GitHub Search may lag and caps each query at 1,000. A public-only GraphQL token enables deeper authored histories. Refresh after a few minutes to see new activity.",
    "Open a repository to check contribution guidelines or compare a proposed change with public issues and pull requests. In Discover, filter unassigned issues by label and language.",
    "Personal tools work locally. Optional GitHub login identifies the owner of an account backup. No access to private repositories is requested.",
  ],
  About: [
    "PullCrumbs helps open-source contributors pick up unfinished work. Find past repositories, inspect feedback and plan what to revisit.",
    "Created by Saif Modan. Released under the MIT license.",
  ],
  Privacy: [
    "Lookups go to this server and GitHub. Public results can be cached in memory for three minutes. Search history, personal notes and preferences are local to this browser. Other people using this browser profile can access them.",
    "Explicit account sync stores a copy on this server. Delete it in Settings. Clear local data before leaving a shared device. No analytics trackers.",
  ],
  Terms: [
    "Use public data responsibly and verify evidence on GitHub. This open-source software is provided as is under the MIT license.",
  ],
  Changelog: [
    "0.1.0 · Public search, personal recovery, contribution reports and local developer tools.",
  ],
  Contributing: [
    "Read CONTRIBUTING.md in the source tree. Include a reproducible example and tests. Remove tokens and private notes from all reports.",
  ],
};
function Info({ title }: { title: string }) {
  return (
    <>
      <h1>{title}</h1>
      {docs[title]?.map((t) => (
        <p key={t}>{t}</p>
      ))}
      {title === "About" && (
        <a className="blue" href="https://devbysaif.in/">
          Saif Modan ↗
        </a>
      )}
      <Lookup />
    </>
  );
}
function Preview() {
  const profile = useApi<Profile>("profile", { user: sample }),
    page = useApi<Page>("search", { mode: "pulls", user: sample });
  const [filter, set] = useState("All activity"),
    p = profile.data,
    items = page.data?.items || [],
    s = stats(items, sample);
  return (
    <div className="preview" id="preview">
      <div className="previewLabel">
        <span>
          <i /> Live preview
        </span>
        <a href={`/u/${sample}`}>
          View full profile <ArrowUpRight />
        </a>
      </div>
      <div className="panel">
        {p && page.data ? (
          <>
            <div className="previewHead">
              <a className="identity" href={`/u/${sample}`}>
                <img src={p.avatar_url} alt="" />
                <div>
                  <b>{p.name || sample}</b>
                  <small>@{sample}</small>
                </div>
              </a>
              <div className="metrics">
                {(
                  [
                    [GitPullRequest, "Pull requests", s.pulls, "Open"],
                    [GitMerge, "Merged", s.merged, "Merged"],
                    [FolderGit2, "Repositories", s.repositories, "Repo"],
                    [GitPullRequestClosed, "Closed", s.closed, "Closed"],
                  ] as const
                ).map(([Icon, label, n, state]) => (
                  <div key={label}>
                    <small>
                      <Icon className={state} />
                      {label}
                    </small>
                    <b>{n}</b>
                  </div>
                ))}
              </div>
            </div>
            <div className="previewTabs">
              <div className="tabs">
                {["All activity", "Open", "Merged", "Closed"].map((v) => (
                  <button
                    type="button"
                    key={v}
                    aria-pressed={filter === v}
                    onClick={() => set(v)}
                  >
                    {v}
                  </button>
                ))}
              </div>
              <small>Latest {items.length} public PRs</small>
            </div>
            <Rows
              items={items
                .filter((i) => filter === "All activity" || filter === i.state)
                .slice(0, 4)}
              open={inspect}
            />
          </>
        ) : (
          <Message
            error={page.error || profile.error}
            retry={() => {
              profile.retry();
              page.retry();
            }}
          />
        )}
      </div>
    </div>
  );
}
function Home({ dark }: { dark: boolean }) {
  const [recent, set] = useState<string[]>(
    JSON.parse(localStorage.recent || "[]"),
  );
  return (
    <main>
      <section className="hero">
        <Trail dark={dark} />
        <div className="intro">
          <h1>
            Every contribution
            <br />
            leaves a{" "}
            <em>
              trail<span>.</span>
            </em>
          </h1>
          <p>
            Explore your GitHub pull requests, rediscover forgotten
            <br className="wide" /> work, and see what needs your attention.
          </p>
          <Lookup big />
          <div className="examples">
            {recent.length ? "Recent" : "Try"}
            {(recent.length
              ? recent.slice(0, 3)
              : [sample, "sindresorhus", "torvalds"]
            ).map((n) => (
              <a key={n} href={`/u/${n}`}>
                @{n}
              </a>
            ))}
            {(recent.length && (
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem("recent");
                  set([]);
                }}
              >
                Clear
              </button>
            )) ||
              null}
          </div>
        </div>
      </section>
      <Preview />
      <p className="privacy">
        <LockKeyhole /> Public GitHub data only. No sign-in required.
      </p>
    </main>
  );
}
const project = "saifmodan2006/pullcrumbs";
function useStarCount() {
  const [stars, setStars] = useState<number>();
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      if (document.hidden) return;
      try {
        const { stargazers_count } = await api<{ stargazers_count: number }>(
          "repo",
          { repo: project },
          controller.signal,
        );
        if (Number.isSafeInteger(stargazers_count) && stargazers_count >= 0)
          setStars(stargazers_count);
      } catch {
        // Keep the last known count when GitHub is unavailable.
      }
    }
    refresh();
    const timer = setInterval(refresh, 180_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return stars;
}
function App() {
  const stars = useStarCount();
  const [badgeUnavailable, setBadgeUnavailable] = useState(false);
  const [dark, toggle] = useState(
    localStorage.theme
      ? localStorage.theme === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const [dialog, show] = useState(""),
    session = useApi<{ auth: boolean; user?: string }>("session");
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)"),
      sync = () => {
        if (!localStorage.theme) toggle(media.matches);
      };
    let prefix = 0;
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        show("Commands");
        return;
      }
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        document.querySelector("dialog") ||
        /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
      )
        return;
      if (e.key === "/") {
        e.preventDefault();
        const input = document.querySelector<HTMLInputElement>(".lookup input");
        if (input) input.focus();
        else show("Commands");
      }
      if (e.key === "?") show("Commands");
      const dest: Record<string, string> = {
        t: "Today",
        p: "Pull requests",
        r: "Repositories",
        i: "Issues",
        a: "Analytics",
      };
      if (Date.now() - prefix < 1200 && dest[e.key])
        go(`/w/${user}/${dest[e.key]}`);
      prefix = e.key === "g" ? Date.now() : 0;
      if (["j", "k"].includes(e.key)) {
        const rows = Array.from(
          document.querySelectorAll<HTMLButtonElement>("[data-item]"),
        );
        rows[
          Math.max(
            0,
            rows.indexOf(document.activeElement as HTMLButtonElement) +
              (e.key === "j" ? 1 : -1),
          )
        ]?.focus();
      }
    };
    window.addEventListener("keydown", key);
    media.addEventListener("change", sync);
    return () => {
      window.removeEventListener("keydown", key);
      media.removeEventListener("change", sync);
    };
  }, []);
  const nav = (
    <>
      <button type="button" onClick={() => show("How it works")}>
        How it works
      </button>
      <a href="/docs">Docs</a>
      <a href="/about">About</a>
      <a
        className="action"
        href={`https://github.com/${project}`}
        target="_blank"
        rel="noopener noreferrer"
      >
        <Star aria-hidden="true" /> Star on GitHub
        {stars !== undefined && (
          <span className="starCount">
            {stars.toLocaleString()}
          </span>
        )}
      </a>
      <a
        className="action huntBadge"
        href="https://www.producthunt.com/products/pullcrumbs?launch=pullcrumbs"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="PullCrumbs on Product Hunt"
      >
        {badgeUnavailable ? (
          "Product Hunt"
        ) : (
          <img
            src={`https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1381598&theme=${dark ? "dark" : "light"}`}
            width="167"
            height="40"
            alt="PullCrumbs on Product Hunt"
            referrerPolicy="no-referrer"
            onError={() => setBadgeUnavailable(true)}
          />
        )}
      </a>
    </>
  );
  const info =
    route === "docs"
      ? "Documentation"
      : Object.keys(docs).find((s) => s.toLowerCase() === route);
  return (
    <>
      <header>
        <nav>
          <a href="/" className="brand">
            <img alt="" src="/mark.svg" />
            PullCrumbs
          </a>
          <div className="links">{nav}</div>
          <div className="actions">
            <button
              type="button"
              className="menu"
              onClick={() => show("Menu")}
              aria-label="Navigation"
            >
              <Menu />
            </button>
            <button
              type="button"
              id="theme"
              aria-label={dark ? "Use light theme" : "Use dark theme"}
              onClick={() => {
                localStorage.theme = dark ? "light" : "dark";
                toggle(!dark);
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            {route === "u" || workspace ? (
              <button type="button" onClick={() => show("Commands")}>
                <Command /> K
              </button>
            ) : session.data?.auth && !session.data.user ? (
              <a href="/api/login" className="ink">
                <Github /> Sign in with GitHub
              </a>
            ) : (
              <a className="ink" href={`/w/${user}/Today`}>
                <span>Open </span>workspace <ArrowUpRight />
              </a>
            )}
          </div>
        </nav>
      </header>
      {!route || route === "search" ? (
        <Home dark={dark} />
      ) : info ? (
        <main className="paper narrow">
          <Info title={info} />
        </main>
      ) : route === "repo" && name && view ? (
        num ? (
          <DetailPage repo={`${name}/${view}`} n={num} kind={kind} />
        ) : (
          <RepoPage repo={`${name}/${view}`} />
        )
      ) : (workspace || route === "u") && name ? (
        <Workspace
          user={name}
          view={view || (workspace ? "Today" : "Overview")}
          personal={workspace}
        />
      ) : (
        <main className="paper narrow">
          <h1>Page not found</h1>
          <Lookup />
        </main>
      )}
      <footer>
        <a href="https://devbysaif.in/">Built by Saif Modan ↗</a>
        {["Docs", "Contributing", "Changelog", "Privacy", "Terms"].map((s) => (
          <a href={`/${s.toLowerCase()}`} key={s}>
            {s}
          </a>
        ))}
      </footer>
      {dialog === "Commands" ? (
        <Commands user={user} close={() => show("")} />
      ) : (
        dialog && (
          <Modal
            title={dialog === "Menu" ? "Navigation" : "PullCrumbs"}
            close={() => show("")}
          >
            {dialog === "Menu" ? (
              <div className="tools">{nav}</div>
            ) : (
              <Info title={dialog} />
            )}
          </Modal>
        )
      )}
    </>
  );
}
const root = document.getElementById("root");
if (!root) throw Error("Missing app root");
createRoot(root).render(<App />);
