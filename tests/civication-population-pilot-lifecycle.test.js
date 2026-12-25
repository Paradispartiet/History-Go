const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
function exercise(read,check){
const data=Object.fromEntries(Object.entries({source:"docs/civication/character-candidates-108.json",locations:"data/Civication/map/phaseLocations.json",proposals:"docs/civication/character-candidates-108.place-proposals.json",historyPeople:"data/Civication/historyPeople_index.json",friends:"data/Civication/map/friends.json",place:"data/places/by/oslo/places/st_hanshaugen_park.json",secondPlace:"data/places/natur/oslo/sognsvann.json"}).map(([k,p])=>[k,JSON.parse(read(p))]));
const scripts=["js/Civication/core/civicationCalendar.js","js/Civication/core/CivicationTravelState.js","js/Civication/systems/civicationPopulationSchedule.js","js/Civication/systems/civicationPopulationTimeline.js","js/Civication/systems/civicationPopulationEncounters.js","js/Civication/systems/civicationRelationshipEngine.js","js/Civication/systems/civicationFriendMessages.js","js/Civication/ui/CivicationPopulationCharacterCard.js","js/Civication/ui/CivicationPopulationDirectory.js","js/Civication/systems/civicationPopulationRuntimeAdapter.js"];
const storage=new Map();let fail=false;
const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>{if(fail)throw Error("fixture storage failure");storage.set(k,String(v));},removeItem:k=>storage.delete(k)};
function boot(){
 const w={localStorage,dispatchEvent(){},addEventListener(){},CIVICATION_POPULATION_INVITATIONS_ENABLED:true};
 for(const p of scripts)new Function("window","localStorage","module","Event",read(p))(w,localStorage,undefined,class Event{});
 w.CivicationPopulationRuntimeAdapter=w.CivicationPopulationRuntimeAdapterFactory.create(w,data);
 return w;
}
let w=boot();const setup=(day,minute,place="st_hanshaugen_park",phase="forenoon")=>{
 w.CivicationCalendar.setClock({startDateISO:"2026-01-05",dayIndex:day,currentMinutes:minute,phase,isLoggedIn:false});
 w.CivicationTravelState.setState({currentLocation:{placeId:place,status:"arrived",dayIndex:day,calendarMinute:minute-5}});
};
const ops=()=>w.CivicationPopulationRuntimeAdapter.getEncounterOpportunities();
const dir=()=>w.CivicationPopulationDirectory.list(w.CivicationPopulationDirectory.liveContext(w));
check("ten authored candidates",w.CivicationPopulationRuntimeAdapter.getPilotStatus().candidates===10);
check("no encounters without arrival",ops().length===0);
const plans=()=>w.CivicationPopulationRuntimeAdapter.getPublicDayPlans();
setup(4,1100,"other","evening");
check("public plan available before arrival",plans().some(p=>p.placeId==="st_hanshaugen_park"&&p.startMinute===1110&&p.status==="upcoming"));
setup(4,1110,"other","evening");
check("public plan window does not imply presence",plans().some(p=>p.placeId==="st_hanshaugen_park"&&p.status==="planned_window"&&p.confirmedPresence===false)&&ops().length===0);
check("only public pilot locations",plans().every(p=>["st_hanshaugen_park","sognsvann"].includes(p.placeId)));
check("no private identity data in public plans",plans().every(p=>!p.name&&!p.private_constraint));
setup(4,1439,"other","evening");
check("expired plans removed",plans().every(p=>p.endMinute>1439));
w.CIVICATION_POPULATION_INVITATIONS_ENABLED=false;
check("disabled pilot exposes no plans",plans().length===0);
w.CIVICATION_POPULATION_INVITATIONS_ENABLED=true;

const met=new Set();
for(const [d,m,phase] of [[2,1080,"evening"],[5,1050,"afternoon"],[6,600,"forenoon"],[6,660,"forenoon"],[6,720,"lunch"],[6,840,"afternoon"],[7,690,"forenoon"],[7,720,"lunch"]]){
 setup(d,m,"st_hanshaugen_park",phase);for(const o of ops())met.add(o.candidateId);
}
check("original eight can be encountered at authored times",met.size===8);
setup(4,1110,"st_hanshaugen_park","evening");check("Nora at Thursday 18:30",ops().some(o=>o.name==="Nora Adeyemi"));for(const o of ops())met.add(o.candidateId);
setup(7,630,"sognsvann");check("Janne at Sognsvann Sunday 10:30",ops().some(o=>o.name==="Janne Okoye"));for(const o of ops())met.add(o.candidateId);
check("all ten reachable",met.size===10);
setup(7,630,"st_hanshaugen_park");check("Janne not present at wrong park",ops().every(o=>o.name!=="Janne Okoye"));
setup(4,1110,"sognsvann","evening");check("Nora not present at wrong park",ops().every(o=>o.name!=="Nora Adeyemi"));
setup(6,600,"other");check("wrong place blocks encounters",ops().length===0);
setup(6,599);check("before planned start blocks encounter",ops().length===0);
setup(6,600);check("no acquaintance before greeting",dir().length===0);
const first=ops().find(o=>o.name==="Anita Novak");
check("Anita at Saturday 10",!!first);
w.CivicationCalendar.setClock({isLoggedIn:true});check("work blocks encounter",ops().length===0);
w.CivicationCalendar.setClock({isLoggedIn:false});
w.CivicationTravelState.updateState({activeTrip:{id:"fixture"}});check("active travel blocks encounter",ops().length===0);
w.CivicationTravelState.updateState({activeTrip:null});
fail=true;const bad=w.CivicationPopulationRuntimeAdapter.greet(first.eventId);fail=false;
check("failed write reported honestly",bad.ok===false&&bad.reason==="storage");
check("failed write leaves no relationship",dir().length===0&&ops().some(o=>o.eventId===first.eventId));
const result=w.CivicationPopulationRuntimeAdapter.greet(first.eventId);
check("durable first greeting",result.ok&&result.persisted&&result.relationship.relationshipLevel===1);
check("first greeting visible in directory",dir().length===1&&dir()[0].name==="Anita Novak");
check("repeated greeting blocked",!w.CivicationPopulationRuntimeAdapter.greet(first.eventId).ok);
w=boot();check("directory survives reload",dir().length===1&&dir()[0].relationshipLevel===1);
check("duplicate remains blocked after reload",ops().every(o=>o.eventId!==first.eventId));
setup(13,600);const second=ops().find(o=>o.friendId===first.friendId);check("new weekly occurrence",!!second&&second.eventId!==first.eventId);
check("second encounter forms acquaintance",w.CivicationPopulationRuntimeAdapter.greet(second.eventId).relationship.relationshipLevel===2);
check("profile reveals interests after acquaintance",w.CivicationPopulationDirectory.detail(w.CivicationPopulationDirectory.liveContext(w),first.friendId).profile.interests.length===2);
check("other candidates remain unmet",dir().length===1);
w.CIVICATION_POPULATION_INVITATIONS_ENABLED=false;check("disabled mode hides pilot",ops().length===0&&w.CivicationPopulationDirectory.liveContext(w)===null);
}
test("population pilot using real modules, with simulated storage and travel inputs",()=>exercise(p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8"),(name,ok)=>assert.ok(ok,name)));
