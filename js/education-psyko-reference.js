// @ts-nocheck
// Reference-only academic catalog. No access to Psyko browser storage or user data.
(function(global){
  'use strict';
  const params=new URLSearchParams(global.location.search);
  if(params.get('subject')!=='psykologi'||params.get('psykoReference')!=='1')return;
  const el=(tag,value,cls)=>{const n=document.createElement(tag);if(value)n.textContent=value;if(cls)n.className=cls;return n;};
  const read=async path=>{const r=await fetch(path,{cache:'no-store'});if(!r.ok)throw Error('Kunne ikke laste registeret');return r.json();};
  async function init(){
    const article=document.querySelector('.fagverk-article');if(!article)return;
    const host=el('section','','fagverk-ia-section');host.id='educationPsykoReference';
    const heading=el('h2','Psykoakademiets vurderingsprogram');
    const back=el('a','Til Utdanningsuniversetet');back.href='fagverk-forside.html?education=1';
    const status=el('p','Laster faglig oversikt …');status.setAttribute('role','status');
    const notice=el('p','Selvstendig fagprogram med utkast til vurderinger. Ingen privat refleksjon, selvtest, klinisk vurdering eller resultat synkroniseres. Ingen sertifisering eller autorisasjon.');
    const grid=el('div','','fagverk-learning-grid');host.append(heading,back,status,notice,grid);article.prepend(host);
    try{
      const [data,registry]=await Promise.all([read('data/education/psyko_academic_reference_v1.json'),read('data/fagverk/fagverk_registry.json')]);
      const p=data.policy;
      if(data.schema!=='history_go_psyko_academic_reference_v1'||data.status!=='reference_preview_only'||data.institutionId!=='psykologi'||
        !p||['externalLaunchEnabled','automaticDataTransfer','privateReflectionIncluded','persistenceEnabled','certificationEnabled','clinicalAuthorization'].some(k=>p[k]!==false)||
        data.editorialStatus!=='draft_not_independently_reviewed')throw Error('Ugyldig ressurskontrakt');
      const chapters=registry.subjects?.psykologi?.chapters;
      if(!Array.isArray(chapters)||data.chapters?.length!==chapters.length||new Set(data.chapters.map(x=>x.id)).size!==chapters.length)throw Error('Kapittelregisteret er endret');
      let modules=0,exams=0,advanced=0;
      for(const row of data.chapters){
        const canonical=chapters.find(x=>x.id===row.id);
        if(!canonical||canonical.title!==row.title||!Array.isArray(row.moduleIds)||!Array.isArray(row.advancedStudyIds)||!Number.isInteger(row.examQuestionCount)||row.examQuestionCount<1)throw Error('Ugyldig kapittel');
        const card=el('article','','fagverk-learning-card');
        const link=el('a','Les eksisterende fagkapittel →');link.href='fagverk.html?subject=psykologi&chapter='+encodeURIComponent(row.id);
        card.append(el('h3',row.title),el('p',row.moduleIds.length+' moduler · '+row.examQuestionCount+' kapittelspørsmål · '+row.advancedStudyIds.length+' fordypninger'),link);grid.appendChild(card);
        modules+=row.moduleIds.length;exams+=row.examQuestionCount;advanced+=row.advancedStudyIds.length;
      }
      if(modules!==data.counts.modules||exams!==data.counts.byType.exams||advanced!==data.counts.advancedStudies)throw Error('Ressurstall samsvarer ikke');
      status.textContent=modules+' moduler · '+data.counts.exams+' kapitteltester · '+advanced+' fordypninger · '+data.counts.academicAssessmentOccurrences+' faglige vurderingsoppføringer (ikke unike eller ferdig sertifiserte). Ekstern oppstart er ikke aktivert.';
    }catch(error){grid.replaceChildren();status.textContent='Oversikten kunne ikke lastes: '+error.message;}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(window);
