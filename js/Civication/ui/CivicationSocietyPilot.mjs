// Explicit test-only panel in Min dag. All values derived from the isolated engine.
import {createSocietyPreview,advanceSocietyPreview,societyPreviewView} from '../ai/society-preview.mjs';
const money=n=>new Intl.NumberFormat('nb-NO',{style:'currency',currency:'NOK',maximumFractionDigits:2}).format(n/100);
const places={home:'Hjem',park:'Park',workshop:'Arbeidsplass'};
const activities={'meal-breakfast':'Frokost','meal-lunch':'Lunsj','meal-dinner':'Middag',walk:'Tur',rest:'Hvile',work:'Arbeid'};
const clock=minute=>String(Math.floor((minute%1440)/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
const legStatus={pending:'Planlagt',active:'Pågår',completed:'Fullført'};
export function mountSocietyPilot(doc){
 const panel=doc?.getElementById('civiLifestorySection');
 if(!panel||doc.getElementById('civiSocietyPreview'))return false;
 let state=null,worker=null,pending=false,requestId=0,lastMinute=null,automatic=false;
 if(typeof Worker==='function'){
  try{worker=new Worker(new URL('../ai/society-preview-worker.mjs',import.meta.url),{type:'module'});}catch(error){console.warn('[CivicationSocietyPilot worker]',error);}
 }
 const el=(tag,text,parent)=>{const e=doc.createElement(tag);if(text!==null)e.textContent=text;parent.appendChild(e);return e;};
 const section=el('section',null,panel);section.id='civiSocietyPreview';section.setAttribute('aria-label','Samfunnssimulering – testpilot');
 el('h3','Samfunnssimulering – testpilot',section);
 el('p','Velg 12 eller 108 fiktive testpersoner med egne budsjetter, måltider, arbeid og fritid. Testpriser og en separat klokke; ingen kobling til spilleren eller de kanoniske innbyggerne. Tilstanden slettes ved omlasting.',section);
 const controls=el('div',null,section),feedback=el('p','Pilot ikke startet.',section);feedback.setAttribute('role','status');
 const output=el('div',null,section);
 const button=(label,action)=>{const b=el('button',label,controls);b.type='button';b.className='civi-btn secondary';b.addEventListener('click',action);return b;};
 const start=button('Start med 12 innbyggere',()=>dispatch('start',12));
 const two=button('Simuler 2 timer',()=>dispatch('advance',120));
 const day=button('Simuler 1 døgn',()=>dispatch('advance',1440));
 const large=button('Start med 108 innbyggere',()=>dispatch('start',108));
 const auto=button('Simuler frem til dag 30',()=>{if(!worker||pending||lastMinute===null)return;automatic=true;continueAutomatic();});
 const pause=button('Pause etter pågående døgn',()=>{automatic=false;controlsForMinute();feedback.textContent=pending?'Stopper etter pågående døgn.':'Automatisk simulering satt på pause.';});
 two.disabled=day.disabled=auto.disabled=pause.disabled=true;
 function continueAutomatic(){
  if(!automatic||pending)return;
  if(lastMinute>=30*1440){automatic=false;controlsForMinute();return;}
  dispatch('advance',Math.min(1440,30*1440-lastMinute));
 }
 function controlsForMinute(){
  start.disabled=large.disabled=pending||lastMinute!==null;
  two.disabled=pending||lastMinute===null||lastMinute+120>30*1440;
  day.disabled=pending||lastMinute===null||lastMinute+1440>30*1440;
  auto.disabled=!worker||pending||automatic||lastMinute===null||lastMinute>=30*1440;
  pause.disabled=!automatic;
 }
 function fail(error){automatic=false;pending=false;controlsForMinute();feedback.textContent='Testpiloten kunne ikke oppdateres. Forrige visning er bevart.';console.warn('[CivicationSocietyPilot]',error);}
 function dispatch(action,value){
  if(pending)return;
  if(!worker){
   try{const candidate=action==='start'?createSocietyPreview(value):advanceSocietyPreview(state,value);const v=societyPreviewView(candidate);state=candidate;render(v);}catch(error){fail(error);}return;
  }
  pending=true;controlsForMinute();feedback.textContent=automatic?'Automatisk simulering: '+Math.floor(lastMinute/1440)+' av 30 døgn fullført.':'Simulerer – du kan fortsatt bruke resten av siden.';
  try{worker.postMessage({id:++requestId,action,...(action==='start'?{count:value}:{minutes:value})});}catch(error){fail(error);}
 }
 if(worker){
  worker.addEventListener('message',({data})=>{if(!pending||data?.id!==requestId)return;if(!data.ok){fail(data.error);return;}try{render(data.view);if(automatic)setTimeout(continueAutomatic,0);}catch(error){fail(error);}});
  worker.addEventListener('error',error=>{worker.terminate();worker=null;automatic=false;pending=false;lastMinute=null;output.replaceChildren();controlsForMinute();feedback.textContent='Simuleringstråden stoppet. Start en ny testpilot.';console.warn('[CivicationSocietyPilot worker]',error);});
 }
 function render(v){
   output.replaceChildren();
   el('h4',v.minute===30*1440?'30 simulerte døgn fullført':'Dag '+(Math.floor(v.minute/1440)+1)+' kl. '+clock(v.minute),output);
   const stats=el('dl',null,output);
   for(const [label,value] of [['Innbyggere',v.population],['Opptjent lønn',money(v.earnedOre)],['Utbetalt lønn',money(v.paidWagesOre)],['Kontantbeholdning',money(v.cashOre)],['Registrert forbruk',money(v.spentOre)],['Fullførte aktiviteter',v.completedEvents],['Avstemte regnskap',v.accountCount-v.ledgerErrors+'/'+v.accountCount]]){el('dt',label,stats);el('dd',String(value),stats);}
   el('h4','Samfunnet akkurat nå',output);
   const occupancy=el('div',null,output);
   const groups=new Map(Object.keys(places).map(id=>[id,[]]));
   const travellers=[];
   for(const person of v.people){
    if(person.status==='travelling')travellers.push(person);
    else{const key=person.placeId??'unknown';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(person);}
   }
   for(const [id,residents] of groups){
    const group=el('details',null,occupancy);
    el('summary',(places[id]??'Ukjent sted')+' · '+residents.length+' innbyggere',group);
    for(const person of residents)el('p',person.id.replace('npc:preview-','Testperson ')+' · '+(activities[person.activity]??'Ingen aktiv økt'),group);
   }
   const journeys=el('details',null,occupancy);
   el('summary','På reise · '+travellers.length+' innbyggere',journeys);
   for(const person of travellers){
    const j=person.journey;
    const label=person.id.replace('npc:preview-','Testperson ');
    el('p',j?label+' · '+(places[j.from]??j.from)+' → '+(places[j.to]??j.to)+' · '+Math.round(j.progress*100)+' % · ankomst '+clock(j.end):label+' · På reise',journeys);
   }
   el('h4','Innbyggere',output);
   el('p','Åpne et karakterkort for aktivitetsoversikten for dag '+(v.activityDay+1)+'.',output);
   const list=el('div',null,output);
   for(const x of v.people){
    const location=x.status==='travelling'?'På reise':places[x.placeId]??'Ukjent sted';
    const activity=x.activity?activities[x.activity]??x.activity:x.status==='idle'?'Ingen aktiv økt':'På reise';
    const card=el('details',null,list);card.className='civi-society-character';
    el('summary',x.id.replace('npc:preview-','Testperson ')+' · '+location+' · '+activity,card);
    const info=el('dl',null,card);
    for(const [label,value] of [['Saldo',money(x.balanceOre)],['Sult',x.hunger+'/100'],['Tretthet',x.fatigue+'/100']]){el('dt',label,info);el('dd',value,info);}
    el('h5','Dag '+(v.activityDay+1)+' – registrerte aktiviteter',card);
    if(!x.dayActivities.length)el('p','Ingen registrerte aktiviteter for denne dagen.',card);
    else{
     const agenda=el('ol',null,card);
     for(const leg of x.dayActivities){
      const label=leg.type==='event'?(activities[leg.eventId]??leg.eventId??'Aktivitet'):'Reise: '+(places[leg.from]??leg.from)+' – '+(places[leg.to]??leg.to);
      const timing=clock(leg.start)+'–'+(leg.end%1440===0&&leg.end>leg.start?'24:00':clock(leg.end));
      el('li',timing+' · '+label+' · '+(legStatus[leg.status]??leg.status)+' · '+money(leg.priceOre),agenda);
     }
    }
   }
   feedback.textContent='Simulert tilstand oppdatert. Ingen endring i spillerens spill.';
   lastMinute=v.minute;pending=false;controlsForMinute();
 }
 return true;
}
