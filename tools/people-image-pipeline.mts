import { readFile, writeFile, mkdir, rename, rm, access } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { analyzeImageBuffer, unavailableAnalysisQuality, type Quality, type FaceDetection } from './people-image-quality.mjs';
import { validateApprovedMissingFive } from './people-image-missing-five-guard.mjs';

const ROOT = () => process.cwd();
const PEOPLE_DIR = () => path.join(ROOT(), 'data', 'people');
const MANIFEST = () => path.join(PEOPLE_DIR(), 'manifest.json');
const CANDIDATES = () => path.join(PEOPLE_DIR(), 'people_image_candidates.json');
const ATTRIBUTIONS = () => path.join(PEOPLE_DIR(), 'people_image_attributions.json');
const IMAGE_DIR = () => path.join(ROOT(), 'bilder', 'kort', 'people');
const UA = 'History-Go people-image-rights-pipeline/1.0 (https://github.com/Paradispartiet/History-Go; contact: maintainers)';

type Person = Record<string, unknown> & { id?: string; name?: string; image?: string; cardImage?: string; wikidataId?: string; imageMeta?: Record<string, unknown> };
type Entry = { file: string; abs: string; index: number | null; person: Person; container: unknown; mode: 'array' | 'people' | 'single' };
type Identity = { status: 'strong' | 'review' | 'insufficient'; source: string; wikidataId: string; evidence: string[] };
type PortraitCrop = { x: number; y: number; width: number; height: number };
type Candidate = { sourceProvider?: 'wikimedia_commons' | 'sceneweb'; crop?: PortraitCrop; candidateId: string; personId: string; personName: string; sourceFile: string; personIndex: number | null; pointer: string; wikidataId: string; commonsFileName: string; originalImageUrl: string; commonsPage: string; creator: string; credit: string; license: string; licenseUrl: string; width: number; height: number; approved: boolean; reason: string; score: number; identity: Identity; quality: Quality; faceDetection: FaceDetection; rank: number; recommendedForReview: boolean; bestAvailable: boolean };
type ReviewSelection = { personId: string; candidateId: string; approvalMode?: 'normal' | 'best_available'; bestAvailableReason?: string };
type ApplyPlan = { selected: Candidate[]; approvedIds: string[] | null; selections: ReviewSelection[] | null };
const MAX_APPROVED_APPLY = 20;

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
type HeaderMap = Record<string, string>;
export type LookupError = { personId: string; personName: string; message: string };
const RETRY_STATUSES = new Set([429, 500, 502, 503, 504]);
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_FETCH_ATTEMPTS = 3;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const reqStr = (v: unknown) => typeof v === 'string' && v.trim() ? v.trim() : '';

export function isAllowedLicense(license: unknown): boolean {
  const l = reqStr(license).toLowerCase().replace(/[_-]/g, ' ');
  if (!l) return false;
  if (/(^|\b)(nc|noncommercial|non commercial|nd|no derivatives|no derivative)(\b|$)/.test(l)) return false;
  if (/all rights reserved|editorial|unknown|copyrighted|fair use/.test(l)) return false;
  return /public domain|\bpd\b|\bcc0\b|cc by(?!.*\b(?:nc|nd)\b)|creative commons attribution(?!.*noncommercial|.*no derivatives)/.test(l);
}

// Original AI-generated, user-authorized opaque editorial paintings are not
// third-party photographs and must not be falsely relabeled as CC-licensed.
// This separate, strict pathway leaves the legacy transparent/CC contract intact.
const GENERATED_EDITORIAL_SOURCE = 'history_go_original_generated_editorial_portrait';
export function validateOriginalGeneratedEditorialMeta(meta: unknown): string[] {
  if (!isObj(meta) || reqStr(meta.source) !== GENERATED_EDITORIAL_SOURCE) return [];
  const errors: string[] = [];
  if (reqStr(meta.assetKind) !== 'illustration') errors.push('assetKind');
  if (reqStr(meta.mediaType) !== 'editorial_illustration') errors.push('mediaType');
  if (reqStr(meta.background) !== 'opaque_painted') errors.push('background');
  if (!reqStr(meta.personId)) errors.push('personId');
  if (!reqStr(meta.creator) || !reqStr(meta.credit)) errors.push('credit');
  if (reqStr(meta.license) !== 'user_authorized_history_go_publication_only') errors.push('license');
  if (reqStr(meta.rightsBasis) !== 'original_openai_generated_output_user_authorized_publication') errors.push('rightsBasis');
  if (reqStr(meta.reviewStatus) !== 'user_approved_original_editorial_portrait') errors.push('reviewStatus');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reqStr(meta.approvedAt))) errors.push('approvedAt');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reqStr(meta.generatedAt))) errors.push('generatedAt');
  if (!/illustrasjon/i.test(reqStr(meta.disclosure)) || !/ikke fotografi/i.test(reqStr(meta.disclosure))) errors.push('disclosure');
  if (!/^[a-f0-9]{64}$/.test(reqStr(meta.assetSha256))) errors.push('assetSha256');
  if (!reqStr(meta.generationId)) errors.push('generationId');
  if (!/^bilder\/kort\/people\/candidates\/tjuvholmen\/[a-z0-9_-]+\.webp$/.test(reqStr(meta.sourceCandidate))) errors.push('sourceCandidate');
  if (!Array.isArray(meta.referencePages) || meta.referencePages.length < 2 || meta.referencePages.some(url => !/^https:\/\//.test(reqStr(url)))) errors.push('referencePages');
  if (!reqStr(meta.approvalEvidence)) errors.push('approvalEvidence');
  return errors;
}

export async function validateOriginalGeneratedEditorialFile(filePath: string, meta: Record<string, unknown>): Promise<string[]> {
  const errors: string[] = [];
  try {
    if (!/\.webp$/i.test(filePath)) errors.push('format');
    const actual = await readFile(filePath);
    const dimensions = await sharp(actual, { animated:false, pages:1, failOn:'error' }).metadata();
    if (dimensions.format !== 'webp' || dimensions.width !== 900 || dimensions.height !== 1200) errors.push('dimensions');
    const actualSha = createHash('sha256').update(actual).digest('hex');
    if (actualSha !== reqStr(meta.assetSha256)) errors.push('assetSha256');
    const rel = reqStr(meta.sourceCandidate);
    if (!/^bilder\/kort\/people\/candidates\/tjuvholmen\/[a-z0-9_-]+\.webp$/.test(rel)) errors.push('sourceCandidate');
    else {
      const candidate = await readFile(path.join(ROOT(),rel));
      if (createHash('sha256').update(candidate).digest('hex') !== actualSha) errors.push('sourceByteParity');
    }
  } catch { errors.push('decodeOrCandidateMissing'); }
  return [...new Set(errors)];
}

export function validateEditorialIllustrationMeta(meta: unknown): string[] {
  if (isObj(meta) && reqStr(meta.source) === GENERATED_EDITORIAL_SOURCE) return validateOriginalGeneratedEditorialMeta(meta);
  if (!isObj(meta) || reqStr(meta.source) !== 'history_go_editorial_illustration') return [];
  const errors: string[] = [];
  if (reqStr(meta.mediaType) !== 'editorial_illustration') errors.push('mediaType');
  if (reqStr(meta.background) !== 'transparent') errors.push('background');
  if (!reqStr(meta.sourcePage)) errors.push('sourcePage');
  if (!reqStr(meta.referenceImage)) errors.push('referenceImage');
  if (!reqStr(meta.identityReference)) errors.push('identityReference');
  if (!reqStr(meta.creator)) errors.push('creator');
  if (!reqStr(meta.credit)) errors.push('credit');
  if (!isAllowedLicense(meta.license)) errors.push('license');
  if (!reqStr(meta.licenseUrl)) errors.push('licenseUrl');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reqStr(meta.generatedAt))) errors.push('generatedAt');
  if (reqStr(meta.reviewStatus) !== 'identity_and_editorial_review_passed') errors.push('reviewStatus');
  if (!/illustrasjon/i.test(reqStr(meta.disclosure)) || !/ikke fotografi/i.test(reqStr(meta.disclosure))) errors.push('disclosure');
  return errors;
}

