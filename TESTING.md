# Release candidate verification

Local Windows tests and Linux containers. The browser suite uses isolated fixtures and skips loading the local credentials file. Test failures from the initial runs are recorded below.

| Check | Result |
|---|---|
| TypeScript and Vite production build | Passed, 119.98 kB gzipped JS. Vite reported Lucide module directive warnings. |
| pnpm lint | 36 files, no diagnostics. Warnings fail the command. |
| Node tests with LIVE=1 | 18 passed, including anonymous GitHub REST and MCP stdio |
| PostgreSQL 17 and service checks | 7 passed in a separate run with a disposable database. These overlap the main suite. |
| Chromium | 11 passed on Windows, including four screenshot comparisons |
| Firefox and WebKit | 7 passed per engine in Linux containers |
| Accessibility | Axe checked search and Today with the selected WCAG tags in each engine. Manual screen-reader validation remains open. |
| Schema | Both GraphQL operations validated against the Octokit schema |
| Docker | Production image built and served /api/health with HTTP 200 |
| Extensions | VS Code activation and refresh passed. Chromium loaded the popup and rejected a non-repository tab. Real tab permissions and complete store workflows still require manual review. |
| Live OAuth and authenticated GraphQL | Pending credentials and browser consent. See [live checks](docs/LIVE-GITHUB.md). |

## Reproduce

Run pnpm install --frozen-lockfile, pnpm lint, pnpm test and pnpm build. Set LIVE=1 for the public REST test. TEST_DATABASE_URL must identify an isolated test database. The database tests write temporary records. Run node tests/schema.mjs for the two schema checks. Install Playwright browsers before running pnpm e2e. Windows Chromium supplies the four reference images. The Linux projects use pnpm exec playwright test --project=webkit --project=firefox --grep-invert "visual baseline".

[Evidence logs](docs/evidence) cover the latest automated runs. The identity fixture simulates GitHub, exercises state, PKCE, canceled consent, session checks, write-origin validation, backup conflicts, deletion and sign-out. The suite does not prove access to a real account. The email and model adapters have not been exercised against real providers. No external notifications were sent.

## Defects and limits

Earlier runs exposed identical synthetic PR links and matching text in the active list and audit trail. Fixed the fixtures and deferred rendering collapsed history. Assertions now check one active failure and one separate record when history is expanded. Native Windows WebKit and Firefox launch failed, so both engines were verified on Linux. A 2,000-PR fixture verified bounded initial rendering, expanding and filtering. It is not a load test of GitHub or the deployment environment.

A previous anonymous lookup of saifmodan2006 returned 186 unique PRs across 111 repositories in four pages. Counts change over time. Local first contentful paint on an earlier build ranged from 268 to 332 ms. These measurements exclude completed GitHub synchronization and are not field metrics.
