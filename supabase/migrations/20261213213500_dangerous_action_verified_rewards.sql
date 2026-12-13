-- Compatible extension of the deployed R10U Vega RPC. No data rewrite,
-- no new grants, no changes to RLS or existing receipt keys.
alter table public.atria_v5_progress_receipts
 drop constraint atria_v5_progress_receipts_kind_check,
 drop constraint atria_v5_progress_receipts_check,
 add constraint atria_v5_progress_receipts_kind_check
  check(kind in ('clinical.closure','clinical.death','clinical.unsafe-discharge','clinical.unsafe-observation','clinical.dangerous-action')),
 add constraint atria_v5_progress_receipts_check
  check((kind='clinical.closure' and xp_delta between 0 and 15000) or
   (kind in ('clinical.death','clinical.unsafe-discharge','clinical.unsafe-observation') and xp_delta between -15 and 0) or
   (kind='clinical.dangerous-action' and xp_delta=-15));

CREATE OR REPLACE FUNCTION public.atria_v5_award_verified(p_actor_id text, p_room_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
 a public.atria_v5_accounts%rowtype;
 g record; r jsonb; s jsonb; candidate jsonb; penalty jsonb;
 balance bigint; debt bigint; resolved bigint; amount integer; inserted integer;
 source_actor text; destination text; penalty_kind text;
 uid text; event_id text; case_id text; eligible boolean;
 policy jsonb; reward_scope text; factor numeric; base_amount integer; hint_count integer; hint_penalty integer; native_claim integer; diagnosis_revealed boolean;
begin
 select * into a from public.atria_v5_accounts where actor_id=p_actor_id for update;
 if not found then raise exception 'account not found' using errcode='22023'; end if;
 balance:=a.xp; debt:=a.xp_debt; resolved:=a.cases_resolved;
 for g in select room_id,state,updated_at from public.atria_clinical_guards
  where (p_room_id is null or room_id=p_room_id)
   and exists(select 1 from jsonb_array_elements(coalesce(state#>'{runtime,members}','[]'::jsonb)) m
    where m->>'id'=p_actor_id)
  order by updated_at,room_id
 loop
  -- Bind the author's debit to the exact, committed native disposition.
  -- Settle before a later successful closure so its reward cannot fund this debit.
  for s in select g.state#>'{runtime,session}' union all
   select x->1 from jsonb_array_elements(coalesce(g.state#>'{runtime,sessions}','[]'::jsonb)) x
  loop
   uid:=s#>>'{patient,uid}'; case_id:=s#>>'{patient,caseId}';
   if coalesce(char_length(uid),0) not between 1 and 240 or coalesce(case_id,'')='' then continue; end if;
   -- Dangerous actions are personal, not cooperative penalties. Require the
   -- original completed port acknowledgement, its native patient-bound row,
   -- and the exact recorded risk advisory. The penalty alone proves nothing.
   for penalty in select p from jsonb_array_elements(coalesce(s#>'{progress,penalties}','[]'::jsonb)) p
    where p->>'kind'='clinical.dangerous-action' and p->>'patientUid'=uid
     and p->>'actorId'=p_actor_id and not (p ? 'beneficiaryIds')
     and p->'loss'='15'::jsonb and coalesce(p->>'message','')<>''
   loop
    event_id:=penalty->>'eventId';
    if coalesce(event_id,'') not like 'danger:_%' then continue; end if;
    if not exists (
     select 1 from jsonb_array_elements(coalesce(s#>'{port,receipts}','[]'::jsonb)) x
     cross join lateral (select x->1->'ack'->'receipt' as proof) pr
     where x->>0=substring(event_id from 8)
      and x->1->'ack' @> jsonb_build_object('status','executed','patientUid',uid,'eventId',substring(event_id from 8))
      and pr.proof @> jsonb_build_object('patientUid',uid,'actorId',p_actor_id,'sourceEventId',substring(event_id from 8))
      and coalesce(pr.proof->'reused','false'::jsonb)='false'::jsonb
      and exists (
       select 1 from jsonb_array_elements(coalesce(pr.proof->'clinicalAdvisories','[]'::jsonb)) advisory
       where advisory->>'code' in ('unjustified-invasive-procedure','unjustified-invasive-study','dangerous-procedure')
        and advisory->>'message'=penalty->>'message'
        and (
         (x->1->'intent'->>'kind'='study.request' and advisory->>'code'='unjustified-invasive-study'
          and x->1->'intent'->>'id'=pr.proof->>'studyId'
          and coalesce(pr.proof->>'result','')<>''
          and exists (select 1 from jsonb_array_elements(coalesce(s#>'{patient,orders}','[]'::jsonb)) o
           where o @> jsonb_build_object('patientUid',uid,'actorId',p_actor_id,'sourceEventId',substring(event_id from 8),
            'id',pr.proof->>'studyId','status','done','result',pr.proof->>'result')
            and o->'clinicalAdvisories' @> jsonb_build_array(advisory)))
         or
         (x->1->'intent'->>'kind'='therapy.request' and advisory->>'code' in ('unjustified-invasive-procedure','dangerous-procedure')
          and x->1->'intent'->>'id'=pr.proof->>'procedureId'
          and pr.proof @> '{"performed":true,"performedKind":"procedure.performed","completionStatus":"completed"}'::jsonb
          and exists (select 1 from jsonb_array_elements(coalesce(s#>'{patient,treatments}','[]'::jsonb)) t
           where t @> jsonb_build_object('patientUid',uid,'actorId',p_actor_id,'sourceEventId',substring(event_id from 8),
            'id',pr.proof->>'procedureId','kind','procedure.performed','completionStatus','completed','performed',true)
            and t->'clinicalAdvisories' @> jsonb_build_array(advisory)))
        )
      )
    ) then continue; end if;
    inserted:=null;
    insert into public.atria_v5_progress_receipts(actor_id,patient_uid,room_id,case_id,kind,event_id,xp_delta)
     values(p_actor_id,uid,g.room_id,case_id,'clinical.dangerous-action',event_id,-15)
     on conflict do nothing returning xp_delta into inserted;
    if inserted is not null then
     debt:=debt+greatest(0,-inserted-balance); balance:=greatest(0,balance+inserted);
    end if;
   end loop;
   for penalty in select p from jsonb_array_elements(coalesce(s#>'{progress,penalties}','[]'::jsonb)) p
    where p->>'kind' in ('clinical.unsafe-discharge','clinical.unsafe-observation') and p->>'patientUid'=uid
     and (g.state#>>'{runtime,mode}'='coop' and p ? 'beneficiaryIds' and p->'beneficiaryIds' ? p_actor_id
      or (g.state#>>'{runtime,mode}' is distinct from 'coop' or not (p ? 'beneficiaryIds')) and p->>'actorId'=p_actor_id)
   loop
    event_id:=penalty->>'eventId'; source_actor:=penalty->>'actorId'; penalty_kind:=penalty->>'kind';
    destination:=case penalty_kind when 'clinical.unsafe-observation' then 'observacion' else 'alta' end;
    if coalesce(event_id,'')='' or not exists(
     select 1 from jsonb_array_elements(coalesce(s#>'{port,receipts}','[]'::jsonb)) x
     where x->>0=event_id and x->1 @> jsonb_build_object(
      'intent',jsonb_build_object('kind','case.close','id',destination),
      'ack',jsonb_build_object('status','executed','patientUid',uid,'eventId',event_id,
       'receipt',jsonb_build_object('actorId',source_actor,'disposition',jsonb_build_object(
        'kind',penalty_kind,'closed',false,'destination',destination,
        'actorId',source_actor,'patientUid',uid,'eventId',event_id,'penaltyEventId',event_id)))
     )
    ) then continue; end if;
    amount:=-15; inserted:=null;
    insert into public.atria_v5_progress_receipts(actor_id,patient_uid,room_id,case_id,kind,event_id,xp_delta)
     values(p_actor_id,uid,g.room_id,case_id,penalty_kind,event_id,amount)
     on conflict do nothing returning xp_delta into inserted;
    if inserted is not null then
     debt:=debt+greatest(0,-inserted-balance); balance:=greatest(0,balance+inserted);
    end if;
   end loop;
  end loop;
  -- Only a native closure actually committed in its patient session can
  -- back a claim. A death cannot be turned into a reward.
  for r in select c->1 from jsonb_array_elements(coalesce(g.state#>'{runtime,claims}','[]'::jsonb)) c
  loop
   if r->>'actorId' is distinct from p_actor_id or r->>'kind' is distinct from 'clinical.closure' or r->'closed' is distinct from 'true'::jsonb
    or coalesce(r->>'xp','') !~ '^[0-9]{1,5}$' then continue; end if;
   amount:=(r->>'xp')::integer; uid:=r->>'patientUid'; event_id:=r->>'eventId'; case_id:=r->>'caseId';
   if amount>10000 or coalesce(char_length(uid),0) not between 1 and 240
    or coalesce(event_id,'')='' or coalesce(case_id,'')='' then continue; end if;
   s:=g.state#>'{runtime,session}';
   if s#>>'{patient,uid}' is distinct from uid then
    select x->1 into s from jsonb_array_elements(coalesce(g.state#>'{runtime,sessions}','[]'::jsonb)) x
     where x->>0=uid limit 1;
   end if;
   if s is null or s#>'{patient,patientDied}'='true'::jsonb
    or s#>'{patient,closure,closed}' is distinct from 'true'::jsonb
    or s#>>'{patient,closure,eventId}' is distinct from event_id
    or s#>>'{patient,closure,patientUid}' is distinct from uid
    or s#>>'{patient,closure,caseId}' is distinct from case_id
    or coalesce(s#>>'{patient,closure,xp}','') !~ '^[0-9]{1,5}$' then continue; end if;
   -- Both discounts come from the same patient-bound history. The reveal
   -- is a separate decision and never increases the count of Vega hints.
   select count(distinct h->>'key') filter(where coalesce(h->>'kind','hint')<>'diagnosis-reveal'
     and coalesce(h->>'key','')<>'')::integer,
    coalesce(bool_or(h->>'kind'='diagnosis-reveal' and coalesce(h->>'requestId','')<>''
     and coalesce(h->>'diagnosis','')<>''),false)
    into hint_count,diagnosis_revealed
    from jsonb_array_elements(coalesce(s#>'{hints,history}','[]'::jsonb)) h
    where h->>'actorId'=p_actor_id and not (h ? 'beneficiaryIds') or
     g.state#>>'{runtime,mode}'='coop' and h->'beneficiaryIds' ? p_actor_id;
   select least(100,coalesce(sum(tier),0))::integer into hint_penalty from (
    select h->>'key' as key, max(case when h->'level'='2'::jsonb then 20 else 5 end) as tier
    from jsonb_array_elements(coalesce(s#>'{hints,history}','[]'::jsonb)) h
    where coalesce(h->>'kind','hint')<>'diagnosis-reveal' and coalesce(h->>'key','')<>''
     and ((h->>'actorId'=p_actor_id and not (h ? 'beneficiaryIds')) or
      (g.state#>>'{runtime,mode}'='coop' and h->'beneficiaryIds' ? p_actor_id))
    group by h->>'key'
   ) tiers;
   if (hint_count>0 or diagnosis_revealed) and (s#>>'{hints,roomId}' is distinct from g.room_id
    or s#>>'{hints,patientUid}' is distinct from uid
    or s#>>'{hints,encounterId}' is distinct from s->>'encounterId') then continue; end if;
   base_amount:=(s#>>'{patient,closure,xp}')::integer;
   if base_amount>10000 then continue; end if;
   native_claim:=floor(base_amount*greatest(0,100-hint_penalty)::numeric/
    (case when diagnosis_revealed then 200 else 100 end))::integer;
   if amount<>native_claim or coalesce(r->>'hintCount','0') is distinct from hint_count::text
    or coalesce(r->>'hintPenaltyPercent',(least(100,hint_count*5))::text) is distinct from hint_penalty::text
    or coalesce(r->'diagnosisRevealed','false'::jsonb) is distinct from to_jsonb(diagnosis_revealed)
    or coalesce(r->>'baseXP',r->>'xp') is distinct from base_amount::text then continue; end if;
   -- Scope and eligibility come exclusively from the committed server runtime.
   -- Old checkpoints have no selection: keep their original factor of one.
   reward_scope:='legacy'; factor:=1;
   policy:=g.state#>'{runtime,guardSelection}';
   if policy is not null and policy <> 'null'::jsonb then
    if policy->'version' is distinct from '1'::jsonb
     or jsonb_typeof(policy->'caseIds') is distinct from 'array' then continue; end if;
    if not (policy->'caseIds' @> jsonb_build_array(case_id))
     or not exists(select 1 from jsonb_array_elements(coalesce(g.state#>'{runtime,shift,records}','[]'::jsonb)) rec
      where rec->>'uid'=uid and rec->>'caseId'=case_id) then continue; end if;
    reward_scope:=policy->>'scope';
    case reward_scope
     when 'random' then
      if policy->>'selection' is distinct from '' then continue; end if;
      factor:=1.5;
     when 'specialty' then
      if coalesce(length(policy->>'selection'),0)=0 then continue; end if;
      factor:=1.2;
     when 'specific' then
      if policy->>'selection' is distinct from case_id
       or jsonb_array_length(policy->'caseIds')<>1 then continue; end if;
      factor:=1;
     else continue;
    end case;
   end if;
   -- Round the authored scope as before, then apply both discounts with
   -- one final rounding so the 50% fee combines with the 5% hint steps.
   amount:=floor(round(base_amount*factor)*greatest(0,100-hint_penalty)::numeric/
    (case when diagnosis_revealed then 200 else 100 end))::integer;
   inserted:=null;
   insert into public.atria_v5_progress_receipts(actor_id,patient_uid,room_id,case_id,kind,event_id,xp_delta,base_xp,reward_scope,reward_multiplier)
    values(p_actor_id,uid,g.room_id,case_id,'clinical.closure',event_id,amount,base_amount,reward_scope,factor)
    on conflict do nothing returning xp_delta into inserted;
   if inserted is not null then
    amount:=least(debt,inserted); debt:=debt-amount; balance:=balance+inserted-amount; resolved:=resolved+1;
   end if;
  end loop;
  -- Only confirmed native causal sources can debit their prescribing doctor.
  -- A disease death or another doctor's action never creates this debit.
  -- The native engine records a death penalty even when its per-patient
  -- fresh ledger has zero XP. Apply the existing 15-XP rule to the account's
  -- current verified balance, ignoring the client and per-patient amount.
  for s in select g.state#>'{runtime,session}' union all
   select x->1 from jsonb_array_elements(coalesce(g.state#>'{runtime,sessions}','[]'::jsonb)) x
  loop
   if s is null or s#>'{patient,patientDied}' is distinct from 'true'::jsonb
    or s->'deathPublished' is distinct from 'true'::jsonb
    or s#>'{patient,caseEnded}' is distinct from 'true'::jsonb
    or s#>'{patient,closure,closed}'='true'::jsonb
    or s#>>'{patient,deathAttribution,classification}' is distinct from 'treatment-contributed'
    then continue; end if;
   uid:=s#>>'{patient,uid}'; case_id:=s#>>'{patient,caseId}';
   if coalesce(char_length(uid),0) not between 1 and 240 or coalesce(case_id,'')='' then continue; end if;
   eligible:=g.state#>>'{runtime,mode}'<>'competitive' or exists(
    select 1 from jsonb_array_elements(coalesce(g.state#>'{runtime,shift,records}','[]'::jsonb)) record
    where record->>'uid'=uid and record->>'ownerId'=p_actor_id);
   if not coalesce(eligible,false) or not exists(
    select 1 from jsonb_array_elements(coalesce(s#>'{authority,patients}','[]'::jsonb)) p
    where p->>'uid'=uid and p->'closed'='true'::jsonb and p->'died'='true'::jsonb) then continue; end if;
   select p into penalty from jsonb_array_elements(coalesce(s#>'{progress,penalties}','[]'::jsonb)) p
    where p->>'patientUid'=uid and p->>'kind'='clinical.death' and coalesce(p->>'eventId','')<>'' limit 1;
   if penalty is null or (g.state#>>'{runtime,mode}'='coop' and penalty ? 'beneficiaryIds'
    and not (penalty->'beneficiaryIds' ? p_actor_id)) or not exists (
    select 1
    from jsonb_array_elements_text(coalesce(s#>'{patient,deathAttribution,sourceEventIds}','[]'::jsonb)) cause(source_id)
    join lateral jsonb_array_elements(coalesce(s#>'{patient,administrationLog}','[]'::jsonb)) delivered on true
    where delivered->>'sourceEventId'=cause.source_id
     and delivered->>'patientUid'=uid and (delivered->>'actorId'=p_actor_id or
      g.state#>>'{runtime,mode}'='coop' and penalty->'beneficiaryIds' ? p_actor_id
      and delivered->>'actorId'=penalty->>'actorId')
   ) then continue; end if;
   amount:=-least(15,balance)::integer; inserted:=null;
   insert into public.atria_v5_progress_receipts(actor_id,patient_uid,room_id,case_id,kind,event_id,xp_delta)
    values(p_actor_id,uid,g.room_id,case_id,'clinical.death',penalty->>'eventId',amount)
    on conflict do nothing returning xp_delta into inserted;
   if inserted is not null then balance:=balance+inserted; end if;
  end loop;
 end loop;
 update public.atria_v5_accounts set xp=balance,xp_debt=debt,cases_resolved=resolved,updated_at=now() where actor_id=p_actor_id;
 return jsonb_build_object('xp',balance,'casesResolved',resolved);
end;
$function$;
