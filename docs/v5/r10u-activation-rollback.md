# R10U activation and rollback — integration branch only

Runtime candidate: `71910ed0ebdedcb08591acfb637081737d5492f1`. The active release remains `certified`. No live deployment is authorized.

## Release prerequisites

- Require successful full V5 regression, clinical matrix, extended adverse trajectories, browser gate and 2–4 browser tests on the same source tree. Keep workflow logs and artifact digests.
- Review original R10U equivalence by native study IDs, acquisition results, timing, panels, profiles, visual mapping, clinical decisions and receipts. Normal results must not replace unavailable pathological studies.
- Obtain an isolated, free Supabase staging environment, with the same migrations and RLS as production. Validate real account authentication, CAS persistence, receipt idempotence, credit on close, isolation, and reconnect. No production data changes.
- Confirm actual Cloudflare account quota usage and CPU, Durable Object rows/requests, Supabase egress, and the 12,000 accepted-API daily protection. The short CI traffic sample is not a live capacity certificate. Keep beta disabled until full-duration concurrency and quota validation passes.
- Require explicit owner approval of the exact candidate SHA and release hash before changing the source-owned `ACTIVE_CLINICAL_RELEASE` constant. Publish browser and Worker together, never expose selection via URL or request parameters. Preserve invitation gate and authentication.

## Rollback

- Emergency stop: disable clinical beta using existing Worker configuration; do not remove authentication or mutate database rows.
- For admission rollback, the source-owned `R10U_ROLLBACK_RELEASE` selects certified new admissions and retains the exact R10U content for checkpoint hash matching. This is tested at the native runtime boundary. Keep the released R10U source revision immutable so checkpoint recovery remains exact.
- Do not simply deploy an older V1 bundle while R10U guards remain recoverable: that bundle may not recognize their hashes.
- Rehearse the rollback in an isolated environment before enabling real admissions; verify existing guards retain identity, clinical receipts, XP and mode ownership.
- Never merge or deploy from this integration branch without the owner's authorization.
