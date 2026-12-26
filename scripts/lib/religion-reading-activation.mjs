// Historical milestone audits retain their original meaning: no premature
// exposure. The only later, authorized reader must prove the *current* final
// completion contract. Do not treat historical reports as runtime allowlists.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const READER = 'js/fagverk-subject-model.js';
const ROOTS = ['js', 'data/integrations', 'data/historygo', 'data/religion'];
const PATTERN = /data\/fagverk\/religion\/emneartikler|history_go_religion_topic_article_v1/i;
const check = (ok,msg) => { if (!ok) throw new Error('Religion leseport: '+msg); };
const setEquals=(a,b)=>a.size===b.size&&[...a].every(x=>b.has(x));
const unique = (rows,key) => {
  const map=new Map(rows.map(row=>[row[key],row]));
  check(map.size===rows.length&&[...map.keys()].every(Boolean),'duplikat eller manglende '+key);
  return map;
};
const owned=(file,prefix)=>typeof file==='string'&&file.startsWith(prefix)&&!file.includes('..')&&!file.includes('\\');
function walk(root, rel) {
  const dir=path.join(root,rel);
  if(!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()
    ?walk(root,rel+'/'+e.name)
    :/\.(?:js|mjs|cjs|ts|json|html)$/i.test(e.name)?[rel+'/'+e.name]:[]);
}