export async function validateEditorialIllustrationFile(filePath: string): Promise<string[]> {
  const errors: string[] = [];
  if (!/\.(png|webp)$/i.test(filePath)) errors.push('format');
  try {
    const image = sharp(filePath, { animated: false, pages: 1, limitInputPixels: 100_000_000, failOn: 'error' });
    const metadata = await image.metadata();
    if (!metadata.hasAlpha) return [...errors, 'alphaChannel'];
    const { data, info } = await sharp(filePath, { animated: false, pages: 1, limitInputPixels: 100_000_000, failOn: 'error' })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    let transparentPixels = 0;
    let opaquePixels = 0;
    for (let i = info.channels - 1; i < data.length; i += info.channels) {
      if (data[i] === 0) transparentPixels++;
      if (data[i] === 255) opaquePixels++;
    }
    if (!transparentPixels) errors.push('transparentPixels');
    if (!opaquePixels) errors.push('opaqueSubject');
  } catch {
    errors.push('decode');
  }
  return [...new Set(errors)];
}

function assertCommonsUrl(u: string): void {
  const url = new URL(u);
  if (!/^(upload\.wikimedia\.org|commons\.wikimedia\.org)$/.test(url.hostname)) throw new Error(`Image URL is not Wikimedia Commons: ${u}`);
}
function safeId(id: string): string { const s = id.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, ''); if (!s) throw new Error('Unsafe empty person id'); return s; }
export function normalizeCommonsFileName(file: string): string { return reqStr(file).replace(/^File:/i, '').replace(/_/g, ' ').trim().replace(/\s+/g, ' '); }
export function candidateIdFor(personId: string, commonsFileName: string): string { return `${safeId(personId)}__${normalizeCommonsFileName(commonsFileName).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')}`; }
function manifestPathToAbs(p: string): string {
  if (!p.startsWith('people/') || p.includes('\0')) throw new Error(`Manifest path must start with people/: ${p}`);
  const abs = path.resolve(PEOPLE_DIR(), p.slice('people/'.length));
  const rel = path.relative(PEOPLE_DIR(), abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`Manifest path escapes data/people: ${p}`);
  return abs;
}
async function exists(p: string): Promise<boolean> { try { await access(p); return true; } catch { return false; } }
async function readJson(p: string): Promise<unknown> { return JSON.parse(await readFile(p, 'utf8')); }
async function writeJsonAtomic(p: string, v: unknown): Promise<void> { const tmp = `${p}.${process.pid}.tmp`; await writeFile(tmp, `${JSON.stringify(v, null, 2)}\n`); await rename(tmp, p); }

export async function loadPeople(): Promise<Entry[]> {
  const manifest = await readJson(MANIFEST());
  const files = Array.isArray((manifest as any).files) ? (manifest as any).files : [];
  const out: Entry[] = [];
  for (const f of files) {
    if (typeof f !== 'string') continue;
    const abs = manifestPathToAbs(f); if (!(await exists(abs))) continue;
    const json = await readJson(abs);
    const push = (p: unknown, i: number | null, mode: Entry['mode']) => { if (isObj(p)) out.push({ file: `data/people/${f.slice('people/'.length)}`, abs, index: i, person: p as Person, container: json, mode }); };
    if (Array.isArray(json)) json.forEach((p, i) => push(p, i, 'array'));
    else if (isObj(json) && Array.isArray(json.people)) json.people.forEach((p, i) => push(p, i, 'people'));
    else push(json, null, 'single');
  }
  return out;
}


