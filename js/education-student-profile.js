// @ts-nocheck
// Read-only student view over the existing owner-verified learning log.
(function (global) {
  'use strict';
  if (new URLSearchParams(global.location.search).get('education') !== '1') return;
  const read = async path => {
    const res = await fetch(path, {cache:'no-store'});
    if (!res.ok) throw Error('Kunne ikke laste studieoversikten');
    return res.json();
  };
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const key = (subject, set) => subject + '::' + set;
  async function loadCatalog() {
    const [registry, contract, manifest] = await Promise.all([
      read('data/education/institution_registry_v1.json'),
      read('data/education/education_assessment_contract_v1.json'),
      read('data/quiz/manifest.json')
    ]);
    const roots = registry.institutions;
    const rows = contract.assessment?.packages;
    if (registry.schema !== 'history_go_education_institutions_v1' ||
        !Array.isArray(roots) || roots.length !== 19 || new Set(roots.map(x=>x.id)).size !== 19 ||
        roots.some(x=>!x.name || !/^[a-z_]+$/.test(x.id)) ||
        contract.schema !== 'history_go_education_assessment_contract_v1' ||
        contract.activation !== 'none' || contract.policy?.certificationEnabled !== false ||
        contract.policy?.noAutomaticAward !== true || contract.policy?.newProgressStorage !== false ||
        !Array.isArray(rows)) throw Error('Ugyldig studieavtale');
    const active = manifest.subjectPackages.filter(x=>x.status === 'active' && x.packageKind === 'subject_pathway');
    if (active.length !== rows.length || new Set(rows.map(x=>x.subjectId)).size !== rows.length) throw Error('Vurderingsregisteret er ikke avstemt');
    const items = new Map();
    const packages = await Promise.all(rows.map(async row => {
      const entry = active.find(x=>x.subjectId === row.subjectId);
      if (!entry || entry.file !== row.file || (entry.parentSubjectId || entry.subjectId) !== row.institutionId ||
          !roots.some(x=>x.id===row.institutionId) || row.certificationEnabled !== false ||
          row.currentEngineStatusGatePass !== true || !/^data\/quiz\/[a-z_]+\/[a-z0-9_]+\.json$/.test(entry.file)) throw Error('Ugyldig fagpakke');
      const pack = await read(entry.file);
      if (pack.subject_id !== row.subjectId || pack.package_kind !== 'subject_pathway' ||
          !['canonical','pilot_active'].includes(pack.status) || !Array.isArray(pack.sets) ||
          pack.sets.length !== row.sets.length) throw Error('Fagpakken har endret seg');
      return {row,pack};
    }));
    for (const {row,pack} of packages) {
      for (const set of pack.sets) {
        const indexed = row.sets.find(x=>x.id===set.set_id);
        const id = key(row.subjectId,set.set_id);
        const qids = set.questions?.map(x=>x.id);
        if (!indexed || items.has(id) || !set.title || indexed.targetId !== set.targetId ||
            !Array.isArray(qids) || qids.length !== 5 || new Set(qids).size !== 5 ||
            JSON.stringify(qids) !== JSON.stringify(indexed.questionIds) ||
            set.completion_rule?.minimum_correct !== 4 || set.completion_rule?.source_trace_required_for_mastery !== true)
          throw Error('Fagforløpet har endret vurderingsgrunnlag');
        items.set(id,{root:row.institutionId,subject:row.subjectId,setId:set.set_id,title:set.title,qids});
      }
    }
    return {roots,items};
  }
  async function init() {
    const host = document.getElementById('educationStudentProfile');
    if (!host) return;
    const title = el('h2','Min studieprofil'); title.id='educationStudentTitle';
    const back = el('a','Til Utdanningsuniversetet'); back.href='fagverk-forside.html?education=1';
    const status = el('p','Laster studieoversikt …'); status.setAttribute('role','status');
    const grid = el('div','','education-student-grid');
    const historyTitle = el('h3','Siste lagrede øvingsforsøk');
    const history = el('ol','','education-student-history');
    const notice = el('p','Bestått faktadel er ikke full faglig mestring. Ingen sertifisering utstedes. Oversikten viser kontobundne øvinger i den eksisterende læringsloggen, ikke bekreftet skysynkronisering.');
    host.append(title,back,status,notice,grid,historyTitle,history);
    host.hidden=false;
    let generation=0;
    let catalog;
    const log=global.HGLearningLog;
    const clear=()=>{
      generation++;
      grid.replaceChildren();
      history.replaceChildren();
      status.textContent='Kontoeierskap kontrolleres …';
    };
    async function refresh() {
      clear();
      const run=generation;
      try {
        catalog ||= await loadCatalog();
        const owner=await log?.verifyStudyOwner?.();
        const events=owner ? await log.getStudyPracticeHistory(owner) : null;
        if (run!==generation) return;
        const valid=(events||[]).filter(event=>{
          const item=catalog.items.get(key(event.subjectId,event.setId));
          return item && event.ownerId===owner && event.categoryId===item.root &&
            JSON.stringify(event.questionIds)===JSON.stringify(item.qids);
        });
        const best=new Map();
        for(const event of valid) {
          const id=key(event.subjectId,event.setId);
          best.set(id,Math.max(best.get(id)??0,event.correctCount));
        }
        if (!events) status.textContent='Kontohistorikk utilgjengelig. Fagforløpene kan fortsatt utforskes.';
        else status.textContent=best.size+' av '+catalog.items.size+' fagforløp øvd · '+
          [...best.values()].filter(x=>x>=4).length+' faktadeler bestått · '+valid.length+' lagrede forsøk';
        for(const root of catalog.roots) {
          const card=el('article');
          const setIds=[...catalog.items].filter(([,item])=>item.root===root.id).map(([id])=>id);
          const practiced=setIds.filter(id=>best.has(id)).length;
          const passed=setIds.filter(id=>(best.get(id)??-1)>=4).length;
          const head=el('h3',root.name);
          const desc=el('p',setIds.length ? (events ?
            practiced+'/'+setIds.length+' fagforløp øvd · '+passed+' faktadeler bestått' :
            setIds.length+' fagforløp · kontohistorikk utilgjengelig') :
            'Ingen felles fagforløp registrert ennå. Andre tester kan finnes.');
          const link=el('a',setIds.length?'Åpne fagforløp →':'Åpne faget →');
          link.href='fagverk.html?subject='+encodeURIComponent(root.id)+(setIds.length?'&education=1#educationPractice':'');
          card.append(head,desc,link);
          if (root.id === 'psykologi') {
            const resource=el('a','Se Psykoakademiets vurderingsprogram →');
            resource.href='fagverk.html?subject=psykologi&psykoReference=1#educationPsykoReference';
            card.append(el('p','Selvstendig fagprogram; ingen import av private resultater.'),resource);
          }
          if (['helse','utdanning'].includes(root.id)) {
            const chapterLink=el('a','Åpne kapitteltester →');
            chapterLink.href='fagverk.html?subject='+encodeURIComponent(root.id)+'&chapterPractice=1#educationChapterPractice';
            card.append(el('p','Egne kapitteltester: øving uten varig resultatlagring.'),chapterLink);
          }
          grid.appendChild(card);
        }
        for(const event of valid.slice().reverse().slice(0,20)) {
          const item=catalog.items.get(key(event.subjectId,event.setId));
          const li=el('li',item.title+' · '+event.correctCount+'/5 · '+(event.correctCount>=4?'Faktadel bestått':'Øving'));
          history.appendChild(li);
        }
        if(!valid.length) history.appendChild(el('li',events?'Ingen lagrede forsøk i gjeldende fagforløp.':'Historikk ikke tilgjengelig.'));
      } catch(error) {
        if(run!==generation) return;
        grid.replaceChildren(); history.replaceChildren();
        status.textContent='Studieoversikten kunne ikke lastes: '+error.message;
      }
    }
    global.addEventListener('aha:auth-ready',()=>void refresh());
    global.addEventListener('historygo:aha-readback',()=>void refresh());
    global.addEventListener('updateProfile',()=>void refresh());
    global.addEventListener('pageshow',event=>{if(event.persisted)void refresh();});
    global.addEventListener('storage',event=>{
      if(event.key==='historygo_cloud_owner_v1'||event.key==='aha_profile_id'||
        (typeof event.key==='string'&&/^sb-.*-auth-token$/.test(event.key))) clear();
      else if(event.key==='hg_learning_log_v1')void refresh();
    });
    await refresh();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})(window);
