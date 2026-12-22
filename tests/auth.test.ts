import { fork } from "node:child_process";
import { once } from "node:events";
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
test(
  "OAuth state, secure session boundary, revision conflicts, deletion and sign-out",
  { timeout: 15000 },
  async (t) => {
    const child = fork(
      "tests/auth.fixture.mjs",
      ["--production", "--no-dotenv"],
      {
        env: {
          ...process.env,
          DATABASE_URL: process.env.TEST_DATABASE_URL || "",
          DB_PATH: ":memory:",
          PORT: "0",
          HOST: "127.0.0.1",
          APP_ORIGIN: "http://localhost:4001",
          GITHUB_CLIENT_ID: "test",
          GITHUB_CLIENT_SECRET: "test",
        },
      },
    );
    t.after(() => child.kill());
    const [{ port }] = await once(child, "message");
    const api = "http://127.0.0.1:" + port + "/api/";
    const login = await fetch(api + "login", { redirect: "manual" });
    const state = login.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const target = new URL(login.headers.get("location") || "");
    assert.equal(target.origin, "https://github.com");
    assert.equal(
      target.searchParams.get("redirect_uri"),
      "http://localhost:4001/api/callback",
    );
    assert.equal(target.searchParams.get("scope"), "");
    assert.equal(target.searchParams.get("code_challenge_method"), "S256");
    const verifier = state.split("verifier=")[1].split(";")[0];
    assert.equal(
      target.searchParams.get("code_challenge"),
      createHash("sha256").update(verifier).digest("base64url"),
    );
    const callback = api + "callback?state=" + target.searchParams.get("state");
    const noVerifier = await fetch(callback + "&code=a", {
      headers: { cookie: state.split(";")[0] },
    });
    assert.equal(noVerifier.status, 403);
    const denied = await fetch(callback + "&error=access_denied", {
      headers: { cookie: state },
    });
    assert.equal(denied.status, 403);
    const invalid = await fetch(api + "callback?state=invalid&code=a", {
      headers: { cookie: state },
    });
    assert.equal(invalid.status, 403);
    const result = await fetch(callback + "&code=a", {
      headers: { cookie: state },
      redirect: "manual",
    });
    const session = result.headers
      .getSetCookie()
      .find((c) => c.startsWith("pc="))!;
    assert.match(session, /HttpOnly/);
    const headers = {
      cookie: session.split(";")[0],
      origin: "http://localhost:4001",
      "Content-Type": "application/json",
    };
    const url = api + "sync?workspace=dev";
    const write = {
      method: "PUT",
      headers,
      body: JSON.stringify({ revision: 0, payload: { note: "private" } }),
    };
    assert.equal(
      (
        await fetch(url, {
          ...write,
          headers: { ...headers, origin: "https://other.invalid" },
        })
      ).status,
      403,
    );
    assert.equal((await fetch(url, write)).status, 200);
    assert.equal((await fetch(url, write)).status, 409);
    assert.equal(
      (await (await fetch(url, { headers })).json()).payload.note,
      "private",
    );
    assert.equal(
      (await (await fetch(api + "sync?workspace=other", { headers })).json())
        .payload,
      null,
    );
    assert.equal((await fetch(url, { headers, method: "DELETE" })).status, 200);
    assert.equal((await (await fetch(url, { headers })).json()).payload, null);
    assert.equal(
      (await fetch(api + "logout", { headers, method: "POST" })).status,
      200,
    );
    assert.equal((await fetch(url, { headers })).status, 401);
  },
);
