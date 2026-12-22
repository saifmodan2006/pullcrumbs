import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { homedir } from "node:os";
import { createHash } from "node:crypto";
import { chmodSync } from "node:fs";
export async function cached<T>(
  key: unknown,
  ttl: number,
  load: () => Promise<T>,
  path = join(homedir(), ".pullcrumbs-cache.sqlite"),
): Promise<T> {
  if (!ttl) return load();
  if (!Number.isInteger(ttl) || ttl < 0 || ttl > 86400)
    throw Error("Cache lifetime must be 0–86400 seconds.");
  const db = new DatabaseSync(path);
  try {
    if (process.platform !== "win32" && path !== ":memory:")
      chmodSync(path, 0o600);
    db.exec(
      "CREATE TABLE IF NOT EXISTS cache (id TEXT PRIMARY KEY,at INTEGER NOT NULL, value TEXT NOT NULL)",
    );
    const hash = createHash("sha256").update(JSON.stringify(key)).digest("hex");
    db.prepare("DELETE FROM cache WHERE at<?").run(Date.now() - 86400000);
    const row = db
      .prepare("SELECT value FROM cache WHERE id=? AND at>?")
      .get(hash, Date.now() - 1000 * ttl);
    if (row) return JSON.parse(String(row.value));
    const value = await load();
    db.prepare("INSERT OR REPLACE INTO cache VALUES(?,?,?)").run(
      hash,
      Date.now(),
      JSON.stringify(value),
    );
    return value;
  } finally {
    db.close();
  }
}
