// Explicit test-only panel in Min dag. All values derived from the isolated engine.
import {createSocietyPreview,advanceSocietyPreview,societyPreviewView} from '../ai/society-preview.mjs';
const money=n=>new Intl.NumberFormat('nb-NO',{style:'currency',currency:'NOK',maximumFractionDigits:2}).format(n/100);
const places={home:'Hjem',park:'Park',workshop:'Arbeidsplass'};
const activities={'meal-breakfast':'Frokost','meal-lunch':'Lunsj','meal-dinner':'Middag',walk:'Tur',rest:'Hvile',work:'Arbeid'};
export function mountSocietyPilot(doc){
 const panel=doc?.getElementById('civiLifestorySection');
 if(!panel||doc.getElementById('civiSocietyPreview'))return false;
 let state=null;
 const el=(tag,text,parent)=>{const e=doc.createElement(tag);if(text!==null)e.textContent=text;parent.appendChild(e);return e;};
 const section=el('section',null,panel);section.id='civiSocietyPreview';section.setAttribute('aria-label','Samfunnssimulering – testpilot');
 el('h3','Samfunnssimulering – testpilot',section);
 el('p','12 fiktive testpersoner med egne budsjetter, måltider, arbeid og fritid. Testpriser og en separat klokke; ingen kobling til spilleren eller de kanoniske innbyggerne. Tilstanden slettes ved omlasting.',section);
 const controls=el('div',null,section),feedback=el('p','Pilot ikke startet.',section);feedback.setAttribute('role','status');
 const output=el('div',null,section);
 const button=(label,action)=>{const b=el('button',label,controls);b.type='button';b.className='civi-btn secondary';b.addEventListener('click',action);return b;};
 const start=button('Start testpilot',()=>run(()=>createSocietyPreview()));
 const two=button('Simuler 2 timer',()=>run(()=>advanceSocietyPreview(state,120)));
 const day=button('Simuler 1 døgn',()=>run(()=>advanceSocietyPreview(state,1440)));
 two.disabled=day.disabled=true;
 function run(next){
  try{
   const candidate=next(),v=societyPreviewView(candidate);state=candidate;
   output.replaceChildren();
   const min=v.minute%1440,time=String(Math.floor(min/60)).padStart(2,'0')+':'+String(min%60).padStart(2,'0');
   el('h4','Dag '+(Math.floor(v.minute/1440)+1)+' kl. '+time,output);
   const stats=el('dl',null,output);
   for(const [label,value] of [['Innbyggere',v.population],['Opptjent lønn',money(v.earnedOre)],['Utbetalt lønn',money(v.paidWagesOre)],['Kontantbeholdning',money(v.cashOre)],['Registrert forbruk',money(v.spentOre)],['Fullførte aktiviteter',v.completedEvents],['Avstemte regnskap',v.accountCount-v.ledgerErrors+'/'+v.accountCount]]){el('dt',label,stats);el('dd',String(value),stats);}
   const list=el('ul',null,output);
   for(const x of v.people){const location=x.status==='travelling'?'På reise':places[x.placeId]??'Ukjent sted';const activity=x.activity?activities[x.activity]??x.activity:x.status==='idle'?'Ingen aktiv økt':'På reise';el('li',x.id.replace('npc:preview-','Testperson ')+' · '+location+' · '+activity+' · '+money(x.balanceOre)+' · sult '+x.hunger+'/100 · tretthet '+x.fatigue+'/100',list);}
   feedback.textContent='Simulert tilstand oppdatert. Ingen endring i spillerens spill.';
   start.disabled=true;two.disabled=v.minute+120>30*1440;day.disabled=v.minute+1440>30*1440;
  }catch(error){feedback.textContent='Testpiloten kunne ikke oppdateres. Forrige tilstand er bevart.';console.warn('[CivicationSocietyPilot]',error);}
 }
 return true;
}
