-- R10U candidate, not an applied migration. Explicit owner authorization and
-- isolated verification required before enabling ATRIA_CHECKPOINT_DELTA_ENABLED.
-- Same service-only read boundary as the existing table. Controller checks
-- remain in the store's observe() and all mutations remain on the existing CAS.
begin;
create or replace function public.atria_guard_read_delta(
 p_room_id text,p_known_revision bigint,p_known_updated_at timestamptz
) returns jsonb
language sql stable security invoker set search_path = ''
as $$
 select case when g.revision=p_known_revision and g.updated_at=p_known_updated_at
  then jsonb_build_object('revision',g.revision,'updated_at',g.updated_at::text,'unchanged',true)
  else jsonb_build_object('revision',g.revision,'updated_at',g.updated_at::text,'unchanged',false,'state',g.state)
 end
 from public.atria_clinical_guards g where g.room_id=p_room_id;
$$;
revoke all on function public.atria_guard_read_delta(text,bigint,timestamptz) from public,anon,authenticated;
grant execute on function public.atria_guard_read_delta(text,bigint,timestamptz) to service_role;
-- Same controller/member/revocation locks as the deployed account CAS.
-- Keep the original RPC intact. Once bound, avoid rewriting the account on
-- every clock checkpoint; updated_at records the last actual binding change.
create or replace function public.atria_v5_guard_cas_bound(
 p_room_id text,p_expected_revision bigint,p_state jsonb,p_actor_id text,p_session_id uuid
) returns bigint
language plpgsql security invoker set search_path = ''
as $cas_bound$
declare previous jsonb; a public.atria_v5_accounts%rowtype; revision bigint;
begin
 select * into a from public.atria_v5_accounts where actor_id=p_actor_id for update;
 if not found or not atria_private.account_session_active(a.auth_user_id,p_session_id) then
  raise exception 'active account session required' using errcode='42501';
 end if;
 if a.active_guard_id is not null and (a.active_guard_id<>p_room_id or
  (a.controller_session_id is not null and a.controller_session_id<>p_session_id)) then
  raise exception 'guard controlled by another session or active guard' using errcode='42501';
 end if;
 if exists(select 1 from public.atria_v5_released_guards where actor_id=p_actor_id and room_id=p_room_id) then
  raise exception 'guard participation has ended' using errcode='42501';
 end if;
 select state into previous from public.atria_clinical_guards where room_id=p_room_id;
 if not exists(select 1 from jsonb_array_elements(coalesce(p_state#>'{runtime,members}','[]'::jsonb)) m where m->>'id'=p_actor_id)
  or (previous is not null and not exists(select 1 from jsonb_array_elements(coalesce(previous#>'{runtime,members}','[]'::jsonb)) m where m->>'id'=p_actor_id)) then
  raise exception 'account is not a guard member' using errcode='42501';
 end if;
 revision:=atria_private.guard_cas_atomic(p_room_id,p_expected_revision,p_state);
 if revision is not null and
    (a.active_guard_id is distinct from p_room_id or a.controller_session_id is distinct from p_session_id) then
  update public.atria_v5_accounts set active_guard_id=p_room_id,
   controller_session_id=p_session_id,updated_at=now() where actor_id=p_actor_id;
 end if;
 return revision;
end;
$cas_bound$;
revoke all on function public.atria_v5_guard_cas_bound(text,bigint,jsonb,text,uuid) from public,anon,authenticated;
grant execute on function public.atria_v5_guard_cas_bound(text,bigint,jsonb,text,uuid) to service_role;
-- Preserve the exact legacy CAS permission checks and transaction. Return
-- the row stamp while its successful write is still locked in this transaction.
-- The worker already holds the submitted JSON; no full-state echo is needed.
create or replace function public.atria_guard_cas_memo(
 p_room_id text,p_expected_revision bigint,p_state jsonb,
 p_actor_id text default null,p_session_id uuid default null
) returns jsonb
language plpgsql security invoker set search_path = ''
as $cas_memo$
declare committed_revision bigint; stamp text;
begin
 if (p_actor_id is null) <> (p_session_id is null) then
  raise exception 'complete account session required' using errcode='42501';
 end if;
 if p_actor_id is null then
  committed_revision:=public.atria_guard_cas(p_room_id,p_expected_revision,p_state);
 else
  committed_revision:=public.atria_v5_guard_cas_bound(p_room_id,p_expected_revision,p_state,p_actor_id,p_session_id);
 end if;
 if committed_revision is null then return null; end if;
 select g.updated_at::text into stamp from public.atria_clinical_guards g
 where g.room_id=p_room_id and g.revision=committed_revision and g.state=p_state;
 if stamp is null then
  raise exception 'committed checkpoint does not match memo' using errcode='40001';
 end if;
 return jsonb_build_object('revision',committed_revision,'updated_at',stamp);
end;
$cas_memo$;
revoke all on function public.atria_guard_cas_memo(text,bigint,jsonb,text,uuid) from public,anon,authenticated;
grant execute on function public.atria_guard_cas_memo(text,bigint,jsonb,text,uuid) to service_role;
-- Authorize and obtain the exact revision in the same database snapshot.
-- Never trust the worker memo as proof of account or controller access.
create or replace function public.atria_v5_guard_observe_delta(
 p_room_id text,p_known_revision bigint,p_known_updated_at timestamptz,
 p_actor_id text,p_session_id uuid
) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $observe_delta$
begin
 if public.atria_v5_can_control_guard(p_actor_id,p_room_id,p_session_id) is distinct from true then
  raise exception 'guard controller required' using errcode='42501';
 end if;
 return public.atria_guard_read_delta(p_room_id,p_known_revision,p_known_updated_at);
end;
$observe_delta$;
revoke all on function public.atria_v5_guard_observe_delta(text,bigint,timestamptz,text,uuid) from public,anon,authenticated;
grant execute on function public.atria_v5_guard_observe_delta(text,bigint,timestamptz,text,uuid) to service_role;
commit;
