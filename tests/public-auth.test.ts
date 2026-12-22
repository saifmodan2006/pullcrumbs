import test from "node:test";
import assert from "node:assert/strict";
import { profile } from "../core/github.ts";

test("public REST requests authenticate as the OAuth app without a user token", async (t) => {
	const env = process.env;
	process.env = {
		...env,
		GITHUB_CLIENT_ID: "example",
		GITHUB_CLIENT_SECRET: "fixture",
	};
	t.after(() => {
		process.env = env;
	});
	const seen: (string | null)[] = [];
	t.mock.method(
		globalThis,
		"fetch",
		async (url: string, options: RequestInit) => {
			assert.equal(new URL(url).origin, "https://api.github.com");
			seen.push(new Headers(options.headers).get("authorization"));
			return Response.json({
				login: "example",
				name: null,
				bio: null,
				avatar_url: "https://avatars.githubusercontent.com/u/1",
				created_at: "2020-01-01",
				public_repos: 1,
				html_url: "https://github.com/example",
			});
		},
	);
	await profile("example");
	delete process.env.GITHUB_CLIENT_SECRET;
	await profile("another");
	assert.deepEqual(seen, [
		"Basic " + Buffer.from("example:fixture").toString("base64"),
		null,
	]);
});
