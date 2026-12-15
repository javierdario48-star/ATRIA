-- Candidate only. Apply once before enabling resident rooms.
-- A room-owned capability stays in DO SQLite. PostgreSQL stores only its hash.
create table atria_private.guard_resident_owners(
 room_id text primary key references public.atria_clinical_guards(room_id),
 owner_digest text not null check(owner_digest ~ '^[0-9a-f]{64}$'),
 controls jsonb not null default '{}'::jsonb check(jsonb_typeof(controls)='object')
);
alter table atria_private.guard_resident_owners enable row level security;
revoke all on atria_private.guard_resident_owners from public,anon,authenticated;
grant select,insert,update on atria_private.guard_resident_owners to service_role;

-- Keep exactly one low-level CAS implementation. All legacy entry points,
-- including previously deployed workers and memo RPCs, retain the same fence.
create function atria_private.guard_cas_rows(p_room_id text,p_expected_revision bigint,p_state jsonb)
returns bigint language plpgsql security invoker set search_path='' as $$
declare v_revision bigint;
begin
 if p_room_id is null or p_room_id !~ '^[A-Za-z0-9_-]{1,100}$'
  or p_state is null or jsonb_typeof(p_state)<>'object' then
  raise exception 'invalid clinical guard payload' using errcode='22023';
 end if;
 if p_expected_revision is null then
  insert into public.atria_clinical_guards(room_id,revision,state)
   values(p_room_id,1,p_state) on conflict(room_id) do nothing returning revision into v_revision;
 elsif p_expected_revision>0 then
  update public.atria_clinical_guards set revision=revision+1,state=p_state,updated_at=now()
   where room_id=p_room_id and revision=p_expected_revision returning revision into v_revision;
 else raise exception 'invalid expected revision' using errcode='22023';
 end if;
 return v_revision;
end; $$;
create or replace function atria_private.guard_cas_atomic(p_room_id text,p_expected_revision bigint,p_state jsonb)
returns bigint language plpgsql security invoker set search_path='' as $$
begin
 if p_state#>>'{authority,kind}'='room-do' or exists(
  select 1 from public.atria_clinical_guards where room_id=p_room_id and state#>>'{authority,kind}'='room-do') then
  raise exception 'resident guard requires its room authority' using errcode='42501';
 end if;
 return atria_private.guard_cas_rows(p_room_id,p_expected_revision,p_state);
end; $$;
revoke all on function atria_private.guard_cas_rows(text,bigint,jsonb),
 atria_private.guard_cas_atomic(text,bigint,jsonb) from public,anon,authenticated;
grant execute on function atria_private.guard_cas_rows(text,bigint,jsonb),
 atria_private.guard_cas_atomic(text,bigint,jsonb) to service_role;

create function atria_private.guard_resident_owned(p_room_id text,p_owner_token text)
returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(p_owner_token ~ '^[0-9a-f]{64}$',false) and exists(
  select 1 from atria_private.guard_resident_owners where room_id=p_room_id
   and owner_digest=encode(sha256(convert_to(p_owner_token,'UTF8')),'hex'));
$$;
revoke all on function atria_private.guard_resident_owned(text,text) from public,anon,authenticated;
grant execute on function atria_private.guard_resident_owned(text,text) to service_role;

create function public.atria_guard_resident_reserve(
 p_room_id text,p_state jsonb,p_actor_id text,p_session_id uuid,p_owner_token text)
