import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const UA = 'HistoryGoPeopleReview/1.0 (https://github.com/Paradispartiet/History-Go)';
const MAX_BYTES = 32 * 1024 * 1024;
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
const safeId = s => typeof s === 'string' && /^[a-zA-Z0-9_]+$/.test(s);
export function validateOriginal(url) {
  const u = new URL(url);
  assert.ok(u.protocol === 'https:' && u.hostname === 'upload.wikimedia.org' && !u.username && !u.password && !u.port && u.pathname.startsWith('/wikipedia/commons/') && !u.pathname.includes('/thumb/'), 'Not a Wikimedia Commons original');
  u.search = ''; u.hash = '';
  return u;
}
export function chooseCandidates(candidates, ids, perPerson) {
  assert.ok(ids.length >= 1 && ids.length <= 20 && new Set(ids).size === ids.length && ids.every(safeId), 'Select 1–20 unique canonical IDs');
  assert.ok(Number.isInteger(perPerson) && perPerson >= 1 && perPerson <= 5, 'Choose 1–5 candidates per person');
  const chosen = [];
  for (const id of ids) {
    const matches = candidates.filter(c => c.personId === id && c.approved === false && c.quality?.analysisStatus === 'complete' && c.identity?.status !== 'insufficient' && Number.isInteger(c.rank) && c.rank > 0).sort((a,b)=>a.rank-b.rank || a.candidateId.localeCompare(b.candidateId));
    assert.ok(matches.length, 'No eligible review candidates for '+id);
    chosen.push(...matches.slice(0,perPerson));
  }
  assert.equal(new Set(chosen.map(c=>c.candidateId)).size,chosen.length,'Duplicate candidate ID');
  return chosen;
}
export function matchesSha1(bytes, expected) {
  const hex=createHash('sha1').update(bytes).digest('hex');
  const base36=BigInt('0x'+hex).toString(36);
  return typeof expected==='string' && (expected.toLowerCase()===hex || expected.toLowerCase().replace(/^0+/,'')===base36);
}
async function get(url, accept) {
  for(let attempt=0;attempt<3;attempt++){
    const r=await fetch(url,{redirect:'error',headers:{'User-Agent':UA,Accept:accept},signal:AbortSignal.timeout(45000)});
    if(r.ok) return r;
    await r.body?.cancel();
    if(![429,500,502,503,504].includes(r.status)||attempt===2) throw Error('HTTP '+r.status);
    const raw=Number(r.headers.get('retry-after'));
    await sleep(Math.min(30000,Math.max(3000,Number.isFinite(raw)?raw*1000:0)*(attempt+1)));
  }
  throw Error('Unreachable');
}
async function boundedImage(response) {
  const declared=Number(response.headers.get('content-length'));
  assert.ok(!declared || declared <= MAX_BYTES,'Original exceeds size limit');
  assert.match(response.headers.get('content-type')||'',/^image\//i,'Expected image content');
  const reader=response.body.getReader(); const chunks=[];let total=0;
  try {
    while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;assert.ok(total<=MAX_BYTES,'Original exceeds size limit');chunks.push(value);}
  } finally { await reader.cancel(); }
  return Buffer.concat(chunks,total);
}
const xml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
async function run() {
  const {default:sharp}=await import('sharp');
  const request=JSON.parse(await fs.readFile('data/people/portrait_image_batch_request.json','utf8'));
  const ids=(process.env.REVIEW_PEOPLE_IDS||request.people_ids||'').split(',').map(s=>s.trim()).filter(Boolean);
  const per=Number(process.env.REVIEW_PER_PERSON||3);
  const candidates=JSON.parse(await fs.readFile('data/people/people_image_candidates.json','utf8'));
  const chosen=chooseCandidates(candidates,ids,per);
  const out=process.env.REVIEW_OUTPUT_DIR;
  assert.ok(out && path.isAbsolute(out),'Absolute temporary output directory required');
  await fs.mkdir(out,{recursive:true});
  const results=[];
  for(const [i,c] of chosen.entries()){
    const row={index:i+1,personId:c.personId,personName:c.personName,candidateId:c.candidateId,rank:c.rank,source:c.commonsPage,registeredLicense:c.license,registeredCreator:c.creator,approved:false};
    try {
      const original=validateOriginal(c.originalImageUrl);
      const api=new URL('https://commons.wikimedia.org/w/api.php');
      api.search=new URLSearchParams({action:'query',format:'json',formatversion:'2',prop:'imageinfo|revisions',rvprop:'ids|timestamp|content',rvslots:'main',iiprop:'url|size|sha1|mime|extmetadata',titles:'File:'+c.commonsFileName});
      const data=await (await get(api,'application/json')).json();
      const pages=data?.query?.pages;
      assert.ok(Array.isArray(pages)&&pages.length===1&&Array.isArray(pages[0].imageinfo)&&pages[0].imageinfo.length===1,'No unique Commons file metadata');
      const info=pages[0].imageinfo[0];
      const revision=pages[0].revisions?.[0];
      const sourceMarkup=revision?.slots?.main?.content;
      assert.ok(typeof sourceMarkup==='string' && sourceMarkup.length>0 && sourceMarkup.length<1000000,'Missing or oversized source-page revision');
      const sourceFile=String(i+1).padStart(3,'0')+'-'+c.personId+'-r'+c.rank+'-source.txt';
      await fs.writeFile(path.join(out,sourceFile),sourceMarkup);
      Object.assign(row,{sourcePageRevision:revision.revid,sourcePageTimestamp:revision.timestamp,sourcePageMarkup:sourceFile});
      assert.equal(validateOriginal(info.url).href,original.href,'Registered original differs from Commons');
      assert.ok(Number.isInteger(info.size)&&info.size>0&&info.size<=MAX_BYTES,'Original exceeds byte limit');
      const bytes=await boundedImage(await get(original,'image/*'));
      assert.equal(bytes.length,info.size,'Original byte length mismatch');
      assert.ok(matchesSha1(bytes,info.sha1),'Commons SHA-1 mismatch');
      const meta=await sharp(bytes,{limitInputPixels:80000000}).metadata();
      assert.ok(meta.width>0&&meta.height>0,'Cannot decode original');
      assert.equal(meta.width,info.width,'Original width mismatch');assert.equal(meta.height,info.height,'Original height mismatch');
      const file=String(i+1).padStart(3,'0')+'-'+c.personId+'-r'+c.rank+'.jpg';
      await sharp(bytes,{limitInputPixels:80000000}).rotate().resize(800,900,{fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).jpeg({quality:92}).toFile(path.join(out,file));
      Object.assign(row,{status:'preview_ready',preview:file,originalSha1:createHash('sha1').update(bytes).digest('hex'),width:meta.width,height:meta.height,commonsLicense:info.extmetadata?.LicenseShortName?.value||null,commonsLicenseUrl:info.extmetadata?.LicenseUrl?.value||null,commonsArtist:info.extmetadata?.Artist?.value||null,commonsCredit:info.extmetadata?.Credit?.value||null,commonsRestrictions:info.extmetadata?.Restrictions?.value||null,commonsDescription:info.extmetadata?.ImageDescription?.value||null});
    }catch(error){Object.assign(row,{status:'failed',error:String(error.message||error)});}
    results.push(row);
    console.log(row.index,row.personId,row.rank,row.status,row.error||'');
    await sleep(400);
  }
  const ready=results.filter(r=>r.status==='preview_ready');
  for(let i=0;i<ready.length;i+=12){
    const rows=ready.slice(i,i+12),w=960,cellW=240,cellH=300;
    const layers=[];
    for(const [j,r] of rows.entries()){
      const left=(j%4)*cellW,top=Math.floor(j/4)*cellH;
      const img=await sharp(path.join(out,r.preview)).resize(224,246,{fit:'contain',background:'#fff'}).png().toBuffer();
      layers.push({input:img,left:left+8,top:top+5});
      const label=Buffer.from('<svg width="240" height="44"><rect width="240" height="44" fill="#f1f1f1"/><text x="8" y="16" font-size="12" font-family="sans-serif">'+xml(r.personName)+'</text><text x="8" y="33" font-size="11" font-family="sans-serif">#'+r.index+' | rank '+r.rank+' | '+xml(r.registeredLicense)+'</text></svg>');
      layers.push({input:label,left,top:top+253});
    }
    await sharp({create:{width:w,height:Math.ceil(rows.length/4)*cellH,channels:3,background:'#ffffff'}}).composite(layers).png().toFile(path.join(out,'contact-sheet-'+(i/12+1)+'.png'));
  }
  await fs.writeFile(path.join(out,'review-report.json'),JSON.stringify({schema:'history_go_people_review_preview_v1',selectedPeople:ids,requested:chosen.length,ready:ready.length,failed:chosen.length-ready.length,automaticApproval:false,results},null,2)+'\n');
  if(ready.length!==chosen.length) process.exitCode=1;
}
if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) await run();
