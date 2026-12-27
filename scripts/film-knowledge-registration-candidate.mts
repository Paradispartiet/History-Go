/** Build a read-only Knowledge-only payload. Shared terminology stays with its existing owner. */
type Row = Record<string, any>;
type StableId = (prefix: 'ku' | 'co' | 'term', subject: string, value: unknown) => string;
const shared: Record<string, {term: string; concept: string; owner: string}> = {
  sjangerkonvensjon: {term:'term_litteratur_sjangerkonvensjon_eed189e83e',concept:'co_litteratur_sjangerkonvensjon_eed189e83e',owner:'litteratur'},
  adaptasjon: {term:'term_litteratur_adaptasjon_01c16b16cd',concept:'co_litteratur_adaptasjon_01c16b16cd',owner:'litteratur'},
};
export function buildFilmRegistrationCandidate(input: {preview: Row; terminology: Row; plan: Row; concepts: Row[]; terms: Row[]}, stableId: StableId, normalize: (value: unknown)=>string, digest: (value: unknown,length: number)=>string) {
  const {preview, terminology, plan, concepts, terms} = input;
  if(preview.status!=='preview_not_registered'||preview.activation!=='none'||terminology.schema!=='history_go_film_knowledge_terminology_review_phase39_v1'||terminology.activation!=='none'||plan.schema!=='history_go_film_knowledge_phase38_registration_plan_v1'||plan.activation!=='none') throw Error('Unexpected registration inputs');
  const termMap=new Map(terms.map(t=>[t.term_id,t]));
  const conceptMap=new Map(concepts.map(c=>[c.concept_id,c]));
  if(termMap.size!==terms.length||conceptMap.size!==concepts.length) throw Error('Duplicate existing terminology identity');
  const createdTerms: Row[]=[], createdConcepts: Row[]=[], ownerReferences: Row[]=[], units: Row[]=[], evidenceByUnit: Row[]=[];
  const seenLabels=new Set<string>(), usedRows=new Set<Row>();
  for(const row of preview.rows.filter((r: Row)=>r.disposition==='new_identity_preview')){
    const planned=plan.newUnitInputs.find((r: Row)=>r.questionId===row.questionId);
    const id=stableId('ku','film_tv',row.canonicalClaim);
    if(!planned||planned.previewKnowledgeUnitId!==id||row.previewKnowledgeUnitId!==id||planned.emneId!==row.filmEmneId) throw Error('Registration plan drift: '+row.questionId);
    const embedded: Row[]=[], conceptIds: string[]=[];
    for(const candidate of row.termDefinitionCandidates){
      const key=normalize(candidate.label);
      const reviewed=terminology.rows.find((r: Row)=>r.questionId===row.questionId&&r.label===candidate.label);
      if(!key||seenLabels.has(key)||!reviewed||reviewed.definition!==candidate.definition||!candidate.definition.trim()) throw Error('Terminology review drift: '+candidate.label);
      seenLabels.add(key); usedRows.add(reviewed);
      const term=stableId('term','film_tv',candidate.label), concept=stableId('co','film_tv',candidate.label);
      if(term!==reviewed.generatedTermId||concept!==reviewed.generatedConceptId||termMap.has(term)||conceptMap.has(concept)) throw Error('New terminology identity collision or drift: '+candidate.label);
      const owner=shared[key];
      let termId=term, conceptId=concept;
      if(owner){
        const t=termMap.get(owner.term), c=conceptMap.get(owner.concept);
        if(!t||!c||t.subject_id!==owner.owner||c.subject_id!==owner.owner||normalize(t.label)!==key||normalize(c.label)!==key) throw Error('Shared terminology owner drift: '+candidate.label);
        termId=owner.term; conceptId=owner.concept;
        ownerReferences.push({questionId:row.questionId,label:candidate.label,termId,conceptId,subjectId:owner.owner,existingDefinition:t.definition,filmContextDefinition:candidate.definition,ownerWriteAllowed:false});
      } else {
        if(terms.some(t=>normalize(t.label)===key)||concepts.some(c=>normalize(c.label)===key)) throw Error('New exact label overlap requires review: '+candidate.label);
        createdTerms.push({term_id:term,subject_id:'film_tv',label:candidate.label,definition:candidate.definition,status:'reviewed'});
        createdConcepts.push({concept_id:concept,subject_id:'film_tv',label:candidate.label,status:'reviewed'});
      }
      embedded.push({term_id:termId,label:candidate.label,definition:candidate.definition}); conceptIds.push(conceptId);
    }
    const sources=row.evidence.map((e: Row)=>({source_id:'src_'+digest(e.url+'\0'+e.locator,16),source_type:'web',title:e.locator,url:e.url,claim_basis:e.basis}));
    if(new Set(sources.map((s: Row)=>s.source_id)).size!==sources.length) throw Error('Repeated evidence identity: '+id);
    units.push({schema:'history_go_knowledge_unit_v1',version:1,knowledge_unit_id:id,subject_id:'film_tv',emne_ids:[row.filmEmneId],unit_type:row.unitType,title:row.title,summary:row.canonicalClaim,canonical_claim:row.canonicalClaim,concept_ids:conceptIds,term_ids:embedded.map(t=>t.term_id),terms:embedded,delivery_surfaces:['knowledge_page','emne_page'],sources,status:'reviewed'});
    evidenceByUnit.push({knowledgeUnitId:id,evidence:row.evidence});
  }
  const reuse=preview.rows.find((r: Row)=>r.disposition==='reference_only_pending_runtime_contract');
  const focus=terminology.focalizationReference;
  const t=termMap.get(focus.existingTermId),c=conceptMap.get(focus.existingConceptId);
  if(!reuse||reuse.existingKnowledgeUnitId!==focus.existingKnowledgeUnitId||reuse.ownerSubject!==focus.existingOwner||!t||!c||t.subject_id!==focus.existingOwner||c.subject_id!==focus.existingOwner||normalize(t.label)!=='fokalisering'||normalize(c.label)!=='fokalisering'||!reuse.termIds.includes(t.term_id)||!reuse.conceptIds.includes(c.concept_id)) throw Error('Focalization owner drift');
  if(units.length!==13||createdTerms.length!==13||createdConcepts.length!==13||ownerReferences.length!==2||usedRows.size!==15||terminology.rows.length!==15||evidenceByUnit.reduce((n,r)=>n+r.evidence.length,0)!==15) throw Error('Unexpected registration candidate totals');
  return {schema:'history_go_film_knowledge_registration_candidate_v1',status:'payload_preview_not_registered',activation:'none',registryWrites:0,quizManifestWrites:0,canonicalWriteAllowed:false,units,concepts:createdConcepts,terms:createdTerms,evidenceByUnit,ownerReferences,referenceOnly:{...reuse,filmContextDefinition:focus.termDefinitionCandidate.definition,existingDefinition:t.definition,ownerWriteAllowed:false},blockingGates:['Shared owner definition policy and runtime consumer binding','Full registry idempotent integration and contract checks']};
}
