import { changedFiles } from "./core/github.ts";
import { summarize } from "./core/adapters.ts";
import { widget, directory, health } from "./core/services.ts";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { accounts } from "./core/accounts.ts";
import { existsSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { z } from "zod";
import {
  profile,
  search,
  repository,
  detail,
  RemoteError,
  searchInput,
} from "./core/github.ts";
if (!process.argv.includes("--no-dotenv") && existsSync(".env"))
  process.loadEnvFile(".env");
const prod = process.argv.includes("--production"),
  app = express(),
  port = Number(process.env.PORT || 4173);
const origin =
  process.env.APP_ORIGIN ||
  process.env.RENDER_EXTERNAL_URL ||
  `http://localhost:${port}`;
const auth = !!(
  process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
);
const db = auth ? await accounts(process.env.DATABASE_URL) : null;
app.use(
  helmet({
    contentSecurityPolicy: prod
      ? {
          directives: {
            "img-src": [
              "'self'",
              "data:",
              "https://avatars.githubusercontent.com",
              "https://github.com",
            ],
            "upgrade-insecure-requests": null,
          },
        }
      : false,
    crossOriginOpenerPolicy: false,
    strictTransportSecurity: origin.startsWith("https:"),
  }),
);
// Hosting probes must still work when the public API quota is exhausted.
app.get("/api/health", async (_req, res) => {
  if (db) await db.lookup("health");
  res.set("Cache-Control", "no-store").json({ status: "ok" });
});
app.use(
  "/api",
  rateLimit({ windowMs: 60000, limit: 100 }),
  express.json({ limit: "1mb" }),
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET" && req.headers.origin !== origin)
      return res.sendStatus(403);
    next();
  },
);
app.get("/api/programs", async (req, res) =>
  res.json(await directory(Number(req.query.year))),
);
app.get("/api/health/repository", async (req, res) =>
  res.json(await health(String(req.query.repo))),
);
app.get("/api/badge/:login.svg", async (req, res) => {
  const svg = await widget(req.params.login);
  res
    .set({
      "Cache-Control": "public,max-age=180",
      "Cross-Origin-Resource-Policy": "cross-origin",
    })
    .type("image/svg+xml")
    .send(svg);
});
const summaryHost =
  process.env.SUMMARY_ENDPOINT && process.env.SUMMARY_MODEL
    ? new URL(process.env.SUMMARY_ENDPOINT).host
    : undefined;
app.post(
  "/api/summary",
  rateLimit({ windowMs: 60000, limit: 4 }),
  async (req, res) => {
    if (!summaryHost || !(await session(req))) return res.sendStatus(403);
    const body = z
      .object({ repo: z.string(), n: z.number().int().positive() })
      .parse(req.body);
    const d = await detail(body.repo, body.n);
    return res.json(await summarize(d));
  },
);
app.get("/api/files", async (req, res) =>
  res.json(await changedFiles(String(req.query.repo), Number(req.query.n))),
);
app.get("/api/profile", async (req, res) =>
  res.json(await profile(String(req.query.user))),
);
app.get("/api/search", async (req, res) =>
  res.json(await search(searchInput.parse(req.query))),
);
app.get("/api/repo", async (req, res) =>
  res.json(await repository(String(req.query.repo))),
);
app.get("/api/detail", async (req, res) =>
  res.json(
    await detail(
      String(req.query.repo),
      Number(req.query.n),
      z.enum(["issues", "issue", "pull"]).parse(req.query.kind),
    ),
  ),
);
const nonce = () => randomBytes(32).toString("hex");
const cookie = (req: express.Request, key: string) =>
  req.headers.cookie
    ?.split("; ")
    .find((c) => c.startsWith(`${key}=`))
    ?.slice(key.length + 1) || "";
