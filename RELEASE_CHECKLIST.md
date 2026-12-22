# Release gates

## Local validation

- [x] Verify anonymous lookup and multi-page aggregation against GitHub.
- [x] Compile strict TypeScript and production assets.
- [x] Run server, client, CLI, MCP and extension harness checks.
- [x] Inspect responsive screenshots and exercise light and dark mode.
- [x] Build a non-root Docker image and serve it on loopback.
- [x] Document known gaps and configuration.

## Before public release

- [ ] Configure a restricted public-only identity and test cursor pagination live.
- [ ] Register a development OAuth callback, verify permissions, sign-out, retention and backup deletion against an actual account.
- [ ] Review infrastructure cost limits, rate budgets, trusted proxy configuration, logging and backups.
- [ ] Audit keyboard navigation, screen readers, real hardware, contrast, slow networks, failing providers and large accounts.
- [x] Clear lint warnings and pass four Windows Chromium baseline comparisons.
- [ ] Independently review visual baselines and test on real devices.
- [ ] Review upstream licenses, release artifacts, extension permissions and privacy disclosures.
- [ ] Verify CI from a clean checkout, restore the previous version and check migration compatibility.
- [ ] Confirm the destination repository and receive authorization before publishing.
