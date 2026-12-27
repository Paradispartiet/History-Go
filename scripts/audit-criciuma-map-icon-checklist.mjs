// Read-only per-place follow-up register for the Criciúma map-icon checklist.
// Registry approval, asset proof, runtime display and physical permission are
// distinct; this report never activates a place or claims browser verification.
import { existsSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const digest = (algorithm, value) => createHash(algorithm).update(value).digest('hex');
const validOwner = /^data\/places\/by\/america\/brazil\/criciuma\/places_criciuma_\d+\/criciuma_[a-z0-9_]+\.json$/;
const validArt = /^bilder\/kart\/steder\/[a-zA-Z0-9_-]+\.webp$/;
const unique = (rows,key,label) => {
  const m=new Map();
  for(const r of rows){const k=key(r);if(m.has(k))throw new Error(`duplicate ${label}: ${k}`);m.set(k,r)}
  return m;
};

export function auditCriciumaMapChecklist(root=process.cwd()) {
  const json=path=>JSON.parse(readFileSync(join(root,path),'utf8'));
  const manifest=json('data/cities/criciuma/manifest.json');
  const registry=json('data/places/map-logos.json');
  const tiers=json('data/places/map-icon-tiers.json');
  if(manifest.cityId!=='criciuma'||manifest.places.count!==manifest.places.files.length)throw new Error('Criciúma owner manifest mismatch');
  const digitalList=manifest.runtimeIntegration.digitalPlaceIds;
  const digital=new Set(digitalList);
  if(digital.size!==digitalList.length)throw new Error('duplicate digital owner');
  const owners=manifest.places.files.map(file=>{
    if(!validOwner.test(file))throw new Error(`unsafe owner path: ${file}`);
    const p=json(file);if(p.cityId!=='criciuma'||!file.endsWith(`/${p.id}.json`))throw new Error(`owner mismatch: ${file}`);
    return {file,p};
  });
  const ownerIndex=unique(owners,x=>x.p.id,'owner');
  for(const id of digital)if(!ownerIndex.has(id))throw new Error(`unknown digital owner ${id}`);
  const approved=unique(registry.approved.filter(x=>ownerIndex.has(x.placeId)),x=>x.placeId,'approval');
  const variants=registry.intakeVariants.filter(x=>ownerIndex.has(x.placeId));
  unique(variants,x=>x.variantId,'intake variant');
  const tierIndex=unique(tiers.variants.filter(x=>ownerIndex.has(x.placeId)),x=>`${x.placeId}\0${x.src}`,'tier');
  const rows=owners.map(({file,p})=>{
    const id=p.id,open=digital.has(id),a=approved.get(id),all=variants.filter(x=>x.placeId===id);
    if(open&&p.physicalVisitDisabled!==true)throw new Error(`physical lock missing for digital owner ${id}`);
    const review=a?all.find(x=>x.src===a.src&&x.approved===true):undefined;
    const tier=a?tierIndex.get(`${id}\0${a.src}`):undefined;
    const workPath=`data/places/production/${id}.json`,runtimePath=`data/runtime/place-open/${id}.json`;
    const work=existsSync(join(root,workPath))?json(workPath):null;
    const payload=existsSync(join(root,runtimePath))?json(runtimePath):null;
    if(work&&work.placeId!==id)throw new Error(`workcard owner mismatch: ${id}`);
    if(payload&&payload.place?.id!==id)throw new Error(`payload owner mismatch: ${id}`);
    if(open&&!payload)throw new Error(`digital owner missing runtime payload: ${id}`);
    let assetVerification='not_registered_approved',assetBlob=null;
    if(a){
      if(!validArt.test(a.src))assetVerification='unsafe_asset_path';
      else if(!existsSync(join(root,a.src)))assetVerification='asset_missing';
      else {
        const bytes=readFileSync(join(root,a.src));
        assetBlob=digest('sha1',Buffer.concat([Buffer.from(`blob ${bytes.length}\0`),bytes]));
        const sha=digest('sha256',bytes);
        if(!review||review.visualReview?.approved!==true||!review.sha256||!review.gitBlob||!review.visualReview.reviewedGitBlob)assetVerification='review_metadata_missing';
        else if(sha!==review.sha256||assetBlob!==review.gitBlob||assetBlob!==review.visualReview.reviewedGitBlob||(review.bytes!==undefined&&review.bytes!==bytes.length)|| (tier&&(tier.gitBlob!==assetBlob||tier.sha256!==sha)))assetVerification='reviewed_blob_mismatch';
        else assetVerification='reviewed_blob_matches';
      }
    }
    return {id,name:p.name,ownerFile:file,digitalOpen:open,
      physicalAccess:open?'locked':'not_admitted',physicalLockRecorded:p.physicalVisitDisabled===true,
      coordinateStatus:p.coordStatus??'unspecified',coordinateRole:p.coordRole??null,
      workcardStatus:work?.status??'missing',runtimePayloadPresent:!!payload,
      mapStatus:!open?'closed_digital_scope':a?(assetVerification==='reviewed_blob_matches'?'approved_registry_only':'approved_registry_needs_review'):all.length?'inactive_archive':'missing_artwork',
      approvedAsset:a?.src??null,approvedTier:tier?.tier??null,assetVerification,assetBlob,
      originalMetadataRecorded:!!(review?.originalFilename&&/^[0-9a-f]{64}$/i.test(review.originalSha256??'')),
      visualReviewRecorded:review?.visualReview?.approved===true,
      archiveVariants:all.map(x=>({id:x.variantId,registeredApproved:x.approved===true})),
      runtimeDisplay:'not_tested_by_this_report',
      markerProof:p.coordStatus==='invalid'?'coordinate_invalid_no_active_marker_claim':'runtime_browser_proof_required'};
  }).sort((a,b)=>a.id.localeCompare(b.id));
  return {schema:'criciuma-map-icon-checklist-report-v1',scope:'read_only_repository_snapshot_not_live_deploy',summary:{places:rows.length,digitalOpen:rows.filter(x=>x.digitalOpen).length,closedDigital:rows.filter(x=>!x.digitalOpen).length,approvedDigitalRegistry:rows.filter(x=>x.digitalOpen&&x.approvedAsset).length,approvedDigitalBlobMatch:rows.filter(x=>x.digitalOpen&&x.assetVerification==='reviewed_blob_matches').length,workcardsPresent:rows.filter(x=>x.workcardStatus!=='missing').length,verifiedRuntimeInThisReport:0,physicalApprovalsInThisReport:0},rows};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  process.stdout.write(JSON.stringify(auditCriciumaMapChecklist(process.cwd()),null,2)+'\n');
}
