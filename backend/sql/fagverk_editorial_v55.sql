-- Staged after V53, never applied on application startup.
begin;
create table hg_editorial_private.online_reviews (
  sequence bigint primary key check (sequence > 0),
  snapshot_digest text not null references hg_editorial_private.register_snapshots(archive_digest),
  decision_digest text not null unique check (decision_digest ~ '^[0-9a-f]{64}$'),
  event_digest text not null unique check (event_digest ~ '^[0-9a-f]{64}$'),
  previous text not null check (previous ~ '^[0-9a-f]{64}$'),
  decision_text text not null,
  created_at timestamptz not null default now()
);
alter table hg_editorial_private.online_reviews enable row level security;
revoke all on hg_editorial_private.online_reviews from public, anon, authenticated, service_role;
grant select, insert on hg_editorial_private.online_reviews to history_go_backend;
create policy editorial_review_read on hg_editorial_private.online_reviews
  for select to history_go_backend using (true);
create policy editorial_review_append on hg_editorial_private.online_reviews
  for insert to history_go_backend with check (true);
commit;
