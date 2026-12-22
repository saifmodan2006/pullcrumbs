import { z } from "zod";
import { search, publicReviews } from "./github.ts";
import { slug, stats } from "./model.ts";

const orgSchema = z.array(
  z.object({
    name: z.string(),
    slug: z.string().regex(/^[\w.-]+$/),
    tagline: z.string().nullish(),
    technologies: z.array(z.string()).optional(),
  }),
);
type Directory = z.infer<typeof orgSchema>;
const directories = new Map<number, { at: number; orgs: Directory }>();
export async function directory(year: number) {
  z.number()
    .int()
    .min(2005)
    .max(new Date().getFullYear() + 1)
    .parse(year);
  const current = directories.get(year);
  if (current && Date.now() - current.at < 86400000) return current;
  const res = await fetch(
    `https://summerofcode.withgoogle.com/api/program/${year}/organizations/`,
    { signal: AbortSignal.timeout(12000), redirect: "error" },
  );
  if (!res.ok) throw Error("Directory not available");
  const orgs = orgSchema.parse(await res.json());
  const data = { at: Date.now(), orgs };
  directories.set(year, data);
  return data;
}

export function median(values: number[]) {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted.length
    ? (sorted[Math.floor(sorted.length / 2)] +
        sorted[Math.ceil(sorted.length / 2) - 1]) /
        2
    : null;
}
export async function health(repo: string) {
  const { items, at } = await search({ mode: "repo", repo });
  const sample = items
    .filter(
      (i) =>
        i.author.toLowerCase() !== repo.split("/")[0].toLowerCase() &&
        !i.author.endsWith("[bot]"),
    )
    .slice(0, 5);
  const rows = await Promise.all(
    sample.map(async (i) => {
      try {
        const reviews = await publicReviews(repo, i.n);
        const humans = reviews
          .filter(
            (r) =>
              r.user &&
              r.user.type !== "Bot" &&
              r.user.login !== i.author &&
              r.submitted_at,
          )
          .sort((a, b) =>
            String(a.submitted_at).localeCompare(String(b.submitted_at)),
          );
        const first = humans[0];
        return {
          url: i.url,
          state: i.state,
          created: i.created,
          review: first?.html_url,
          delay: first?.submitted_at
            ? (Date.parse(first.submitted_at) - Date.parse(i.created)) / 3600000
            : null,
          maintainer: humans.some((r) =>
            ["OWNER", "MEMBER", "COLLABORATOR"].includes(
              r.author_association || "",
            ),
          ),
          truncated: reviews.length === 100,
        };
      } catch {
        return { url: i.url, state: i.state, created: i.created, error: true };
      }
    }),
  );
  const delays = rows.flatMap((row) =>
    typeof row.delay === "number" ? [row.delay] : [],
  );
  return {
    at,
    rows,
    sample: rows.length,
    observed: delays.length,
    medianHours: median(delays),
    unreviewed: rows.filter(
      (r) => r.state === "Open" && r.delay === null && !r.truncated,
    ).length,
    maintainer: rows.filter((r) => r.maintainer).length,
    unknown: rows.filter((r) => r.error || r.truncated).length,
  };
}

export async function widget(user: string) {
  z.string().regex(slug).parse(user);
  const page = await search({ mode: "pulls", user });
  const s = stats(page.items, user);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="140" role="img" aria-label="Public contribution sample for ${user}"><rect width="540" height="140" rx="14" fill="#101932"/><g font-family="sans-serif" fill="#fff"><text x="24" y="36" font-size="18" fill="#afc6ff">PullCrumbs / @${user}</text><text x="24" y="79" font-size="23">${s.open} open · ${s.merged} merged · ${s.closed} closed</text><text x="24" y="114" font-size="15" fill="#b6c3dd">Latest ${s.pulls} public PRs · ${s.repositories} repositories · ${page.at.slice(0, 10)}</text></g></svg>`;
}
