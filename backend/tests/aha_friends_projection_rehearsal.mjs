const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
import assert from 'node:assert/strict';
import fs from 'node:fs';
const db=new PGlite();
const a='10000000-0000-4000-8000-000000000001', b='10000000-0000-4000-8000-000000000002', c='10000000-0000-4000-8000-000000000003', d='10000000-0000-4000-8000-000000000004';
const pa='20000000-0000-4000-8000-000000000001',pb='20000000-0000-4000-8000-000000000002',pc='20000000-0000-4000-8000-000000000003',pd='20000000-0000-4000-8000-000000000004';
await db.exec(`
create role history_go_backend login;
create role anon;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'))::uuid $$;
create table public.hg_profiles(user_id uuid primary key, profile_id uuid unique, profile_visibility text, consent_version text, deleted_at timestamptz);
create table public.aha_friend_handles(profile_id uuid primary key,handle text);
create table public.aha_friend_requests(requester_id uuid,recipient_id uuid,source text,status text);
create table public.aha_friend_blocks(blocker_id uuid,blocked_id uuid);
alter table public.hg_profiles enable row level security;
alter table public.aha_friend_handles enable row level security;
alter table public.aha_friend_requests enable row level security;
alter table public.aha_friend_blocks enable row level security;
grant select on public.hg_profiles to history_go_backend;
create policy hg_backend on public.hg_profiles for select to history_go_backend using(true);
insert into public.hg_profiles values
('${a}','${pa}','discoverable','social_meet_identity_v1',null),
('${b}','${pb}','discoverable','social_meet_identity_v1',null),
('${c}','${pc}','discoverable','social_meet_identity_v1',null),
('${d}','${pd}','discoverable','social_meet_identity_v1',null);
insert into public.aha_friend_handles values ('${a}','fixture-a'),('${b}','fixture-b'),('${c}','fixture-c'),('${d}','fixture-d');
insert into public.aha_friend_requests values
('${a}','${b}','friend','accepted'),
('${a}','${c}','social_meet','accepted'),
('${a}','${d}','friend','pending');
`);
const migration=new URL('../sql/aha_friends_projection_v1.sql',import.meta.url);
if(fs.existsSync(migration))await db.exec(fs.readFileSync(migration,'utf8'));
let n=0;
const qname='hg_social_meet_friend_private.aha_friend_allowed';
async function allowed(actor,target){
 await db.exec('SET SESSION AUTHORIZATION history_go_backend; BEGIN;');
 try{
  if(actor!==null)await db.query("select set_config('request.jwt.claim.sub',$1,true)",[actor]);
  const {rows}=await db.query('select '+qname+'($1::uuid) as allowed',[target]);
  await db.exec('ROLLBACK; SET SESSION AUTHORIZATION postgres;');return rows[0].allowed;
 }catch(e){await db.exec('ROLLBACK; SET SESSION AUTHORIZATION postgres;');throw e;}
}
async function check(actor,target,expected,label){assert.equal(await allowed(actor,target),expected,label);n++}
async function deny(role,query){await db.exec('SET SESSION AUTHORIZATION '+role+';');try{await assert.rejects(db.exec(query),/permission denied|does not exist/);n++}finally{await db.exec('SET SESSION AUTHORIZATION postgres;')}}
await check(a,pb,true,'accepted ordinary friendship A→B');
await check(b,pa,true,'accepted friendship B→A');
await check(a,pc,false,'meet chat contact not friendship');
await check(a,pd,false,'pending not friendship');
await check(c,pb,false,'third unrelated account');
await check(a,pa,false,'self not allowed');
await check(a,b,false,'raw auth UUID not public profile');
await check(null,pb,false,'transaction without auth binding');
await deny('anon',`select ${qname}('${pb}')`);
await deny('authenticated',`select ${qname}('${pb}')`);
await deny('history_go_backend','select * from public.aha_friend_requests');
await deny('history_go_backend','select * from public.aha_friend_blocks');
await deny('history_go_backend','select * from public.aha_friend_handles');
await db.exec(`insert into public.aha_friend_blocks values ('${b}','${a}');`);
await check(a,pb,false,'blocked by recipient');
await check(b,pa,false,'blocker also denied');
await db.exec('delete from public.aha_friend_blocks');
await db.exec(`update public.hg_profiles set profile_visibility='paused' where user_id='${b}'`);
await check(a,pb,false,'revoked discovery visibility');
await db.exec(`update public.hg_profiles set profile_visibility='discoverable',consent_version='old' where user_id='${b}'`);
await check(a,pb,false,'old consent');
await db.exec(`update public.hg_profiles set consent_version='social_meet_identity_v1',deleted_at=now() where user_id='${b}'`);
await check(a,pb,false,'deleted profile');
await db.exec(`update public.hg_profiles set deleted_at=null where user_id='${b}'; delete from public.aha_friend_handles where profile_id='${b}';`);
await check(a,pb,false,'removed voluntary handle');
await db.exec(`insert into public.aha_friend_handles values ('${b}','fixture-b'); delete from public.aha_friend_requests where requester_id='${a}' and recipient_id='${b}' and source='friend';`);
await check(a,pb,false,'friendship removed');
await check(null,pb,false,'no prior transaction auth leak');
console.log('PASS',n,'isolated PostgreSQL checks, no production data or writes');
await db.close();
