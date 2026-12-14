#!/usr/bin/env node
import {createHash} from 'node:crypto';
import {readFileSync,statSync,realpathSync} from 'node:fs';
import {resolve,dirname,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const CHAPTER='vitenskap-fra-observasjon-til-etterprovbar-kunnskap';
const FOLDER='data/fagverk/vitenskap/'+CHAPTER+'/';
const FILES=['01-grunnlag.json','02-fordypning.json','03-anvendelse.json','04-metoder-maling-modeller.json','05-institusjoner-laboratorier-kunnskapssteder.json','06-samfunn-makt-etikk.json','07-teknologi-data-infrastruktur.json','08-natur-medisin-miljo.json','09-paradigmer-teorier-sannhet.json','claims.json'].map(x=>FOLDER+x);
const VALIDATORS=['scripts/audit-fagverk-vitenskap-unit1.mjs','scripts/audit-fagverk-vitenskap-digital-science-data-infrastructure-coverage.mjs','scripts/build-fagverk-release-manifest.mjs'];
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const gitsha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const str=(x,n=4000)=>typeof x==='string'&&x.trim().length>0&&x.length<=n;
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const unique=a=>new Set(a).size===a.length;
function readBound(root,path,max=1024*1024){
 const absolute=realpathSync(resolve(root,path)),rel=relative(root,absolute);
 assert(!rel.startsWith('..')&&!isAbsolute(rel)&&rel===path,'Unexpected target path');
 const st=statSync(absolute);assert(st.isFile()&&st.size<=max,'Invalid target file');
 return readFileSync(absolute);
}
export function blobHash(bytes){return createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex')}
export function inspectExtension(extension,{root=ROOT}={}){
 assert(extension&&typeof extension==='object'&&!Array.isArray(extension),'Extension object required');
 const {extensionDigest,...body}=extension;
 assert(sha(extensionDigest)&&hash(body)===extensionDigest,'Extension digest mismatch');
 assert(extension.version===44&&extension.mode==='isolated-fagverk-extension-review-only'&&extension.extensionId==='vitenskap-digital-evidence-001','Unsupported extension');
 assert(['runtimeAllowed','canonicalImportAllowed','publicationAllowed','writeEnabled','productionEnabled'].every(k=>extension[k]===false)&&extension.independentApprovals===0,'Nonruntime review-only package required');
 assert(['preflightDigest','importDigest','dossierDigest','packageDigest'].every(k=>sha(extension[k])),'Missing upstream binding');
 const base=extension.base;
 assert(base?.repository==='Paradispartiet/History-Go'&&base.chapterId===CHAPTER&&base.sectionId==='vit1-digital-2'&&gitsha(base.commit)&&sha(base.snapshotDigest),'Unsupported base target');
 assert(Array.isArray(base.files)&&base.files.length===FILES.length&&unique(base.files.map(f=>f.path))&&FILES.every(p=>base.files.some(f=>f.path===p&&gitsha(f.blob))),'Target file membership mismatch');
 assert(Array.isArray(base.validators)&&base.validators.length===VALIDATORS.length&&unique(base.validators.map(v=>v.path))&&VALIDATORS.every(p=>base.validators.some(v=>v.path===p&&gitsha(v.blob)&&v.observedBlob===v.blob&&v.unchanged===true)),'Validator membership mismatch');
 assert(Array.isArray(extension.products)&&extension.products.length>0&&extension.products.length<=200&&Array.isArray(extension.evidence)&&extension.evidence.length>0&&extension.evidence.length<=200&&Array.isArray(extension.sources)&&extension.sources.length>0&&extension.sources.length<=100,'Invalid extension membership');
 const sources=new Map(extension.sources.map(s=>[s.id,s])),evidence=new Map(extension.evidence.map(e=>[e.proposalId,e]));
 assert(sources.size===extension.sources.length&&evidence.size===extension.evidence.length&&unique(extension.products.map(p=>p.id)),'Duplicate extension identity');
 for(const s of sources.values())assert(/^rfc[0-9]+$/.test(s.id)&&sha(s.sha256)&&Array.isArray(s.proposalIds)&&unique(s.proposalIds),'Invalid source version');
 for(const e of evidence.values()){
  const s=sources.get(e.sourceId),a=e.evidence,c=a?.context;
  assert(s&&s.sha256===e.sourceSha256&&s.proposalIds.includes(e.proposalId)&&str(e.premiseId,150)&&str(e.text)&&str(e.limitation)&&str(e.section,200)&&e.relation==='qualifies'&&e.status==='proposed-not-active'&&e.modelEligible===false&&sha(e.itemDigest),'Invalid proposal or source binding');
  assert(a&&c&&sha(a.digest)&&sha(c.digest),'Missing source context');
  const {digest:ad,context,...anchor}=a,{digest:cd,...ctx}=c;
  assert(hash(anchor)===ad&&hash(ctx)===cd,'Evidence context digest mismatch');
  assert(Number.isInteger(a.startLine)&&Number.isInteger(a.endLine)&&a.startLine>0&&a.endLine>=a.startLine&&Number.isInteger(c.startLine)&&Number.isInteger(c.endLine)&&c.startLine>0&&c.startLine<=a.startLine&&c.endLine>=a.endLine&&str(a.raw,12000)&&str(c.raw,24000)&&str(a.anchor,200),'Invalid source locators');
  const lines=c.raw.split('\n');assert(lines.length===c.endLine-c.startLine+1&&lines.slice(a.startLine-c.startLine,a.endLine-c.startLine+1).join('\n')===a.raw&&a.raw.replace(/\s+/g,' ').trim().includes(a.anchor),'Anchor not contained in context');
 }
 for(const s of sources.values())assert(s.proposalIds.every(id=>evidence.get(id)?.sourceId===s.id),'Orphan source proposal');
 let options=0;
 for(const p of extension.products){
  const c=p.content;
  assert(/^kg-v40:[a-f0-9]{64}$/.test(p.id)&&p.reviewStatus==='awaiting-independent-review'&&p.runtimeAllowed===false&&['proposed-extension','held-for-reconciliation'].includes(p.disposition)&&c&&Array.isArray(c.proposalIds)&&c.proposalIds.length>0&&unique(c.proposalIds)&&Array.isArray(p.provenance)&&p.provenance.length===c.proposalIds.length,'Invalid product');
  if(p.kind==='article')assert(str(c.heading,120)&&str(c.text,2400),'Invalid article');
  else if(p.kind==='terms')assert(str(c.term,100)&&str(c.definition,1000),'Invalid term');
  else if(p.kind==='quiz'){assert(str(c.question,400)&&str(c.explanation,800)&&Array.isArray(c.options)&&c.options.length===4&&c.options.every(v=>str(v,250))&&unique(c.options.map(v=>v.trim().toLowerCase()))&&Number.isInteger(c.answerIndex)&&c.answerIndex>=0&&c.answerIndex<4,'Invalid quiz');options+=4;}
  else throw Error('Unknown product kind');
  for(const [i,id] of c.proposalIds.entries()){
   const e=evidence.get(id),v=p.provenance[i];
   assert(e&&v.proposalId===id&&v.itemDigest===e.itemDigest&&v.sourceId===e.sourceId&&v.sourceSha256===e.sourceSha256&&v.section===e.section&&v.anchorDigest===e.evidence.digest&&v.contextDigest===e.evidence.context.digest&&v.limitation===e.limitation,'Product provenance mismatch');
  }
 }
 const counts={products:extension.products.length,proposedProducts:extension.products.filter(p=>p.disposition==='proposed-extension').length,heldProducts:extension.products.filter(p=>p.disposition==='held-for-reconciliation').length,articleSections:extension.products.filter(p=>p.kind==='article').length,terms:extension.products.filter(p=>p.kind==='terms').length,quiz:extension.products.filter(p=>p.kind==='quiz').length,quizOptions:options,claims:evidence.size,sources:sources.size,canonicalWrites:0,existingRecordsRemoved:0};
 assert(Object.entries(counts).every(([k,v])=>extension.summary?.[k]===v),'Extension accounting mismatch');
 const realRoot=realpathSync(root);
 const observations=[...base.files,...base.validators].map(f=>{const actual=blobHash(readBound(realRoot,f.path));return {path:f.path,expected:f.blob,actual,matches:actual===f.blob}});
 const matches=observations.every(x=>x.matches);
 const receipt={version:45,mode:'read-only-fagverk-extension-receipt',extensionId:extension.extensionId,extensionDigest,declaredBaseCommit:base.commit,localBaseFilesMatch:matches,observations,counts,status:matches?'received-for-editorial-review':'base-drift-reconciliation-required',independentFactualReview:'not-performed',sourceBytesReacquired:false,commitAncestryVerified:false,publicationAllowed:false,runtimeAllowed:false,canonicalWrites:0};
 return {...receipt,receiptDigest:hash(receipt)};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  assert(process.argv.length===3,'Usage: node scripts/inspect-fagverk-knowledge-extension.mjs EXTENSION.json');
  const input=process.argv[2],st=statSync(input);assert(st.isFile()&&st.size<=4*1024*1024,'Invalid extension file');
  const receipt=inspectExtension(JSON.parse(readFileSync(input,'utf8')));
  console.log(JSON.stringify(receipt,null,2));if(!receipt.localBaseFilesMatch)process.exitCode=2;
 }catch(e){console.error('Extension receipt stopped: '+e.message);process.exitCode=1;}
}
