#!/usr/bin/env node
import { cached } from "./core/cli-cache.ts";
import { parseArgs } from "node:util";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { run, actions } from "./core/actions.ts";
import { slug, report, type Item } from "./core/model.ts";
const file = join(homedir(), ".pullcrumbs.json");
const help =
  "pullcrumbs <command> [username | owner/repo#123] [--repo owner/repo] [--cursor value] [--pages 1..100] [--cache seconds] [--state open|merged|closed] [--external] [--weekly] [--days 14] [--q words] [--format json|csv|md]\n" +
  [
    ...Object.values(actions),
    "profile",
    "issues",
    "reviews",
    "export",
    "doctor",
    "config",
  ].join(" · ") +
  "\nUse config <username> to set the local default. Totals cover one page.";
try {
  const {
    positionals: [cmd, target],
    values: v,
  } = parseArgs({
    allowPositionals: true,
    options: {
      pages: { type: "string" },
      cache: { type: "string" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean" },
      external: { type: "boolean" },
      weekly: { type: "boolean" },
      json: { type: "boolean" },
      state: { type: "string" },
      repo: { type: "string" },
      days: { type: "string" },
      cursor: { type: "string" },
      q: { type: "string" },
      format: { type: "string" },
    },
  });
  const saved = existsSync(file)
    ? JSON.parse(readFileSync(file, "utf8")).user
    : undefined;
  if (v.version) console.log("0.1.0");
  else if (!cmd || v.help) console.log(help);
  else if (cmd === "doctor")
    console.log({
      node: process.version,
      graphql: !!process.env.PUBLIC_GITHUB_TOKEN,
      github: (await fetch("https://api.github.com/rate_limit")).status,
    });
  else if (cmd === "config") {
    if (target) {
      if (!slug.test(target)) throw Error("Invalid username");
      writeFileSync(file, JSON.stringify({ user: target }), { mode: 0o600 });
    }
    console.log(target || saved || "No default user.");
  } else {
    if (
      ![
        ...Object.values(actions),
        "profile",
        "issues",
        "reviews",
        "export",
      ].includes(cmd)
    )
      throw Error(help);
    const [repo, n] =
      cmd === "resume" ? (target || "").split("#") : [v.repo, undefined];
    const options = {
      ...v,
      user: cmd === "resume" ? undefined : target || saved,
      repo,
      number: Number(n),
      days: Number(v.days) || 14,
      pages: Number(v.pages || 1),
    };
    const result = await cached(
      [cmd, options, !!process.env.PUBLIC_GITHUB_TOKEN],
      Number(v.cache || 0),
      () => run(cmd, options),
    );
    if (
      "rows" in result &&
      result.rows &&
      ["csv", "md"].includes(v.format || "")
    ) {
      console.log(report(result.rows as Item[], v.format ?? "csv"));
      if (result.next) console.error(`Next cursor ${result.next}`);
    } else if (v.json || v.format === "json" || cmd === "export")
      console.log(JSON.stringify(result, null, 2));
    else if ("rows" in result && result.rows) {
      console.table(
        result.rows.map((i) => ({
          repository: i.repo,
          number: i.n,
          state: i.state,
          title: i.title,
          url: i.url,
        })),
      );
      console.log(
        "Loaded",
        result.loaded,
        "Next",
        result.next || "—",
        result.warning || "",
      );
    } else console.dir(result, { depth: null });
  }
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