export function auditReligionReadingActivation(root) {
  const read=(file)=>JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
  // There is no gate to satisfy if no publication reader exists.
  const references=ROOTS.flatMap(rel=>walk(root,rel)).sort().filter(file=>PATTERN.test(fs.readFileSync(path.join(root,file),'utf8')));
  if(!references.length) return {references, prematureReferences:[], complete:false};
  check(references.length===1&&references[0]===READER,'ukjent runtimeintegrasjon: '+references.join(', '));
  const c=read('data/fag/religion/religion_university_completion_v1.json');
  check(c.schema==='history_go_religion_university_completion_v1'&&c.subject_id==='religion'&&c.status==='complete'&&c.complete_ready===true,
    'sluttporten er ikke godkjent');
  check(c.university_area_count===12&&c.canonical_topic_count===72&&c.standalone_article_count===72&&c.required_method_count===18&&c.observed_quality_score>=27,'sluttkontraktens dekning eller kvalitet er ufullstendig');
  check(c.readiness_matrix==='data/fag/religion/religion_university_readiness_v1.json'&&c.concept_registry==='data/fag/religion/begreper_religion_canonical_v1.json','feil canonical kontrollpeker');
  const m=read(c.readiness_matrix), r=read('data/fag/religion/kilder_religion_canonical_v1.json'), concepts=read(c.concept_registry);
  const methods=unique(read('data/fag/religion/methods_religion_canonical_v1.json').methods,'method_id');
  const requiredMethods=new Set(m.required_method_ids), usedMethods=new Set();
  check(requiredMethods.size===18&&[...requiredMethods].every(id=>methods.get(id)?.university_matrix_status==='materialized'),'18/18 metoder er ikke materialisert');
  check(m.subject_id==='religion'&&r.subject_id==='religion'&&r.schema==='history_go_religion_source_registry_v1','feil kilde- eller matriseeier');
  const actualAreas=new Map();
  for(const f of r.source_documents) {
    check(owned(f,'data/fagverk/religion/')&&f.endsWith('/claims.json'),'ugyldig kildepeker');
    const p=read(f);
    check(p.schema==='history_go_religion_topic_claims_v1'&&p.subject_id==='religion'&&!actualAreas.has(p.area_id),'ukjent eller duplisert områdeledger');
    actualAreas.set(p.area_id,{claims:unique(p.claims,'id'),sources:unique(p.sources,'id')});
  }
  const areas=unique(m.university_core_matrix,'area_id');
  const topics=new Set(), claimIds=new Set(), sourceCount=[...actualAreas.values()].reduce((n,x)=>n+x.sources.size,0);
  const directory='data/fagverk/religion/emneartikler';
  check(areas.size===12&&actualAreas.size===12&&m.topic_article_contract.directory===directory,'12/12 områder mangler');
  check(concepts.schema==='history_go_religion_concept_registry_v1'&&concepts.subject_id==='religion'&&concepts.status==='complete'&&concepts.concept_count===72&&concepts.item_directory==='data/fag/religion/begreper/links_v1'&&concepts.contract.article_directory===directory,'begrepssluttporten mangler');
  for(const [areaId,area] of areas) {
    const ledger=actualAreas.get(areaId), ids=m.required_topics_by_area[areaId];
    check(ledger&&area.current_status==='complete'&&ids?.length===6&&setEquals(new Set(ids),new Set(area.current_anchors)),'område er ikke komplett: '+areaId);
    const usedClaims=new Set();
    for(const topicId of ids) {
      check(/^[a-z0-9_]+$/.test(topicId)&&!topics.has(topicId),'ugyldig emne '+topicId);topics.add(topicId);
      const a=read(directory+'/'+topicId+'.json');
      check(a.schema==='history_go_religion_topic_article_v1'&&a.subject_id==='religion'&&a.area_id===areaId&&a.topic_id===topicId&&a.article_status==='complete','feil artikkelidentitet '+topicId);
      const review=a.editorial_review, q=a.quality_review;
      check(review?.status==='approved'&&Object.values(review.checks||{}).length>0&&Object.values(review.checks).every(Boolean)&&q?.status==='high_quality'&&q.total>=27&&Object.values(q.scores||{}).length===6&&Object.values(q.scores).every(s=>s>=4)&&q.critical_flags?.length===0,'kvalitets-/representasjonsport feiler '+topicId);
      check(a.claim_ids?.length>0&&a.source_ids?.length>0&&a.source_ids.every(id=>ledger.sources.has(id)),'artikkelkilder mangler '+topicId);
      for(const id of a.claim_ids) {
        const claim=ledger.claims.get(id);
        check(claim&&!claimIds.has(id)&&claim.topic_id===topicId&&claim.source_ids?.length&&claim.source_ids.every(s=>ledger.sources.has(s)),'uløst, duplisert eller feilplassert claim '+id);
        claimIds.add(id);usedClaims.add(id);
      }
      for(const section of [...a.theories_researchers_and_findings,...a.documented_cases_or_teaching_scenarios]) {
        check(section.claim_ids?.length&&section.source_ids?.length&&section.claim_ids.every(id=>a.claim_ids.includes(id))&&section.source_ids.every(id=>a.source_ids.includes(id)),'uløst seksjonsbinding '+topicId);
      }
      for(const method of a.methods_and_limitations) {
        check(requiredMethods.has(method.method_id)&&method.application&&method.limitations,'uløst metodereferanse '+topicId);usedMethods.add(method.method_id);
      }
      const key=createHash('sha256').update(topicId).digest('hex').slice(0,16);
      const link=read(concepts.item_directory+'/'+key+'.json');
      check(link.schema===concepts.item_schema&&link.status==='article_backed','uløst begrepslenke '+topicId);
    }
    check(setEquals(usedClaims,new Set(ledger.claims.keys())),'ubrukt områdeclaim '+areaId);
  }
  const expectedFiles=new Set([...topics].map(id=>id+'.json')), actualFiles=new Set(fs.readdirSync(path.join(root,directory)).filter(f=>f.endsWith('.json')));
  check(topics.size===72&&setEquals(expectedFiles,actualFiles)&&setEquals(topics,new Set(m.production_progress.materialized_topic_ids)),'72/72 artikkelfiler samsvarer ikke');
  check(claimIds.size===c.registered_claim_count&&sourceCount===c.registered_source_count&&setEquals(requiredMethods,usedMethods),'sluttkontraktens claim-, kilde- eller metodedekning avviker');
  return {references,prematureReferences:[],complete:true,areas:areas.size,articles:topics.size,claims:claimIds.size,sourceRows:sourceCount,methods:usedMethods.size,conceptLinks:topics.size};
}

// The historical report's runtimeReferences field records violations of its
// no-premature-activation promise, not a list of later authorized read routes.
export const auditReligionMilestoneRuntimeReferences=root=>auditReligionReadingActivation(root).prematureReferences;
