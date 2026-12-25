# PullCrumbs

<a href="https://www.producthunt.com/products/pullcrumbs?launch=pullcrumbs"><img src="https://api.producthunt.com/widgets/embed-image/v1/featured.svg?post_id=1381598&theme=light" alt="PullCrumbs on Product Hunt" width="167" height="40" align="middle"></a> &nbsp; <a href="https://github.com/saifmodan2006/pullcrumbs/stargazers"><img src="https://img.shields.io/github/stars/saifmodan2006/pullcrumbs?style=for-the-badge&logo=github&label=GitHub%20Stars&color=305bfa" alt="PullCrumbs GitHub stars" align="middle"></a> &nbsp; <a href="https://pullcrumbs.onrender.com/"><img src="https://img.shields.io/badge/Live%20Demo-16834a?style=for-the-badge&logo=rocket&logoColor=white" alt="PullCrumbs Live Demo" align="middle"></a> &nbsp; <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-7048b6?style=for-the-badge" alt="MIT License" align="middle"></a> &nbsp; <a href="https://github.com/saifmodan2006/pullcrumbs/actions/workflows/ci.yml"><img src="https://github.com/saifmodan2006/pullcrumbs/actions/workflows/ci.yml/badge.svg?branch=main" alt="Verify workflow status on main" height="28" align="middle"></a>

Every contribution leaves a trail.

Return to your open-source work across GitHub. Search by username or paste a GitHub URL. Review inactive PRs, check the exact thread or CI run and keep a private record of what to do next.

![Search and live public activity](docs/home.png)

[Dark theme](docs/dark.png) · [Mobile](docs/mobile.png) · [Today](docs/workspace.png) · [Mobile profile](docs/profile.png)

## Run locally

Use Node 24 and pnpm 11.25.0. From this directory run

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Visit [localhost](http://localhost:4173). No keys, sign-in or paid services are needed. Production uses `pnpm build` followed by `pnpm start`. If the default port is occupied, set PORT to an available port before starting the server.

1. Search a username. The landing page preview reads @antfu’s public activity.
2. Use Load older PRs for more history. Explore repositories and filter by state or owner.
3. Open workspace → Recovery. Check small batches or open a specific PR to retrieve current review and CI evidence. Check the warnings before acting.
4. Pin a PR, name a collection, add a private note, schedule a reminder or snooze. Open Inbox for due items. The browser must be open and the workspace reloaded for new data.
5. Generate reports or share the public portfolio. Public links never include private notes. Public links require the recipient to reach the same server.

This is a local-first preview release. See [coverage](PROGRESS.md), [verification](TESTING.md) and [release gates](RELEASE_CHECKLIST.md).

## Configuration

[Set up live GitHub verification](docs/LIVE-GITHUB.md). The OAuth app handles identity. A separate public-only token enables live GraphQL.

All settings are optional. Use environment variables or a local .env file for the web server. Never commit secrets.

| Variable | Use |
|---|---|
| HOST, PORT | Defaults to loopback and 4173 |
| APP_ORIGIN | Exact external origin for OAuth and write checks, without trailing slash |
| PUBLIC_GITHUB_TOKEN | Server-only credential restricted to public repositories for GraphQL history and threads. Use a dedicated identity without private access. REST remains anonymous. |
| GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET | Set both to enable GitHub OAuth without extra scopes. Register the callback at APP_ORIGIN followed by /api/callback. |
| DATABASE_URL | Optional PostgreSQL connection string. Overrides SQLite for account storage. Use TLS and an isolated database. |
| DB_PATH | Writable SQLite file for optional account backups and sessions. Default pullcrumbs.sqlite. |

Settings lets you explicitly upload, restore or delete a backup for the current workspace. A revision conflict requires downloading the newer version before uploading. Export local data first to preserve both. Do not use a shared browser for confidential notes. Signing out ends the server session. Delete local data separately in Settings.

## Deployment

```sh
docker build -t pullcrumbs:local .
docker run --rm -p 127.0.0.1:4173:4173 -v pullcrumbs-data:/data pullcrumbs:local
```

Use an existing machine for self-hosting. The app needs no external database, analytics or AI provider. No hosted plan or billing limit has been verified. Set up HTTPS, a stable origin, a persistent data volume, backups and a trusted reverse proxy before making account services public. Never expose Vite development mode publicly. Static assets alone do not serve GitHub or session routes.

## Developer tools

See [CLI, MCP and extensions](docs/TOOLS.md) for independent clients and [architecture](ARCHITECTURE.md) for contracts and calculations. See [contributing](CONTRIBUTING.md), [security](SECURITY.md), [roadmap](ROADMAP.md), [changelog](CHANGELOG.md) and [license](LICENSE).

Created by [Saif Modan](https://devbysaif.in/) · [GitHub](https://github.com/saifmodan2006). Built with React, Vite, Express, Zod, Lucide, Geist, idb-keyval and the Model Context Protocol SDK. Data comes from GitHub.
