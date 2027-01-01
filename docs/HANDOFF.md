# Handoff: web

> Written 2026-12-29, at `main` = `024cca6c`. This is a snapshot: check `git log` and the open pull requests for what changed since. This repo is public, so nothing private goes in here.

## Where it stands

- `norviq-web-v2` is the only web app. It serves norviq.org and www from a Cloudflare Worker.
- Production runs `024cca6c`, deployed 2026-12-29. Staging deploys by itself when CI on `main` is green.
- The dividends page says "not available yet". The API has no dividend source, and the figures it used to send were invented. Show dividend figures only when the API answers `available: true`.

## Set up a laptop

```sh
gh repo clone FinancePlanner/norviq-web-v2
cd norviq-web-v2
bun install --frozen-lockfile
bun run check
bun run lint
bunx vitest run --project server
```

- `.env.example` lists the settings. Tests need no real key, and none may be used.
- Run one vitest process at a time. Two at once in the same checkout can fail to start with `database is locked`.
- CI also runs the browser tests, the build and the size budget.
- Read `AGENTS.md` and `DESIGN.md` first, and `docs/DEPLOY.md` before any deploy.

Plans, specs and the 2.2 roadmap (`v2.2-roadmap.md`) are in the private repo `FinancePlanner/norviq-docs`. Check it out as `docs/` beside this one.

## Remaining work

Tick a box in the pull request that finishes it.

### Fixes

- [x] Goals: `/goals` answers whether the money left each month covers the goals, and says when each one is reached. A goal has its own page (`/goals/[id]`), where it is changed, parked or made active, and where money is logged to it. `/goals/new` adds a goal or a debt, and `/goals/setup` sets up a plan in four steps. The code is in `src/lib/features/dashboard/goals`.
- [x] Assistant: free accounts get 5 requests a month. The API counts them; no route under `src/routes/(app)/assistant` has a plan gate (`free-access.test.ts` checks). Files and position memos stay Pro.
- [ ] Plan page: "Price, dividend, and earnings alerts" promises dividend alerts, which do not exist (`src/lib/features/settings-admin/subscription.ts`). The API has the same text.
- [x] Plan page, onboarding paywall and landing page state the limits of the free plan. The amounts are in `src/lib/features/settings-admin/subscription.ts` and must match `FreeLimits` in the backend.

### Design System 2.0

Issue #32 has the details, the follow-ups and the owner's open decisions. Each screen needs its own plan first.

- [ ] P4.2 Wealth and asset details
- [ ] P4.3 Budget
- [ ] P4.4 Pulse and activity
- [ ] P4.5 Net worth forecast
- [ ] P4.6 Portfolios
- [ ] P5 Cleanup of the old kits and colour shims

### Waiting for the owner

- [ ] 3D Vig: review the model, then go or no-go (`docs/BACKLOG.md`, BRD-001).

## Releasing

Merging does not reach production. Deploy by hand, with the owner's yes:

```sh
gh workflow run deploy.yml -f environment=production
```

When a change needs a new API field, the API goes to production first, unless the page is safe without the field.
