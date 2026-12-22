# Architecture and calculations

The React client uses public routes under /u and browser-local workspaces under /w. The server never writes a public profile with personal data. An IndexedDB store holds annotations by login and canonical GitHub URL. localStorage holds theme, history and digest preferences. sessionStorage stores a three-minute page checkpoint. Clearing site storage removes these copies. Server backups are opt-in, stored as JSON in SQLite or PostgreSQL with one revision per account and workspace. The initial SQL migration is idempotent. OAuth uses a state cookie and PKCE with S256. Identity tokens are discarded after identity lookup. A seven-day HTTP-only cookie references a server session.

## Read API

- GET /api/profile?user=login returns allowlisted public profile fields.
- GET /api/search?mode=pulls&user=login returns items, source, at, optional total, warning and next. Pass next unchanged as cursor. Other modes include open, issues, assigned, commented, reviews, requested, discover, related and repo. The repo filter accepts owner/name. Use q, language and label for discovery.
- GET /api/repo?repo=owner/name reads metadata and community files.
- GET /api/detail?repo=owner/name&kind=pull&n=1 reads public context. Use kind=issue for issues.
- GET /api/session reports login availability. GET /api/login starts OAuth. POST /api/logout revokes a session. Authenticated GET, PUT and DELETE /api/sync?workspace=login read, replace and erase account backups. PUT accepts revision and payload. A stale revision returns 409.

GitHub requests use a fixed origin, bounded concurrency, duplicate suppression, conditional REST requests and bounded retries for transport and server failures. REST reads are unauthenticated. The optional GraphQL adapter discards nodes outside PUBLIC visibility. It never uses a private-inclusive total. The request layer pauses when remaining quota falls below the prior operation cost. Search can lag. Authored history can continue in overlapping creation-date windows after 1,000 results. Other search modes have the standard limit. Opening a PR can use several requests. See [GitHub rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).

## Interpretation

Statistics use unique loaded node IDs and repositories grouped by current owner/name. External means the owner differs from the queried login. It does not establish organization membership. Closed means unmerged. Completed merge rate is merged divided by merged plus closed. Zero denominator is unknown. The time-to-merge median uses created and merged timestamps from the recent activity sample. Inactivity uses full 24-hour intervals since GitHub updated the item. That timestamp can include bot activity.

The recovery engine groups checks, review changes, drafts, conflicts, stale PRs and potential questions per PR. It uses the most recent decisive review per reviewer and ignores accounts marked Bot for conversation rules. The question heuristic cannot establish intent. Discussion, reviews, threads, statuses and checks are bounded to ten pages per source. Changed files and issue timeline entries are limited to 100. A lack of evidence cannot prove an issue is available or a change is correct. Related work uses shared title keywords. Always inspect the links.

The CLI and MCP server import the same read layer directly. Chrome uses its active tab only when invoked. VS Code uses the configured server and opens explicit links. Neither client runs project code.

GET /api/files?repo=owner/name&n=1 provides up to 100 file summaries without patches. Up to twelve public PR or issue detail results are checkpointed for three minutes in workspace session storage. Recovery ranks changes requested, merge conflicts and failed checks ahead of ordinary drafts and inactivity. Pending automation and reviewer assignments have distinct labels.
