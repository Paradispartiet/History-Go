// @ts-nocheck
// Read original audited chapter tests; do not copy, award or persist their scores.
(function (global) {
  'use strict';
  const params = new URLSearchParams(global.location.search);
  const subject = params.get('subject');
  if (params.get('chapterPractice') !== '1' || !['helse','utdanning'].includes(subject)) return;
  const read = async path => {
    const response = await fetch(path, {cache:'no-store'});
    if (!response.ok) throw Error('Kunne ikke laste kapitteltesten');
    return response.json();
  };
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  function validate(meta, pack) {
    const schema = subject === 'helse' ? 'history_go_fagverk_health_chapter_assessment_v1' : 'history_go_fagverk_education_chapter_assessment_v1';
    if (pack.schema !== schema || pack.status !== 'audited' || pack.subject_id !== subject ||
        pack.chapter_id !== meta.id || !Array.isArray(pack.questions) || pack.questions.length !== 8 ||
        JSON.stringify(pack.questions.map(q=>q.id)) !== JSON.stringify(meta.questionIds) ||
        !pack.questions.every(q=>typeof q.question==='string' && q.question.trim() &&
          Array.isArray(q.options) && q.options.length===4 && q.options.every(x=>typeof x==='string'&&x.trim()) &&
          new Set(q.options).size===4 && Number.isInteger(q.answerIndex) && q.answer===q.options[q.answerIndex] &&
          meta.topicIds.includes(q.emne_id) && q.claim_id && Array.isArray(q.source) && q.source.length &&
          q.source.every(x=>typeof x==='string'&&x.trim()) && typeof q.knowledge==='string' && q.knowledge.trim() &&
          (subject==='helse'?q.safety_mode==='general_non_individualizing':q.learner_typing===false)))
      throw Error('Kapitteltesten oppfyller ikke vurderingskontrakten');
  }
  async function init() {
    const article=document.querySelector('.fagverk-article');
    if(!article)return;
    const host=el('section','','fagverk-ia-section');host.id='educationChapterPractice';
    const heading=el('h2','Kapitteltester');
    const back=el('a','Til Utdanningsuniversetet');back.href='fagverk-forside.html?education=1';
    const notice=el('p',subject==='helse'?'Generell medisinsk fagøving. Ikke individuell diagnostikk, behandling eller autorisasjon. Resultater lagres ikke.':'Generell pedagogisk fagøving. Ingen lærerautorisasjon, elevdiagnose eller sertifisering. Resultater lagres ikke.');
    const status=el('p','Laster kapitteltester …');status.setAttribute('role','status');
    const list=el('div','','fagverk-learning-grid');
    const review=el('section');review.setAttribute('aria-live','polite');
    host.append(heading,back,notice,status,list,review);article.prepend(host);
    let busy=false, generation=0;
    const reset=()=>{generation++;review.replaceChildren();status.textContent='Velg kapitteltest';};
    global.addEventListener('aha:auth-ready',reset);
    global.addEventListener('pageshow',e=>{if(e.persisted)reset();});
    global.addEventListener('storage',e=>{if(e.key==='aha_profile_id'||e.key==='historygo_cloud_owner_v1'||/^sb-.*-auth-token$/.test(e.key||''))reset();});
    try {
      const [catalog,registry]=await Promise.all([read('data/education/education_chapter_practice_v1.json'),read('data/fagverk/fagverk_registry.json')]);
      if(catalog.schema!=='history_go_education_chapter_practice_v1'||catalog.status!=='preview_only'||catalog.certificationEnabled!==false||catalog.persistenceEnabled!==false)throw Error('Ugyldig vurderingsregister');
      const chapters=catalog.subjects.find(x=>x.subject===subject)?.chapters;
      const canonical=registry.subjects?.[subject]?.chapters;
      if(!Array.isArray(chapters)||!Array.isArray(canonical)||chapters.length!==canonical.length||
        new Set(chapters.map(x=>x.id)).size!==chapters.length||typeof global.QuizEngine?.startChapterPractice!=='function')throw Error('Kapittelregisteret er ufullstendig');
      for(const meta of chapters){
        const chapter=canonical.find(x=>x.id===meta.id);
        if(!chapter||meta.file!==chapter.assessmentFile||meta.title!==chapter.title||
          meta.file!=='data/fagverk/'+subject+'/'+meta.id+'/assessment.json'||!/^[-a-z0-9]+$/.test(meta.id)||
          JSON.stringify(meta.topicIds)!==JSON.stringify(chapter.emne_ids)||
          meta.questionIds?.length!==8||new Set(meta.questionIds).size!==8)throw Error('Kapittelidentiteten er endret');
        const card=el('article','','fagverk-learning-card');
        const title=el('h3',meta.title);
        const detail=el('p','8 flervalg · kapitteløving');
        const link=el('a','Les kapittelet →');link.href='fagverk.html?subject='+encodeURIComponent(subject)+'&chapter='+encodeURIComponent(meta.id);
        const button=el('button','Start kapitteltest');button.type='button';button.setAttribute('aria-label','Start kapitteltest: '+meta.title);
        button.addEventListener('click',async()=>{
          if(busy)return;busy=true;button.disabled=true;const attempt=++generation;
          review.replaceChildren();status.textContent='Laster '+meta.title+' …';
          try{
            const pack=await read(meta.file);validate(meta,pack);
            if(attempt!==generation)return;
            const started=global.QuizEngine.startChapterPractice(meta.title,meta.id,pack.questions,(correct,total)=>{
              if(attempt!==generation)return;
              review.replaceChildren();
              review.appendChild(el('h3',meta.title+' · '+correct+'/'+total+' riktige'));
              review.appendChild(el('p','Fagøving, ikke sertifisering. Les forklaringer og kildereferanser.'));
              for(const q of pack.questions){
                const entry=el('article');entry.append(el('h4',q.question),el('p','Riktig svar: '+q.answer),el('p',q.knowledge),el('p','Kildereferanser: '+q.source.join(' · ')));
                review.appendChild(entry);
              }
              status.textContent='Kapitteltest fullført';review.scrollIntoView?.({block:'start'});
            });
            status.textContent=started?'Kapitteltest åpnet':'Kapitteltesten kunne ikke åpnes';
          }catch(error){if(attempt===generation)status.textContent='Kapitteltesten kunne ikke åpnes: '+error.message;}
          finally{busy=false;button.disabled=false;}
        });
        card.append(title,detail,link,button);list.appendChild(card);
      }
      status.textContent=chapters.length+' kapitteltester · '+chapters.length*8+' flervalgsoppgaver';
    }catch(error){list.replaceChildren();status.textContent='Kapitteloversikten kunne ikke lastes: '+error.message;}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(window);
