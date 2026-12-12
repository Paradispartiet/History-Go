function normalize(value){return String(value??"").normalize("NFC").toLocaleLowerCase("nb").trim().replace(/\s+/g," ");}

export function searchAtlas(data,{view="articles",query="",subject="",itemId="",limit=30,page=0}={}){const words=normalize(query).split(/\s+/).filter(Boolean);const source=view==="candidates"?data.candidates:view==="multi"?data.multi:view==="patterns"?(data.patterns??[]):view==="research"?(data.research?.categories??[]).flatMap(c=>c.proposals.map(p=>({...p,category_id:c.id,category_label:c.label,subjects:[c.id]}))):data.articles;const matches=source.filter(item=>{if(itemId&&item.id!==itemId)return false;const subjects=item.subjects??item.source_refs?.map(ref=>ref.path.includes("/by_conflicts")?"by":ref.path.includes("/naeringsliv_conflicts")?"naeringsliv":"")??[];if(subject&&!subjects.includes(subject))return false;const str=normalize([...(item.poles??[]),...((item.wordings??[]).flatMap(w=>w.forms)),...(item.forms??[]),item.title,item.category_label,item.meaning,item.example,item.nuance,item.analysis_question,item.relation_type,item.kind].filter(Boolean).join(" "));return words.every(w=>str.includes(w));});const size=Math.max(1,Math.min(60,Math.floor(limit)||30));const pages=Math.max(1,Math.ceil(matches.length/size));const current=Math.min(pages-1,Math.max(0,Math.floor(page)||0));return {total:matches.length,pages,page:current,items:matches.slice(current*size,(current+1)*size)};}

export function relatedAtlasItems(data,item){const all=[...data.articles,...(data.patterns??[])];const direct=new Set(item.related_article_ids??[]);return all.filter(other=>other.id!==item.id&&(direct.has(other.id)||(other.related_article_ids??[]).includes(item.id)));}

export function quizResult(questions,answers){return {answered:questions.filter((q,i)=>Number.isInteger(answers[i])&&answers[i]>=0&&answers[i]<q.options.length).length,correct:questions.filter((q,i)=>answers[i]===q.correct_index).length,total:questions.length};}

