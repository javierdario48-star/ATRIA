# ATRIA 5 — Cloudflare beta (experimental)
This branch adds an isolated provider adapter. It does not change Vercel entrypoints or the clinical engine. The API is **disabled by default**. This is not a certified live multiplayer release.

## Configure only after validation
- Cloudflare Worker name: `atria`; production branch: `atria-5.0-cloudflare-beta`.
- Root: `/`; build: `npm run build:v5`; deploy: `npx wrangler deploy`.
- Keep automatic and preview builds disabled until the following tests pass. Use a pinned Wrangler version before release; the dashboard's current command otherwise installs its current version.
- Use a separate Supabase staging project with the existing ATRIA V5 accounts, membership, rewards, and atomic guard migrations. Do not share the live database with Vercel while testing.
- Set runtime variable `SUPABASE_URL` and secret `SUPABASE_SECRET_KEY` (the server-only sb_secret_ key, never in GitHub, build logs, or static assets). Set runtime variable `ATRIA_CLOUDFLARE_BETA_ENABLED=1` only after staging migrations, privileges, and API probes are verified. Runtime variables are separate from Build variables.
- Do not expose this beta to general users before authentication, abuse/rate limits, privacy, and security checks. Use Cloudflare Access for a private test if configured.

## Validation
Run on Node 22.13+:
```sh
node --test cloudflare/adapter.test.js
npm run test:v5
npm run build:v5
npx wrangler deploy --dry-run --outdir /tmp/atria-cloudflare-dry-run
```
Confirm file/asset limits and actual request, SQLite row-write, duration and CPU quotas before enabling builds. Test /api/health (configured is a configuration indicator, not a database probe), then the clinical capability endpoint and verified account, invitations, shared guards, all four modes, disconnect/reconnect, concurrent orders, rewards and guard completion with two to four separate clients. No actual deployment or database configuration is implied by this commit.

## Architecture and limitations
Static files are served by Workers Assets. The existing same-origin HTTP API is routed through a single SQLite-backed Durable Object for the shared social cache; permanent accounts and guards use the existing Supabase adapters and compare-and-swap contracts. Existing guest/account policy is preserved. WebSocket transport, per-room scaling, rate tuning and live load tests are not part of this initial port. A single social object is intentionally a beta-only compatibility layer, not a production scaling guarantee. Keep polling limited; every API request and Durable Object invocation counts toward provider limits. Compare the latest offline HTML changes against canonical source before release.

## First Cloudflare deployment
Use the validated Wrangler version `npx --yes wrangler@4.173.1 deploy` and the Cloudflare beta branch, not `main`. The first deployment is a technical smoke test only: leave the clinical beta flag disabled until database and multiplayer verification are complete.
