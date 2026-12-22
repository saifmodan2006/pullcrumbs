import { z } from "zod";
const run = z.object({
  schema: z.literal(2),
  id: z.string(),
  version: z.string(),
  startedAt: z.iso.datetime(),
  commit: z.string(),
  policy: z.object({ passed: z.boolean(), unmet: z.array(z.string()) }),
  results: z.array(
    z.object({
      id: z.string(),
      status: z.enum(["passed", "failed", "error", "timeout", "skipped"]),
      durationMs: z.number().nonnegative(),
    }),
  ),
});
export async function inspectRun(
  bytes: ArrayBuffer,
  checksum: string,
  sha: string,
) {
  if (bytes.byteLength > 4000000) throw Error("Maximum report size is 4 MB.");
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  if (hash !== checksum.trim()) throw Error("Report checksum mismatch.");
  const parsed = run.safeParse(JSON.parse(new TextDecoder().decode(bytes)));
  if (!parsed.success) throw Error("Expected a ShipWitness schema 2 run.");
  if (!/^[a-f\d]{40}$/i.test(sha) || parsed.data.commit !== sha)
    throw Error("Report does not match the PR head commit.");
  return parsed.data;
}
