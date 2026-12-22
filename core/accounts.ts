import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
type Row = { account?: string; payload?: string; revision?: number };
export async function accounts(
  connection?: string,
  path = process.env.DB_PATH || "pullcrumbs.sqlite",
) {
  const sql = readFileSync("migrations/001.sql", "utf8");
  const pool = connection
    ? new Pool({
        connectionString: connection,
        max: 6,
        connectionTimeoutMillis: 5000,
        statement_timeout: 10000,
      })
    : null;
  const sqlite = pool ? null : new DatabaseSync(path);
  if (pool) await pool.query(sql);
  if (sqlite) sqlite.exec(sql);
  async function run(statement: string, ...params: (string | number)[]) {
    if (pool) {
      let count = 0;
      const result = await pool.query<Row>(
        statement.replaceAll("?", () => `$${++count}`),
        params,
      );
      return result.rows[0] as Row | undefined;
    }
    return sqlite?.prepare(statement).get(...params) as Row | undefined;
  }
  return {
    async lookup(id: string) {
      return (
        await run(
          "SELECT account FROM sessions WHERE id=? AND expires>?",
          id,
          Date.now(),
        )
      )?.account;
    },
    async create(id: string, account: string, expiry: number) {
      await run("DELETE FROM sessions WHERE expires<=?", Date.now());
      await run(
        "INSERT INTO sessions(id,account,expires) VALUES(?,?,?)",
        id,
        account,
        expiry,
      );
    },
    async logout(id: string) {
      await run("DELETE FROM sessions WHERE id=?", id);
    },
    async read(account: string) {
      return run(
        "SELECT revision,payload FROM workspace WHERE account=?",
        account,
      );
    },
    async remove(account: string) {
      await run("DELETE FROM workspace WHERE account=?", account);
    },
    async write(account: string, revision: number, payload: unknown) {
      const value = JSON.stringify(payload);
      const row =
        revision === 0
          ? await run(
              "INSERT INTO workspace(account,revision,payload) VALUES(?,1,?) ON CONFLICT(account) DO NOTHING RETURNING revision",
              account,
              value,
            )
          : await run(
              "UPDATE workspace SET revision=revision+1,payload=? WHERE account=? AND revision=? RETURNING revision",
              value,
              account,
              revision,
            );
      return row?.revision;
    },
    async close() {
      sqlite?.close();
      await pool?.end();
    },
  };
}
