-- Operational SQL contract probe, not gameplay or Auth-login certification.
-- All identities, guards, capabilities and ledger rows are synthetic and the
-- complete transaction is rolled back. Never reuse an existing account.
-- The closure below is a SQL fixture, not evidence of a clinical journey.
begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
do $$
declare
 host_user uuid:=gen_random_uuid(); guest_user uuid:=gen_random_uuid();
 host_session uuid:=gen_random_uuid(); next_session uuid:=gen_random_uuid(); guest_session uuid:=gen_random_uuid();
 host_actor text:='qa_'||substr(md5(host_user::text),1,30);
 guest_actor text:='qa_'||substr(md5(guest_user::text),1,30);
 room text:='qa-resident-rollback-'||gen_random_uuid()::text;
 capability text:=md5(gen_random_uuid()::text)||md5(gen_random_uuid()::text);
 initial jsonb; projected jsonb; closure jsonb; reward jsonb;
begin
 insert into auth.users(id) values(host_user),(guest_user);
 insert into auth.sessions(id,user_id) values(host_session,host_user),(next_session,host_user),(guest_session,guest_user);
 insert into public.atria_v5_accounts(auth_user_id,actor_id,username,name,sex,scrub_color,avatar,legacy_key,social_token)
 values(host_user,host_actor,'probe_'||substr(md5(host_user::text),1,16),'QA residente host','male','navy','player-green','resident-probe-'||host_user::text,md5(host_user::text)),
       (guest_user,guest_actor,'probe_'||substr(md5(guest_user::text),1,16),'QA residente guest','male','navy','player-green','resident-probe-'||guest_user::text,md5(guest_user::text));
 initial:=jsonb_build_object('schemaVersion',1,'roomId',room,'epoch',0,
  'authority',jsonb_build_object('kind','room-do','version',1,'id',room),
  'runtime',jsonb_build_object('hostId',host_actor,'mode','coop','contentHash','sql-contract-fixture',
   'members',jsonb_build_array(jsonb_build_object('id',host_actor),jsonb_build_object('id',guest_actor)),'claims','[]'::jsonb));
 execute 'set local role service_role';
 if public.atria_guard_resident_reserve(room,initial,host_actor,host_session,capability) is distinct from 1 then raise exception 'reserve failed'; end if;
 if public.atria_guard_resident_reserve(room,initial,host_actor,host_session,capability) is not null then raise exception 'duplicate reservation'; end if;
 if public.atria_guard_resident_admit(room,guest_actor,guest_session) is distinct from true then raise exception 'guest admission failed'; end if;
 begin
  perform public.atria_guard_cas(room,1,initial);
  raise exception 'legacy writer crossed resident fence';
 exception when insufficient_privilege then null; end;
 begin
  perform public.atria_guard_resident_read(room,repeat('0',64));
  raise exception 'incorrect capability accepted';
 exception when insufficient_privilege then null; end;
 begin
  perform public.atria_v5_take_control(host_actor,next_session);
  raise exception 'controller crossed room fence';
 exception when insufficient_privilege then null; end;
 if public.atria_guard_resident_control(room,capability,host_actor,next_session,'take-control','sql-contract-permit-once',false) is distinct from true
  or public.atria_v5_take_control(host_actor,next_session) is distinct from true then raise exception 'controller handoff failed'; end if;
 if (select controls from atria_private.guard_resident_owners where room_id=room) is distinct from '{}'::jsonb then raise exception 'permit not consumed'; end if;
 begin
  perform public.atria_guard_resident_admit(room,host_actor,host_session);
  raise exception 'old controller accepted';
 exception when insufficient_privilege then null; end;
 closure:=jsonb_build_object('kind','clinical.closure','actorId',host_actor,'patientUid','sql-fixture-patient',
  'caseId','RESP-01','eventId','sql-fixture-close','closed',true,'xp',40);
 projected:=jsonb_set(initial,'{epoch}','1');
 projected:=jsonb_set(projected,'{runtime,claims}',jsonb_build_array(jsonb_build_array('sql-fixture-close',closure)));
 projected:=jsonb_set(projected,'{runtime,session}',jsonb_build_object('patient',jsonb_build_object('uid','sql-fixture-patient','caseId','RESP-01','closure',closure)));
 if public.atria_guard_resident_project(room,1,projected,capability) is distinct from 2
  or public.atria_guard_resident_project(room,1,projected,capability) is distinct from 2 then raise exception 'projection retry failed'; end if;
 if public.atria_guard_resident_project(room,2,initial,capability) is not null then raise exception 'old epoch accepted'; end if;
 reward:=public.atria_v5_award_verified(host_actor,room);
 if reward->>'xp' is distinct from '40' or reward->>'casesResolved' is distinct from '1'
  or public.atria_v5_award_verified(host_actor,room) is distinct from reward
  or (select count(*) from public.atria_v5_progress_receipts where actor_id=host_actor)<>1 then raise exception 'ledger idempotence failed'; end if;
 begin
  perform public.atria_guard_resident_project(room,2,jsonb_set(projected,'{runtime,hostId}',to_jsonb(guest_actor)),capability);
  raise exception 'room ownership changed';
 exception when insufficient_privilege then null; end;
 execute 'reset role';
 delete from auth.sessions where id in(host_session,next_session,guest_session);
 execute 'set local role service_role';
 projected:=jsonb_set(projected,'{epoch}','2');
 if public.atria_guard_resident_project(room,2,projected,capability) is distinct from 3
  or public.atria_guard_resident_read(room,capability)->>'revision' is distinct from '3'
  or public.atria_v5_award_verified(host_actor,room) is distinct from reward then raise exception 'outbox after logout failed'; end if;
 begin
  perform public.atria_guard_resident_admit(room,host_actor,next_session);
  raise exception 'revoked session accepted';
 exception when insufficient_privilege then null; end;
 execute 'reset role';
end; $$;
rollback;
select true as resident_reservation_controller_projection_and_ledger_probes_passed,
 true as synthetic_transaction_rolled_back;
