-- Operator-only staged SQL; never auto-applied on startup.
begin;
create table hg_editorial_private.source_snapshot (
  singleton boolean primary key check (singleton),
  snapshot_sha256 text not null check (snapshot_sha256 ~ '^[0-9a-f]{64}$'),
  snapshot_text text not null
);
create table hg_editorial_private.source_review_events (
  sequence bigint primary key check (sequence > 0),
  event_digest text not null unique check (event_digest ~ '^[0-9a-f]{64}$'),
  previous text not null check (previous ~ '^[0-9a-f]{64}$'),
  decision_text text not null
);
alter table hg_editorial_private.source_snapshot enable row level security;
alter table hg_editorial_private.source_review_events enable row level security;
revoke all on hg_editorial_private.source_snapshot, hg_editorial_private.source_review_events from public, anon, authenticated, service_role;
grant select on hg_editorial_private.source_snapshot to history_go_backend;
grant select, insert on hg_editorial_private.source_review_events to history_go_backend;
create policy source_snapshot_read on hg_editorial_private.source_snapshot for select to history_go_backend using (true);
create policy source_events_read on hg_editorial_private.source_review_events for select to history_go_backend using (true);
create policy source_events_append on hg_editorial_private.source_review_events for insert to history_go_backend with check (true);
commit;