returns bigint language plpgsql security invoker set search_path='' as $$
declare a public.atria_v5_accounts%rowtype; revision bigint;
begin
 select * into a from public.atria_v5_accounts where actor_id=p_actor_id for update;
 if not found or not atria_private.account_session_active(a.auth_user_id,p_session_id) then
  raise exception 'active account session required' using errcode='42501';
 end if;
 if coalesce(p_owner_token,'') !~ '^[0-9a-f]{64}$' or
  p_state#>>'{authority,kind}' is distinct from 'room-do' or
  p_state#>>'{authority,id}' is distinct from p_room_id or
  p_state#>>'{runtime,hostId}' is distinct from p_actor_id or
  p_state->>'epoch' is distinct from '0' or
  not exists(select 1 from jsonb_array_elements(coalesce(p_state#>'{runtime,members}','[]'::jsonb)) m where m->>'id'=p_actor_id) then
  raise exception 'invalid resident admission' using errcode='22023';
 end if;
 if (a.active_guard_id is not null and (a.active_guard_id<>p_room_id or
    (a.controller_session_id is not null and a.controller_session_id<>p_session_id)))
  or exists(select 1 from public.atria_v5_released_guards where actor_id=p_actor_id and room_id=p_room_id) then
  raise exception 'guard participation unavailable' using errcode='42501';
 end if;
 revision:=atria_private.guard_cas_rows(p_room_id,null,p_state);
 if revision is null then return null; end if;
 insert into atria_private.guard_resident_owners(room_id,owner_digest)
  values(p_room_id,encode(sha256(convert_to(p_owner_token,'UTF8')),'hex'));
 update public.atria_v5_accounts set active_guard_id=p_room_id,controller_session_id=p_session_id,updated_at=now()
  where actor_id=p_actor_id;
 return revision;
end; $$;

create function public.atria_guard_resident_read(p_room_id text,p_owner_token text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
 if not atria_private.guard_resident_owned(p_room_id,p_owner_token) then
  raise exception 'room owner required' using errcode='42501';
 end if;
 select jsonb_build_object('revision',revision,'state',state) into result
  from public.atria_clinical_guards where room_id=p_room_id;
 return result;
end; $$;

create function public.atria_guard_resident_project(
 p_room_id text,p_expected_revision bigint,p_state jsonb,p_owner_token text)
returns bigint language plpgsql security invoker set search_path='' as $$
declare g public.atria_clinical_guards%rowtype;
begin
 if not atria_private.guard_resident_owned(p_room_id,p_owner_token) then
  raise exception 'room owner required' using errcode='42501';
 end if;
 select * into g from public.atria_clinical_guards where room_id=p_room_id for update;
 if not found or g.state#>>'{authority,kind}' is distinct from 'room-do' or
  p_state->'authority' is distinct from g.state->'authority' or
  p_state#>'{runtime,contentHash}' is distinct from g.state#>'{runtime,contentHash}' or
  p_state#>'{runtime,hostId}' is distinct from g.state#>'{runtime,hostId}' or
  p_state#>'{runtime,mode}' is distinct from g.state#>'{runtime,mode}' or
  (select jsonb_agg(m->>'id' order by m->>'id') from jsonb_array_elements(p_state#>'{runtime,members}') m)
   is distinct from
  (select jsonb_agg(m->>'id' order by m->>'id') from jsonb_array_elements(g.state#>'{runtime,members}') m) then
  raise exception 'resident projection authority changed' using errcode='42501';
 end if;
 if p_state=g.state then return g.revision; end if;
 if coalesce(p_state->>'epoch','') !~ '^[0-9]{1,15}$' or
  (p_state->>'epoch')::bigint<=(g.state->>'epoch')::bigint then return null; end if;
 return atria_private.guard_cas_rows(p_room_id,p_expected_revision,p_state);
end; $$;

create function public.atria_guard_resident_admit(p_room_id text,p_actor_id text,p_session_id uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare a public.atria_v5_accounts%rowtype;
begin
 select * into a from public.atria_v5_accounts where actor_id=p_actor_id for update;
 if not found or not atria_private.account_session_active(a.auth_user_id,p_session_id)
  or (a.active_guard_id is not null and (a.active_guard_id<>p_room_id or
   (a.controller_session_id is not null and a.controller_session_id<>p_session_id)))
  or exists(select 1 from public.atria_v5_released_guards where actor_id=p_actor_id and room_id=p_room_id)
  or not exists(select 1 from public.atria_clinical_guards g,
   lateral jsonb_array_elements(coalesce(g.state#>'{runtime,members}','[]'::jsonb)) m
   where g.room_id=p_room_id and g.state#>>'{authority,kind}'='room-do' and m->>'id'=p_actor_id) then
  raise exception 'resident admission denied' using errcode='42501';
 end if;
 update public.atria_v5_accounts set active_guard_id=p_room_id,controller_session_id=p_session_id,updated_at=now()
  where actor_id=p_actor_id;
 return true;
end; $$;

-- A controller transition is fenced in the room BEFORE changing the account.
-- A single-use permit closes paths from older server deployments as well.
create function public.atria_guard_resident_control(
 p_room_id text,p_owner_token text,p_actor_id text,p_session_id uuid,
 p_operation text,p_permit text,p_abort boolean default false)
returns boolean language plpgsql security invoker set search_path='' as $$
declare a public.atria_v5_accounts%rowtype;
begin
 if not atria_private.guard_resident_owned(p_room_id,p_owner_token) then
  raise exception 'room owner required' using errcode='42501';
 end if;
 if p_abort then
  update atria_private.guard_resident_owners set controls=controls-p_actor_id
   where room_id=p_room_id and controls#>>array[p_actor_id,'permit']=p_permit;
  return true;
 end if;
 select * into a from public.atria_v5_accounts where actor_id=p_actor_id for update;
 if not found or a.active_guard_id is distinct from p_room_id
  or not atria_private.account_session_active(a.auth_user_id,p_session_id)
  or (p_operation<>'take-control' and a.controller_session_id is distinct from p_session_id)
  or coalesce(p_operation,'') not in ('take-control','release','logout')
  or coalesce(char_length(p_permit),0) not between 16 and 160 then
  raise exception 'resident control denied' using errcode='42501';
 end if;
 update atria_private.guard_resident_owners set controls=jsonb_set(controls,array[p_actor_id],
  jsonb_build_object('operation',p_operation,'session',p_session_id,'permit',p_permit))
  where room_id=p_room_id;
 return true;
end; $$;

create function atria_private.fence_resident_account_controller()
returns trigger language plpgsql security invoker set search_path='' as $$
declare permit jsonb;
begin
 if old.active_guard_id is null or
  (old.active_guard_id is not distinct from new.active_guard_id and old.controller_session_id is not distinct from new.controller_session_id)
  or not exists(select 1 from public.atria_clinical_guards where room_id=old.active_guard_id
   and state#>>'{authority,kind}'='room-do') then return new; end if;
 -- Auth may delete a revoked session through ON DELETE SET NULL. It grants
 -- nobody control; sockets still verify live Auth for new clinical inputs.
 if new.active_guard_id=old.active_guard_id and new.controller_session_id is null then return new; end if;
 select controls->old.actor_id into permit from atria_private.guard_resident_owners
  where room_id=old.active_guard_id for update;
 if permit is null or not (
   (new.active_guard_id=old.active_guard_id and permit->>'operation'='take-control'
    and permit->>'session'=new.controller_session_id::text) or
   (new.active_guard_id is null and new.controller_session_id is null
    and permit->>'operation' in ('release','logout'))) then
  raise exception 'room fencing required before account controller change' using errcode='42501';
 end if;
 update atria_private.guard_resident_owners set controls=controls-old.actor_id where room_id=old.active_guard_id;
 return new;
end; $$;
create trigger atria_guard_resident_controller_fence
 before update of active_guard_id,controller_session_id on public.atria_v5_accounts
 for each row execute function atria_private.fence_resident_account_controller();
revoke all on function atria_private.fence_resident_account_controller() from public,anon,authenticated;
grant execute on function atria_private.fence_resident_account_controller() to service_role;
revoke all on function public.atria_guard_resident_reserve(text,jsonb,text,uuid,text),
 public.atria_guard_resident_read(text,text),public.atria_guard_resident_project(text,bigint,jsonb,text),
 public.atria_guard_resident_admit(text,text,uuid),public.atria_guard_resident_control(text,text,text,uuid,text,text,boolean)
 from public,anon,authenticated;
grant execute on function public.atria_guard_resident_reserve(text,jsonb,text,uuid,text),
 public.atria_guard_resident_read(text,text),public.atria_guard_resident_project(text,bigint,jsonb,text),
 public.atria_guard_resident_admit(text,text,uuid),public.atria_guard_resident_control(text,text,text,uuid,text,text,boolean)
 to service_role;
