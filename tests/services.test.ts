import { test } from "node:test";
import assert from "node:assert/strict";
import { accounts } from "../core/accounts.ts";
import { budget, detail, search, changedFiles } from "../core/github.ts";
import { summarize, deliver } from "../core/adapters.ts";
import { widget, directory, health, median } from "../core/services.ts";
import { inspectRun } from "../core/witness.ts";
import { createHash } from "node:crypto";
const url = "https://github.com/team/example/pull/9";
const base = {
  node_id: "n",
  number: 9,
  title: "Tests",
  html_url: url,
  state: "open",
  created_at: "2020-01-01T00:00:00Z",
  updated_at: "2020-01-02T00:00:00Z",
  user: { login: "contributor" },
  assignees: [],
  comments: 0,
  labels: [],
  head: { ref: "feature", sha: "a".repeat(40), repo: {} },
};
const searchResponse = {
  items: [base],
  total_count: 1450,
  incomplete_results: false,
};
test("compare-and-swap rejects concurrent writers and survives migration", async () => {
  const db = await accounts(process.env.TEST_DATABASE_URL, ":memory:");
  const key = crypto.randomUUID();
  try {
    assert.equal(await db.write(key, 0, { note: "draft" }), 1);
    const results = await Promise.all([
      db.write(key, 1, { value: "a" }),
      db.write(key, 1, { value: "b" }),
    ]);
    assert.equal(results.filter((v) => v === 2).length, 1);
    assert.equal((await db.read(key))?.revision, 2);
    await db.remove(key);
    assert.equal(await db.read(key), undefined);
  } finally {
    await db.close();
  }
});
test("rest history crosses 1000 without losing the cursor timestamp", async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (path: string) => {
    calls.push(decodeURIComponent(path));
    return Response.json(searchResponse);
  });
  const page = await search({ mode: "pulls", user: "example", cursor: "20" });
  assert.equal(page.next, "1|2020-01-01T00:00:00Z|1450");
  const next = await search({
    mode: "pulls",
    user: "example",
    cursor: page.next,
  });
  assert.match(calls[1], /created:<=2020-01-01/);
  assert.equal(next.next, "2|2020-01-01T00:00:00Z|1450");
});
test("review threads, human reviews, checks, changed files and model consent", async (t) => {
  const previous = process.env.PUBLIC_GITHUB_TOKEN;
  process.env.PUBLIC_GITHUB_TOKEN = "fixture";
  let modelCalls = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string, options: RequestInit) => {
      const path = String(input);
      if (path.startsWith("http://localhost:9000")) {
        modelCalls++;
        return Response.json({
          choices: [{ message: { content: "Summary" } }],
        });
      }
      if (path.endsWith("/graphql")) {
        const last =
          JSON.parse(String(options.body)).variables.after === "page2";
        return Response.json({
          data: {
            repository: {
              visibility: "PUBLIC",
              pullRequest: {
                reviewThreads: {
                  pageInfo: { hasNextPage: !last, endCursor: "page2" },
                  nodes: [
                    { isResolved: !last, comments: { nodes: [{ url }] } },
                  ],
                },
              },
            },
          },
        });
      }
      if (path.includes("/files"))
        return Response.json([
          {
            filename: "a.ts",
            additions: 1,
            deletions: 0,
            status: "modified",
            patch: "omitted",
          },
        ]);
      if (path.includes("/reviews"))
        return Response.json(
          Array(path.endsWith("page=1") ? 100 : 1).fill({
            user: { login: "reviewer" },
            html_url: url,
            submitted_at: "2020-01-01T02:00:00Z",
            state: "COMMENTED",
          }),
        );
      if (path.includes("/comments")) return Response.json([]);
      if (path.includes("/check-runs"))
        return Response.json({
          total_count: 101,
          check_runs: [
            {
              name: "tests",
              html_url: url,
              status: "completed",
              conclusion: path.endsWith("page=2") ? "failure" : "success",
            },
          ],
        });
      if (path.includes("/status")) return Response.json({ statuses: [] });
      return Response.json(base);
    },
  );
  try {
    const d = await detail("team/example", 9);
    assert.deepEqual(d.warnings, []);
    assert.equal(d.events.length, 101);
    assert.equal(d.checks.at(-1)?.state, "failure");
    assert.deepEqual(d.unresolved, [url]);
    assert.equal(
      "patch" in (await changedFiles("team/example", 9)).files[0],
      false,
    );
    assert.equal((await summarize(d, {})).source, "rules");
    assert.equal(modelCalls, 0);
    assert.equal(
      (
        await summarize(d, {
          SUMMARY_ENDPOINT: "http://localhost:9000/v1/chat/completions",
          SUMMARY_MODEL: "local",
        })
      ).text,
      "Summary",
    );
    assert.equal(modelCalls, 1);
  } finally {
    if (previous) process.env.PUBLIC_GITHUB_TOKEN = previous;
    else delete process.env.PUBLIC_GITHUB_TOKEN;
  }
});
test("directory, sampled reviews, dynamic widget and stub webhook", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async (input: string, options: RequestInit) => {
      const path = String(input);
      if (path.includes("summerofcode"))
        return Response.json([{ name: "Sample", slug: "sample" }]);
      if (path.includes("localhost:9000")) {
        assert.equal(options.body, '{"text":"public test"}');
        return new Response("ok");
      }
      return Response.json(searchResponse);
    },
  );
  assert.equal((await directory(2019)).orgs.length, 1);
  assert.equal((await health("team/example")).medianHours, 2);
  assert.equal(median([1, 2, 3, 10]), 2.5);
  assert.match(await widget("example"), /1 open/);
  await assert.rejects(widget("<script>"));
  await deliver("public test", "webhook", {
    DIGEST_WEBHOOK: "http://localhost:9000/test",
  });
  await assert.rejects(
    deliver("private", "webhook", { DIGEST_WEBHOOK: "http://example.com" }),
  );
  await assert.rejects(deliver("private", "email", {}));
});
test("ShipWitness checksum and exact commit binding", async () => {
  const commit = "a".repeat(40);
  const bytes = new TextEncoder().encode(
    JSON.stringify({
      schema: 2,
      id: "demo",
      version: "0.2",
      startedAt: base.created_at,
      commit,
      policy: { passed: true, unmet: [] },
      results: [],
    }),
  ).buffer;
  const sum = createHash("sha256").update(new Uint8Array(bytes)).digest("hex");
  assert.equal((await inspectRun(bytes, sum, commit)).id, "demo");
  await assert.rejects(inspectRun(bytes, sum, "b".repeat(40)), /commit/);
  await assert.rejects(inspectRun(bytes, "x", commit), /checksum/);
});
test("quota cooldown prevents further upstream calls", async (t) => {
  const spy = t.mock.method(globalThis, "fetch", async () => new Response());
  budget("search", 0, Date.now() + 30000);
  await assert.rejects(
    search({ mode: "issues", user: "budget" }),
    /quota exhausted/,
  );
  assert.equal(spy.mock.callCount(), 0);
});
