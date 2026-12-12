# R10U online integration — Phase A evidence (2026-12-12)

Status: **BLOCKED for release; partial audit, no clinical migration yet.**

## Immutable inputs
- Offline reference: ATRIA-5-V2-Clinical-Coherence-R10U-PanelFix.html, 16160883 bytes, SHA-256 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1.
- Cloudflare base: fedc4c2912c63f37667b57e3d6438e98989ceb40.
- Experimental base: 9cf499b13bcd1ce4183af58383a5c781e88dc857.
- GitHub compare: Cloudflare +22/-0, 12 changed files (Cloudflare adapter, access, budget, cache, HTTP, server, worker, tests, workflows and wrangler). Existing integration branch was identical to Cloudflare base before this audit commit.
- No production deployment or database changes.

## Clinical parity — initial measured inventory
R10U's actual composition was executed in Chromium with a single audit-only instrumentation hook before application bootstrap; 55 unique logical cases, 10 V2 candidates with visual configuration, 91 therapies. Both inline scripts passed Node syntax checks. The uninstrumented UI could not boot under the sandbox's opaque-origin localStorage restriction; no clinical gameplay pass is claimed.
Online authored sources contain 25 base cases and 30 certified pack cases. Counts below are raw authored study arrays versus composed offline studies, not equivalent runtime catalogs.

| Case | Online raw studies | R10U composed studies | R10U profile variants | Status |
|---|---:|---:|---|---|
| VARIX-001 | 3 | 22 | none explicit | gap |
| RESP-01 | 3 | 21 | none explicit | gap |
| RESP-03 | 4 | 22 | none explicit | gap |
| RESP-04 | 4 | 22 | none explicit | gap |
| RESP-05 | 5 | 28 | baseline, stable-hypoxemic | gap |
| RESP-07 | 3 | 21 | none explicit | gap |
| CARD-01 | 4 | 26 | anterior, inferior, posterior | gap |
| CARD-03 | 4 | 26 | none explicit | gap |
| CARD-08 | 4 | 25 | none explicit | gap |
| NEUR-01 | 5 | 25 | none explicit | gap |

All ten online raw definitions lack explicit visualStudies and clinicalProfiles. This does not establish absence of all equivalent derived functionality.

| R10U source anchor (original HTML physical lines) | Candidate modular destination / existing boundary | Status |
|---|---|---|
| 915–1053 acquisition, routine labs, panel evidence | src/v5/content/clinical-content.js + clinical study services | compare runtime, port data and evidence rules |
| 1055–1087 authored patient speech | content composition + clinical dialogue | pending |
| 1089–1194 exact components and vocabulary | clinical study resolver/catalog | pending |
| 1200–1236 controls/reservation | clinical study service | pending |
| 1291–1327 study coverage/history | content composition | pending |
| 1355–1464 legacy panels and batch order expansion | native clinical speech router, study services | pending |
| 1466–1517 weighted UID profiles, checkpoint binding | content and guard runtime; retain previous revision compatibility | pending |
| 1518–1636 chest study + universal protocols | content and study resolver | pending |
| 33699–33719 bounded index cache and rendered-study cache | UI autocomplete, study presentation | pending benchmark |
| 33778–33813 ECG and visual acquisition | UI + native study receipt | pending |
| 33847–33853 visual rules, ten V2 packs and offline bootstrap | shared certified content path | pending; DO NOT copy fetch interception |

Existing shared composition: src/v5/content/clinical-content.js, called from browser load.js and server/content.js. Preserve previousClinicalContents compatibility and certification; do not bypass registry validation. Existing online authority: cloudflare/server.js -> durable-guard-authority.js -> guard-runtime.js -> PostgreSQL CAS. Native port requires patient/event-specific receipts. Never transfer the offline HTML's window.fetch interception into online code.

## Database read-only audit
Supabase project atria-clinical ACTIVE_HEALTHY; six atria tables have RLS enabled (force RLS false). Tables: atria_clinical_guards, atria_v5_accounts, atria_v5_name_keys, atria_v5_progress_receipts, atria_v5_released_guards, atria_v5_social.
13 public atria functions: anon/authenticated EXECUTE false, service_role true; all SECURITY INVOKER. This is metadata evidence, not end-to-end authorization validation.
Health URL not accessible from audit network; source health handler checks configuration only.

## Access and quota
Cloudflare base commit adds assertion for same-origin Referrer-Policy. Source gatePage uses same-origin; worker retains exact POST Origin validation. GitHub reports successful runtime smoke (48924128238) and beta validation (48924128228) for base, not integration. Actual Android invite submission untested. Existing workflow's HTTP login explicitly constructs Origin, so not proof of browser fix.
Budget code confirms 12000 accepted API/day, 1000/min global, 360/min per beta session, 20 login/min and 300/day. Each accepted API increments three SQLite rows (36000 nominal/day at cap), plus login, sweep and cache activity. Rejected calls also incur edge traffic. 24-minute guard with one HTTP request every 2 s costs 720 requests/player; four players = 2880 before actions/retries/other endpoints. Evaluate actual poll rates and differential state; no load test against production.
Cloudflare Free: 100000 Worker requests/day, 10 ms CPU/request; SQLite DO 100000 requests/day, 13000 GB-s/day. Supabase Free: 500 MB DB, 5 GB uncached egress. Verify account-specific consumption before selecting new limits. Docs: https://developers.cloudflare.com/workers/platform/limits/ ; https://developers.cloudflare.com/durable-objects/platform/pricing/ ; https://supabase.com/pricing

## Release gate
No R10U clinical integration, new build, bot matrix, multiplayer verification, performance or browser access test has been approved. Direct Git clone failed DNS in sandbox; GitHub connector file reads succeeded but full checkout/build unavailable. Continue in network-enabled checkout of this integration branch. Do not deploy until source-owned clinical certification, per-UID deterministic recovery, panel/receipt negative tests, actual browser login, 2/3/4 player CAS and XP security, mobile latency and free-quota evidence pass. Rollback: retain production branch at its verified base; no production promotion performed.

## Executed reference contract probe
An in-memory audit hook ran the actual R10U profile and panel evidence functions in Chromium, not a substitute engine. Result: 715/715 assertions, zero failures. 602 profile assertions (100 UIDs per profiled case, deterministic selection, matching checkpoint, rejecting wrong checkpoint, all variants reached), 113 panel assertions across 10 V2 cases (full evidence, missing components, pending and missing receipt). This confirms narrow offline reference contracts only, not gameplay, clinical validity, online parity, or multiplayer. Reproduce with qa/r10u/reference-contract-probe.py and the exact hashed input. The locally executed harness is functionally equivalent to the committed script; the latter has not been executed in a repository checkout.
