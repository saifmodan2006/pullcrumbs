import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import { z } from "zod";
import { slug, age, report } from "./core/model.ts";
import { search } from "./core/github.ts";
import { deliver } from "./core/adapters.ts";
if (existsSync(".env")) process.loadEnvFile(".env");
const { values } = parseArgs({
  options: { deliver: { type: "boolean" }, watch: { type: "boolean" } },
});
const user = z.string().regex(slug).parse(process.env.DIGEST_USER);
const db = new DatabaseSync(
  values.deliver ? process.env.DIGEST_DB || "digests.sqlite" : ":memory:",
);
db.exec(
  "CREATE TABLE IF NOT EXISTS delivered (id TEXT PRIMARY KEY, sent INTEGER NOT NULL)",
);
async function tick() {
  const now = new Date();
  const week = new Date(now);
  week.setUTCDate(now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
  const key = [user, week.toISOString().slice(0, 10)].join("/");
  const channels = values.deliver
    ? z
        .array(z.enum(["email", "webhook"]))
        .parse(process.env.DIGEST_CHANNELS?.split(","))
    : [];
  const pending = channels.filter(
    (c) => !db.prepare("SELECT id FROM delivered WHERE id=?").get(key + c),
  );
  if (
    values.deliver &&
    (!pending.length ||
      now.getUTCHours() !==
        z.coerce
          .number()
          .int()
          .min(0)
          .max(23)
          .parse(process.env.DIGEST_HOUR_UTC || 9))
  )
    return;
  const page = await search({ mode: "pulls", user });
  const rows = page.items.filter((i) => age(i.updated) < 7);
  const body = `@${user} · ${rows.length} updated in seven days among ${page.items.length} recent public PRs\n${report(rows, "md")}`;
  if (!values.deliver) console.log(body);
  for (const channel of pending) {
    const inserted = db
      .prepare("INSERT OR IGNORE INTO delivered VALUES(?,?)")
      .run(key + channel, Date.now());
    if (!inserted.changes) continue;
    try {
      await deliver(body, channel);
    } catch (e) {
      db.prepare("DELETE FROM delivered WHERE id=?").run(key + channel);
      throw e;
    }
  }
}
do {
  try {
    await tick();
  } catch {
    console.error(
      "Cannot prepare or deliver digest. Verify settings and GitHub availability.",
    );
    if (!values.watch) process.exitCode = 1;
  }
  if (values.watch) await new Promise((r) => setTimeout(r, 900000));
} while (values.watch);
db.close();
