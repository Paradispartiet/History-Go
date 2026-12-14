-- Same invite table and participant policies; no live presence or game state.
begin;

alter table public.hg_spotmeeting_invites
  drop constraint if exists hg_spotmeeting_invites_context_type_check,
  add constraint hg_spotmeeting_invites_context_type_check
    check (context_type in ('place', 'quiz', 'route', 'observation', 'topic', 'circle', 'civication'));

commit;
