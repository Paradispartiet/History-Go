const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const place = id => JSON.parse(read(`data/places/kunst/oslo/places_kunst/${id}.json`));

function scenario(job = { career_id:"kunst", role_key:"kunst_publikum_og_formidling", title:"Vertskap", salary_tier:1 }) {
  let active = job, started = 0, action = { slot:"go_to_work" };
  let date = "calendar-day:18";
  const clock = { dayIndex:19, currentMinutes:480, phase:"morning" };
  let state = {};
  const opened = [];
  const window = {
    Event, dispatchEvent() {},
    CivicationCalendar:{ getClock:()=>({...clock}), getPhase:()=>clock.phase,
      getCurrentPhaseEndMinute:()=>540, getPhaseEndMinute:phase=>phase==="morning"?540:600, getMapTravelDayEndMinute:()=>1380,
      advanceByMinutes(n){clock.currentMinutes+=n;return {...clock};}, setClock(p){Object.assign(clock,p);},
      setPhase(p){clock.phase=p;clock.currentMinutes=Math.max(clock.currentMinutes,540);} },
    CivicationState:{getActivePosition:()=>active,setActivePosition:v=>{active=v;}},
    CivicationNextActionSelector:{getCurrent:()=>action},
    CivicationWorkdayRuntime:{startWorkday(){started++;date=`calendar-day:${clock.dayIndex}`;},
      getRuntime:()=>({active:true,started_date:date})},
    CivicationDayProgression:{inspect:()=>({canAdvance:false}),advancePhaseIfReady(){throw Error("commute must not consume its own mail");}},
    CivicationSpatialDayBridge:{openPlannedPlace(ctx){opened.push(ctx);return true;}},
    localStorage:{getItem:key=>state[key]??null,setItem:(key,value)=>{state[key]=value;}}
  };
  const context = vm.createContext({ window, Event, console });
  for (const file of ["core/CivicationTravelState.js","systems/civicationDayFlow.js"]) {
    vm.runInContext(read("js/Civication/"+file),context,{filename:file});
  }
  return { w:window, clock, opened, started:()=>started, act:()=>active, setAction:v=>{action=v;},
    flow:window.CivicationDayFlow, travel:window.CivicationTravelState };
}

test("explicit museum assignment preserves the job and never starts the shift or moves the clock",()=>{
  const s=scenario();
  assert.equal(s.flow.selectMuseumWorkplace("bakke"),false);
  assert.equal(s.flow.selectMuseumWorkplace("munch_museet"),true);
  assert.equal(s.act().salary_tier,1);
  assert.equal(s.act().place_id,"munch_museet");
  assert.equal(s.flow.selectMuseumWorkplace("nasjonalmuseet"),false);
  assert.equal(s.flow.openMuseumCommute(),true);
  assert.equal(s.opened[0].place_id,"munch_museet");
  assert.equal(s.clock.currentMinutes,480);
  assert.equal(s.started(),0);
  assert.equal(s.flow.goToWork().reason,"workplace_arrival_required");
});

test("MUNCH commute reaches 09:00 while the required morning mail remains pending",()=>{
  const s=scenario(), dest=place("munch_museet");
  s.flow.selectMuseumWorkplace(dest.id);
  const quote=s.travel.previewMapTravel(dest);
  assert.equal(quote.durationMinutes,60);
  assert.equal(quote.arrivalMinute,540);
  assert.equal(quote.crossesPhase,false);
  assert.equal(s.travel.takeMapTravel(dest,quote).ok,true);
  assert.equal(s.clock.phase,"morning");
  assert.equal(s.started(),0);
  assert.equal(s.travel.getState().travelLog.length,1);
  assert.equal(s.flow.goToWork().ok,true);
  assert.equal(s.clock.currentMinutes,540);
  assert.equal(s.clock.phase,"forenoon");
  assert.equal(s.flow.goToWork().reason,"workday_already_started");
  assert.equal(s.started(),1);
});

test("only the selected workplace and a real current commute get the extended boundary",()=>{
  const s=scenario(), m=place("munch_museet"), n=place("nasjonalmuseet");
  s.flow.selectMuseumWorkplace(m.id);
  s.setAction({slot:"other_task"});
  assert.equal(s.travel.previewMapTravel(m).reason,"phase_tasks");
  s.setAction({slot:"go_to_work",isStoryCheckpoint:true});
  assert.equal(s.travel.previewMapTravel(m).reason,"phase_tasks");
  s.setAction({slot:"go_to_work"});
  s.clock.currentMinutes=520;
  assert.equal(s.travel.previewMapTravel(n).reason,"phase_tasks");
  const later = s.travel.previewMapTravel(m);
  assert.equal(later.arrivalMinute,580);
  assert.equal(s.travel.takeMapTravel(m,later).ok,true);
  assert.equal(s.flow.goToWork().ok,true);
  assert.equal(s.clock.currentMinutes,580,"late arrival is not moved back to 09:00");
});

test("a previous day's arrival and a visit to the wrong museum cannot unlock a shift",()=>{
  const s=scenario(), m=place("munch_museet"), n=place("nasjonalmuseet");
  s.flow.selectMuseumWorkplace(n.id);
  assert.equal(s.travel.takeMapTravel(n,s.travel.previewMapTravel(n)).ok,true);
  assert.equal(s.flow.museumShiftLabel(),"Vent til kl. 09.00 og start vakta");
  s.clock.dayIndex+=1; s.clock.currentMinutes=480;
  assert.equal(s.flow.goToWork().reason,"workplace_arrival_required");
  s.travel.setState({currentLocation:{placeId:m.id, dayIndex:s.clock.dayIndex, calendarMinute:480,status:"arrived"}});
  assert.equal(s.flow.goToWork().reason,"workplace_arrival_required");
  assert.equal(s.started(),0);
});

test("generic and existing real employer jobs remain unchanged",()=>{
  const generic=scenario();
  assert.equal(generic.flow.goToWork().ok,true);
  const employer=scenario({career_id:"kunst",role_key:"kunst_publikum_og_formidling",employer_context:{place_id:"other"}});
  assert.equal(employer.flow.selectMuseumWorkplace("munch_museet"),false);
  assert.equal(employer.flow.goToWork().ok,true);
});