const options = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: origin.startsWith("https:"),
  path: "/api",
};
async function session(req: express.Request) {
  return db?.lookup(cookie(req, "pc"));
}
app.get("/api/session", async (req, res) => {
  const user = await session(req);
  res.json({ auth, user, summary: user ? summaryHost : undefined });
});
app.get("/api/login", (_req, res) => {
  if (!auth) return res.sendStatus(404);
  const state = nonce();
  const verifier = nonce();
  res.cookie("state", state, { ...options, maxAge: 600000 });
  res.cookie("verifier", verifier, { ...options, maxAge: 600000 });
  res.redirect(
    "https://github.com/login/oauth/authorize?" +
      new URLSearchParams({
        client_id: z.string().min(1).parse(process.env.GITHUB_CLIENT_ID),
        state,
        scope: "",
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
        code_challenge_method: "S256",
        redirect_uri: `${origin}/api/callback`,
      }),
  );
});
app.get("/api/callback", async (req, res) => {
  const verifier = cookie(req, "verifier");
  if (
    !db ||
    !/^[a-f0-9]{64}$/.test(verifier) ||
    !req.query.state ||
    cookie(req, "state") !== req.query.state
  )
    return res.sendStatus(403);
  res.clearCookie("state", options);
  res.clearCookie("verifier", options);
  if (req.query.error === "access_denied")
    return res
      .status(403)
      .send("Sign-in canceled. Public search remains available.");
  const result = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    signal: AbortSignal.timeout(12000),
    headers: { Accept: "application/json" },
    body: new URLSearchParams({
      client_id: z.string().min(1).parse(process.env.GITHUB_CLIENT_ID),
      client_secret: z.string().min(1).parse(process.env.GITHUB_CLIENT_SECRET),
      code: z.string().min(1).parse(req.query.code),
      code_verifier: verifier,
      redirect_uri: `${origin}/api/callback`,
    }),
  });
  if (!result.ok)
    return res
      .status(502)
      .send("GitHub sign-in unavailable. Try signing in again.");
  const token = z
    .object({ access_token: z.string(), scope: z.literal("") })
    .safeParse(await result.json());
  if (!token.success)
    return res
      .status(403)
      .send(
        "GitHub sign-in failed. Verify the callback and use a dedicated OAuth app without extra scopes.",
      );
  const user = z.object({ login: z.string(), id: z.number() }).parse(
    await (
      await fetch("https://api.github.com/user", {
        signal: AbortSignal.timeout(12000),
        headers: { Authorization: `Bearer ${token.data.access_token}` },
      })
    ).json(),
  );
  const id = nonce(),
    ttl = 86400000 * 7;
  if (cookie(req, "pc")) await db.logout(cookie(req, "pc"));
  await db.create(id, String(user.id), Date.now() + ttl);
  res.cookie("pc", id, { ...options, maxAge: ttl });
  res.redirect(`/w/${user.login}/Settings`);
});
app.all("/api/sync", async (req, res) => {
  const owner = await session(req);
  if (!owner || !db) return res.sendStatus(401);
  const account =
    owner +
    "/" +
    z
      .string()
      .regex(/^[a-z0-9-]{1,39}$/i)
      .parse(req.query.workspace)
      .toLowerCase();
  if (req.method === "GET") {
    const row = await db.read(account);
    return res.json({
      revision: row?.revision || 0,
      payload: row ? JSON.parse(String(row.payload)) : null,
    });
  }
  if (req.method === "DELETE") {
    await db.remove(account);
    return res.json({ ok: true });
  }
  if (req.method !== "PUT") return res.sendStatus(405);
  const { revision, payload } = z
    .object({
      revision: z.number().int().nonnegative(),
      payload: z.record(z.string(), z.unknown()),
    })
    .parse(req.body);
  const next = await db.write(account, revision, payload);
  if (!next)
    return res.status(409).json({
      error:
        "Newer copy found. Export your local data before restoring the server copy.",
    });
  res.json({ revision: next });
});
app.post("/api/logout", async (req, res) => {
  await db?.logout(cookie(req, "pc"));
  res.clearCookie("pc", options);
  res.json({ ok: true });
});
app.get("/sitemap.xml", (_req, res) =>
  res
    .type("application/xml")
    .send(
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${["", "docs", "about", "privacy", "terms", "contributing", "changelog"].map((path) => `<url><loc>${new URL(origin).origin}/${path}</loc></url>`).join("")}</urlset>`,
    ),
);
app.use("/w", (_req, res, next) => {
  res.set("X-Robots-Tag", "noindex, nofollow");
  next();
});
app.use("/api", (_req, res) => res.sendStatus(404));
app.use(
  (
    e: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    res
      .status(
        e instanceof RemoteError
          ? e.status
          : e instanceof z.ZodError
            ? 400
            : 502,
      )
      .json({
        error:
          e instanceof RemoteError
            ? e.message
            : "Unable to read that GitHub result. Check the address and retry.",
      });
  },
);
if (prod) {
  app.use(express.static("dist"));
  app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
} else {
  const vite = await import("vite");
  const server = await vite.createServer({
    server: {
      middlewareMode: true,
      fs: {
        deny: ["**/.env*", "**/*.sqlite*", "**/.git/**", "**/*.{key,pem}"],
      },
    },
    appType: "spa",
  });
  app.use(server.middlewares);
}
app.listen(port, process.env.HOST || "127.0.0.1", () =>
  console.log(`PullCrumbs ${origin}`),
);
