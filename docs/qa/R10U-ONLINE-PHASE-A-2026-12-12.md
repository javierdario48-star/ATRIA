# R10U online integration — Phase A checkpoint (2026-12-12)

Status: PARTIAL AUDIT / NOT RELEASEABLE. No runtime, clinical, DB, main or production changes. Do not activate candidates or deploy this branch until remaining gates pass.

## Pinned sources
- R10U original filename: ATRIA-5-V2-Clinical-Coherence-R10U-PanelFix.html
- SHA256: 372f67773c3918f2edec7f89e322189c424989858d92c7426c03cdbf363582a1
- Cloudflare baseline: fedc4c2912c63f37667b57e3d6438e98989ceb40
- Experimental baseline: 9cf499b13bcd1ce4183af58383a5c781e88dc857
- GitHub compare: Cloudflare ahead 22, behind 0, 12 files, infrastructure only.
- R10U embedded build identifier begins 4c1f4a43a4ecc3b816c61a14561af40f17b59078; this string is not independently verified provenance.
- Reference contains 33,881 lines when split without trailing newline; two inline scripts; primary script passed node --check.
- Actual GitHub push workflow results on baseline SHA: Cloudflare runtime smoke and beta validation reported success. Not new clinical test results.

## Clinical census
R10U composed content has 55 unique logical cases, ten V2 candidates. Online raw base catalog has 25 cases and certified catalog 30, no v2-candidate revisions. Online content bootstrap uses the certified catalog; staging packs are not activated. R10U intercepts /api calls for its offline copy; never port that interceptor into online runtime.

| Case | R10U study definitions | Online raw definitions | R10U groups | Explicit R10U clinical profiles | R10U visual mappings |
|---|---:|---:|---:|---|---:|
| VARIX-001 | 22 | 3 | 2 | — | 1 |
| RESP-01 | 21 | 3 | 2 | — | 1 |
| RESP-03 | 22 | 4 | 2 | — | 2 |
| RESP-04 | 22 | 4 | 2 | — | 1 |
| RESP-05 | 28 | 5 | 3 | baseline, stable-hypoxemic | 4 |
| RESP-07 | 21 | 3 | 1 | — | 2 |
| CARD-01 | 26 | 4 | 2 | anterior, inferior, posterior | 5 |
| CARD-03 | 26 | 4 | 3 | — | 3 |
| CARD-08 | 25 | 4 | 2 | — | 4 |
| NEUR-01 | 25 | 5 | 2 | — | 4 |

Counts are authored case definitions, not universal requests. A dash means no explicit atriaR10 clinicalProfiles; it does not mean no patient variation. Online raw cases have no studyOrderGroups, clinicalProfiles or visualStudies. Total 238 vs 39 definitions.

## Partial parity matrix
R10U line numbers reference the original HTML. Owners below are existing modules or proposed integration boundaries, not claims of completed migration.

| Feature | Reference | Repository owner / target | Status |
|---|---|---|---|
| V2 composition | 33831–33853 | src/v5/content/clinical-content.js, server/content.js, content/load.js, packs/ten-visual-v2-packs.js | Critical gap: candidates inactive |
| Independent acquisition and provenance | 915+ atriaStudyAcquisitions | clinical/studies.js, study-evidence.js | Compare native receipts and control semantics |
| Routine labs and panels | 935–1056 atriaRoutineLabContent, atriaPanelEvidence | clinical/studies.js, study-evidence.js, content/packs | R10U grouping absent from active data |
| Dialogue and anamnesis | 1057+ atriaPatientVoiceContent; 1291+ coverage; 1327+ stroke | core/speech-router.js, content/patient-language.js | Partial ownership; semantic comparison pending |
| Components, aliases, controls | 1092–1290 | clinical/study-order-vocabulary.js, studies.js | Not migrated |
| Legacy panel routing and batch expansion | 1361–1465 | core/speech-router.js, clinical/study-evidence.js | Not migrated; atomic preflight required |
| Profiles / UID / checkpoint revision | 1466–1522 atriaProfileData, atriaR10 | content/patient-variation.js, clinical-content.js, server/durable-guard-authority.js | CARD-01 and RESP-05 profiles missing active catalog |
| Chest imaging/protocols | 1523+ atriaChestStudies, atriaUniversalProtocols | clinical/study-visual-snapshot.js, ui/diagnostic-visuals.js, packs | Active data gap; some R10U images unavailable by design |
| ECG and image UI | 33765–33813, 33855+ | ui/diagnostic-visuals.js, ui/ecg-sweep.js | Compare patterns, timestamps, assets/licenses; pending |
| UI performance | 33699–33721 | ui/clinical-autocomplete.js, ui/clinical-controller.js | Pending profiling; JSON stringify cache keys may still cost CPU |
| XP, hints, closure, death | bundled engine | clinical/vega-guidance.js, server/clinical-reward.js, core/room-authority.js | Behavior not compared |
| Four modes, social, CAS | offline fetch shim at 33853 | cloudflare/server.js, server/durable-guard-authority.js, social/durable-cooperative-replica.js | Architecture present; real parity and multiplayer untested |
| Guard persistence | atriaR10.bind and boot | server/postgres-guard-store.js, content/clinical-content.js | Preserve old content digest and checkpoint contract; pending |

