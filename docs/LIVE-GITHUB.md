# Live GitHub verification

The default server binds to loopback. Start a new development OAuth app in [GitHub settings](https://github.com/settings/applications/new) using the following values.

| Field | Value |
|---|---|
| Application name | PullCrumbs Local |
| Homepage | http://localhost:4173 |
| Authorization callback URL | http://localhost:4173/api/callback |
| Device flow | Off |

Keep the client secret out of chat, screenshots, CLI arguments and source control. Use a dedicated [fine-grained token](https://github.com/settings/personal-access-tokens/new) with short expiration, public repositories only and no extra permissions. The OAuth client is for identity. The public-only credential lets the server fetch GraphQL history independently of your identity.

Copy the variable names below to a local .env file. Never add it to a release.

```dotenv
APP_ORIGIN=http://localhost:4173
PORT=4173
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
PUBLIC_GITHUB_TOKEN=
```

1. Fill the three blank values locally. Start a fresh server with pnpm build and pnpm start. A running process will not reread a changed .env file.
2. Run pnpm test:github in another terminal. It checks local OAuth redirect parameters, the public profile, two actual cursor pages and the review thread query. It explicitly fails if GraphQL fell back to REST. It does not grant consent or verify the client secret.
3. Open http://localhost:4173/api/login in a separate browser profile. Check the app name and absence of extra permissions before authorizing on GitHub. A successful callback opens your local Settings page.
4. Test account backup on an unused test workspace with synthetic data only. Confirm upload, restore, delete, sign-out and session rejection on subsequent access. Do not overwrite a real backup.
5. Revoke test credentials and application access after verification if the app will not continue using them.

[GitHub OAuth flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) · [GitHub GraphQL access](https://docs.github.com/en/graphql/guides/forming-calls-with-graphql)
