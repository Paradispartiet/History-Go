// 8G-2: synthetic education and labor market. No external employment actions.
import {reserve,employmentWageAt} from './calendar-engine.mjs';
import {effectiveInterests} from './social-psychology.mjs';
const DAY=1440, own=(o,k)=>Object.prototype.hasOwnProperty.call(o??{},k),int=n=>Number.isSafeInteger(n)&&n>=0,cmp=(a,b)=>a<b?-1:a>b?1:0;
const str=x=>typeof x==='string'&&x.length>0;
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
function eligibleProfile(p){return p?.careerPolicy?.enabled===true;}
export function validateCareerCatalog(calendar,c){
 check(c&&Array.isArray(c.courses)&&Array.isArray(c.jobs),'Invalid career catalog');
 const ids=new Set(),certs=new Set();
 for(const q of c.courses){
  check(str(q.id)&&!ids.has(q.id)&&str(q.certificate)&&!certs.has(q.certificate)&&str(q.topicId)&&int(q.requiredMinutes)&&q.requiredMinutes>0&&Array.isArray(q.prerequisites)&&q.prerequisites.every(str),'Invalid course');
  const e=calendar.catalog[q.eventId];
  check(own(calendar.catalog,q.eventId)&&e.kind==='study'&&e.priceOre===0&&int(e.durationMinutes)&&e.durationMinutes>0&&e.durationMinutes<=120,'Invalid study event');
  check(Array.isArray(q.questions)&&q.questions.length>=4&&q.questions.every(x=>str(x.id)&&str(x.prompt)&&Array.isArray(x.options)&&x.options.length===3&&x.options.every(str)&&new Set(x.options).size===3&&int(x.correct)&&x.correct<3)&&new Set(q.questions.map(x=>x.id)).size===q.questions.length&&int(q.passCount)&&q.passCount>=Math.ceil(q.questions.length*.75)&&q.passCount<=q.questions.length,'Invalid multiple choice exam');
  ids.add(q.id);certs.add(q.certificate);
 }
 const known=new Set();
 for(const q of c.courses){check(q.prerequisites.every(x=>known.has(x)),'Prerequisites must precede course');known.add(q.certificate);}
 for(const j of c.jobs){
  check(str(j.id)&&!ids.has(j.id)&&int(j.positions)&&j.positions>0&&str(j.topicId)&&Array.isArray(j.requires)&&j.requires.length>0&&j.requires.every(x=>certs.has(x))&&int(j.wageOrePerHour)&&j.wageOrePerHour>0&&Array.isArray(j.weekdays)&&j.weekdays.length>0&&new Set(j.weekdays).size===j.weekdays.length&&j.weekdays.every(d=>int(d)&&d<7)&&int(j.startMinute)&&int(j.endMinute)&&j.startMinute<j.endMinute&&j.endMinute<=DAY&&int(j.opensDay),'Invalid job');
  const e=calendar.catalog[j.eventId];check(own(calendar.catalog,j.eventId)&&e.kind==='work'&&e.priceOre===0&&e.durationMinutes>0&&e.durationMinutes<=120&&e.durationMinutes<=j.endMinute-j.startMinute,'Invalid job event');
  ids.add(j.id);
 }
 const changes=c.marketChanges??[];check(Array.isArray(changes),'Invalid market changes');
 const seen=new Set();for(const x of changes){const k=JSON.stringify([x.jobId,x.day]);const j=c.jobs.find(j=>j.id===x.jobId);check(j&&int(x.day)&&x.day>=j.opensDay&&int(x.positions)&&!seen.has(k),'Invalid market change');seen.add(k);}
}
export function initializeCareer(s,catalog=null){
 if(s.career)return;
 const active=Object.entries(s.profiles).filter(([,p])=>eligibleProfile(p));
 if(!active.length){s.career={version:1,catalog:{courses:[],jobs:[]},actors:{},lastMarketDay:-1,hires:[],losses:[],marketHistory:[]};return;}
 check(s.synthetic===true,'Synthetic career only');validateCareerCatalog(s.calendar,catalog);
 const actors={};
 for(const [id,p] of active){
  check(own(s.economy.accounts,id)&&p.economyPolicy.work==null,'Career pilot requires initially unassigned household account');
  check(Number.isFinite(p.careerPolicy.aptitude)&&p.careerPolicy.aptitude>=0&&p.careerPolicy.aptitude<=1,'Invalid aptitude');
  Object.defineProperty(actors,id,{value:{certificates:[],progress:{},attempts:[],reservations:[],jobId:null,applications:[]},enumerable:true,writable:true,configurable:true});
 }
 s.career={version:1,catalog:structuredClone(catalog),actors,lastMarketDay:-1,hires:[],losses:[],marketHistory:[]};
}
function has(a,req){return req.every(c=>a.certificates.some(x=>x.certificate===c));}
function courseProgress(a,c){return own(a.progress,c.id)?a.progress[c.id]:0;}
function available(s,id){return s.calendar.agents[id].placeId!==null&&!s.calendar.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status));}
// Authored synthetic exam response model, deterministic and independent of reload timing.
// Aptitude and additional completed study increase success; unsuccessful answers are wrong options.
export function simulatedAnswers(q,minutes,aptitude,attempt){
 const mastery=Math.min(1,.45+.4*aptitude+.15*(minutes/q.requiredMinutes)+.04*(attempt-1));
 return q.questions.map((x,i)=>{const score=((i*37+attempt*19)%100)/100;return score<mastery?x.correct:(x.correct+1+(i%2))%3;});
}
export function gradeExam(course,answers){
 check(Array.isArray(answers)&&answers.length===course.questions.length&&Array.from(answers).every(x=>int(x)&&x<3),'Invalid exam answers');
 const score=answers.filter((x,i)=>x===course.questions[i].correct).length;
 return {score,total:answers.length,passed:score>=course.passCount};
}
export function jobCapacity(c,job,day){
 if(day<job.opensDay)return 0;
 const changes=(c.catalog.marketChanges??[]).filter(x=>x.jobId===job.id&&x.day<=day).sort((a,b)=>a.day-b.day);
 return changes.at(-1)?.positions??job.positions;
}
export function runLaborMarket(s,hiringCapacity=(_s,_job,free)=>free,offerRate=(_s,j)=>j.wageOrePerHour,onHire=()=>{},mayApply=()=>true){
 const now=s.calendar.minute,day=Math.floor(now/DAY),c=s.career;
 if(now%DAY!==0||c.lastMarketDay===day)return;
 c.lastMarketDay=day;
 c.losses??=[];c.marketHistory??=[];
 for(const job of c.catalog.jobs){
  const capacity=jobCapacity(c,job,day);
  const previous=day===0?0:jobCapacity(c,job,day-1);
  if(previous!==capacity)c.marketHistory.push({day,jobId:job.id,previous,capacity});
  const employed=Object.keys(c.actors).filter(id=>c.actors[id].jobId===job.id).sort((a,b)=>{
   const hired=id=>c.hires.filter(h=>h.actorId===id&&h.jobId===job.id).at(-1)?.day??-1;
   return hired(a)-hired(b)||cmp(a,b);
  });
  for(const id of employed.slice(capacity)){
   check(available(s,id),'Market change requires settled actor');
   c.actors[id].jobId=null;s.profiles[id].economyPolicy.work=null;
   c.losses.push({actorId:id,jobId:job.id,day,reason:'capacity-reduction'});
   s.calendar.agents[id].memory.push({eventId:JSON.stringify(['job-loss',job.id,id,day]),minute:now,kind:'job-loss',jobId:job.id,outcome:'completed'});
  }
 }
 const rate=j=>offerRate(s,j);
 const jobs=c.catalog.jobs.filter(j=>j.opensDay<=day).sort((a,b)=>rate(b)-rate(a)||cmp(a.id,b.id));
 const moved=new Set();
 for(const job of jobs){
  let free=jobCapacity(c,job,day)-Object.values(c.actors).filter(a=>a.jobId===job.id).length;
  if(free<=0)continue;
  const funded=hiringCapacity(s,job,free);
  check(int(funded)&&funded<=free,'Invalid funded vacancy count');
  free=funded;
  if(free===0)continue;
  const offered=rate(job);
  const applicants=Object.keys(c.actors).filter(id=>{
   const a=c.actors[id],p=s.profiles[id],old=c.catalog.jobs.find(j=>j.id===a.jobId);
   return !moved.has(id)&&mayApply(s,job,id)&&available(s,id)&&(effectiveInterests(p).includes(job.topicId)||(s.calendar.freight?.driverRetraining??[]).some(r=>r.actorId===id&&r.jobId===job.id&&r.minute<=now))&&has(a,job.requires)&&(!old||offered>employmentWageAt(s.calendar,old.eventId,id,now,old.wageOrePerHour))&&offered>=(p.careerPolicy.reservationWageOrePerHour??0);
  }).sort((x,y)=>c.actors[y].certificates.length-c.actors[x].certificates.length||s.profiles[y].careerPolicy.aptitude-s.profiles[x].careerPolicy.aptitude||cmp(x,y));
  for(const id of applicants){
   const a=c.actors[id],p=s.profiles[id];
   a.applications.push({jobId:job.id,day,status:free>0?'hired':'no-vacancy'});
   if(free<=0)continue;
   const previous=a.jobId;a.jobId=job.id;free--;moved.add(id);
   p.economyPolicy.work={eventId:job.eventId,wageOrePerHour:job.wageOrePerHour,weekdays:[...job.weekdays],startMinute:job.startMinute,endMinute:job.endMinute};
   c.hires.push({actorId:id,jobId:job.id,previousJobId:previous,day,wageOrePerHour:job.wageOrePerHour});
   onHire(s,job,id,offered);
   s.calendar.agents[id].memory.push({eventId:JSON.stringify(['hire',job.id,id,day]),minute:now,kind:previous?'promotion':'employment',jobId:job.id,outcome:'completed'});
  }
 }
}
export function planStudy(s,limit=120,marketProposals=[]){
 const now=s.calendar.minute,ids=Object.keys(s.career.actors).sort(cmp),offset=s.decisions%Math.max(1,ids.length);
 for(const id of [...ids.slice(offset),...ids.slice(0,offset)]){
  const a=s.career.actors[id],p=s.profiles[id],agent=s.calendar.agents[id];
  if(!available(s,id)||p.needs.hunger>=95||p.needs.fatigue>=95)continue;
  // Study occurs only at a verified co-located synthetic venue; no inferred routes.
  const q=s.career.catalog.courses.find(q=>(marketProposals.some(r=>r.actorId===id&&r.courseId===q.id)||effectiveInterests(p).includes(q.topicId)||(a.jobId===null&&!p.freightEmployment&&(s.calendar.freight?.driverRetraining??[]).some(r=>r.actorId===id&&r.minute<=now&&r.courseIds.includes(q.id)))||(s.calendar.businessTrainingSponsorships??[]).some(r=>r.actorId===id&&r.courseId===q.id&&r.minute<=now&&r.workerAccepted===true))&&!has(a,[q.certificate])&&has(a,q.prerequisites)&&s.calendar.catalog[q.eventId].placeId===agent.placeId&&s.calendar.catalog[q.eventId].durationMinutes<=limit);
  if(!q)continue;
  const e=s.calendar.catalog[q.eventId],bookingId=JSON.stringify(['study8g',id,now,q.id]);
  const r=reserve(s.calendar,{bookingId,eventId:e.id,start:now,members:[id],accepted:[id]});
  if(r.ok){s.calendar=r.world;a.reservations.push({bookingId,courseId:q.id,minutes:e.durationMinutes,credited:false});}
 }
}
export function observeCareer(s){
 for(const [id,a] of Object.entries(s.career.actors)){
  for(const r of a.reservations){
   if(r.credited)continue;
   const q=s.career.catalog.courses.find(q=>q.id===r.courseId);
   const b=s.calendar.bookings.find(b=>b.id===r.bookingId&&b.eventId===q.eventId&&b.members.length===1&&b.members[0]===id);
   const l=b&&s.calendar.legs.find(l=>l.bookingId===b.id&&l.actorId===id&&l.type==='event'&&l.status==='completed'&&l.end-l.start===r.minutes);
   if(!l)continue;
   const minutes=courseProgress(a,q)+r.minutes;
   check(int(minutes),'Unsafe study minutes');Object.defineProperty(a.progress,q.id,{value:minutes,enumerable:true,writable:true,configurable:true});r.credited=true;
   if(minutes<q.requiredMinutes||has(a,[q.certificate]))continue;
   const prior=a.attempts.filter(x=>x.courseId===q.id),attempt=prior.length+1;
   if(prior.length&&minutes-prior.at(-1).minutes<q.requiredMinutes)continue;
   const answers=simulatedAnswers(q,minutes,s.profiles[id].careerPolicy.aptitude,attempt),result=gradeExam(q,answers);
   a.attempts.push({courseId:q.id,attempt,minute:l.end,minutes,answers,...result});
   if(result.passed){
    a.certificates.push({certificate:q.certificate,courseId:q.id,minute:l.end,attempt});
    s.calendar.agents[id].memory.push({eventId:JSON.stringify([r.bookingId,'certificate']),minute:l.end,kind:'certificate',certificate:q.certificate,outcome:'completed'});
   }
  }
 }
}
