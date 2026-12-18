// Real Chromium IndexedDB smoke test, no live player data.
const { chromium } = require('playwright');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
 const source=fs.readFileSync(path.join(__dirname,'../js/Civication/systems/civicationAICheckpoints.js'));
 const server=http.createServer((req,res)=>{
  if(req.url==='/store.js'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(source);}
  else if(['/calendar-engine.mjs','/autonomous-pilot.mjs','/municipal-infrastructure.mjs','/municipal-capital-ledger.mjs','/municipal-investment.mjs','/social-psychology.mjs','/group-dynamics.mjs','/household-economy.mjs','/career-education.mjs','/calendar-archive.mjs','/culture-invitations.mjs','/restaurant-intelligence.mjs','/freight-ledger.mjs','/freight-batch.mjs','/business-freight.mjs','/operating-cash.mjs','/production-supply-planner.mjs','/market-price-review.mjs'].includes(req.url)){
   res.writeHead(200,{'Content-Type':'text/javascript'});res.end(fs.readFileSync(path.join(__dirname,'../js/Civication/ai',req.url.slice(1))));
  }
  else {res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><script src="/store.js"></script>');}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext();
  const page=await context.newPage(),url='http://127.0.0.1:'+server.address().port;
  await page.goto(url);
  const first=await page.evaluate(async()=>{
   const store=window.CivicationAICheckpoints.create({namespace:'test-a'});
   const initial=await store.read();
   const agents=Object.fromEntries(Array.from({length:108},(_,i)=>['npc:test_'+i,{placeId:'test',balanceOre:10000+i,memory:[{id:'m'+i}]}]));
   const snapshot={version:1,authority:'minute-calendar',calendar:{minute:0,agents}};
   const saved=await store.save(snapshot,0);
   snapshot.calendar.agents['npc:test_0'].balanceOre=0;
   return {initial,saved};
  });
  assert.equal(first.initial,null);assert.deepEqual(first.saved,{revision:1,minute:0});
  await page.reload();
  const result=await page.evaluate(async()=>{
   const store=window.CivicationAICheckpoints.create({namespace:'test-a'});
   const other=window.CivicationAICheckpoints.create({namespace:'test-b'});
   const row=await store.read();
   const copy=structuredClone(row.snapshot);copy.calendar.minute=60;
   const writes=await Promise.allSettled([store.save(copy,1),store.save(copy,1)]);
   const after=await store.read();
   let rollback=false,invalid=false,stale=false;
   try{await store.save(row.snapshot,2);}catch(e){rollback=String(e).includes('rollback');}
   try{await store.save({...copy,authority:'legacy'},2);}catch(e){invalid=String(e).includes('Invalid');}
   try{await store.save(copy,1);}catch(e){stale=String(e).includes('conflict');}
   return {agents:Object.keys(row.snapshot.calendar.agents).length,originalBalance:row.snapshot.calendar.agents['npc:test_0'].balanceOre,memory:row.snapshot.calendar.agents['npc:test_107'].memory[0].id,fulfilled:writes.filter(w=>w.status==='fulfilled').length,rejected:writes.filter(w=>w.status==='rejected').length,revision:after.revision,minute:after.snapshot.calendar.minute,rollback,invalid,stale,other:await other.read(),final:await store.read()};
  });
  assert.equal(result.agents,108);assert.equal(result.originalBalance,10000);assert.equal(result.memory,'m107');
  assert.equal(result.fulfilled,1);assert.equal(result.rejected,1);assert.equal(result.revision,2);assert.equal(result.minute,60);
  assert.ok(result.rollback&&result.invalid&&result.stale);assert.equal(result.other,null);assert.equal(result.final.revision,2);assert.equal(result.final.snapshot.calendar.minute,60);
  await page.reload();assert.equal(await page.evaluate(async()=> (await window.CivicationAICheckpoints.create({namespace:'test-a'}).read()).revision),2);
  const mid=await page.evaluate(async()=>{
   const {buildCalendar}=await import('/calendar-engine.mjs');
   const {startPilot,advanceFromGameClock,publicStatus}=await import('/autonomous-pilot.mjs');
   const agents=Object.fromEntries(Array.from({length:108},(_,i)=>['npc:'+i,{kind:'npc',placeId:'home',homeId:'home',balanceOre:10000,busyUntil:0,mobilityPolicy:{modes:['walk']}}]));
   const profiles=Object.fromEntries(Object.keys(agents).map((id,i)=>[id,{needs:{hunger:i%2?0:95,fatigue:0},interests:['nature']}]));
   const city={version:1,places:{home:{opening:[[0,168]]},park:{opening:[[0,168]]}},routes:[{id:'out',from:'home',to:'park',mode:'walk',minutes:10,costOre:0},{id:'back',from:'park',to:'home',mode:'walk',minutes:15,costOre:0}]};
   const events=[{id:'meal',kind:'meal',placeId:'home',durationMinutes:30,priceOre:3500,relief:70},{id:'walk',kind:'interest',placeId:'park',durationMinutes:30,priceOre:0,topicId:'nature'}];
   const initial=startPilot(buildCalendar({city,hour:0,agents,venues:{home:{capacity:108},park:{capacity:108}}},events),profiles,{synthetic:true});
   const s=advanceFromGameClock(initial,{dayIndex:1,currentMinutes:5});
   const store=window.CivicationAICheckpoints.create({namespace:'autonomous-test'});
   await store.save(s,0);
   return {travelling:publicStatus(s,'npc:1').status,place:publicStatus(s,'npc:1').placeId,bookings:s.calendar.bookings.length};
  });
  assert.deepEqual(mid,{travelling:'travelling',place:null,bookings:108});
  await page.reload();
  const finish=await page.evaluate(async()=>{
   const {advanceFromGameClock}=await import('/autonomous-pilot.mjs');
   const store=window.CivicationAICheckpoints.create({namespace:'autonomous-test'});
   const r=await store.read(),s=advanceFromGameClock(r.snapshot,{dayIndex:1,currentMinutes:120});
   await store.save(s,r.revision);
   const replay=advanceFromGameClock(s,{dayIndex:1,currentMinutes:120});
   return {events:s.calendar.legs.filter(l=>l.type==='event'&&l.status==='completed').length,trips:s.calendar.legs.filter(l=>l.type!=='event'&&l.status==='completed').length,learned:Object.values(s.profiles).reduce((n,p)=>n+Object.values(p.learning).reduce((m,q)=>m+q.completed,0),0),money:Object.values(s.calendar.agents).reduce((n,a)=>n+a.balanceOre,0),same:JSON.stringify(replay)===JSON.stringify(s),home:Object.values(s.calendar.agents).every(a=>a.placeId==='home')};
  });
  assert.deepEqual(finish,{events:108,trips:108,learned:108,money:891000,same:true,home:true});
  const socialMid=await page.evaluate(async()=>{
   const {buildCalendar}=await import('/calendar-engine.mjs');
   const {startPilot,advancePilot}=await import('/autonomous-pilot.mjs');
   const agents=Object.fromEntries(Array.from({length:108},(_,i)=>['npc:'+i,{kind:'npc',placeId:'park',homeId:'park',balanceOre:0,busyUntil:0,mobilityPolicy:{modes:['walk']}}]));
   const profiles=Object.fromEntries(Object.keys(agents).map((id,i)=>[id,{needs:{hunger:0,fatigue:0},interests:['nature'],socialPolicy:{enabled:true,initiative:1,openness:1,threshold:.3,receptivity:i%2?.2:.8,blockedIds:[]}}]));
   const calendar=buildCalendar({city:{version:1,places:{park:{opening:[[0,168]],socialAllowed:true}},routes:[]},hour:0,agents,venues:{park:{capacity:108}}},[{id:'chat',kind:'social',placeId:'park',durationMinutes:30,priceOre:0}]);
   const s=advancePilot(startPilot(calendar,profiles,{synthetic:true}),15);
   await window.CivicationAICheckpoints.create({namespace:'social-test'}).save(s,0);
   return {accepted:s.social.initiatives.filter(q=>q.status==='accepted').length,conversations:s.social.conversations.length};
  });
  assert.deepEqual(socialMid,{accepted:54,conversations:0});
  await page.reload();
  const socialEnd=await page.evaluate(async()=>{
   const {advancePilot}=await import('/autonomous-pilot.mjs');
   const {observeSocial}=await import('/social-psychology.mjs');
   const store=window.CivicationAICheckpoints.create({namespace:'social-test'}),r=await store.read(),s=advancePilot(r.snapshot,30);
   const before=JSON.stringify(s);observeSocial(s);
   await store.save(s,r.revision);
   return {conversations:s.social.conversations.length,edges:Object.keys(s.social.edges).length,memories:Object.values(s.calendar.agents).reduce((n,a)=>n+a.memory.filter(m=>m.kind==='conversation').length,0),replay:before===JSON.stringify(s),confidence:Object.values(s.profiles).every(p=>p.development.confidence===.02)};
  });
  assert.deepEqual(socialEnd,{conversations:54,edges:108,memories:108,replay:true,confidence:true});
  const groupMid=await page.evaluate(async()=>{
   const {buildCalendar}=await import('/calendar-engine.mjs');
   const {startPilot,advancePilot}=await import('/autonomous-pilot.mjs');
   const agents=Object.fromEntries(Array.from({length:108},(_,i)=>['npc:'+i,{kind:'npc',placeId:'home',homeId:'home',balanceOre:1000,busyUntil:0,mobilityPolicy:{modes:['walk']}}]));
   const profiles=Object.fromEntries(Object.keys(agents).map((id,i)=>[id,{needs:{hunger:0,fatigue:0},interests:['music'],socialPolicy:{enabled:true,initiative:1,openness:1,threshold:.3,receptivity:.8,blockedIds:[]},groupPolicy:{enabled:true,willingness:1,assertiveness:i%2,repair:1,maxPriceOre:1000}}]));
   const city={version:1,places:{home:{opening:[[0,168]]},venue:{opening:[[0,168]],socialAllowed:true}},routes:[{id:'out',from:'home',to:'venue',mode:'walk',minutes:10,costOre:10},{id:'back',from:'venue',to:'home',mode:'walk',minutes:15,costOre:10}]};
   const calendar=buildCalendar({city,hour:0,agents,venues:{home:{capacity:108},venue:{capacity:108}}},[{id:'group',kind:'group',groupKind:'meal',topicId:'music',placeId:'venue',durationMinutes:30,priceOre:100}]);
   const s=advancePilot(startPilot(calendar,profiles,{synthetic:true}),5);
   await window.CivicationAICheckpoints.create({namespace:'group-test'}).save(s,0);
   return {accepted:s.groups.invitations.filter(q=>q.status==='accepted').length,completed:s.groups.completed.length};
  });
  assert.deepEqual(groupMid,{accepted:27,completed:0});
  await page.reload();
  const groupEnd=await page.evaluate(async()=>{
   const {advancePilot}=await import('/autonomous-pilot.mjs');
   const {observeGroups,socialNetwork}=await import('/group-dynamics.mjs');
   const store=window.CivicationAICheckpoints.create({namespace:'group-test'}),r=await store.read(),s=advancePilot(r.snapshot,120);
   const before=JSON.stringify(s);observeGroups(s);
   await store.save(s,r.revision);
   return {groups:s.groups.completed.length,links:socialNetwork(s).length,memories:Object.values(s.calendar.agents).reduce((n,a)=>n+a.memory.filter(m=>m.kind==='group').length,0),trips:s.calendar.legs.filter(l=>l.status==='completed'&&l.type!=='event').length,balances:Object.values(s.calendar.agents).every(a=>a.balanceOre===880&&a.placeId==='home'),replay:before===JSON.stringify(s)};
  });
  assert.deepEqual(groupEnd,{groups:27,links:162,memories:108,trips:216,balances:true,replay:true});
  const wageMid=await page.evaluate(async()=>{
   const {buildCalendar}=await import('/calendar-engine.mjs');
   const {startPilot,advancePilot}=await import('/autonomous-pilot.mjs');
   const agents=Object.fromEntries(Array.from({length:2},(_,i)=>['npc:'+i,{kind:'npc',placeId:'home',homeId:'home',balanceOre:i?0:10000,busyUntil:0,mobilityPolicy:{modes:['walk']}}]));
   const profiles=Object.fromEntries(Object.keys(agents).map((id,i)=>[id,{needs:{hunger:0,fatigue:0},interests:[],economyPolicy:{foodReserveOre:7000,aidDailyCapOre:2000,rentOre:850000,fixedOre:90000,work:i?null:{eventId:'work',wageOrePerHour:18000,weekdays:[0,1,2,3,4],startMinute:0,endMinute:120}}}]));
   const calendar=buildCalendar({city:{version:1,places:{home:{opening:[[0,168]]}},routes:[]},hour:0,agents,venues:{home:{capacity:2}}},[{id:'work',kind:'work',placeId:'home',durationMinutes:60,priceOre:0}]);
   const s=advancePilot(startPilot(calendar,profiles,{synthetic:true}),30);
   await window.CivicationAICheckpoints.create({namespace:'economy-test'}).save(s,0);
   return s.economy.accounts['npc:0'].earnedOre;
  });
  assert.equal(wageMid,0);
  await page.reload();
  const wageEnd=await page.evaluate(async()=>{
   const {advancePilot}=await import('/autonomous-pilot.mjs');
   const {reconcileEconomy,observeEconomy}=await import('/household-economy.mjs');
   const store=window.CivicationAICheckpoints.create({namespace:'economy-test'}),r=await store.read();
   let s=r.snapshot;
   for(let day=1;day<=7;day++)s=advancePilot(s,day*1440);
   const before=JSON.stringify(s);observeEconomy(s);
   await store.save(s,r.revision);
   const a=reconcileEconomy(s,'npc:0'),b=reconcileEconomy(s,'npc:1');
   return {wages:a.paidWagesOre,minutes:a.workMinutes,workerBalance:a.balanceOre,aid:b.aidOre,unemployedBalance:b.balanceOre,balanced:a.ok&&b.ok,replay:before===JSON.stringify(s)};
  });
  assert.deepEqual(wageEnd,{wages:90000,minutes:300,workerBalance:100000,aid:7000,unemployedBalance:7000,balanced:true,replay:true});
  const studyMid=await page.evaluate(async()=>{
   const {buildCalendar}=await import('/calendar-engine.mjs');
   const {startPilot,advancePilot}=await import('/autonomous-pilot.mjs');
   const agents=Object.fromEntries(Array.from({length:4},(_,i)=>['npc:'+i,{kind:'npc',placeId:'home',homeId:'home',balanceOre:10000,busyUntil:0,mobilityPolicy:{modes:['walk']}}]));
   const profiles=Object.fromEntries(Object.keys(agents).map(id=>[id,{needs:{hunger:0,fatigue:0},interests:['service'],economyPolicy:{foodReserveOre:7000,aidDailyCapOre:2000,rentOre:0,fixedOre:0,work:null},careerPolicy:{enabled:true,aptitude:1}}]));
   const questions=[{id:'q1',prompt:'Uklar bestilling?',options:['Avklar','Gjett','Ignorer'],correct:0},{id:'q2',prompt:'Registreringsfeil?',options:['Skjul','Korriger','Slett'],correct:1},{id:'q3',prompt:'Fare?',options:['Hastighet','Salg','Sikkerhet'],correct:2},{id:'q4',prompt:'Arbeidsplan?',options:['Forutsigbarhet','Unngå ansvar','Skjul'],correct:0}];
   const courses=[{id:'basic',certificate:'basic-cert',topicId:'service',eventId:'study',requiredMinutes:120,prerequisites:[],questions,passCount:3}];
   const jobs=[{id:'entry',positions:2,topicId:'service',eventId:'work',requires:['basic-cert'],wageOrePerHour:18000,weekdays:[0,1,2,3,4],startMinute:0,endMinute:120,opensDay:1}];
   const events=[{id:'study',kind:'study',placeId:'home',durationMinutes:60,priceOre:0},{id:'work',kind:'work',placeId:'home',durationMinutes:60,priceOre:0},{id:'meal',kind:'meal',placeId:'home',durationMinutes:30,priceOre:0,relief:100},{id:'rest',kind:'rest',placeId:'home',durationMinutes:60,priceOre:0,relief:100}];
   const calendar=buildCalendar({city:{version:1,places:{home:{opening:[[0,168]]}},routes:[]},hour:0,agents,venues:{home:{capacity:4}}},events);
   const s=advancePilot(startPilot(calendar,profiles,{synthetic:true,careerCatalog:{courses,jobs}}),30);
   await window.CivicationAICheckpoints.create({namespace:'career-test'}).save(s,0);
   return Object.values(s.career.actors).reduce((n,a)=>n+a.certificates.length,0);
  });
  assert.equal(studyMid,0);
  await page.reload();
  const careerEnd=await page.evaluate(async()=>{
   const {advancePilot}=await import('/autonomous-pilot.mjs');
   const {observeCareer}=await import('/career-education.mjs');
   const {reconcileEconomy}=await import('/household-economy.mjs');
   const store=window.CivicationAICheckpoints.create({namespace:'career-test'}),r=await store.read();
   const s=advancePilot(advancePilot(r.snapshot,1440),1560);
   const before=JSON.stringify(s);observeCareer(s);await store.save(s,r.revision);
   return {certificates:Object.values(s.career.actors).reduce((n,a)=>n+a.certificates.length,0),hires:s.career.hires.length,rejections:Object.values(s.career.actors).flatMap(a=>a.applications).filter(a=>a.status==='no-vacancy').length,wages:Object.keys(s.career.actors).reduce((n,id)=>n+reconcileEconomy(s,id).earnedOre,0),balanced:Object.keys(s.career.actors).every(id=>reconcileEconomy(s,id).ok),replay:before===JSON.stringify(s)};
  });
  assert.deepEqual(careerEnd,{certificates:4,hires:2,rejections:2,wages:36000,balanced:true,replay:true});
  const compressed=await page.evaluate(async()=>{
   const api=window.CivicationAICheckpoints;
   const {snapshot}=await api.create({namespace:'social-test'}).read();
   const store=api.create({namespace:'compressed-test',compressed:true});
   await store.save(snapshot,0);
   const r=await store.read();
   return {same:JSON.stringify(r.snapshot)===JSON.stringify(snapshot),revision:r.revision,...r.storage};
  });
  assert.equal(compressed.same,true);assert.equal(compressed.revision,1);assert.equal(compressed.format,'gzip-json-v1');
  assert.ok(compressed.compressedBytes<compressed.rawBytes);
  await page.reload();
  const compressedReload=await page.evaluate(async()=>{
   const api=window.CivicationAICheckpoints,store=api.create({namespace:'compressed-test',compressed:true});
   const {snapshot:original}=await api.create({namespace:'social-test'}).read(),r=await store.read();
   const same=JSON.stringify(r.snapshot)===JSON.stringify(original);
   const later=structuredClone(r.snapshot);later.calendar.minute+=1;
   const writes=await Promise.allSettled([store.save(later,1),store.save(later,1)]);
   const row=await store.read();
   let rollback=false,invalid=false,integrity=false;
   try{await store.save(original,2);}catch(e){rollback=String(e).includes('rollback');}
   try{await api.encode({...original,bad:undefined});}catch(e){invalid=String(e).includes('Non-JSON');}
   const packed=await api.encode(original);
   try{await api.decode({revision:1,...packed,sha256:'0'.repeat(64)});}catch(e){integrity=String(e).includes('integrity');}
   const migration=api.create({namespace:'migration-test'});
   await migration.save(original,0);
   const zip=api.create({namespace:'migration-test',compressed:true});
   await zip.save(original,1);const zipped=await migration.read();
   await migration.save(original,2);const plain=await zip.read();
   return {same,accepted:writes.filter(x=>x.status==='fulfilled').length,rejected:writes.filter(x=>x.status==='rejected').length,revision:row.revision,rollback,invalid,integrity,migrated:zipped.storage.format==='gzip-json-v1'&&plain.revision===3&&JSON.stringify(plain.snapshot)===JSON.stringify(original)&&plain.storage===undefined};
  });
  assert.deepEqual(compressedReload,{same:true,accepted:1,rejected:1,revision:2,rollback:true,invalid:true,integrity:true,migrated:true});
  const archiveSaved=await page.evaluate(async()=>{
   const {advancePilot}=await import('/autonomous-pilot.mjs');
   const {detachCalendarHistory,packCalendarArchive}=await import('/calendar-archive.mjs');
   const api=window.CivicationAICheckpoints;
   const {snapshot}=await api.create({namespace:'career-test'}).read();
   const full=advancePilot(snapshot,2880);
   const a=detachCalendarHistory(full),packed=packCalendarArchive(a.state,[a.segment]);
   await api.create({namespace:'calendar-archive-test',compressed:true}).save(packed,0);
   await api.create({namespace:'calendar-archive-reference'}).save(full,0);
   return {legs:a.segment.legs.length,active:a.state.calendar.legs.length};
  });
  assert.ok(archiveSaved.legs>0);assert.equal(archiveSaved.active,0);
  await page.reload();
  const archiveReload=await page.evaluate(async()=>{
   const {advancePilot}=await import('/autonomous-pilot.mjs');
   const {unpackCalendarArchive,restoreCalendarHistory}=await import('/calendar-archive.mjs');
   const api=window.CivicationAICheckpoints;
   const {snapshot:packed}=await api.create({namespace:'calendar-archive-test',compressed:true}).read();
   const {snapshot:full}=await api.create({namespace:'calendar-archive-reference'}).read();
   const a=unpackCalendarArchive(packed);
   const same=JSON.stringify(restoreCalendarHistory(a.state,a.segments))===JSON.stringify(full);
   const after=restoreCalendarHistory(advancePilot(a.state,3000),a.segments);
   return {same,continued:JSON.stringify(after)===JSON.stringify(advancePilot(full,3000))};
  });
  assert.deepEqual(archiveReload,{same:true,continued:true});
  const cultureMid=await page.evaluate(async()=>{
   const {buildCalendar}=await import('/calendar-engine.mjs');
   const {startPilot,advancePilot}=await import('/autonomous-pilot.mjs');
   const agents=Object.fromEntries(Array.from({length:2},(_,i)=>['npc:'+i,{kind:'npc',placeId:'home',homeId:'home',balanceOre:20000,busyUntil:0,mobilityPolicy:{modes:['walk']}}]));
   const profiles=Object.fromEntries(Object.keys(agents).map(id=>[id,{needs:{hunger:0,fatigue:0},interests:['film'],socialPolicy:{enabled:true,initiative:1,openness:1,threshold:.3,receptivity:.8,blockedIds:[]},culturePolicy:{enabled:true,initiative:1,willingness:1,threshold:.5,maxPriceOre:10000},economyPolicy:{foodReserveOre:7000,aidDailyCapOre:0,rentOre:0,fixedOre:0,work:null}}]));
   const city={version:1,places:{home:{opening:[[0,168]]},cinema:{opening:[[0,168]],socialAllowed:true}},routes:[{id:'out',from:'home',to:'cinema',mode:'walk',minutes:10,costOre:100},{id:'back',from:'cinema',to:'home',mode:'walk',minutes:15,costOre:200}]};
   const e={id:'film-fixture',kind:'culture',placeId:'cinema',topicId:'film',startMinute:20,durationMinutes:60,priceOre:4000,admission:true,syntheticAdmission:true,syntheticExactPrice:true};
   const s=advancePilot(startPilot(buildCalendar({city,hour:0,agents,venues:{home:{capacity:2},cinema:{capacity:2}}},[e]),profiles,{synthetic:true}),15);
   await window.CivicationAICheckpoints.create({namespace:'culture-test',compressed:true}).save(s,0);
   return {accepted:s.culture.invitations[0].status,completed:s.culture.completed.length,travel:Object.values(s.calendar.agents).every(a=>a.placeId===null)};
  });
  assert.deepEqual(cultureMid,{accepted:'accepted',completed:0,travel:true});
  await page.reload();
  const cultureEnd=await page.evaluate(async()=>{
   const {advancePilot}=await import('/autonomous-pilot.mjs');
   const {observeCulture}=await import('/culture-invitations.mjs');
   const {reconcileEconomy}=await import('/household-economy.mjs');
   const store=window.CivicationAICheckpoints.create({namespace:'culture-test',compressed:true}),r=await store.read(),s=advancePilot(r.snapshot,120);
   const before=JSON.stringify(s);observeCulture(s);await store.save(s,r.revision);
   return {completed:s.culture.completed.length,balanced:Object.keys(s.calendar.agents).every(id=>reconcileEconomy(s,id).ok&&s.calendar.agents[id].balanceOre===15700),memories:Object.values(s.calendar.agents).reduce((n,a)=>n+a.memory.filter(m=>m.kind==='culture').length,0),replay:JSON.stringify(s)===before};
  });
  assert.deepEqual(cultureEnd,{completed:1,balanced:true,memories:2,replay:true});
  const eveningMid=await page.evaluate(async()=>{
   const {buildCalendar}=await import('/calendar-engine.mjs');
   const {startPilot,advancePilot}=await import('/autonomous-pilot.mjs');
   const agents=Object.fromEntries(Array.from({length:2},(_,i)=>['npc:'+i,{kind:'npc',placeId:'home',homeId:'home',balanceOre:20000,busyUntil:0,mobilityPolicy:{modes:['walk']}}]));
   const profiles=Object.fromEntries(Object.keys(agents).map(id=>[id,{needs:{hunger:0,fatigue:0},interests:['film'],socialPolicy:{enabled:true,initiative:1,openness:1,threshold:.3,receptivity:.8,blockedIds:[]},culturePolicy:{enabled:true,initiative:1,willingness:1,threshold:.5,maxPriceOre:10000,extendedEvening:true,maxEveningMinutes:360},economyPolicy:{foodReserveOre:7000,aidDailyCapOre:0,rentOre:0,fixedOre:0,work:null}}]));
   const city={version:1,places:{home:{opening:[[0,168]]},cinema:{opening:[[0,168]],socialAllowed:true}},routes:[{id:'out',from:'home',to:'cinema',mode:'walk',minutes:10,costOre:100},{id:'back',from:'cinema',to:'home',mode:'walk',minutes:15,costOre:200}]};
   const e={id:'film-fixture',kind:'culture',placeId:'cinema',topicId:'film',startMinute:80,durationMinutes:150,priceOre:4000,admission:true,syntheticAdmission:true,syntheticExactPrice:true,syntheticEvening:true,mealBeforeId:'dinner',mealAfterId:'dessert'};
   const meals=[{id:'dinner',kind:'culture-meal',placeId:'cinema',startMinute:35,durationMinutes:30,priceOre:2000,relief:40,syntheticAdmission:true,syntheticExactPrice:true},{id:'dessert',kind:'culture-meal',placeId:'cinema',startMinute:240,durationMinutes:30,priceOre:1000,relief:20,syntheticAdmission:true,syntheticExactPrice:true}];
   const s=advancePilot(startPilot(buildCalendar({city,hour:0,agents,venues:{home:{capacity:2},cinema:{capacity:2}}},[e,...meals]),profiles,{synthetic:true}),180);
   await window.CivicationAICheckpoints.create({namespace:'evening-test',compressed:true}).save(s,0);
   return {accepted:s.culture.invitations[0].status,completed:s.culture.completed.length,bookings:s.calendar.bookings.length,atShow:Object.values(s.calendar.agents).every(a=>a.placeId==='cinema')};
  });
  assert.deepEqual(eveningMid,{accepted:'accepted',completed:0,bookings:3,atShow:true});
  await page.reload();
  const eveningEnd=await page.evaluate(async()=>{
   const {advancePilot}=await import('/autonomous-pilot.mjs');
   const {observeCulture}=await import('/culture-invitations.mjs');
   const {reconcileEconomy}=await import('/household-economy.mjs');
   const store=window.CivicationAICheckpoints.create({namespace:'evening-test',compressed:true}),r=await store.read(),s=advancePilot(r.snapshot,360);
   const before=JSON.stringify(s);observeCulture(s);await store.save(s,r.revision);
   return {completed:s.culture.completed.length,finish:s.culture.completed[0].minute,balanced:Object.keys(s.calendar.agents).every(id=>reconcileEconomy(s,id).ok&&s.calendar.agents[id].balanceOre===12700&&s.calendar.agents[id].placeId==='home'),memories:Object.values(s.calendar.agents).reduce((n,a)=>n+a.memory.filter(m=>m.kind==='culture').length,0),replay:JSON.stringify(s)===before};
  });
  assert.deepEqual(eveningEnd,{completed:1,finish:285,balanced:true,memories:2,replay:true});
  const cityEveningMid=await page.evaluate(async()=>{
   const {buildCalendar}=await import('/calendar-engine.mjs');
   const {startPilot,advancePilot}=await import('/autonomous-pilot.mjs');
   const agents=Object.fromEntries(Array.from({length:2},(_,i)=>['npc:'+i,{kind:'npc',placeId:'home',homeId:'home',balanceOre:20000,busyUntil:0,mobilityPolicy:{modes:['walk']}}]));
   const profiles=Object.fromEntries(Object.keys(agents).map(id=>[id,{needs:{hunger:0,fatigue:0},interests:['film'],socialPolicy:{enabled:true,initiative:1,openness:1,threshold:.3,receptivity:.8,blockedIds:[]},culturePolicy:{enabled:true,initiative:1,willingness:1,threshold:.5,maxPriceOre:10000,extendedEvening:true,maxEveningMinutes:360,cityEvening:true},economyPolicy:{foodReserveOre:7000,aidDailyCapOre:0,rentOre:0,fixedOre:0,work:null}}]));
   const city={version:1,places:{home:{opening:[[0,168]]},cinema:{opening:[[0,168]],socialAllowed:true},restaurant:{opening:[[0,168]],socialAllowed:true},cafe:{opening:[[0,168]],socialAllowed:true}},routes:[{id:'home-dinner',from:'home',to:'restaurant',mode:'walk',minutes:10,costOre:100},{id:'dinner-film',from:'restaurant',to:'cinema',mode:'walk',minutes:15,costOre:200},{id:'film-cafe',from:'cinema',to:'cafe',mode:'walk',minutes:10,costOre:300},{id:'cafe-home',from:'cafe',to:'home',mode:'walk',minutes:15,costOre:200}]};
   const e={id:'film-fixture',kind:'culture',placeId:'cinema',topicId:'film',startMinute:80,durationMinutes:150,priceOre:4000,admission:true,syntheticAdmission:true,syntheticExactPrice:true,syntheticEvening:true,syntheticCityEvening:true,mealBeforeId:'dinner',mealAfterId:'dessert'};
   const meals=[{id:'dinner',kind:'culture-meal',placeId:'restaurant',startMinute:35,durationMinutes:30,priceOre:2000,relief:40,syntheticAdmission:true,syntheticExactPrice:true},{id:'dessert',kind:'culture-meal',placeId:'cafe',startMinute:240,durationMinutes:30,priceOre:1000,relief:20,syntheticAdmission:true,syntheticExactPrice:true}];
   const s=advancePilot(startPilot(buildCalendar({city,hour:0,agents,venues:{home:{capacity:2},cinema:{capacity:2},restaurant:{capacity:2},cafe:{capacity:2}}},[e,...meals]),profiles,{synthetic:true}),70);
   await window.CivicationAICheckpoints.create({namespace:'city-evening-test',compressed:true}).save(s,0);
   return {accepted:s.culture.invitations[0].status,completed:s.culture.completed.length,bookings:s.calendar.bookings.length,inTransfer:Object.values(s.calendar.agents).every(a=>a.placeId===null)};
  });
  assert.deepEqual(cityEveningMid,{accepted:'accepted',completed:0,bookings:3,inTransfer:true});
  await page.reload();
  const cityEveningEnd=await page.evaluate(async()=>{
   const {advancePilot}=await import('/autonomous-pilot.mjs');
   const {observeCulture}=await import('/culture-invitations.mjs');
   const {reconcileEconomy}=await import('/household-economy.mjs');
   const store=window.CivicationAICheckpoints.create({namespace:'city-evening-test',compressed:true}),r=await store.read(),s=advancePilot(r.snapshot,360);
   const before=JSON.stringify(s);observeCulture(s);await store.save(s,r.revision);
   return {completed:s.culture.completed.length,transfers:s.calendar.legs.filter(l=>l.type!=='event'&&l.status==='completed').length,finish:s.culture.completed[0].minute,balanced:Object.keys(s.calendar.agents).every(id=>reconcileEconomy(s,id).ok&&s.calendar.agents[id].balanceOre===12200&&s.calendar.agents[id].placeId==='home'),memories:Object.values(s.calendar.agents).reduce((n,a)=>n+a.memory.filter(m=>m.kind==='culture').length,0),replay:JSON.stringify(s)===before};
  });
  assert.deepEqual(cityEveningEnd,{completed:1,transfers:8,finish:285,balanced:true,memories:2,replay:true});
  console.log('City culture evening browser smoke passed: three venues, four routes per actor, compressed transfer reload and exact ledger.');
  console.log('Extended culture evening browser smoke passed: dinner, show, dessert, compressed reload and return.');
  console.log('Culture invitation browser smoke passed: consent, compressed travel reload, exact spending and distinct memories.');
  console.log('Calendar archive browser smoke passed: atomic compressed envelope, reload, exact history and continuation.');
  console.log('Compressed AI checkpoint browser proof: '+JSON.stringify(compressed));
  console.log('Career browser smoke passed: study reload, exams, limited jobs, completed work and exact ledger.');
  console.log('Economy browser smoke passed: completed work, payroll, assistance, reload and exact ledger.');
  console.log('Group browser smoke passed: 27 groups, 162 pair links, 216 trips, reload and exact individual budgets.');
  console.log('Social browser smoke passed: 54 completed conversations, 108 directional edges, 108 distinct memories, reload and replay.');
  console.log('Autonomous browser smoke passed: 108 actors, individual activity choices, mid-travel reload, complete travel, spending and learning.');
  console.log('IndexedDB browser smoke passed: 108 synthetic agents, reload, concurrent revision guard, rollback, namespace isolation.');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
