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
commit;
