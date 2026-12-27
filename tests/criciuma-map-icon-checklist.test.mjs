import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { auditCriciumaMapChecklist } from '../scripts/audit-criciuma-map-icon-checklist.mjs';

const hash=(kind,b)=>createHash(kind).update(b).digest('hex');
const fixture=()=>{
 const root=mkdtempSync(join(tmpdir(),'hg-map-checklist-'));
 const write=(path,value)=>{const p=join(root,path);mkdirSync(dirname(p),{recursive:true});writeFileSync(p,Buffer.isBuffer(value)?value:JSON.stringify(value));};
 const a={id:'criciuma_a',name:'A',cityId:'criciuma',physicalVisitDisabled:true,coordStatus:'verified',coordRole:'building_center'};
 const b={id:'criciuma_b',name:'B',cityId:'criciuma',physicalVisitDisabled:true,coordStatus:'invalid'};
 const c={id:'criciuma_c',name:'C',cityId:'criciuma',coordStatus:'invalid'};
 const owner=id=>`data/places/by/america/brazil/criciuma/places_criciuma_01/${id}.json`;
 write('data/cities/criciuma/manifest.json',{cityId:'criciuma',places:{count:3,files:[a,b,c].map(x=>owner(x.id))},runtimeIntegration:{digitalPlaceIds:[a.id,b.id]}});
 for(const p of [a,b,c])write(owner(p.id),p);
 write(`data/places/production/${a.id}.json`,{placeId:a.id,status:'ready_v4_2'});
 for(const p of [a,b])write(`data/runtime/place-open/${p.id}.json`,{place:p});
 const bytes=Buffer.from('test-artwork-binary'),src='bilder/kart/steder/criciuma_a-v1.webp';write(src,bytes);
 const sha=hash('sha256',bytes),blob=hash('sha1',Buffer.concat([Buffer.from(`blob ${bytes.length}\0`),bytes]));
 const ar={placeId:a.id,src,variantId:'criciuma_a-v1',sha256:sha,gitBlob:blob,originalSha256:'a'.repeat(64),originalFilename:'original.png',width:512,height:400,bytes:bytes.length,approved:true,visualReview:{approved:true,reviewedGitBlob:blob}};
 const registry={approved:[{placeId:a.id,src}],candidates:[],intakeVariants:[ar,{placeId:b.id,variantId:'criciuma_b-v1',src:'bilder/kart/steder/b.webp',approved:false},{placeId:c.id,variantId:'criciuma_c-v1',src:'bilder/kart/steder/c.webp',approved:false}]};
 write('data/places/map-logos.json',registry);write('data/places/map-icon-tiers.json',{variants:[{placeId:a.id,src,tier:'gold',gitBlob:blob,sha256:sha}],assignments:[],standardIcons:[]});
 return {root,registry,write};
};
test('checklist separates registry, runtime evidence and physical access; closed rows never display as open',()=>{
 const f=fixture();try{const r=auditCriciumaMapChecklist(f.root);assert.equal(r.summary.places,3);assert.equal(r.summary.digitalOpen,2);assert.equal(r.summary.approvedDigitalRegistry,1);assert.equal(r.summary.verifiedRuntimeInThisReport,0);const [a,b,c]=r.rows;assert.equal(a.assetVerification,'reviewed_blob_matches');assert.equal(a.mapStatus,'approved_registry_only');assert.equal(a.physicalAccess,'locked');assert.equal(a.runtimeDisplay,'not_tested_by_this_report');assert.equal(b.mapStatus,'inactive_archive');assert.equal(c.mapStatus,'closed_digital_scope');assert.equal(c.physicalAccess,'not_admitted');assert.equal(a.workcardStatus,'ready_v4_2');}finally{rmSync(f.root,{recursive:true,force:true})}
});
test('corrupt reviewed art is explicitly marked, not treated as verified',()=>{const f=fixture();try{f.write(f.registry.approved[0].src,Buffer.from('changed'));const a=auditCriciumaMapChecklist(f.root).rows[0];assert.equal(a.assetVerification,'reviewed_blob_mismatch');assert.equal(a.mapStatus,'approved_registry_needs_review');}finally{rmSync(f.root,{recursive:true,force:true})}});
test('duplicate approval and an unlocked digital owner fail closed',()=>{const f=fixture();try{f.registry.approved.push(f.registry.approved[0]);f.write('data/places/map-logos.json',f.registry);assert.throws(()=>auditCriciumaMapChecklist(f.root),/duplicate approval/i);f.registry.approved.pop();f.write('data/places/map-logos.json',f.registry);f.write('data/places/by/america/brazil/criciuma/places_criciuma_01/criciuma_b.json',{id:'criciuma_b',name:'B',cityId:'criciuma',physicalVisitDisabled:false,coordStatus:'invalid'});assert.throws(()=>auditCriciumaMapChecklist(f.root),/physical lock/i);}finally{rmSync(f.root,{recursive:true,force:true})}});