function retryAfterMs(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 30_000);
  const date = Date.parse(value);
  if (Number.isFinite(date)) return Math.min(Math.max(date - Date.now(), 0), 30_000);
  return null;
}
function mergeHeaders(init?: RequestInit): HeaderMap {
  return { ...(init?.headers as HeaderMap | undefined), 'User-Agent': UA, Accept: 'application/json' };
}
export async function fetchJsonWithRetry(url: string, fetcher: Fetcher = fetch, init: RequestInit = {}, options: { timeoutMs?: number; sleepMs?: (ms: number) => Promise<void> } = {}): Promise<any> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const sleeper = options.sleepMs ?? sleep;
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_FETCH_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`Request timed out after ${timeoutMs}ms`)), timeoutMs);
    try {
      const res = await fetcher(url, { ...init, headers: mergeHeaders(init), signal: controller.signal });
      if (res.ok) return await res.json();
      const retryable = RETRY_STATUSES.has(res.status);
      if (!retryable || attempt === MAX_FETCH_ATTEMPTS) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
      const delay = retryAfterMs(res.headers.get('retry-after')) ?? Math.min(500 * 2 ** (attempt - 1), 5_000);
      await sleeper(delay);
    } catch (err) {
      lastError = err;
      if (attempt === MAX_FETCH_ATTEMPTS) break;
      await sleeper(Math.min(500 * 2 ** (attempt - 1), 5_000));
    } finally {
      clearTimeout(timer);
    }
  }
  const msg = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(`Fetch failed after ${MAX_FETCH_ATTEMPTS} attempts: ${msg}`);
}
type WikidataCandidate = { qid: string; p18: string; files: { file: string; identity: Identity; sourceScore: number }[] };
type CandidateSourceHint = { wikidataId: string; commonsFiles: string[] };
async function loadBatchSourceHints(args: string[], selectedIds: Set<string> | null): Promise<Map<string, CandidateSourceHint>> {
  const hints = new Map<string, CandidateSourceHint>();
  if (!args.includes('--request-source-hints')) return hints;
  if (!selectedIds?.size) throw new Error('--request-source-hints requires explicit --ids');
  const request = await readJson(path.join(PEOPLE_DIR(), 'portrait_image_batch_request.json'));
  if (!isObj(request)) throw new Error('Invalid portrait batch request');
  const raw = request.source_hints;
  if (raw === undefined) return hints;
  if (!isObj(raw)) throw new Error('Invalid source_hints');
  for (const [id, hint] of Object.entries(raw)) {
    if (!selectedIds.has(id) || !isObj(hint) || !/^Q[1-9][0-9]*$/.test(reqStr(hint.wikidataId))) throw new Error(`Invalid or out-of-scope source hint: ${id}`);
    const files = hint.commonsFiles === undefined ? [] : hint.commonsFiles;
    if (!Array.isArray(files) || files.length > 8 || files.some(f => typeof f !== 'string' || !f.trim() || f.length > 240 || /[\x00-\x1f/\\]/.test(f) || f.includes(':'))) throw new Error(`Invalid Commons filenames in source hint: ${id}`);
    hints.set(id, { wikidataId: reqStr(hint.wikidataId), commonsFiles: files.map(f => String(f).trim()) });
  }
  return hints;
}
function wikidataClaimValue(entity: any, property: string): unknown {
  return entity?.claims?.[property]?.[0]?.mainsnak?.datavalue?.value;
}
function wikidataIsHuman(entity: any): boolean {
  const claims = Array.isArray(entity?.claims?.P31) ? entity.claims.P31 : [];
  return claims.some((claim: any) => claim?.mainsnak?.datavalue?.value?.id === 'Q5');
}
async function wikidataSearchIds(name: string, fetcher: Fetcher): Promise<string[]> {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const language of ['en', 'nb']) {
    const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=${language}&limit=5&search=${encodeURIComponent(name)}`;
    const j: any = await fetchJsonWithRetry(url, fetcher);
    for (const hit of Array.isArray(j.search) ? j.search : []) {
      const qid = reqStr(hit?.id);
      if (qid && !seen.has(qid)) { seen.add(qid); out.push(qid); }
    }
  }
  return out;
}
async function wikidataEntity(qid: string, fetcher: Fetcher): Promise<any> {
  const url = `https://www.wikidata.org/wiki/Special:EntityData/${encodeURIComponent(qid)}.json`;
  const j: any = await fetchJsonWithRetry(url, fetcher);
  return j.entities?.[qid];
}
async function wikidataImageCandidate(e: Entry, fetcher: Fetcher, hint?: CandidateSourceHint): Promise<WikidataCandidate | null> {
  const canonicalQid = reqStr(e.person.wikidataId);
  if (hint && canonicalQid && canonicalQid !== hint.wikidataId) throw new Error('Source hint conflicts with canonical Wikidata identity');
  const explicitQid = canonicalQid || hint?.wikidataId || '';
  const qids = explicitQid ? [explicitQid] : await wikidataSearchIds(reqStr(e.person.name), fetcher);
  for (const qid of qids) {
    const entity = await wikidataEntity(qid, fetcher);
    if (!entity || ((!explicitQid || hint) && !wikidataIsHuman(entity))) continue;
    const p18 = reqStr(wikidataClaimValue(entity, 'P18'));
    if (p18 || hint?.commonsFiles.length) {
      const files: WikidataCandidate['files'] = (hint?.commonsFiles || []).map(file => ({ file, sourceScore: 45, identity: { status: 'review' as const, source: 'manual_source_hint', wikidataId: qid, evidence: ['Explicit Commons filename in scoped batch request; requires independent identity and licence review'] } }));
      if (p18) files.push({ file: p18, sourceScore: 40, identity: { status: 'strong', source: 'wikidata_p18', wikidataId: qid, evidence: ['Wikidata P18 references this Commons file'] } });
      for (const file of await commonsFileSearch(reqStr(e.person.name), fetcher).catch(() => [])) files.push({ file, sourceScore: 0, identity: { status: 'review' as const, source: 'commons_name_search', wikidataId: qid, evidence: ['Conservative Commons filename search matched the person name; requires explicit manual confirmation'] } });
      return { qid, p18, files };
    }
  }
  return null;
}

