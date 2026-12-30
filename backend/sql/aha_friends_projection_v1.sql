-- Review-only first slice: no production apply or feature-flag activation.
-- Private boolean projection of the existing AHA accepted mutual friendship.
-- Run as reviewed migration owner; no public Data API surface, no broad table
-- access, no account IDs returned, no new relationship storage.
begin;
create schema if not exists hg_social_meet_friend_private;
revoke all on schema hg_social_meet_friend_private from public, anon, authenticated;
grant usage on schema hg_social_meet_friend_private to history_go_backend;

create or replace function hg_social_meet_friend_private.aha_friend_allowed(
    target_public_profile_id uuid
) returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
    select coalesce(
        session_user = 'history_go_backend'
        and auth.uid() is not null
        and target_public_profile_id is not null
        and exists (
            select 1
            from public.hg_profiles as actor
            join public.hg_profiles as peer on peer.profile_id = target_public_profile_id
            join public.aha_friend_handles as actor_handle on actor_handle.profile_id = actor.user_id
            join public.aha_friend_handles as peer_handle on peer_handle.profile_id = peer.user_id
            where actor.user_id = auth.uid()
              and actor.profile_id is not null
              and actor.user_id <> peer.user_id
              and actor.profile_visibility = 'discoverable'
              and peer.profile_visibility = 'discoverable'
              and actor.consent_version = 'social_meet_identity_v1'
              and peer.consent_version = 'social_meet_identity_v1'
              and actor.deleted_at is null
              and peer.deleted_at is null
              and exists (
                  select 1
                  from public.aha_friend_requests as relation
                  where relation.source = 'friend'
                    and relation.status = 'accepted'
                    and (
                        (relation.requester_id = actor.user_id
                         and relation.recipient_id = peer.user_id)
                        or
                        (relation.requester_id = peer.user_id
                         and relation.recipient_id = actor.user_id)
                    )
              )
              and not exists (
                  select 1
                  from public.aha_friend_blocks as block
                  where (block.blocker_id = actor.user_id and block.blocked_id = peer.user_id)
                     or (block.blocker_id = peer.user_id and block.blocked_id = actor.user_id)
              )
        ),
        false
    );
$function$;
revoke all on function hg_social_meet_friend_private.aha_friend_allowed(uuid)
  from public, anon, authenticated;
grant execute on function hg_social_meet_friend_private.aha_friend_allowed(uuid)
  to history_go_backend;
commit;