## Reference characterization executed
Instrumented the primary JS script before browser boot, executed actual composition and original atriaStudyBatches.expand / atriaR10.resolve functions. 180 assertions passed, 0 failed: 10 unique study ID checks, 21 group validity and 21 expansion checks, 128 deterministic profile checks (64 UID samples each for CARD-01 and RESP-05; all 5 configured profiles sampled). No patient transitions, treatments, closures, XP, network, browser or multiplayer certified. Reproduce via node qa/v5/r10u-reference-audit.mjs <original HTML>; the committed script formalizes the local characterization. Original HTML not committed.

## Backend read-only verification
Supabase project atria-clinical ACTIVE_HEALTHY PostgreSQL 17.12. Six tables (atria_clinical_guards, atria_v5_accounts, atria_v5_name_keys, atria_v5_progress_receipts, atria_v5_released_guards, atria_v5_social): RLS enabled; neither anon nor authenticated granted SELECT/INSERT/UPDATE/DELETE in checked privileges. Thirteen atria* public functions: anon/authenticated EXECUTE false, service_role true; SECURITY DEFINER false. No rows read or written, no migrations. Policies, function bodies, alternate grants and actual CAS behavior still require audit.

Gate source at baseline uses same-origin Referrer-Policy; strict POST Origin validation remains. Last commit adds header assertion. Real browser gate test remains pending. Browser navigation in current environment returned ERR_BLOCKED_BY_ADMINISTRATOR for local file and localhost; direct git ls-remote failed DNS. No workaround attempted. Production health could not be retrieved via web. No production traffic tests.

## Capacity and release boundaries
Current configured limits: 12k accepted API/day, 1000/min global, 360/min/session; login 300/day, 20/min. SQLite budget uses three counter upserts for each accepted API and two for login, plus cleanup. At 12k/300: at least 36,600 counter row writes/day before cleanup or other storage writes. Verify actual metering and other account use. Cloudflare Free: 100k Worker requests/day, 10 ms Worker CPU per request; DO 100k requests/day, 13k GB-s/day. Supabase Free 500 MB DB, 5 GB egress. Rejected requests, HTTP polling, static requests invoking Worker, retries and other traffic are not equivalent to accepted API calls. No measured capacity claim. 24-minute guard at 2s polling alone = 720 calls per player, 2880 for four players; 12k budget allows about four such team guards/day before any other calls. Prefer differential sync, adaptive polling, and evaluate hibernating WebSocket only after correctness.

## Next gates (not executed)
1. Recover docs/ATRIA-5-CASE-INTEGRATION-CONTRACT.md, docs/ATRIA-V2-CONTINUIDAD.md and docs/clinical/ATRIA-V2-GRAPH-AUTHORING.md; complete per-feature source audit.
2. Integrate versioned data with one composition owner for online and offline; preserve old hashes and guard recovery. Add explicit profile and study-group compiler contracts, no new case IDs or parallel engine.
3. Port clinical behavior in small commits with negative/positive tests and full engine bots for every V2 profile; do not infer missing studies as normal.
4. Real isolated multiplayer 2–4, CAS, duplicate rewards, authorization and room isolation; browser gate test with synthetic invite, desktop and Android. No production load.
5. Build and measure isolated runtime, quotas and actual device UX. Deploy only after all gates; production currently unchanged.
6. Rollback: keep original Cloudflare branch and baseline SHA; no DB migration in this checkpoint. Never point production at this branch as-is.

Sources: GitHub pinned files, original R10U execution and read-only Supabase metadata. Quotas: https://developers.cloudflare.com/workers/platform/limits/ ; https://developers.cloudflare.com/durable-objects/platform/pricing/ ; https://supabase.com/pricing .
