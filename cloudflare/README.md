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
Static files are served by Workers Assets. The social object owns invitations and the existing HTTP admission budgets. Each new resident guard has a named SQLite Durable Object, a native runtime and hibernating WebSockets. Clinical HTTP admission checks the small shared budget before entering its room; native ticks, spatial publications and socket commands execute in that room. Legacy guards keep their CAS authority until completion. Resident admission is disabled until the SQL migration, deployment configuration and acceptance gates pass. See [runtime ownership and recovery](../docs/v5/resident-runtime.md). Keep polling limited; every API request and Durable Object invocation counts toward provider limits. Compare the latest offline HTML changes against canonical source before release.

## First Cloudflare deployment
Use the validated Wrangler version `npx --yes wrangler@4.173.1 deploy` and the Cloudflare beta branch, not `main`. The first deployment is a technical smoke test only: leave the clinical beta flag disabled until database and multiplayer verification are complete.

## Private beta without Zero Trust
Set a separate Worker runtime Secret named `ATRIA_BETA_INVITE_CODE` to a randomly generated 32–128 character URL-safe code (letters, numbers, underscore or hyphen). Never commit it, reuse your Supabase key, put it in build variables, or send it in a chat. Share it only with invited testers via a trusted channel. Rotate it to revoke existing beta cookies. The signed admission cookie lasts eight hours; the existing ATRIA personal account login is still required by its own authorization rules.

Keep `ATRIA_CLOUDFLARE_BETA_ENABLED=0` while checking the gate. The public health endpoint reports `accessProtected: true` when the code is configured; `configured` only becomes true when both the gate and backend configuration are present. These are configuration indicators, not live Supabase connectivity probes. The entry page and all sensitive API calls are gated; static JS/CSS/media assets remain public and must contain no private data or secrets. If the gate secret is missing, enabling the backend will fail closed.

Initial conservative limits: 12,000 accepted API calls per UTC day, 1,000 per minute globally, 360 per minute per signed browser session; login attempts are limited to 300 per UTC day and 20 per minute globally. HTTP 429 includes Retry-After. The durable counter is not a measurement of provider billing, database writes, CPU, or other applications; a rejected request still consumes an edge invocation and in some cases a Durable Object request. This guard may interrupt active matches at the cap; it is not a production capacity guarantee. Monitor usage in the dashboard and keep all plans free. Set `ATRIA_CLOUDFLARE_BETA_ENABLED=0` to disable the online backend immediately after deployment of that setting. Do not enable payment or paid add-ons.
