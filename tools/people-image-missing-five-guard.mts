import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

// One explicitly owner-approved repair, not a general replacement capability.
const MANIFEST = 'data/people/missing_portraits_20270102.json';
const APPROVED_SHA256 = 'ed7974e303dd2a2b231c3b6978fb67410ed5921aae4a25358ae477bc3a1e5473';
const SOURCE = 'data/people/musikk/oslo/people_musikk_oslo.json';
const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const canonicalize = (v: any): any => Array.isArray(v) ? v.map(canonicalize) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canonicalize(v[k])])) : v;
type Repair = Record<string, any>;
type Candidate = Record<string, any>;
const fail = (message: string): never => { throw new Error('Exact five portrait repair: ' + message); };

function assertNoCasefoldPath(root: string, relative: string, tracked: Set<string>) {
  if (!/^bilder\/kort\/people\/[a-z0-9_-]+\.(?:png|jpg)$/i.test(relative)) fail('unsafe portrait path');
  if (tracked.has(relative.toLowerCase())) fail('tracked casefold collision: ' + relative);
  let location = root;
  const segments = relative.split('/');
  for (let i=0; i<segments.length; i++) {
    let entries: string[];
    try {
      const stat = lstatSync(location);
      if (!stat.isDirectory() || stat.isSymbolicLink()) fail('unsafe directory/symlink: ' + location);
      entries = readdirSync(location);
    } catch (error: any) {
      if (error.code === 'ENOENT') return;
      throw error;
    }
    const matches = entries.filter(e => e.toLowerCase() === segments[i].toLowerCase());
    if (!matches.length) return;
    if (matches.length !== 1 || matches[0] !== segments[i] || i === segments.length-1) fail('filesystem casefold collision or path exists: ' + relative);
    location = path.join(location, matches[0]);
  }
}

function pinnedManifest(root: string): Record<string,any> {
  const manifestBytes = readFileSync(path.join(root,MANIFEST));
  if (sha256(manifestBytes) !== APPROVED_SHA256) fail('approval manifest hash mismatch');
  const m = JSON.parse(manifestBytes.toString('utf8'));
  if (m.schema !== 'history_go_exact_missing_five_repair_v1' || m.sourceFile !== SOURCE || m.repairs.length !== 5) fail('approval manifest scope mismatch');
  return m;
}

export function approvedMissingFiveSelections(root: string) {
  return (pinnedManifest(root).repairs as Repair[]).map(r=>({personId:r.personId,candidateId:r.candidateId,approvalMode:'normal' as const}));
}

// This second read is safe after applying: it verifies the immutable owner
// review and candidate evidence without pretending the old file still exists.
export function readApprovedMissingFiveRules(root: string, selected: Candidate[], selections: {personId:string;candidateId:string;approvalMode?:string}[] | null): Map<string,Repair> {
  const m=pinnedManifest(root);
  if (!selections || selections.length !== 5 || selected.length !== 5) fail('selection scope must be the exact five reviewed candidates');
  const actual = new Set<string>();
  const result = new Map<string,Repair>();
  for (const r of m.repairs as Repair[]) {
    const found = selected.filter(c => c.personId === r.personId && c.candidateId === r.candidateId);
    const picked = (selections || []).filter(s=>s.personId===r.personId&&s.candidateId===r.candidateId&&s.approvalMode==='normal');
    if (found.length!==1||picked.length!==1||actual.has(r.personId)) fail('selection scope differs from exact five');
    actual.add(r.personId);
    const c = found[0];
    for (const key of ['personId','personName','personIndex','candidateId','wikidataId','commonsFileName','commonsPage','originalImageUrl','creator','credit','license','licenseUrl','width','height']) if (c[key]!==r[key]) fail('reviewed candidate mismatch: '+r.personId+' '+key);
    if (c.sourceProvider!=='wikimedia_commons'||c.sourceFile!==SOURCE||c.crop||!['strong','review'].includes(c.identity?.status)||c.identity?.wikidataId!==r.wikidataId||c.identity?.source!==r.commonsPage||JSON.stringify(c.identity?.evidence)!==JSON.stringify([r.identityEvidence])) fail('reviewed source or identity mismatch: '+r.personId);
    if (JSON.stringify(canonicalize(c.quality))!==JSON.stringify(canonicalize(r.quality))||JSON.stringify(canonicalize(c.faceDetection))!==JSON.stringify(canonicalize(r.faceDetection))) fail('reviewed quality mismatch: '+r.personId);
    result.set(r.personId,r);
  }
  return result;
}

export function validateApprovedMissingFive(root: string, selected: Candidate[], selections: {personId:string;candidateId:string;approvalMode?:string}[] | null): Map<string,Repair> {
  const m=pinnedManifest(root);
  const result=readApprovedMissingFiveRules(root,selected,selections);
  const sourceBytes = readFileSync(path.join(root,SOURCE));
  if (sha256(sourceBytes) !== m.sourceFileSha256) fail('stale canonical file hash mismatch');
  const rows = JSON.parse(sourceBytes.toString('utf8'));
  if (!Array.isArray(rows)) fail('canonical array missing');
  // Inspect both the Git index and HEAD. A deleted or staged-removed asset is
  // not a missing-file exception. Any failure to inspect fails closed.
  const gitPaths = (args: string[]) => execFileSync('git',['-C',root,...args],{encoding:'utf8',maxBuffer:64*1024*1024}).split('\0').filter(Boolean);
  const tracked = new Set([...gitPaths(['ls-files','-z']),...gitPaths(['ls-tree','-r','--name-only','-z','HEAD'])].map(p=>p.toLowerCase()));
  for (const r of result.values()) {
    const row = rows[r.personIndex];
    if (!row||row.id!==r.personId||row.name!==r.personName||row.image!==r.oldImage||row.cardImage!==r.oldCardImage||row.imageMeta||row.wikidataId||sha256(JSON.stringify(canonicalize(row)))!==r.rowSha256) fail('stale or different canonical row: '+r.personId);
    for (const p of new Set<string>([r.oldImage,r.oldCardImage,r.imagePath,r.cardImagePath])) assertNoCasefoldPath(root,p,tracked);
  }
  return result;
}
