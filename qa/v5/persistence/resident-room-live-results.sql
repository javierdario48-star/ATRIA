-- Read-only, service-side evidence for a room created by the live QA probe.
-- Replace __QA_ROOM_ID__ with that run's validated UUID. Never select unrelated
-- accounts or copy checkpoints, credentials or clinical content into artifacts.
with guard as (
 select room_id, state->'runtime' as runtime, state->'authority' as authority,
        revision, pg_column_size(state) as checkpoint_bytes
 from public.atria_clinical_guards where room_id='__QA_ROOM_ID__'
), sessions as (
 select runtime->'session' as s from guard
 union all
 select value->1 from guard,jsonb_array_elements(runtime->'sessions')
), doses as (
 select value from sessions,
 jsonb_array_elements(coalesce(s#>'{patient,administrationLog}','[]'::jsonb))
), studies as (
 select value from sessions,
 jsonb_array_elements(coalesce(s#>'{patient,orders}','[]'::jsonb))
), ledger as (
 select r.* from public.atria_v5_progress_receipts r
 join guard g on g.room_id=r.room_id
), members as (
 select value->>'id' as actor_id from guard,
 jsonb_array_elements(runtime->'members')
), accounts as (
 select a.* from public.atria_v5_accounts a join members using(actor_id)
)
select jsonb_build_object(
 'authority',(select authority from guard),
 'checkpointBytes',(select checkpoint_bytes from guard),
 'databaseBytes',pg_database_size(current_database()),
 'nativeSeconds',(select runtime#>'{shift,elapsedSeconds}' from guard),
 'patients',(select count(*) from sessions),
 'closedPatients',(select count(*) from sessions where s#>>'{patient,caseEnded}'='true'),
 'patientEffectsDigest',(select md5(string_agg((s->'patient')::text,'|' order by s#>>'{patient,uid}')) from sessions),
 'administeredDoses',(select count(*) from doses),
 'uniqueAdministrationEvents',(select count(distinct value->>'sourceEventId') from doses),
 'completedStudies',(select count(*) from studies where value->>'status'='done'),
 'closureReceipts',(select count(*) from ledger where kind='clinical.closure'),
 'duplicateReceiptKeys',(select count(*)-count(distinct(actor_id,patient_uid,event_id,kind)) from ledger),
 'ledgerXP',(select coalesce(sum(xp_delta),0) from ledger),
 'accounts',(select jsonb_build_object('count',count(*),'minXP',min(xp),'maxXP',max(xp),
  'totalXP',sum(xp),'minCases',min(cases_resolved),'maxCases',max(cases_resolved),
  'activeGuards',count(*) filter(where active_guard_id is not null)) from accounts)
) as live_verification;
