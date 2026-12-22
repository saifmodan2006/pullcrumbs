import test from "node:test";
import assert from "node:assert/strict";
import {
  destination,
  stats,
  signals,
  report,
  similar,
  type Item,
  type Detail,
} from "../core/model.ts";
import { search, detail, profile } from "../core/github.ts";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const item: Item = {
  id: "x",
  repo: "org/repo",
  n: 5,
  title: "Fix mobile search",
  kind: "pull",
  state: "Open",
  author: "dev",
  url: "https://github.com/org/repo/pull/5",
  assigned: [],
  labels: [],
  draft: false,
  comments: 0,
  created: "2020-01-01",
  updated: "2020-01-02",
};
test("lookup routes", () => {
  for (const input of ["@dev", "dev", "https://github.com/dev/"])
    assert.equal(destination(input), "/u/dev");
  assert.equal(
    destination("github.com/foo/bar/issues/123?foo"),
    "/repo/foo/bar/issue/123",
  );
  assert.equal(
    destination("https://github.com/foo/bar/pull/5"),
    "/repo/foo/bar/pull/5",
  );
  for (const v of [
    "",
    "a--b",
    "https://example.com/user",
    "../secret",
    "owner/repo/issues/abc",
    "-me",
    "owner/..",
  ])
    assert.throws(() => destination(v));
});
test("aggregation counts external owners and excludes open from merge rate", () => {
  const s = stats(
    [
      item,
      { ...item, state: "Merged" },
      { ...item, repo: "DEV/pr", state: "Closed" },
    ],
    "dev",
  );
  assert.equal(s.external, 1);
  assert.equal(s.repositories, 2);
  assert.equal(s.mergeRate, "50%");
});
test("recovery protects completed work, includes check evidence, ignores bots and respects replies", () => {
  assert.equal(signals(item).length, 1);
  const feedback = {
    by: "reviewer",
    body: "Test?",
    url: item.url,
    date: "2020-01-02",
    state: "CHANGES_REQUESTED",
    bot: false,
  };
  const d: Detail = {
    item,
    events: [feedback, { ...feedback, by: "ci", bot: true }],
    checks: [{ state: "failure", url: item.url + "/checks", name: "build" }],
    warnings: [],
    requested: [],
    body: "",
  };
  assert.equal(signals(item, d)[0].url, item.url + "/checks");
  assert.equal(signals(item, d).length, 4);
  d.events.push(
    { ...feedback, by: "dev", body: "done", state: "Comment" },
    { ...feedback, body: "OK", state: "APPROVED" },
  );
  assert.equal(signals(item, d).length, 2);
  assert.deepEqual(signals({ ...item, state: "Closed" }, d), []);
});
test("exports allowlist public fields and escape spreadsheet formulas", () => {
  const enriched = { ...item, note: "private text", title: "=SUM(1,2)" };
  for (const f of ["csv", "md", "json"])
    assert.doesNotMatch(report([enriched], f), /private text/);
  assert.match(report([enriched], "csv"), /'=SUM/);
  assert.deepEqual(similar("New Search UI", "fix search results"), ["search"]);
});
test("GitHub adapter rejects malformed inputs before fetching", async () => {
  await assert.rejects(search({ mode: "pulls", user: "a b" }));
  await assert.rejects(detail("../x", 1));
  await assert.rejects(async () => profile("dev?"));
});
test("GraphQL visibility filter excludes non-public nodes and raw totals", async (t) => {
  const old = process.env.PUBLIC_GITHUB_TOKEN;
  process.env.PUBLIC_GITHUB_TOKEN = "test";
  try {
    t.mock.method(globalThis, "fetch", async () =>
      Response.json({
        data: {
          user: {
            pullRequests: {
              pageInfo: { hasNextPage: false, endCursor: null },
              nodes: ["PRIVATE", "INTERNAL", "PUBLIC"].map((visibility) => ({
                id: visibility,
                number: 5,
                title: visibility,
                url: item.url,
                state: "OPEN",
                isDraft: false,
                createdAt: item.created,
                updatedAt: item.updated,
                mergedAt: null,
                author: { login: "dev" },
                repository: { visibility, nameWithOwner: item.repo },
                labels: { nodes: [] },
                comments: { totalCount: 0 },
                assignees: { nodes: [] },
              })),
            },
          },
        },
      }),
    );
    const page = await search({ mode: "pulls", user: "dev" });
    assert.deepEqual(
      page.items.map((i) => i.title),
      ["PUBLIC"],
    );
    assert.equal(page.total, undefined);
  } finally {
    if (old) process.env.PUBLIC_GITHUB_TOKEN = old;
    else delete process.env.PUBLIC_GITHUB_TOKEN;
  }
});
test("MCP stdio handshake, tools and schema error", async () => {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: ["mcp.ts"] }),
  );
  try {
    const list = await client.listTools();
    assert.equal(list.tools.length, 15);
    const response = await client.callTool({
      name: "get_repository_health",
      arguments: { repo: "../x" },
    });
    assert.equal(response.isError, true);
  } finally {
    await client.close();
  }
});
test(
  "live public REST lookup and detail",
  { skip: !process.env.LIVE },
  async () => {
    const user = "saifmodan2006";
    assert.equal((await profile(user)).login, user);
    const page = await search({ mode: "pulls", user });
    assert.ok(page.items.length);
    const first = page.items[0];
    const result = await detail(first.repo, first.n);
    assert.equal(result.item.url, first.url);
  },
);
import { context, priority } from "../core/recovery.ts";
test("review priority and return context are based on visible events", () => {
  const d: Detail = {
    item,
    body: "Fix #52 and #52",
    checks: [{ state: "pending", name: "lint", url: item.url }],
    requested: [],
    events: [
      {
        by: "dev2",
        body: "Looks good",
        bot: false,
        url: item.url,
        date: item.created,
        state: "Comment",
      },
      {
        by: "ci",
        body: "lint",
        bot: true,
        url: item.url,
        date: item.updated,
        state: "Comment",
      },
    ],
    warnings: [],
  };
  assert.equal(priority(item, d).label, "Waiting for automation");
  assert.equal(context(d).feedback?.by, "dev2");
  assert.deepEqual(context(d).issues, ["52"]);
  d.conflict = true;
  assert.equal(priority(item, d).label, "High priority");
  assert.ok(priority(item, d).rank > priority(item).rank);
});
