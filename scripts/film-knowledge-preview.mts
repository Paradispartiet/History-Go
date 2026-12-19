/** Read-only preflight for reviewed Film & TV Knowledge candidates. No registry or quiz writes. */
type Row = Record<string, any>;
type PreviewInput = {review: Row; units: Row[]; emner: Row[]; manifestFiles: string[]};
type StableId = (prefix: 'ku', subject: string, value: unknown) => string;
export function buildFilmPreview(input: PreviewInput, stableId: StableId, normalize: (value: unknown) => string) {
  const {review,units,emner,manifestFiles}=input;
  if(review.schema!=="history_go_film_academy_knowledge_identity_review_phase36_v1"||review.status!=="editorial_review_not_canonical_registration"||review.activation!=="none")throw Error("Unexpected review schema or activation");
  if(!Array.isArray(review.rows)||review.rows.length!==14||review.counts.reviewedLinks!==52)throw Error("Unexpected review scope");
  if(manifestFiles.some(p=>/film_academy_knowledge|film_tv_subject_pathway/.test(p)))throw Error("Film preview source must not be playable");
  const registry=new Map<string, Row>(units.map(u=>[u.knowledge_unit_id,u]));
  if(registry.size!==units.length)throw Error("Duplicate existing Knowledge identity");
  const emneIds=new Set(emner.filter(e=>e.subject_id==="film_tv"&&e.status==="active").map(e=>e.emne_id));
  const seen=new Set(), candidateIds=new Set(), claims=new Set();
  let linkCount=0;
  const rows: Row[]=[];
  for(const row of review.rows){
    if(seen.has(row.questionId)||!row.questionId||!emneIds.has(row.emneId)||row.permanentNewKnowledgeUnitId!==null)throw Error("Invalid question or emne: "+row.questionId);
    seen.add(row.questionId);
    if(!row.proposedAtomicClaim||!row.title||!Array.isArray(row.evidence)||!row.evidence.length||row.evidence.some((e: Row)=>!/^https:\/\//.test(e.url)||!e.locator||!e.basis))throw Error("Missing source evidence: "+row.questionId);
    if(!Array.isArray(row.termDefinitionCandidates)||!row.termDefinitionCandidates.length||row.termDefinitionCandidates.some((t: Row)=>!t.label||!t.definition))throw Error("Missing term definition: "+row.questionId);
    if(!Array.isArray(row.verdicts)||row.verdicts.some((v: Row)=>!registry.has(v.existingKnowledgeUnitId)||registry.get(v.existingKnowledgeUnitId)?.canonical_claim!==v.existingClaim||!v.reason))throw Error("Stale overlap review: "+row.questionId);
    linkCount+=row.verdicts.length;
    const claimKey=normalize(row.proposedAtomicClaim);
    if(!claimKey||claims.has(claimKey))throw Error("Repeated proposed claim: "+row.questionId);
    claims.add(claimKey);
    if(row.disposition==="reuse_pending_cross_subject_binding"){
      const owner=registry.get(row.proposedExistingKnowledgeUnitId);
      if(!owner||owner.knowledge_unit_id!==review.reuseContract.existingUnitId||owner.subject_id!==review.reuseContract.existingSubjectId||owner.canonical_claim!==review.reuseContract.existingClaim||JSON.stringify(owner.emne_ids)!==JSON.stringify(review.reuseContract.existingEmneIds))throw Error("Reuse owner drift");
      if(!owner.concept_ids.includes(review.reuseContract.existingFocalizationConceptId)||!owner.term_ids.includes(review.reuseContract.existingFocalizationTermId))throw Error("Reuse terminology drift");
      rows.push({questionId:row.questionId,filmEmneId:row.emneId,disposition:"reference_only_pending_runtime_contract",existingKnowledgeUnitId:owner.knowledge_unit_id,ownerSubject:owner.subject_id,ownerEmneIds:owner.emne_ids,ownerClaim:owner.canonical_claim,conceptIds:[review.reuseContract.existingFocalizationConceptId],termIds:[review.reuseContract.existingFocalizationTermId],canonicalWriteAllowed:false});
      continue;
    }
    if(row.disposition!=="distinct_candidate_after_scoped_review"||row.proposedExistingKnowledgeUnitId!==null)throw Error("Unapproved disposition");
    if(units.some(u=>normalize(u.canonical_claim)===claimKey))throw Error("Existing exact claim requires reuse review: "+row.questionId);
    const id=stableId("ku","film_tv",row.proposedAtomicClaim);
    if(!/^ku_film_tv_[a-z0-9_]+$/.test(id)||registry.has(id)||candidateIds.has(id))throw Error("Candidate identity collision: "+row.questionId);
    candidateIds.add(id);
    rows.push({questionId:row.questionId,filmEmneId:row.emneId,disposition:"new_identity_preview",previewKnowledgeUnitId:id,canonicalClaim:row.proposedAtomicClaim,title:row.title,unitType:row.unitType,evidence:row.evidence,termDefinitionCandidates:row.termDefinitionCandidates,canonicalWriteAllowed:false});
  }
  if(linkCount!==52||candidateIds.size!==13||rows.filter(r=>r.disposition==="reference_only_pending_runtime_contract").length!==1)throw Error("Unexpected preview totals");
  return {schema:"history_go_film_knowledge_generator_preview_v1",status:"preview_not_registered",activation:"none",registryWrites:0,quizManifestWrites:0,existingRegistryUnits:registry.size,reviewedLinks:linkCount,newIdentityPreviews:candidateIds.size,reuseReferences:1,rows};
}
