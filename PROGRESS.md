# Release candidate coverage

The application is locally verified. Public launch remains gated by RELEASE_CHECKLIST.md.

| Area | Implemented | Remaining limitation |
|---|---|---|
| Public search | REST profiles, URL lookup, cursor history, incremental pages, expiry and quota handling, date windows beyond the first 1,000 results | Live GraphQL credentials needed. Search can lag, and tied timestamps can limit coverage. |
| Recovery | Priority rules, review checks, human feedback, changed files, drafts, conflicts, resume, dismiss, local history, snoozing, annotations reconciled by PR node ID | History samples the first 200 loaded items and keeps 300 events. Evidence sources have pagination bounds. |
| Productivity | Private notes, reminders, named filters, journal, collections, pins, GSoC directory and milestones, weekly inbox and calendar export | No automatic cross-device merge. The digest process requires operator configuration. |
| Discovery | Issue and review search, familiar repository ranking, keyword matching, issue references, guidelines, sampled human response times, ShipWitness import | Samples cannot establish maintainer quality or code correctness. No semantic duplicate detection or complete closure attribution. |
| Reports | Monthly statistics, 26-week activity, public portfolios, featured PRs, custom Markdown introductions, JSON, CSV, PDF print and live SVG cards | No hosted personal bio editor. Recipients need access to the server. |
| Accounts | No-scope OAuth with PKCE, server sessions, SQLite or PostgreSQL, versioned backup, conflict detection and deletion | Real identity provider verification is outstanding. Browser notes and server payloads are not encrypted vaults. |
| Developer tools | CLI with multi-page mode and optional local cache, 15 read-only MCP tools, Chromium extension, VS Code VSIX and six agent workflows | No OS credential vault. MCP is page-based. Host smoke tests cover a subset of extension workflows. |
| Optional integrations | Explicit model summary on signed-in public PRs, local ShipWitness checksum and commit matching, scheduled email or webhook digest | Provider testing and delivery are off by default. No real-time GitHub App monitoring. |
| Release | CI definition, strict lint, screenshots, accessibility samples, container image and local test harness | No hosted CI result, store publication, production domain, billing review, real-device or manual screen-reader audit. |

See [verification](TESTING.md) and [next steps](RELEASE_CHECKLIST.md).
