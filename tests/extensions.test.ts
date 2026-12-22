import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
test("Chromium popup requests only the active GitHub repository and rejects other hosts", async () => {
  const manifest = JSON.parse(
    readFileSync("extensions/chrome/manifest.json", "utf8"),
  );
  assert.deepEqual(manifest.host_permissions, ["https://api.github.com/*"]);
  const nodes: Record<string, Record<string, unknown>> = {};
  const requests: string[] = [];
  const document = {
    querySelector: (s: string) => (nodes[s] ??= { append: () => {} }),
    createElement: () => ({}),
  };
  let url = "https://example.org/project";
  const chrome = {
    storage: { local: { get: async () => ({}), set: async () => {} } },
    tabs: { query: async () => [{ url }] },
  };
  const fetch = async (s: string) => {
    requests.push(decodeURIComponent(s));
    return Response.json({ items: [], total_count: 0 });
  };
  runInNewContext(readFileSync("extensions/chrome/popup.js", "utf8"), {
    chrome,
    document,
    URL,
    fetch,
  });
  await Promise.resolve();
  nodes["#site"].value = "http://localhost:4173";
  nodes["#user"].value = "dev";
  const submit = nodes.form.onsubmit as (event: object) => Promise<void>;
  await submit({ preventDefault() {} });
  assert.equal(requests.length, 0);
  url = "https://github.com/org/repo/pull/2";
  await submit({ preventDefault() {} });
  assert.match(requests[0], /repo:org\/repo author:dev/);
});
test("VS Code tree links and checkout text are read only", async () => {
  const exports: { activate?: (context: object) => void } = {};
  let provider: { getChildren(): Promise<{ checkout: string }[]> } | undefined;
  const vscode = {
    EventEmitter: class {},
    TreeItem: class {},
    workspace: {
      getConfiguration: () => ({
        get: (k: string) => (k === "user" ? "dev" : "http://localhost:4173"),
      }),
      onDidChangeConfiguration: () => {},
    },
    window: {
      registerTreeDataProvider: (_key: string, v: typeof provider) => {
        provider = v;
      },
    },
    commands: { registerCommand: () => {} },
    Uri: { parse: (s: string) => s },
  };
  runInNewContext(readFileSync("extensions/vscode/extension.cjs", "utf8"), {
    URL,
    require: () => vscode,
    exports,
    fetch: async () =>
      Response.json({ items: [{ repo: "org/repo", n: 11, title: "A" }] }),
  });
  exports.activate?.({ subscriptions: [] });
  const rows = await provider!.getChildren();
  assert.equal(rows.at(-1)?.checkout, "gh pr checkout 11 --repo org/repo");
});