async function commonsFileSearch(name: string, fetcher: Fetcher): Promise<string[]> {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=search&srnamespace=6&srlimit=8&srsearch=${encodeURIComponent(`intitle:"${name}"`)}`;
  const j: any = await fetchJsonWithRetry(url, fetcher);
  return (Array.isArray(j.query?.search) ? j.query.search : []).map((h: any) => reqStr(h.title).replace(/^File:/, '')).filter(Boolean);
}
async function commonsMeta(file: string, fetcher: Fetcher): Promise<any> {
  const title = file.startsWith('File:') ? file : `File:${file}`;
  const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|mime|size|extmetadata&titles=${encodeURIComponent(title)}`;
  const j: any = await fetchJsonWithRetry(url, fetcher);
  const page = Object.values(j.query?.pages || {})[0] as any; return page?.imageinfo?.[0];
}
function cleanHtml(s: unknown): string { return reqStr(s).replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&'); }
function firstHttpUrl(value: unknown): string {
  const raw = reqStr(value).replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const hrefMatch = raw.match(/href=["']([^"']+)["']/i);
  const directMatch = raw.match(/https?:\/\/[^\s"'<>]+/i);
  return reqStr(hrefMatch?.[1] || directMatch?.[0]);
}
function normalizedLicenseUrl(ext: any, license: string): string {
  const explicit = firstHttpUrl(ext.LicenseUrl?.value || ext.License?.value);
  if (explicit) return explicit;
  const l = license.toLowerCase().replace(/[_-]/g, ' ');
  const version = l.match(/\b(1\.0|2\.0|2\.5|3\.0|4\.0)\b/)?.[1] || '4.0';
  if (/\bcc0\b/.test(l)) return 'https://creativecommons.org/publicdomain/zero/1.0/';
  if (/cc\s*by\s*sa|creative commons attribution sharealike|creative commons attribution share alike/.test(l)) return `https://creativecommons.org/licenses/by-sa/${version}/`;
  if (/cc\s*by|creative commons attribution/.test(l)) return `https://creativecommons.org/licenses/by/${version}/`;
  if (/public domain|\bpd\b/.test(l)) return 'https://commons.wikimedia.org/wiki/Commons:Public_domain';
  return '';
}
function candidateFromMeta(e: Entry, qid: string, file: string, info: any, identity?: Identity, sourceScore = 0): Candidate | null {
  const ext = info?.extmetadata || {}; const license = cleanHtml(ext.LicenseShortName?.value || ext.UsageTerms?.value);
  const url = reqStr(info?.url); if (!url || !isAllowedLicense(license)) return null;
  // Commons title searches also return audio, documents and broken metadata.
  // Only actual image MIME types with finite positive dimensions enter review.
  const mime = reqStr(info?.mime).toLowerCase();
  const width = Number(info?.width), height = Number(info?.height);
  if (!mime.startsWith('image/') || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  // An image without author/credit cannot enter a publishable candidate queue.
  // Reject it during discovery, not after an otherwise complete bulk scan.
  const creator = cleanHtml(ext.Artist?.value || ext.Credit?.value);
  const credit = cleanHtml(ext.Credit?.value || ext.Attribution?.value || ext.Artist?.value);
  if (!creator && !credit) return null;
  try { assertCommonsUrl(url); } catch { return null; }
  const commons = `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/^File:/, '').replace(/ /g, '_'))}`;
  const commonsFileName = file.replace(/^File:/, ''); const personId = reqStr(e.person.id); const q = unavailableAnalysisQuality(Number(info.width || 0), Number(info.height || 0));
  return { candidateId: candidateIdFor(personId, commonsFileName), personId, personName: reqStr(e.person.name), sourceFile: e.file, personIndex: e.index, pointer: e.index === null ? '/' : `/${e.index}`, wikidataId: qid, commonsFileName, originalImageUrl: url, commonsPage: commons, creator, credit, license, licenseUrl: normalizedLicenseUrl(ext, license), width: Number(info.width || 0), height: Number(info.height || 0), approved: false, reason: 'Commons metadata with allowed license', score: 100 + sourceScore, identity: identity || { status: 'review', source: 'commons_name_search', wikidataId: qid, evidence: ['Conservative Commons filename match; requires explicit manual identity confirmation'] }, quality: q.quality, faceDetection: q.faceDetection, rank: 0, recommendedForReview: false, bestAvailable: false };
}
export async function fetchImageBufferWithRetry(url: string, fetcher: Fetcher = fetch, options: { timeoutMs?: number; sleepMs?: (ms: number) => Promise<void> } = {}): Promise<Uint8Array> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const sleeper = options.sleepMs ?? sleep;
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_FETCH_ATTEMPTS; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`Image request timed out after ${timeoutMs}ms`)), timeoutMs);
    try {
      const res = await fetcher(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: controller.signal });
      if (res.ok) return new Uint8Array(await res.arrayBuffer());
      if (!RETRY_STATUSES.has(res.status) || attempt === MAX_FETCH_ATTEMPTS) throw new Error(`HTTP ${res.status}`);
      await sleeper(retryAfterMs(res.headers.get('retry-after')) ?? Math.min(500 * 2 ** (attempt - 1), 5_000));
    } catch (error) {
      lastError = error;
      if (attempt < MAX_FETCH_ATTEMPTS) await sleeper(Math.min(500 * 2 ** (attempt - 1), 5_000));
    } finally { clearTimeout(timer); }
  }
  throw new Error(`Image download failed after ${MAX_FETCH_ATTEMPTS} attempts: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
}
export async function analyzeCandidate(c: Candidate, fetcher: Fetcher): Promise<Candidate> {
  try {
    const buf = await fetchImageBufferWithRetry(c.originalImageUrl, fetcher);
    const analyzed = await analyzeImageBuffer(buf);
    c.quality = analyzed.quality;
    c.faceDetection = analyzed.faceDetection;
    if (c.quality.width) { c.width = c.quality.width; c.height = c.quality.height; }
  } catch (error) {
    console.warn(`Technical image analysis unavailable for ${c.candidateId}: ${error instanceof Error ? error.message : String(error)}`);
    const q = unavailableAnalysisQuality(c.width, c.height); c.quality = q.quality; c.faceDetection = q.faceDetection;
  }
  return c;
}
export function rankCandidates(candidates: Candidate[]): Candidate[] {
  const legal = candidates.filter(c => isAllowedLicense(c.license) && reqStr(c.creator || c.credit) && c.identity?.status !== 'insufficient' && !c.quality?.hardErrors?.length);
  for (const c of candidates) {
    const analysisScore = c.quality?.analysisStatus === 'complete' ? Number(c.quality.score || 0) + Math.min(60, Number(c.quality.minSide || 0) / 20) : -100;
    c.score = (c.identity?.status === 'strong' ? 1000 : c.identity?.status === 'review' ? 700 : 0) + (isAllowedLicense(c.license) ? 200 : 0) + (c.identity?.source === 'wikidata_p18' ? 40 : 0) + analysisScore;
  }
  candidates.sort((a,b) => b.score - a.score || a.candidateId.localeCompare(b.candidateId));
  let anyGood = candidates.some(c => legal.includes(c) && ['recommended','usable'].includes(c.quality.tier));
  candidates.forEach((c,i) => { c.rank = i + 1; c.recommendedForReview = i === 0; c.bestAvailable = false; });
  if (!anyGood && legal[0]) { const best = candidates[0]; best.quality = { ...best.quality, tier: 'best_available' }; best.bestAvailable = true; }
  return candidates;
}
export async function buildCandidates(args: string[], fetcher: Fetcher = fetch): Promise<void> {
  const limit = Number((args.find(a => a.startsWith('--limit=')) || '--limit=25').split('=')[1]);
  const maxCandRaw = Number((args.find(a => a.startsWith('--max-candidates-per-person=')) || '--max-candidates-per-person=5').split('=')[1]);
  if (!Number.isInteger(maxCandRaw) || maxCandRaw < 1 || maxCandRaw > 8) throw new Error('--max-candidates-per-person must be an integer from 1 to 8');
  const idsArg = args.find(a => a.startsWith('--ids=')); const ids = idsArg ? new Set(idsArg.split('=')[1].split(',').filter(Boolean)) : null; const include = args.includes('--include-existing');
  const entries = (await loadPeople()).filter(e => reqStr(e.person.id) && reqStr(e.person.name) && (include || !reqStr(e.person.image)) && (!ids || ids.has(reqStr(e.person.id))));
  const sourceHints = await loadBatchSourceHints(args, ids);
  const candidates: Candidate[] = []; const lookupErrors: LookupError[] = []; let processedPeople = 0;
  const maxAttempts = ids ? entries.length : Math.min(entries.length, Math.max(limit * 20, limit));
  for (const e of entries.slice(0, maxAttempts)) { if (processedPeople >= limit) break; try { const found = await wikidataImageCandidate(e, fetcher, sourceHints.get(reqStr(e.person.id))); if (!found) continue; const perPerson: Candidate[] = []; const seen = new Set<string>();
      for (const src of found.files) { if (perPerson.length >= maxCandRaw) break; const norm = normalizeCommonsFileName(src.file).toLowerCase(); if (seen.has(norm)) continue; seen.add(norm); await sleep(120); const meta = await commonsMeta(src.file, fetcher); const c = candidateFromMeta(e, found.qid, src.file, meta, src.identity, src.sourceScore); if (c) perPerson.push(await analyzeCandidate(c, fetcher)); }
      if (perPerson.length) { candidates.push(...rankCandidates(perPerson)); processedPeople++; }
    } catch (err) { const message = (err as Error).message; lookupErrors.push({ personId: reqStr(e.person.id), personName: reqStr(e.person.name), message }); console.warn(`Skipping ${e.person.id}: ${message}`); } }
  // Scoped bulk jobs preserve all earlier reviewed candidates and approvals.
  // A previously known candidate is never silently replaced by a fresh network result.
  let combined = candidates;
  if (args.includes('--merge-existing')) {
    const previous = await readJson(CANDIDATES());
    if (!Array.isArray(previous)) throw new Error('Existing people image candidate file must be an array');
    const known = new Set<string>();
    for (const item of previous) {
      const id = reqStr((item as any)?.candidateId);
      if (!id || known.has(id)) throw new Error('Existing image candidates have missing/duplicate candidateId');
      known.add(id);
    }
    combined = [...previous];
    for (const candidate of candidates) {
      if (known.has(candidate.candidateId)) continue;
      combined.push(candidate);
      known.add(candidate.candidateId);
    }
    combined.sort((a, b) => reqStr(a.personId).localeCompare(reqStr(b.personId), 'nb') || Number(a.rank || 0) - Number(b.rank || 0) || reqStr(a.candidateId).localeCompare(reqStr(b.candidateId)));
  }
  await writeJsonAtomic(CANDIDATES(), combined);
  console.log(`Wrote ${combined.length} total candidates, ${candidates.length} researched in this batch for ${processedPeople} people to ${path.relative(ROOT(), CANDIDATES())}`);
  console.log(`Lookup errors: ${lookupErrors.length}`);
  if (lookupErrors.length) for (const err of lookupErrors) console.log(`- ${err.personId}: ${err.message}`);
}
function validateCandidate(c: any, requireApproved = true): asserts c is Candidate {
  for (const k of ['personId','personName','sourceFile','wikidataId','commonsFileName','originalImageUrl','commonsPage','creator','credit','license','licenseUrl']) if (!reqStr(c[k])) throw new Error(`Candidate missing ${k}`);
  if (requireApproved && c.approved !== true) throw new Error(`Candidate ${c.personId} is not manually approved`);
  if (c.identity?.status === 'insufficient') throw new Error(`Candidate ${c.personId} has insufficient identity`);
  if (c.crop && !validPortraitCrop(c.crop)) throw new Error(`Candidate ${c.personId} has invalid crop`);
  if (c.quality?.tier === 'unusable' || (Array.isArray(c.quality?.hardErrors) && c.quality.hardErrors.length)) throw new Error(`Candidate ${c.personId} has absolute quality errors`);
  if (!isAllowedLicense(c.license)) throw new Error(`Candidate ${c.personId} has disallowed license: ${c.license}`);
  if (!reqStr(c.creator || c.credit)) throw new Error(`Candidate ${c.personId} is missing attribution`);
  if (c.sourceProvider === 'sceneweb') {
    const image = new URL(c.originalImageUrl);
    if (image.protocol !== 'https:' || image.hostname !== 'sceneweb.no' || !/^\/nS[A-Za-z0-9_-]+$/.test(image.pathname)) {
      throw new Error('Sceneweb image must use a direct, approved Sceneweb download link');
    }
    if (!/^https:\/\/sceneweb\.no\/nb\/multimedia\/\d+$/.test(c.commonsPage)) throw new Error('Invalid Sceneweb source page');
    if (!/public domain/i.test(c.license) && !/^CC BY-SA 4\.0$/i.test(c.license)) throw new Error('Sceneweb image must explicitly state Public domain or CC BY-SA 4.0');
  } else {
    assertCommonsUrl(c.originalImageUrl);
    if (!c.commonsPage.startsWith('https://commons.wikimedia.org/wiki/File:')) throw new Error('Invalid Commons page');
  }
}
function validPortraitCrop(crop: unknown): crop is PortraitCrop {
  if (!isObj(crop)) return false;
  const { x, y, width, height } = crop;
  if (![x, y, width, height].every(v => typeof v === 'number' && Number.isFinite(v))) return false;
  const [left, top, cropWidth, cropHeight] = [Number(x), Number(y), Number(width), Number(height)];
  return left >= 0 && top >= 0 && cropWidth > 0 && cropHeight > 0
    && left + cropWidth <= 1.000001 && top + cropHeight <= 1.000001
    && cropWidth >= 0.1 && cropHeight >= 0.1;
}

async function applyPortraitCrop(localFile: string, crop: PortraitCrop): Promise<void> {
  if (!validPortraitCrop(crop)) throw new Error('Invalid reviewed portrait crop');
  // Normalize EXIF orientation first; crop coordinates refer to the upright source.
  if (!/\.jpe?g$/i.test(localFile)) throw new Error('Reviewed crop currently requires a JPEG source');
  const upright = await sharp(localFile, { failOn: 'error', limitInputPixels: 100_000_000 }).rotate().jpeg({ quality: 90 }).toBuffer();
  const dims = await sharp(upright).metadata();
  if (!dims.width || !dims.height) throw new Error('Missing dimensions for portrait crop');
  const left = Math.floor(crop.x * dims.width);
  const top = Math.floor(crop.y * dims.height);
  const width = Math.floor(crop.width * dims.width);
  const height = Math.floor(crop.height * dims.height);
  if (width < 180 || height < 250 || left + width > dims.width || top + height > dims.height) {
    throw new Error('Portrait crop out of bounds or too small');
  }
  const temporaryFile = localFile + '.crop.jpg';
  try {
    await sharp(upright).extract({ left, top, width, height }).jpeg({ quality: 88, mozjpeg: true }).toFile(temporaryFile);
    await rename(temporaryFile, localFile);
  } catch (error) {
    await rm(temporaryFile, { force: true });
    throw error;
  }
}
function parseReviewPayload(args: string[]): ReviewSelection[] | null {
  const arg = args.find(a => a.startsWith('--review-payload=')); if (!arg) return null;
  const payload = JSON.parse(arg.slice('--review-payload='.length));
  if (payload?.version !== 2 || !Array.isArray(payload.selections)) throw new Error('review_payload must be version 2 with selections');
  return payload.selections.map((s: any) => ({ personId: reqStr(s.personId), candidateId: reqStr(s.candidateId), approvalMode: s.approvalMode === 'best_available' ? 'best_available' : 'normal', bestAvailableReason: reqStr(s.bestAvailableReason) }));
}
function parseApprovedIds(args: string[]): string[] | null {
  const arg = args.find(a => a.startsWith('--approved-ids='));
  if (!arg) return null;
  const ids = arg.split('=')[1].split(',').map(id => id.trim()).filter(Boolean);
  if (!ids.length) throw new Error('--approved-ids must contain at least one people ID');
  if (new Set(ids).size !== ids.length) throw new Error('--approved-ids contains duplicate people IDs');
  if (ids.length > MAX_APPROVED_APPLY) throw new Error(`--approved-ids can contain at most ${MAX_APPROVED_APPLY} people IDs`);
  return ids;
}
function selectApplyCandidates(candidates: any[], args: string[]): ApplyPlan {
  const selections = parseReviewPayload(args);
  if (selections) {
    if (selections.length > MAX_APPROVED_APPLY) throw new Error(`review_payload can contain at most ${MAX_APPROVED_APPLY} selections`);
    const seenPeople = new Set<string>(), seenCandidates = new Set<string>(); const selected: Candidate[] = [];
    for (const sel of selections) {
      if (!sel.personId || !sel.candidateId) throw new Error('review selection missing personId or candidateId');
      if (seenPeople.has(sel.personId)) throw new Error(`review_payload selected two candidates for ${sel.personId}`); seenPeople.add(sel.personId);
      if (seenCandidates.has(sel.candidateId)) throw new Error(`duplicate candidateId in review_payload: ${sel.candidateId}`); seenCandidates.add(sel.candidateId);
      if (sel.approvalMode === 'best_available' && reqStr(sel.bestAvailableReason).length < 20) throw new Error(`best_available for ${sel.personId} requires a reason of at least 20 characters`);
      const matches = candidates.filter(c => reqStr(c?.candidateId) === sel.candidateId && reqStr(c?.personId) === sel.personId);
      if (matches.length !== 1) throw new Error(`Unknown candidateId for ${sel.personId}: ${sel.candidateId}`);
      validateCandidate(matches[0], false); selected.push(matches[0]);
    }
    return { selected, approvedIds: null, selections };
  }
  const approvedIds = parseApprovedIds(args);
  if (!approvedIds) return { selected: candidates.filter(c => c?.approved === true), approvedIds: null, selections: null };
  const selected: Candidate[] = [];
  for (const id of approvedIds) {
    const matches = candidates.filter(c => reqStr(c?.personId) === id);
    if (matches.length !== 1) throw new Error(`Approved ID ${id} must exist exactly once in the candidate file; found ${matches.length}; use review_payload or candidateId when multiple candidates exist`);
    validateCandidate(matches[0], false); selected.push(matches[0]);
  }
  return { selected, approvedIds, selections: null };
}
function extFromMime(mime: string): string { if (mime.includes('png')) return '.png'; if (mime.includes('webp')) return '.webp'; if (mime.includes('gif')) return '.gif'; return '.jpg'; }
async function download(url: string, destBase: string, fetcher: Fetcher): Promise<string> {
  // Wikimedia Commons can throttle runs that download many originals. Respect
  // Retry-After and retry only transient HTTP statuses; never bypass licensing.
  let result: Response | undefined;
  for (let attempt = 1; attempt <= 5; attempt++) {
    const response = await fetcher(url, { headers: { 'User-Agent': UA, Accept: 'image/*,*/*' } });
    if (response.ok && response.body) { result = response; break; }
    const code = response.status;
    const retryable = RETRY_STATUSES.has(code);
    if (!retryable || attempt === 5) throw new Error(`Download failed HTTP ${code} for ${path.basename(destBase)} after ${attempt} attempt(s)`);
    const retryMs = retryAfterMs(response.headers.get('retry-after')) ?? Math.min((code === 429 ? 8000 : 1500) * 2 ** (attempt - 1), 30_000);
    await response.body?.cancel();
    console.warn(`Commons returned HTTP ${code} for ${path.basename(destBase)}; retrying in ${retryMs} ms (attempt ${attempt}/5)`);
    await sleep(retryMs);
  }
  if (!result?.body) throw new Error('No image body after retries');
  const ext = extFromMime(result.headers.get('content-type') || 'image/jpeg');
  const dest = destBase + ext;
  if (await exists(dest)) throw new Error(`Refusing to overwrite existing image: ${dest}`);
  const tmp = `${dest}.${process.pid}.tmp`;
  try {
    await pipeline(result.body as any, createWriteStream(tmp, { flags: 'wx' }));
    await rename(tmp, dest);
    return path.relative(ROOT(), dest).replace(/\\/g, '/');
  } catch (e) {
    await rm(tmp, { force: true });
    throw e;
  }
}
export async function regenerateAttributions(entries?: Entry[], write = false): Promise<void> { const sourceEntries = entries ?? await loadPeople(); const rows = sourceEntries.filter(e => reqStr(e.person.image) && isObj(e.person.imageMeta)).map(e => ({ personId: reqStr(e.person.id), name: reqStr(e.person.name), file: reqStr(e.person.image), source: reqStr(e.person.imageMeta?.source), sourcePage: reqStr(e.person.imageMeta?.sourcePage), creator: reqStr(e.person.imageMeta?.creator), credit: reqStr(e.person.imageMeta?.credit), license: reqStr(e.person.imageMeta?.license), licenseUrl: reqStr(e.person.imageMeta?.licenseUrl), ...(reqStr(e.person.imageMeta?.modification) ? { modification: reqStr(e.person.imageMeta?.modification) } : {}) })).filter(r => ['wikimedia_commons', 'sceneweb', 'history_go_editorial_illustration', GENERATED_EDITORIAL_SOURCE].includes(r.source)).sort((a,b) => a.personId.localeCompare(b.personId) || a.file.localeCompare(b.file)); const unique = Array.from(new Map(rows.map(r => [`${r.personId}\0${r.file}`, r])).values()); if (write) await writeJsonAtomic(ATTRIBUTIONS(), unique); }
// All five originals are gathered and cryptographically checked before a single
// canonical/image file changes. No ordinary apply path can reach this mode.
async function applyApprovedMissingFiveWrite(selected: Candidate[], selections: ReviewSelection[], repair: Map<string, Record<string, any>>, entries: Entry[], fetcher: Fetcher): Promise<void> {
  const staged: { entry: Entry; candidate: Candidate; rule: Record<string, any>; original: Buffer; card?: Buffer }[] = [];
  const hash = (b: Buffer, algorithm = 'sha256') => createHash(algorithm).update(b).digest('hex');
  for (const c of selected) {
    const r = repair.get(c.personId)!;
    validateCandidate(c, false);
    const matches = entries.filter(e=>e.file===c.sourceFile&&e.index===c.personIndex&&e.person.id===c.personId);
    if (matches.length!==1 || matches[0].person.image!==r.oldImage || matches[0].person.cardImage!==r.oldCardImage) throw new Error('Exact five portrait repair preimage mismatch');
    const original = Buffer.from(await fetchImageBufferWithRetry(c.originalImageUrl,fetcher));
    if (original.length!==r.originalBytes || hash(original)!==r.originalSha256 || hash(original,'sha1')!==r.originalSha1) throw new Error('Exact five portrait original hash or bytes mismatch: '+c.personId);
    const info = await sharp(original,{failOn:'error',limitInputPixels:100_000_000}).metadata();
    if (info.format!=='jpeg' || info.width!==r.width||info.height!==r.height) throw new Error('Exact five portrait original dimensions/format mismatch: '+c.personId);
    let card: Buffer | undefined;
    if (r.paddedCard) {
      if (c.personId!=='joachim_nielsen' || r.cardImagePath===r.imagePath || r.paddedCard.width!==780 || r.paddedCard.height!==780) throw new Error('Unexpected padded portrait scope');
      const [left,top] = r.paddedCard.offset;
      const raw = await sharp(original).ensureAlpha().raw().toBuffer({resolveWithObject:true});
      if (raw.info.width!==r.width || raw.info.height!==r.height || raw.info.channels!==4) throw new Error('Original RGBA pixel mismatch');
      card = await sharp({create:{width:780,height:780,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input:raw.data,raw:{width:r.width,height:r.height,channels:4},left,top}]).png().toBuffer();
      const decoded = await sharp(card).extract({left,top,width:r.width,height:r.height}).ensureAlpha().raw().toBuffer();
      if (!decoded.equals(raw.data) || hash(card)!==r.paddedCard.generatedCardSha256) throw new Error('Watermark-preserving padded card bytes/pixel mismatch');
    } else if (r.imagePath!==r.cardImagePath) throw new Error('Ordinary portrait cannot use a separate card path');
    staged.push({entry:matches[0],candidate:c,rule:r,original,card});
  }
  // Recheck actual canonical and index/filesystem after source work, immediately before write.
  validateApprovedMissingFive(ROOT(),selected,selections);
  const created: string[] = [];
  const canonicalFile = staged[0].entry.abs;
  const oldCanonical = await readFile(canonicalFile);
  const oldLedger = await exists(ATTRIBUTIONS()) ? await readFile(ATTRIBUTIONS()) : null;
  let canonicalWritten = false;
  try {
    await mkdir(IMAGE_DIR(),{recursive:true});
    for (const item of staged) {
      const {rule:r,original,card} = item;
      const image = path.join(ROOT(),r.imagePath);
      await writeFile(image,original,{flag:'wx'});created.push(image);
      if (card) {const cardPath=path.join(ROOT(),r.cardImagePath);await writeFile(cardPath,card,{flag:'wx'});created.push(cardPath);}
    }
    for (const {entry:e,candidate:c,rule:r,card} of staged) {
      e.person.image=r.imagePath;
      e.person.cardImage=r.cardImagePath;
      e.person.wikidataId=c.wikidataId;
      e.person.imageMeta={source:'wikimedia_commons',sourcePage:c.commonsPage,creator:c.creator,credit:c.credit,license:c.license,licenseUrl:c.licenseUrl,originalImageUrl:c.originalImageUrl,originalSha256:r.originalSha256,reviewStatus:'manually_approved',candidateId:c.candidateId,approvalMode:'normal',retrievedAt:'2027-01-02',...(r.adjacentCredit?{adjacentCredit:true}:{}),...(r.preserveFullImage?{preserveFullImage:true}:{}),...(card?{modification:'Separate lossless transparent padding for circular card; original and watermark preserved',cardSha256:r.paddedCard.generatedCardSha256}:{})};
    }
    await writeJsonAtomic(canonicalFile,staged[0].entry.container);canonicalWritten=true;
    await regenerateAttributions(await loadPeople(),true);
  } catch (error) {
    // Only this isolated batch's newly created assets may be removed on error.
    if (canonicalWritten) {
      await writeFile(canonicalFile,oldCanonical);
      if (oldLedger) await writeFile(ATTRIBUTIONS(),oldLedger);
      else await rm(ATTRIBUTIONS(),{force:true});
    }
    for (const file of created) await rm(file,{force:true});
    throw error;
  }
  console.log(JSON.stringify({mode:'exact-five-repair',selected:staged.map(x=>({personId:x.candidate.personId,image:x.rule.imagePath,card:x.rule.cardImagePath}))},null,2));
}
export async function applyCandidates(args: string[], fetcher: Fetcher = fetch): Promise<void> {
  const write = args.includes('--write');
  const candidateJson = await readJson(CANDIDATES());
  if (!Array.isArray(candidateJson)) throw new Error('people_image_candidates.json must be a top-level array');
  const { selected, approvedIds, selections } = selectApplyCandidates(candidateJson, args);
  if (!selected.length) throw new Error(approvedIds ? '--approved-ids selected no candidates' : 'No approved candidates found; use --approved-ids=id1,id2 or set approved: true');
  const repair = args.includes('--repair-missing-five') ? validateApprovedMissingFive(ROOT(), selected, selections) : null;
  const entries = await loadPeople();
  if (repair && write) { await applyApprovedMissingFiveWrite(selected, selections!, repair, entries, fetcher); return; }
  const byFile = new Set(entries.map(e => e.file));
  const changed = new Set<string>();
  if (write) await mkdir(IMAGE_DIR(), { recursive: true });
  const planned: { personId: string; personName: string; sourceFile: string; imageFile: string }[] = [];
  for (const c of selected) {
    validateCandidate(c, !approvedIds && !selections);
    if (!byFile.has(c.sourceFile)) throw new Error(`Candidate source not in manifest: ${c.sourceFile}`);
    const matches = entries.filter(e => e.file === c.sourceFile && reqStr(e.person.id) === c.personId && (c.personIndex === null || e.index === c.personIndex));
    if (matches.length !== 1) throw new Error(`Candidate ${c.personId} did not match exactly one person`);
    const e = matches[0];
    if (reqStr(e.person.image) && !repair?.has(c.personId)) throw new Error(`Refusing to overwrite existing image for ${c.personId}`);
    if (repair && (!repair.has(c.personId) || e.person.image !== repair.get(c.personId)?.oldImage || e.person.cardImage !== repair.get(c.personId)?.oldCardImage)) throw new Error('Exact five portrait repair preimage mismatch');
    const imageBase = path.join(IMAGE_DIR(), safeId(c.personId));
    const plannedImage = repair?.get(c.personId)?.imagePath || path.relative(ROOT(), imageBase).replace(/\\/g, '/');
    planned.push({ personId: c.personId, personName: c.personName, sourceFile: c.sourceFile, imageFile: plannedImage });
    if (!write) {
      console.log(`[dry-run] would apply ${c.personId} (${c.personName}) from ${c.commonsFileName} to ${plannedImage}`);
      continue;
    }
    if (selected.length > 5) await sleep(1500); // Polite pacing for large Commons batches.
    const local = await download(c.originalImageUrl, imageBase, fetcher);
    if (c.crop) await applyPortraitCrop(local, c.crop);
    if (/^https?:/.test(local)) throw new Error(`Internal error: external image URL generated for ${c.personId}`);
    e.person.image = local;
    e.person.cardImage = local;
    e.person.wikidataId = c.wikidataId;
    e.person.imageMeta = { source: c.sourceProvider === 'sceneweb' ? 'sceneweb' : 'wikimedia_commons', sourcePage: c.commonsPage, creator: c.creator, credit: c.credit, license: c.license, licenseUrl: c.licenseUrl, ...(c.crop ? { modification: 'Individual portrait cropped from the credited source photograph', crop: c.crop } : {}), retrievedAt: new Date().toISOString().slice(0,10), reviewStatus: 'manually_approved', candidateId: c.candidateId, approvalMode: selections?.find(s => s.candidateId === c.candidateId)?.approvalMode || 'legacy' };
    changed.add(e.abs);
  }
  console.log(JSON.stringify({ mode: write ? 'write' : 'dry-run', selected: planned }, null, 2));
  if (write) {
    for (const abs of changed) { const entry = entries.find(e => e.abs === abs)!; await writeJsonAtomic(abs, entry.container); }
    await regenerateAttributions(await loadPeople(), true);
  } else await regenerateAttributions(entries, false);
}
export async function auditPeople(): Promise<number> {
  const entries = await loadPeople();
  let external = 0, noMeta = 0, badLic = 0, missing = 0, badEditorial = 0, badEditorialFiles = 0;
  const files = new Map<string,string[]>();
  for (const e of entries) {
    const img = reqStr(e.person.image);
    if (!img) continue;
    if (/^https?:/.test(img)) external++;
    else {
      files.set(img, [...(files.get(img) || []), reqStr(e.person.id)]);
      if (!(await exists(path.join(ROOT(), img)))) missing++;
    }
    if (!isObj(e.person.imageMeta)) noMeta++;
    else {
      const source = reqStr(e.person.imageMeta.source);
      const originalGenerated = source === GENERATED_EDITORIAL_SOURCE;
      const issues = validateEditorialIllustrationMeta(e.person.imageMeta);
      if (!isAllowedLicense(e.person.imageMeta.license) && !(originalGenerated && issues.length === 0)) badLic++;
      if (issues.length || (originalGenerated && reqStr(e.person.imageMeta.personId) !== reqStr(e.person.id))) badEditorial++;
      if (source === 'history_go_editorial_illustration' || originalGenerated) {
        for (const rel of new Set([img, reqStr(e.person.cardImage)])) {
          if (!rel || /^https?:/.test(rel)) { badEditorialFiles++; continue; }
          const abs = path.join(ROOT(), rel);
          if (!(await exists(abs)) || (originalGenerated
            ? (await validateOriginalGeneratedEditorialFile(abs,e.person.imageMeta)).length
            : (await validateEditorialIllustrationFile(abs)).length)) badEditorialFiles++;
        }
      }
    }
  }
  const dup = [...files.values()].filter(v => v.length > 1).length;
  const noImage = entries.filter(e => !reqStr(e.person.image)).length;
  console.log(JSON.stringify({ totalPeople: entries.length, peopleWithoutImage: noImage, externalImageUrls: external, localImagesWithoutImageMeta: noMeta, unknownOrDisallowedLicenses: badLic, invalidEditorialIllustrationMetadata: badEditorial, invalidEditorialIllustrationFiles: badEditorialFiles, missingLocalImageFiles: missing, duplicateOrCollidingImageFiles: dup }, null, 2));
  return external || noMeta || badLic || badEditorial || badEditorialFiles || missing || dup ? 1 : 0;
}
export async function auditEditorialIllustrations(): Promise<number> {
  const entries = (await loadPeople()).filter(e => ['history_go_editorial_illustration', GENERATED_EDITORIAL_SOURCE].includes(reqStr(e.person.imageMeta?.source)));
  let invalidMetadata = 0;
  let invalidFiles = 0;
  for (const e of entries) {
    const metaIssues = validateEditorialIllustrationMeta(e.person.imageMeta);
    if (metaIssues.length) {
      invalidMetadata++;
      console.error(`Invalid People editorial metadata: ${reqStr(e.person.id)} (${e.file}): ${metaIssues.join(', ')}`);
    }
    for (const rel of new Set([reqStr(e.person.image), reqStr(e.person.cardImage)])) {
      const abs = rel && !/^https?:/.test(rel) ? path.join(ROOT(), rel) : '';
      const fileIssues = !abs ? ['missingLocalPath'] : !(await exists(abs)) ? ['missingFile'] :
        reqStr(e.person.imageMeta?.source) === GENERATED_EDITORIAL_SOURCE
          ? await validateOriginalGeneratedEditorialFile(abs,e.person.imageMeta || {})
          : await validateEditorialIllustrationFile(abs);
      if (fileIssues.length) {
        invalidFiles++;
        console.error(`Invalid People editorial image: ${reqStr(e.person.id)} (${rel || 'no path'}): ${fileIssues.join(', ')}`);
      }
    }
  }
  console.log(JSON.stringify({ editorialIllustrations: entries.length, invalidEditorialIllustrationMetadata: invalidMetadata, invalidEditorialIllustrationFiles: invalidFiles }, null, 2));
  return invalidMetadata || invalidFiles ? 1 : 0;
}
async function main() { const [cmd, ...args] = process.argv.slice(2); if (cmd === 'candidates') await buildCandidates(args); else if (cmd === 'apply') await applyCandidates(args); else if (cmd === 'attributions') await regenerateAttributions(await loadPeople(), args.includes('--write')); else if (cmd === 'audit') process.exitCode = await auditPeople(); else if (cmd === 'audit-editorial') process.exitCode = await auditEditorialIllustrations(); else { console.error('Usage: people-image-pipeline <candidates|apply|attributions|audit|audit-editorial>'); process.exitCode = 2; } }
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch(e => { console.error(e); process.exit(1); });
}
