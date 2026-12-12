# R10U private beta: finite publication gate
Scope: first private playtest, not public launch. No new content, no new transport, no paid services. No deploy or database migration authorized by this document.

Runtime baseline: 782423f005a621ba8e96556f5bed033073e3a9f0. Earlier full regression (3406/3406) and four-mode tests were on previous runtime/QA revisions; latest isolated SQL and wire comparisons passed on the baseline above. Do not represent these as live Cloudflare/Supabase tests.

1. Rehearse source-owned activation in disposable CI, build both client and Worker, verify matching catalogs and checkpoint recovery with the certified and rollback catalogs. Review output release hash and commit. No permanent activation until owner approval.
2. Review remaining functional/visual differences using existing R10U evidence, prioritize blockers only. No exhaustive new audit for unrelated features. Confirm browser multiplayer on the release tree.
3. Before enabling the delta transport, verify the candidate SQL against an isolated environment with production-equivalent auth/CAS grants, and verify the Vega reward correction. If a free isolated hosted project is not available, report the blocker and obtain explicit permission for a bounded production validation with dedicated test accounts. Review backup/recovery and migration order first.
4. After owner approval of exact SHA and release hash, prepare the source-owned activation commit, verify release build, apply authorized compatible SQL, set ATRIA_CHECKPOINT_DELTA_ENABLED only when the new RPCs have been verified, and update the existing Worker via its existing deployment branch. Preserve keep_vars, account data and invitation gate. Never expose credentials. Do not enable public registration.
5. Confirm the deployed release, invitation and login, four authenticated doctors joining one room, clinical orders, study results, recovery after refresh and disconnect, verified receipts/XP. Measure provider counters before and after one real guard, including CPU and rate-limit errors. Keep tests bounded.
6. Rollback: stop new admissions, retain exact R10U content for existing guards using R10U_ROLLBACK_RELEASE; follow docs/v5/r10u-activation-rollback.md. Do not deploy a bundle that cannot recover R10U checkpoints. Preserve data and original RPCs. If delta RPCs fail, disable the feature flag only with awareness that full checkpoint reads raise egress; bound any further tests.
7. Only after the private test, use observed failures and usage to decide whether distributed WebSockets or a self-hosted backend is needed. No commercial capacity requirement for private admission.

The rehearsal is not a deployment, an isolated hosted Supabase test, or a public-readiness certificate.
