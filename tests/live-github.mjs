import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import { search, detail, profile } from "../core/github.ts";

if (existsSync(".env")) process.loadEnvFile(".env");
const {
  PUBLIC_GITHUB_TOKEN: token,
  GITHUB_CLIENT_ID: id,
  GITHUB_CLIENT_SECRET: secret,
} = process.env;
if (!token || !id || !secret) {
  console.error(
    "Live checks require PUBLIC_GITHUB_TOKEN, GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.",
  );
  process.exit(1);
}
const origin = new URL(process.env.APP_ORIGIN || "http://localhost:4173");
assert.ok(
  ["localhost", "127.0.0.1"].includes(origin.hostname),
  "Use a loopback installation for live verification.",
);
const login = await fetch(new URL("/api/login", origin), {
  redirect: "manual",
  signal: AbortSignal.timeout(5000),
});
assert.equal(login.status, 302, "The running server must have OAuth enabled.");
const target = new URL(login.headers.get("location"));
assert.equal(target.origin, "https://github.com");
assert.equal(target.pathname, "/login/oauth/authorize");
assert.ok(
  target.searchParams.get("client_id") === id,
  "The server is using a different client ID.",
);
assert.equal(
  target.searchParams.get("redirect_uri"),
  new URL("/api/callback", origin).href,
);
assert.equal(target.searchParams.get("scope"), "");
assert.equal(target.searchParams.get("code_challenge_method"), "S256");
assert.ok(target.searchParams.get("code_challenge")?.length === 43);
assert.ok(target.searchParams.get("state")?.length === 64);
assert.ok(
  ![secret, token].some((value) => target.href.includes(value)),
  "Unexpected credential in authorization URL.",
);
console.log(
  "OAuth redirect, origin, state, PKCE and requested scopes checked. Browser consent is a separate test.",
);
const user = "saifmodan2006";
const person = await profile(user);
assert.equal(person.login, user);
const first = await search({ mode: "pulls", user });
assert.equal(
  first.source,
  "GitHub GraphQL",
  "GraphQL access was unavailable. REST fallback does not pass this check.",
);
assert.ok(
  first.next?.startsWith("g:"),
  "Expected more than one page of public contributions.",
);
const second = await search({ mode: "pulls", user, cursor: first.next });
assert.equal(second.source, "GitHub GraphQL");
assert.ok(second.items.length > 0);
const pages = [...first.items, ...second.items];
assert.equal(new Set(pages.map((i) => i.id)).size, pages.length);
assert.ok(pages.every((i) => i.author.toLowerCase() === user));
const candidate = pages.find((i) => i.state === "Open") || pages[0];
const evidence = await detail(candidate.repo, candidate.n);
assert.ok(
  evidence.item.id === candidate.id || evidence.item.url === candidate.url,
);
assert.ok(
  Array.isArray(evidence.unresolved),
  "Review thread query did not return data.",
);
console.log(
  "Live GraphQL cursor and review thread checks passed for",
  pages.length,
  "public PRs.",
);
