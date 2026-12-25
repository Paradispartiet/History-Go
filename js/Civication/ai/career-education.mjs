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
  check(own(calendar.catalog,q.eventId)&&e.kind==='study'&&int(e.priceOre)&&e.priceOre===(q.sessionFunding?.tuitionOre??0)&&(!e.priceOre||q.sessionFunding?.synthetic===true&&q.sessionFunding.accepted===true&&!q.instructor&&c.courses.filter(x=>x.eventId===q.eventId).length===1)&&int(e.durationMinutes)&&e.durationMinutes>0&&e.durationMinutes<=120,'Invalid study event');
  check(Array.isArray(q.questions)&&q.questions.length>=4&&q.questions.every(x=>str(x.id)&&str(x.prompt)&&Array.isArray(x.options)&&x.options.length===3&&x.options.every(str)&&new Set(x.options).size===3&&int(x.correct)&&x.correct<3)&&new Set(q.questions.map(x=>x.id)).size===q.questions.length&&int(q.passCount)&&q.passCount>=Math.ceil(q.questions.length*.75)&&q.passCount<=q.questions.length,'Invalid multiple choice exam');
  check(q.dailyStudySlots===undefined||int(q.dailyStudySlots)&&q.dailyStudySlots<=1000,'Invalid daily study capacity');
  ids.add(q.id);certs.add(q.certificate);
 }
 const known=new Set();
 for(const q of c.courses){check(q.prerequisites.every(x=>known.has(x)),'Prerequisites must precede course');known.add(q.certificate);}
 for(const j of c.jobs){
  check(str(j.id)&&!ids.has(j.id)&&int(j.positions)&&j.positions>0&&str(j.topicId)&&Array.isArray(j.requires)&&j.requires.length>0&&j.requires.every(x=>certs.has(x))&&int(j.wageOrePerHour)&&j.wageOrePerHour>0&&Array.isArray(j.weekdays)&&j.weekdays.length>0&&new Set(j.weekdays).size===j.weekdays.length&&j.weekdays.every(d=>int(d)&&d<7)&&int(j.startMinute)&&int(j.endMinute)&&j.startMinute<j.endMinute&&j.endMinute<=DAY&&int(j.opensDay),'Invalid job');
  const e=calendar.catalog[j.eventId];check(own(calendar.catalog,j.eventId)&&e.kind==='work'&&e.priceOre===0&&e.durationMinutes>0&&e.durationMinutes<=120&&e.durationMinutes<=j.endMinute-j.startMinute,'Invalid job event');
  ids.add(j.id);
 }
 const instructorJobs=new Set();
 for(const q of c.courses){const p=q.instructor;if(p===undefined)continue;
  const j=c.jobs.find(j=>j.id===p?.jobId),e=j&&calendar.catalog[j.eventId],study=calendar.catalog[q.eventId];
  check(p?.synthetic===true&&p.accepted===true&&j&&e?.businessEmployment?.synthetic===true&&e.businessEmployment.production===undefined&&e.placeId===study.placeId&&e.durationMinutes===study.durationMinutes&&q.dailyStudySlots!==undefined&&int(p.maxLearnersPerBlock)&&p.maxLearnersPerBlock>0&&p.maxLearnersPerBlock<=100&&!instructorJobs.has(j.id)&&!j.requires.includes(q.certificate),'Invalid instructor course contract');
  check(p.demandStaffing===undefined||typeof p.demandStaffing==='boolean'&&(!p.demandStaffing||j.endMinute-j.startMinute===e.durationMinutes),'Invalid demand staffing policy');
  instructorJobs.add(j.id);
 }
 const studyChanges=c.studyCapacityChanges??[],studyKeys=new Set();
 check(Array.isArray(studyChanges),'Invalid study capacity changes');
 for(const x of studyChanges){const k=JSON.stringify([x?.courseId,x?.day]);check(c.courses.some(q=>q.id===x?.courseId&&q.dailyStudySlots!==undefined)&&int(x.day)&&int(x.slots)&&x.slots<=1000&&!studyKeys.has(k),'Invalid study capacity change');studyKeys.add(k);}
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
function dailyStudyCapacity(c,q,day){
 const changes=(c.catalog.studyCapacityChanges??[]).filter(x=>x.courseId===q.id&&x.day<=day).sort((a,b)=>a.day-b.day);
 return changes.at(-1)?.slots??q.dailyStudySlots??null;
}
function studySessions(s,q,day){
 const from=day*1440,to=from+1440,rows=[];
 for(const l of s.calendar.legs){
  if(l.type!=='event'||l.status==='cancelled'||l.start<from||l.start>=to||!l.bookingId.startsWith('["study8g",'))continue;
  const key=JSON.parse(l.bookingId);
  if(key[3]!==q.id)continue;
  if(key[1]!==l.actorId||key[2]!==l.start||!s.career.actors[l.actorId]?.reservations.some(r=>r.bookingId===l.bookingId&&r.courseId===q.id)||!s.calendar.bookings.some(b=>b.id===l.bookingId&&b.eventId===q.eventId&&b.members.length===1&&b.members[0]===l.actorId))throw Error('Invalid study seat evidence');
  rows.push(l);
 }
 if(new Set(rows.map(l=>l.bookingId)).size!==rows.length)throw Error('Duplicate study seat');
 return rows;
}
export function studyCapacityReview(s,day=Math.floor(s.calendar.minute/1440)){
 check(s?.synthetic===true&&s.career?.version===1&&!s.calendar.archive&&int(day)&&day<=Math.floor(s.calendar.minute/1440),'Invalid education capacity review');
 const courses=s.career.catalog.courses.map(q=>{
  const capacity=dailyStudyCapacity(s.career,q,day),sessions=studySessions(s,q,day);
  check(capacity===null||sessions.length<=capacity,'Exceeded daily study capacity');
  return {courseId:q.id,capacity,bookedSessions:sessions.length,completedSessions:sessions.filter(l=>l.status==='completed').length,uniqueLearners:new Set(sessions.map(l=>l.actorId)).size,remainingSlots:capacity===null?null:capacity-sessions.length,learnerIds:[...new Set(sessions.map(l=>l.actorId))].sort(cmp)};
 });
 return {synthetic:true,authority:'read-only',day,courses,scope:'Daily course-session starts, not annual enrollment or physical venue occupancy. Actual bookings also obey calendar capacity.'};
}
export function instructorStaffingDemand(s,job){
 const q=s.career.catalog.courses.find(q=>q.instructor?.jobId===job.id&&q.instructor.demandStaffing===true);
 if(!q)return null;
 const w=s.calendar,day=Math.floor(w.minute/DAY),capacity=dailyStudyCapacity(s.career,q,day),sessions=studySessions(s,q,day),booked=new Set(sessions.map(l=>l.actorId));
 const waiting=Object.entries(s.career.actors).filter(([id,a])=>{
  const p=s.profiles[id];
  return !booked.has(id)&&a.jobId!==job.id&&!has(a,[q.certificate])&&has(a,q.prerequisites)&&w.agents[id].homeId===w.catalog[q.eventId].placeId&&(effectiveInterests(p).includes(q.topicId)||(a.jobId===null&&!p.freightEmployment&&(w.freight?.driverRetraining??[]).some(r=>r.actorId===id&&r.minute<=w.minute&&r.courseIds.includes(q.id)))||(w.businessTrainingSponsorships??[]).some(r=>r.actorId===id&&r.courseId===q.id&&r.minute<=w.minute&&r.workerAccepted===true));
 }).length;
 const positions=jobCapacity(s.career,job,day),employed=Object.values(s.career.actors).filter(a=>a.jobId===job.id).length;
 const requestedSeats=Math.min(waiting,Math.max(0,capacity-sessions.length)),desiredTeachers=Math.min(positions,Math.ceil(requestedSeats/q.instructor.maxLearnersPerBlock));
 return {courseId:q.id,jobId:job.id,waitingLearners:waiting,remainingStudySlots:capacity-sessions.length,requestedSeats,positions,employed,desiredTeachers,newTeacherLimit:Math.max(0,desiredTeachers-employed)};
}
function instructorEvidence(s,q,leg,learnerId,completed=false){
 const p=q.instructor;if(!p)return null;
 const w=s.calendar,j=s.career.catalog.jobs.find(j=>j.id===p.jobId),id=leg?.actorId,a=s.career.actors[id];
 if(!leg||!a||id===learnerId||leg.type!=='event'||(completed?leg.status!=='completed':!['pending','active','completed'].includes(leg.status))||!leg.bookingId.startsWith('["work8g",'))return null;
 const b=w.bookings.find(b=>b.id===leg.bookingId&&b.eventId===j.eventId&&b.members.length===1&&b.members[0]===id);
 if(!b||leg.end-leg.start!==w.catalog[q.eventId].durationMinutes||!j.requires.every(cert=>a.certificates.some(x=>x.certificate===cert&&x.minute<=leg.start)))return null;
 if(!s.career.hires.some(h=>h.actorId===id&&h.jobId===j.id&&h.day*DAY<=leg.start))return null;
 const pay=s.economy.accounts[id]?.reservations.find(r=>r.bookingId===leg.bookingId&&r.eventId===j.eventId&&r.minutes===leg.end-leg.start);
 return pay?{actorId:id,bookingId:leg.bookingId,start:leg.start,end:leg.end}:null;
}
function instructorSlot(s,q,id,now){
 if(!q.instructor)return null;
 for(const leg of s.calendar.legs){
  if(leg.start!==now)continue;
  const evidence=instructorEvidence(s,q,leg,id);if(!evidence)continue;
  const count=Object.values(s.career.actors).flatMap(a=>a.reservations).filter(r=>r.instructorBookingId===leg.bookingId).length;
  if(count<q.instructor.maxLearnersPerBlock)return evidence;
 }
 return null;
}
export function instructorStudyReview(s){
 check(s?.synthetic===true&&s.career?.version===1&&!s.calendar.archive,'Invalid instructor review');
 const rows=[];
 for(const q of s.career.catalog.courses.filter(q=>q.instructor)){
  const j=s.career.catalog.jobs.find(j=>j.id===q.instructor.jobId);
  for(const leg of s.calendar.legs){
   const evidence=instructorEvidence(s,q,leg,null);
   if(!evidence)continue;
   const learners=Object.entries(s.career.actors).flatMap(([id,a])=>a.reservations.filter(r=>r.instructorBookingId===leg.bookingId).map(r=>({id,r})));
   check(learners.length<=q.instructor.maxLearnersPerBlock&&learners.every(({id,r})=>r.courseId===q.id&&r.instructorActorId===leg.actorId&&id!==leg.actorId&&s.calendar.legs.some(l=>l.bookingId===r.bookingId&&l.actorId===id&&l.start===leg.start&&l.end===leg.end&&l.type==='event')),'Invalid instructor seat evidence');
   const payroll=s.economy.accounts[leg.actorId].reservations.find(r=>r.bookingId===leg.bookingId);
   rows.push({courseId:q.id,jobId:j.id,...evidence,status:leg.status,learners:learners.map(x=>x.id),creditedLearners:learners.filter(x=>x.r.credited).length,wageOre:payroll.wageOre,paidWageOre:leg.status==='completed'&&Math.ceil(leg.end/10080)*10080<=s.calendar.minute?payroll.wageOre:0});
  }
 }
 return {synthetic:true,authority:'read-only',minute:s.calendar.minute,rows,scope:'Ordinary funded teaching work linked to co-located study sessions; wages counted once per teacher work block, not once per student.'};
}
export function planStudy(s,limit=120,marketProposals=[],funded=()=>true,affordable=(_s,q)=>!q.sessionFunding?.tuitionOre){
 const now=s.calendar.minute,day=Math.floor(now/DAY),ids=Object.keys(s.career.actors).sort(cmp),bounded=s.career.catalog.courses.some(q=>q.dailyStudySlots!==undefined),offset=(s.decisions+(bounded?day:0))%Math.max(1,ids.length);
 const limits=new Map();
 for(const q of s.career.catalog.courses){const cap=dailyStudyCapacity(s.career,q,day);if(cap!==null){const used=studySessions(s,q,day);check(used.length<=cap,'Exceeded daily study capacity');limits.set(q.id,{remaining:cap-used.length,learners:new Set(used.map(l=>l.actorId))});}}
 for(const id of [...ids.slice(offset),...ids.slice(0,offset)]){
  const a=s.career.actors[id],p=s.profiles[id],agent=s.calendar.agents[id];
  if(!available(s,id)||p.needs.hunger>=95||p.needs.fatigue>=95)continue;
  // Study occurs only at a verified co-located synthetic venue; no inferred routes.
  const q=s.career.catalog.courses.find(q=>(!q.instructor||instructorSlot(s,q,id,now))&&affordable(s,q,id)&&funded(s,q)&&(!limits.has(q.id)||(limits.get(q.id).remaining>0&&!limits.get(q.id).learners.has(id)))&&(marketProposals.some(r=>r.actorId===id&&r.courseId===q.id)||effectiveInterests(p).includes(q.topicId)||(a.jobId===null&&!p.freightEmployment&&(s.calendar.freight?.driverRetraining??[]).some(r=>r.actorId===id&&r.minute<=now&&r.courseIds.includes(q.id)))||(s.calendar.businessTrainingSponsorships??[]).some(r=>r.actorId===id&&r.courseId===q.id&&r.minute<=now&&r.workerAccepted===true))&&!has(a,[q.certificate])&&has(a,q.prerequisites)&&s.calendar.catalog[q.eventId].placeId===agent.placeId&&s.calendar.catalog[q.eventId].durationMinutes<=limit);
  if(!q)continue;
  const e=s.calendar.catalog[q.eventId],bookingId=JSON.stringify(['study8g',id,now,q.id]),teacher=instructorSlot(s,q,id,now);
  const r=reserve(s.calendar,{bookingId,eventId:e.id,start:now,members:[id],accepted:[id]});
  if(r.ok){s.calendar=r.world;a.reservations.push({bookingId,courseId:q.id,minutes:e.durationMinutes,credited:false,...(teacher?{instructorBookingId:teacher.bookingId,instructorActorId:teacher.actorId}:{})});if(limits.has(q.id)){const slot=limits.get(q.id);slot.remaining--;slot.learners.add(id);}}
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
   if(q.instructor){const teacher=s.calendar.legs.find(t=>t.bookingId===r.instructorBookingId&&t.actorId===r.instructorActorId&&t.type==='event'&&t.start===l.start&&t.end===l.end);if(!instructorEvidence(s,q,teacher,id,true))continue;}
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