async function init(){
 if(!document.getElementById("atlas"))return;
 if(!(await window.HGLoginGate?.ready))return;
 const $=id=>document.getElementById(id);
 const status=$("status"),controls=$("controls"),list=$("results"),query=$("query"),view=$("view"),subject=$("subject"),previous=$("prev"),next=$("next"),pageLabel=$("pageLabel"),quiz=$("quiz"),clearSelection=$("clearSelection");
 let data;try{const response=await fetch(new URL("../../data/leksikon/sprak/dikotomiatlas/preview.json",import.meta.url));if(!response.ok)throw Error("HTTP "+response.status);data=await response.json();if(data.schema!=="sprakleksikon_dikotomiatlas_v1"||!Array.isArray(data.articles)||!Array.isArray(data.candidates)||!Array.isArray(data.multi))throw Error("Ugyldig datasett");}catch(error){status.textContent="Dikotomiatlaset kunne ikke lastes. Last siden på nytt for å prøve igjen.";return;}
 const el=(tag,txt,cls)=>{const x=document.createElement(tag);if(txt!==undefined)x.textContent=txt;if(cls)x.className=cls;return x};
 const field=(parent,label,value)=>{if(!value)return;const p=el("p");p.append(el("strong",label+": "),document.createTextNode(value));parent.append(p)};
 const types={kontraer:"Kontrær motsetning",alternativ:"Alternativ",kombinasjon:"Kombinasjon",dobbel_nektelse:"Dobbel nektelse",inkluderende_alternativ:"Inkluderende alternativ",utvidelse:"Utvidelse",korrigerende_kontrast:"Korrigerende kontrast",avveining:"Avveining",lojalitetspress:"Lojalitetspress",betinget_todeling:"Betinget todeling",antatt_avveining:"Antatt avveining",lukking_av_alternativer:"Lukking av alternativer",gradert_sammenheng:"Gradert sammenheng",gradert_antonymi:"Gradert antonymi",komplementaritet:"Komplementaritet",kontradiktorisk:"Kontradiktorisk motsetning",konvers:"Konvers relasjon",reversiv:"Reversiv relasjon",kontekstavhengig:"Kontekstavhengig motsetning",mulig_falsk_dikotomi:"Mulig falsk dikotomi",absoluttering:"Absoluttering",ambivalens:"Ambivalens",gruppeinndeling:"Gruppeinndeling",asymmetrisk_motsetning:"Asymmetrisk motsetning",filosofisk_problem:"Filosofisk problem",dialektisk_spenning:"Dialektisk spenning",analytisk_skille:"Analytisk skille",praktisk_konflikt:"Praktisk konflikt",institusjonell_spenning:"Institusjonell spenning",normativ_spenning:"Normativ spenning",relasjonell_spenning:"Relasjonell spenning",erkjennelsesskille:"Erkjennelsesskille",temporal_spenning:"Tidsmessig spenning",okonomisk_spenning:"Økonomisk spenning",funksjonell_spenning:"Funksjonell spenning",planleggingsspenning:"Planleggingsspenning",fordelingskonflikt:"Fordelingskonflikt",arealkonflikt:"Arealkonflikt",interessekonflikt:"Interessekonflikt",estetisk_spenning:"Estetisk spenning",temporal_interessekonflikt:"Tidsmessig interessekonflikt",arbeidsmiljokonflikt:"Arbeidsmiljøkonflikt"};
 function resetSubjects(){
  subject.replaceChildren();const all=el("option",view.value==="research"?"Alle kategorier":"Alle fagområder");all.value="";subject.append(all);
  const labels=view.value==="research"?Object.fromEntries((data.research?.categories??[]).map(c=>[c.id,c.label])):data.subject_labels;
  for(const [id,label] of Object.entries(labels)){const o=el("option",label);o.value=id;subject.append(o)}
 }
 resetSubjects();
 let page=0,selectedId="";
 function render(){
  subject.disabled=view.value==="multi"||view.value==="patterns";
  const result=searchAtlas(data,{view:view.value,query:query.value,subject:subject.disabled?"":subject.value,itemId:selectedId,page});page=result.page;
  clearSelection.hidden=!selectedId;
  status.textContent=result.total.toLocaleString("nb-NO")+" treff"+(view.value==="research"?" · Rekonstruksjon; originalens eksakte ordlyd er ikke gjenfunnet.":"");list.replaceChildren();
  for(const item of result.items){
   const card=el("article",undefined,"entry");card.append(el("h2",item.title??(item.poles??item.forms??[]).join(" – ")));
   if(view.value==="articles"||view.value==="patterns"){
    card.append(el("p",item.kind==="meta"?"Meta-dikotomi · Redaksjonelt utkast":(types[item.relation_type]??item.relation_type??"Motsetningsforhold")+" · Redaksjonelt utkast","muted"));
    field(card,"Betydning",item.meaning);field(card,"Konstruert språkeksempel",item.example);field(card,"Nyanser",item.nuance);field(card,"Analysespørsmål",item.analysis_question);
    const detail=el("details");detail.append(el("summary","Proveniens"));
    if(item.source_refs?.length){for(const ref of item.source_refs)detail.append(el("p",ref.tier_label+" · "+ref.path+" · "+ref.field));}
    else if(item.kind==="meta")detail.append(el("p","Gjenfunnet meta-etikett fra tidligere samtalesammendrag. Original fulltekst er ikke verifisert."));
    if(item.external_sources?.length){
     detail.append(el("p","Faglig rammeverk for redaksjonell analyse; eksemplene er konstruert."));
     for(const source of item.external_sources){const p=el("p");const link=el("a",source.title);try{const url=new URL(source.url);if(url.protocol!=="https:")continue;link.href=url.href;link.target="_blank";link.rel="noopener noreferrer";p.append(link);detail.append(p);}catch{}}
    }
    field(card,"Fagområder",item.subjects?.map(s=>data.subject_labels[s]??s).join(", "));
    if(item.candidate_links?.length)field(detail,"Beslektet kandidat-ID",item.candidate_links.join(", "));
    field(detail,"Redaksjonell kilde",item.editorial_source);card.append(detail);
    const related=relatedAtlasItems(data,item);
    if(related.length){
     const nav=el("div",undefined,"related-articles");nav.append(el("h3","Beslektede oppføringer"));
     for(const target of related){const button=el("button",target.title??target.poles.join(" – "));button.type="button";button.addEventListener("click",()=>{view.value=target.kind==="pattern"?"patterns":"articles";resetSubjects();query.value="";selectedId=target.id;page=0;render();status.scrollIntoView({block:"start"});clearSelection.focus();});nav.append(button);}
     card.append(nav);
    }
   }else if(view.value==="research"){
    card.append(el("p","Ny redaksjonell rekonstruksjon – ikke original ordlyd","muted"));
    field(card,"Kategori",item.category_label);
    field(card,"Kandidatkobling",item.candidate_id??"Ingen eksakt ordlydskobling");
    field(card,"Artikkelkobling",item.article_id??"Ingen eksakt artikkelkobling");
   }else{
    card.append(el("p","Uklassifisert forskningskandidat – ikke en godkjent dikotomi","muted"));
    field(card,"Registrerte formuleringer",(item.wordings?.flatMap(w=>w.forms)??item.forms??[]).join("; "));
    field(card,"Fagområder",item.subjects?.map(s=>data.subject_labels[s]??s).join(", "));
    field(card,"Forekomster i kildematerialet",String(item.occurrences));field(card,"Kandidat-ID",item.id);
   }
   list.append(card);
  }
  if(!result.total)list.append(el("p","Ingen treff. Prøv et annet ord eller fjern fagfilteret."));
  previous.disabled=page===0;next.disabled=page>=result.pages-1;pageLabel.textContent=(page+1)+" av "+result.pages;
 }
 const reset=()=>{selectedId="";page=0;render()};
 clearSelection.addEventListener("click",reset);
 query.addEventListener("input",reset);view.addEventListener("change",()=>{resetSubjects();reset()});subject.addEventListener("change",reset);previous.addEventListener("click",()=>{page--;render();list.scrollIntoView({block:"start"})});next.addEventListener("click",()=>{page++;render();list.scrollIntoView({block:"start"})});
 const questions=data.quiz?.questions??[];
 const quizIntro=quiz.querySelector("p");if(quizIntro)quizIntro.textContent=questions.length.toLocaleString("nb-NO")+" flervalgsspørsmål med forklaring. Øvingen gir ingen formell sertifisering.";const answers=[];const feedback=el("div",undefined,"muted");feedback.setAttribute("aria-live","polite");const form=el("form");
 questions.forEach((q,i)=>{const fs=el("fieldset");fs.append(el("legend",(i+1)+". "+q.prompt));q.options.forEach((option,k)=>{const label=el("label");const radio=el("input");radio.type="radio";radio.name="q"+i;radio.value=String(k);radio.addEventListener("change",()=>{answers[i]=k;feedback.textContent="";});label.append(radio,document.createTextNode(option));fs.append(label)});form.append(fs)});
 const check=el("button","Kontroller svar");check.type="submit";form.append(check,feedback);
 form.addEventListener("submit",event=>{event.preventDefault();const result=quizResult(questions,answers);if(result.answered!==result.total){feedback.textContent="Svar på alle spørsmål først ("+result.answered+"/"+result.total+").";return;}feedback.textContent=result.correct+" av "+result.total+" riktige. Dette er en øvingstest; den gir ikke sertifisering.";const explanations=el("ol");questions.forEach((q,i)=>{explanations.append(el("li",(answers[i]===q.correct_index?"Riktig. ":"Feil. Riktig svar: "+q.options[q.correct_index]+". ")+q.explanation))});feedback.append(explanations)});
 quiz.append(form);controls.hidden=false;quiz.hidden=false;render();
}
if(typeof document!=="undefined")init();
