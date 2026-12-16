-- Staged operator SQL, not automatically applied by application startup.
-- The existing history_go_backend role (migration 011) gets SELECT only.
begin;
create schema hg_editorial_private;
revoke all on schema hg_editorial_private from public, anon, authenticated, service_role;
create table hg_editorial_private.register_snapshots (
  sequence bigint primary key check (sequence > 0),
  archive_digest text not null unique check (archive_digest ~ '^[0-9a-f]{64}$'),
  archive_text text not null,
  worklist_text text not null,
  worklist_sha256 text not null check (worklist_sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
alter table hg_editorial_private.register_snapshots enable row level security;
revoke all on hg_editorial_private.register_snapshots from public, anon, authenticated, service_role;
grant usage on schema hg_editorial_private to history_go_backend;
grant select on hg_editorial_private.register_snapshots to history_go_backend;
create policy editorial_server_read on hg_editorial_private.register_snapshots
  for select to history_go_backend using (true);
commit;
