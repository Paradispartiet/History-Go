const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
function exercise(read,check){
const data=Object.fromEntries(Object.entries({source:"docs/civication/character-candidates-108.json",locations:"data/Civication/map/phaseLocations.json",proposals:"docs/civication/character-candidates-108.place-proposals.json",historyPeople:"data/Civication/historyPeople_index.json",friends:"data/Civication/map/friends.json",place:"data/places/by/oslo/places/st_hanshaugen_park.json",secondPlace:"data/places/natur/oslo/sognsvann.json",myralokka:"data/places/natur/oslo/places_oslo_natur_akerselvarute/myralokka.json",kuba:"data/places/natur/oslo/places_oslo_natur_akerselvarute/kuba_parken.json",vigeland:"data/places/by/oslo/places/vigelandsparken.json",garden:"data/places/vitenskap/oslo/places_vitenskap/botanisk_hage.json",birdHide:"data/places/natur/oslo/places_oslo_natur_ostensjovannet/ostensjovannet_fugletarn.json",library:"data/places/by/oslo/places/deichman_bjorvika.json",games:"data/places/subkultur/oslo/house_of_nerds.json",engebret:"data/places/naeringsliv/oslo/places_naeringsliv_oslo_oppdag_kvadraturen_batch_02/cafe_engebret.json",localLibrary:"data/places/litteratur/oslo/places_litteratur/deichman_grunerlokka.json",fitnessPark:"data/places/sport/europa/norway/urban_movement/furuset_aktivitetspark/furuset_aktivitetspark.json",pool:"data/places/sport/europa/norway/oslo_sport/toyenbadet.json",football:"data/places/sport/europa/norway/oslo_sport/daelenenga_idrettspark.json",museum:"data/places/kunst/oslo/places_kunst/nasjonalmuseet.json",opera:"data/places/scenekunst/oslo/places_scenekunst/operahuset.json"}).map(([k,p])=>[k,JSON.parse(read(p))]));
const scripts=["js/Civication/core/civicationCalendar.js","js/Civication/core/CivicationTravelState.js","js/Civication/systems/civicationPopulationSchedule.js","js/Civication/systems/civicationPopulationTimeline.js","js/Civication/systems/civicationPopulationEncounters.js","js/Civication/systems/civicationRelationshipEngine.js","js/Civication/systems/civicationFriendMessages.js","js/Civication/ui/CivicationPopulationCharacterCard.js","js/Civication/ui/CivicationPopulationDirectory.js","js/Civication/systems/civicationPopulationRuntimeAdapter.js"];
const cultureReview=JSON.parse(read("docs/civication/population-culture-event-review-20261213.json")),cultureManifest=JSON.parse(read("data/events/events_manifest.json"));
const cultureReviewData={review:cultureReview,manifest:cultureManifest,observations:JSON.parse(read("docs/civication/population-culture-source-observations-20261213.json")),eventFiles:Object.fromEntries(cultureManifest.files.map(f=>[f.path,JSON.parse(read(f.path))]))};
const cultureScripts=["Calendar","Flex","Choice","SharedIntentions"].map(n=>"js/Civication/systems/civicationPopulationCulture"+n+".js");
const storage=new Map();let fail=false;
const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>{if(fail)throw Error("fixture storage failure");storage.set(k,String(v));},removeItem:k=>storage.delete(k)};
function boot(withCulture=true){
 const w={localStorage,dispatchEvent(){},addEventListener(){},CIVICATION_POPULATION_INVITATIONS_ENABLED:true};
 for(const p of [...scripts,...(withCulture?cultureScripts:[])])new Function("window","localStorage","module","Event",read(p))(w,localStorage,undefined,class Event{});
 w.CivicationPopulationRuntimeAdapter=w.CivicationPopulationRuntimeAdapterFactory.create(w,{...data,cultureReviewData:withCulture?cultureReviewData:null});
 return w;
}
let w=boot();const setup=(day,minute,place="st_hanshaugen_park",phase="forenoon")=>{
 w.CivicationCalendar.setClock({startDateISO:"2026-01-05",dayIndex:day,currentMinutes:minute,phase,isLoggedIn:false});
 w.CivicationTravelState.setState({currentLocation:{placeId:place,status:"arrived",dayIndex:day,calendarMinute:minute-5}});
};
const ops=()=>w.CivicationPopulationRuntimeAdapter.getEncounterOpportunities();
const dir=()=>w.CivicationPopulationDirectory.list(w.CivicationPopulationDirectory.liveContext(w));
check("seventy-two authored candidates",w.CivicationPopulationRuntimeAdapter.getPilotStatus().candidates===72);
check("no encounters without arrival",ops().length===0);
const culture=w.CivicationPopulationRuntimeAdapter.getCultureReviewStatus();
check("culture review loaded without activating any characters",culture.status==="review_only"&&culture.reviewedRoutines===65&&culture.sourceObservations===12&&culture.projectedCandidates===0&&culture.activeCharacters===0&&!culture.invitationExecution);
check("optional culture review can be absent",boot(false).CivicationPopulationRuntimeAdapter.getCultureReviewStatus().status==="unavailable");
check("culture does not modify existing pilot count",w.CivicationPopulationRuntimeAdapter.getPilotStatus().candidates===72);
const met=new Set();
for(const [d,m,phase] of [[2,1080,"evening"],[5,1050,"afternoon"],[6,600,"forenoon"],[6,660,"forenoon"],[6,720,"lunch"],[6,840,"afternoon"],[7,690,"forenoon"],[7,720,"lunch"]]){
 setup(d,m,"st_hanshaugen_park",phase);for(const o of ops())met.add(o.candidateId);
}
check("original eight can be encountered at authored times",met.size===8);
setup(4,1110,"st_hanshaugen_park","evening");check("Nora at Thursday 18:30",ops().some(o=>o.name==="Nora Adeyemi"));for(const o of ops())met.add(o.candidateId);
setup(7,630,"sognsvann");check("Janne at Sognsvann Sunday 10:30",ops().some(o=>o.name==="Janne Okoye"));for(const o of ops())met.add(o.candidateId);
check("original ten reachable",met.size===10);
const riverCases=[[3,960,"kuba_parken","Amalie Tesfaye"],[2,660,"myralokka","Isak Farah"],[2,1050,"myralokka","Ragnhild Costa"],[7,660,"kuba_parken","Joakim Nguyen"],[7,720,"kuba_parken","Astrid Farouk"],[4,1080,"myralokka","Kristin Amini"],[2,1080,"kuba_parken","Omar Hellevik"],[7,840,"myralokka","Laila Strandberg"],[7,600,"myralokka","Pål Kovač"],[6,840,"kuba_parken","Linn Haddad"],[6,630,"kuba_parken","Selma Borgen"]];
for(const [d,m,place,name] of riverCases){
 setup(d,m,place,m>=1080?"evening":m>=720?"afternoon":"forenoon");
 const o=ops().find(o=>o.name===name);check(name+" reachable at departure",!!o);if(o)met.add(o.candidateId);
 setup(d,m+9,place,m>=1080?"evening":m>=720?"afternoon":"forenoon");check(name+" available at minute nine",ops().some(o=>o.name===name));
 setup(d,m+10,place,m>=1080?"evening":m>=720?"afternoon":"forenoon");check(name+" unavailable after departure",ops().every(o=>o.name!==name));
 setup(d,m,place==="myralokka"?"kuba_parken":"myralokka",m>=1080?"evening":m>=720?"afternoon":"forenoon");check(name+" absent at other area",ops().every(o=>o.name!==name));
}
check("original twenty-one reachable",met.size===21);
for(const [d,m,name] of [[3,990,"Mikkel Okafor"],[7,720,"Linnea Sato"],[7,660,"Oskar Haddad"],[7,660,"Amalie Demir"]]){
 setup(d,m-1,"vigelandsparken","afternoon");check(name+" absent before start",ops().every(o=>o.name!==name));
 setup(d,m,"vigelandsparken","afternoon");const o=ops().find(o=>o.name===name);check(name+" available at start",!!o);if(o)met.add(o.candidateId);
 setup(d,m+9,"vigelandsparken","afternoon");check(name+" available at minute nine",ops().some(o=>o.name===name));
 setup(d,m+10,"vigelandsparken","afternoon");check(name+" absent after window",ops().every(o=>o.name!==name));
 setup(d,m,"st_hanshaugen_park","afternoon");check(name+" absent at wrong park",ops().every(o=>o.name!==name));
}
check("original twenty-five reachable",met.size===25);
const gardenBirdCases=[[7,660,"botanisk_hage","Elena Stokke"],[88,1080,"botanisk_hage","Kari Dervishi"],[7,630,"botanisk_hage","Dagny Karim"],[7,660,"botanisk_hage","Perin Johansen"],[87,1110,"botanisk_hage","Dina Mikkelsen"],[7,540,"ostensjovannet_fugletarn","Rania Vik"],[6,570,"ostensjovannet_fugletarn","Samira Nystad"],[6,570,"ostensjovannet_fugletarn","Eirik Salazar"],[7,840,"ostensjovannet_fugletarn","Ida Sokolov"]];
for(const [d,m,place,name] of gardenBirdCases){
 const phase=m>=1080?"evening":m>=720?"afternoon":"forenoon";
 setup(d,m-1,place,phase);check(name+" absent before start",ops().every(o=>o.name!==name));
 setup(d,m,place,phase);const o=ops().find(o=>o.name===name);check(name+" available at start",!!o);if(o)met.add(o.candidateId);
 setup(d,m+9,place,phase);check(name+" available at minute nine",ops().some(o=>o.name===name));
 setup(d,m+10,place,phase);check(name+" absent after window",ops().every(o=>o.name!==name));
 setup(d,m,place==="botanisk_hage"?"ostensjovannet_fugletarn":"ostensjovannet",phase);check(name+" absent at wrong area",ops().every(o=>o.name!==name));
}
check("original thirty-four reachable across seasons",met.size===34);
const libraryCases=[[2,1080,"Nora Bakke"],[3,1080,"Sofia Tran"],[2,720,"Daniel Hauge"],[4,1080,"Eva Solheim"],[4,1140,"Anders Tesfai"],[2,1080,"Leila Strand"],[3,1080,"Bjørn Choudhury"],[1,1140,"Anita Novak"],[4,1080,"Rune Bhandari"],[2,1080,"Sunniva Park"],[7,840,"Miriam Solås"],[2,1080,"Erik Sørensen"],[2,1110,"Sebastian Nouri"],[7,840,"Arvid Benali"]];
for(const [d,m,name] of libraryCases){
 const phase=m>=1080?"evening":"afternoon";
 setup(d,m-1,"deichman_bjorvika",phase);check(name+" library absent before start",ops().every(o=>o.name!==name));
 setup(d,m,"deichman_bjorvika",phase);const o=ops().find(o=>o.name===name);check(name+" library available at start",!!o&&o.activityId.startsWith("simulated_library_arrival:"));if(o)met.add(o.candidateId);
 setup(d,m+9,"deichman_bjorvika",phase);check(name+" library available at minute nine",ops().some(o=>o.name===name));
 setup(d,m+10,"deichman_bjorvika",phase);check(name+" library absent after window",ops().every(o=>o.name!==name));
 setup(d,m,"wrong_library",phase);check(name+" library absent at wrong venue",ops().every(o=>o.name!==name));
}
check("original forty-seven reachable across venues",met.size===47);
const gamesCases=[[6,840,"Mikkel Okafor"],[5,1140,"Sander Petrov"],[2,1080,"Hanna Iversen"],[5,1110,"Fatima Vik"],[3,1050,"Joakim Nguyen"],[7,840,"Thomas Varela"],[2,1140,"Noah Berglund"],[4,1140,"Nabil Ødegård"],[2,1080,"Felix Nilsen"]];
for(const [d,m,name] of gamesCases){
 const phase=m>=1080?"evening":"afternoon";
 setup(d,m-1,"house_of_nerds",phase);check(name+" games absent before start",ops().every(o=>o.name!==name));
 setup(d,m,"house_of_nerds",phase);const o=ops().find(o=>o.name===name);check(name+" games available at start",!!o&&o.activityId.startsWith("simulated_games_arrival:"));if(o)met.add(o.candidateId);
 setup(d,m+9,"house_of_nerds",phase);check(name+" games available at minute nine",ops().some(o=>o.name===name));
 setup(d,m+10,"house_of_nerds",phase);check(name+" games absent after window",ops().every(o=>o.name!==name));
 setup(d,m,"deichman_bjorvika",phase);check(name+" games absent at wrong venue",ops().every(o=>o.name!==name));
}
check("original fifty-four reachable across venues",met.size===54);
setup(5,749,"cafe_engebret","lunch");check("Sander absent before arrival",ops().every(o=>o.name!=="Sander Okafor"));
setup(5,750,"cafe_engebret","lunch");const cafeGuest=ops().find(o=>o.name==="Sander Okafor");check("Sander available at lunch arrival",!!cafeGuest&&cafeGuest.activityId.startsWith("simulated_cafe_arrival:"));if(cafeGuest)met.add(cafeGuest.candidateId);
setup(5,759,"cafe_engebret","lunch");check("Sander available at minute nine",ops().some(o=>o.name==="Sander Okafor"));
setup(5,760,"cafe_engebret","lunch");check("Sander unavailable after window",ops().every(o=>o.name!=="Sander Okafor"));
setup(5,750,"house_of_nerds","lunch");check("Sander absent at wrong venue",ops().every(o=>o.name!=="Sander Okafor"));
check("original fifty-five reachable across venues",met.size===55);
const localCases=[[6,900,"Mina Eriksen","deichman_grunerlokka","simulated_local_library_arrival:"],[6,780,"Sana Holberg","deichman_grunerlokka","simulated_local_library_arrival:"],[97,570,"Sofia Tran","furuset_aktivitetspark","simulated_outdoor_fitness_arrival:"],[93,1080,"Helene Adebayo","furuset_aktivitetspark","simulated_outdoor_fitness_arrival:"],[97,660,"Noah Berglund","furuset_aktivitetspark","simulated_outdoor_fitness_arrival:"],[98,840,"Aisha Torgersen","furuset_aktivitetspark","simulated_outdoor_fitness_arrival:"],[93,1110,"Magnus Afolabi","furuset_aktivitetspark","simulated_outdoor_fitness_arrival:"],[94,1050,"Ingeborg Dias","furuset_aktivitetspark","simulated_outdoor_fitness_arrival:"],[93,1140,"Aksel Rahimi","furuset_aktivitetspark","simulated_outdoor_fitness_arrival:"],[94,1020,"Lene Petrov","furuset_aktivitetspark","simulated_outdoor_fitness_arrival:"],[94,1140,"Kristoffer Duarte","furuset_aktivitetspark","simulated_outdoor_fitness_arrival:"],[92,720,"Johan Bektas","furuset_aktivitetspark","simulated_outdoor_fitness_arrival:"]];
for(const [d,m,name,place,prefix] of localCases){
 const phase=m>=1080?"evening":m>=720?"afternoon":"forenoon";
 setup(d,m-1,place,phase);check(name+" absent before arrival",ops().every(o=>o.name!==name));
 setup(d,m,place,phase);const o=ops().find(o=>o.name===name);check(name+" available at arrival",!!o&&o.activityId.startsWith(prefix));if(o)met.add(o.candidateId);
 setup(d,m+9,place,phase);check(name+" available at minute nine",ops().some(o=>o.name===name));
 setup(d,m+10,place,phase);check(name+" absent after window",ops().every(o=>o.name!==name));
 setup(d,m,"cafe_engebret",phase);check(name+" absent at wrong venue",ops().every(o=>o.name!==name));
}
check("original sixty-three reachable across venues",met.size===63);
const sportsCases=[[6,600,"Nora Bakke","toyenbadet","simulated_pool_entrance:"],[7,630,"Kaja Kowalska","toyenbadet","simulated_pool_entrance:"],[1,1110,"Rima Bergström","toyenbadet","simulated_pool_entrance:"],[6,600,"Sigrid Mohan","toyenbadet","simulated_pool_entrance:"],[7,600,"Grete Okafor","toyenbadet","simulated_pool_entrance:"],[4,1080,"Martin El-Sayed","daelenenga_idrettspark","simulated_football_arrival:"],[7,780,"Leila Strand","daelenenga_idrettspark","simulated_football_arrival:"],[6,840,"Nabil Ødegård","daelenenga_idrettspark","simulated_football_arrival:"],[4,1140,"Elias Haddadi","daelenenga_idrettspark","simulated_football_arrival:"],[1,1080,"Jonas Aydin","daelenenga_idrettspark","simulated_football_arrival:"],[7,780,"Sebastian Nouri","daelenenga_idrettspark","simulated_football_arrival:"]];
for(const [d,m,name,place,prefix] of sportsCases){
 const phase=m>=1080?"evening":m>=720?"afternoon":"forenoon";
 setup(d,m-1,place,phase);check(name+" sports absent before arrival",ops().every(o=>o.name!==name));
 setup(d,m,place,phase);const o=ops().find(o=>o.name===name);check(name+" sports available at arrival",!!o&&o.activityId.startsWith(prefix));if(o)met.add(o.candidateId);
 setup(d,m+9,place,phase);check(name+" sports available at minute nine",ops().some(o=>o.name===name));
 setup(d,m+10,place,phase);check(name+" sports absent after window",ops().every(o=>o.name!==name));
 setup(d,m,"cafe_engebret",phase);check(name+" sports absent at wrong venue",ops().every(o=>o.name!==name));
}
check("original seventy reachable across venues",met.size===70);
for(const [d,m,name,place,prefix] of [[6,840,"Robin Shah","nasjonalmuseet","simulated_museum_forecourt:"],[7,900,"Markus Karimi","operahuset","simulated_opera_foyer:"]]){
 setup(d,m-1,place,"afternoon");check(name+" absent before arrival",ops().every(o=>o.name!==name));
 setup(d,m,place,"afternoon");const o=ops().find(o=>o.name===name);check(name+" available at arrival",!!o&&o.activityId.startsWith(prefix));if(o)met.add(o.candidateId);
 setup(d,m+9,place,"afternoon");check(name+" available at minute nine",ops().some(o=>o.name===name));
 setup(d,m+10,place,"afternoon");check(name+" absent after window",ops().every(o=>o.name!==name));
 setup(d,m,place==="operahuset"?"nasjonalmuseet":"operahuset","afternoon");check(name+" absent at wrong venue",ops().every(o=>o.name!==name));
}
check("all seventy-two reachable across venues",met.size===72);
setup(4,1110,"vika_kino","evening");check("unconfirmed cinema not activated",ops().length===0);
setup(4,1110,"hausmania","evening");check("unconfirmed rehearsal access not activated",ops().length===0);
setup(6,540,"toyenbadet");check("Vilde excluded before opening",ops().every(o=>o.name!=="Vilde Hassan"));
setup(356,600,"toyenbadet");check("festive period recurring swimming suspended",ops().length===0);
for(const [d,m,name,place] of localCases.filter(x=>x[3]==="furuset_aktivitetspark")){
 setup(d-91,m,place,m>=1080?"evening":"forenoon");check(name+" winter training not assumed",ops().every(o=>o.name!==name));
}
setup(2,1110,"deichman_grunerlokka","evening");check("Sigrid held outside staffed hours",ops().every(o=>o.name!=="Sigrid Mohan"));
for(const [d,m] of [[1,660],[6,600],[6,690],[6,720],[6,780],[7,600],[7,720],[7,780]]){
 setup(d,m,"cafe_engebret","lunch");check("closed restaurant at "+d+":"+m,ops().length===0);
}
for(const [d,m] of [[2,1020],[6,600],[6,720],[7,660],[7,930]]){
 setup(d,m,"salt_oslo","afternoon");check("SALT suspended at "+d+":"+m,ops().length===0);
}
for(const [d,m,name] of [[5,840,"Daniel Hauge"],[7,720,"Rakel Eide"],[6,600,"Rafael Hovland"],[7,750,"Ingeborg Dias"]]){
 setup(d,m,"house_of_nerds","afternoon");check(name+" excluded before conservative opening",ops().every(o=>o.name!==name));
}
setup(4,1080,"botanisk_hage","evening");check("winter garden closed to Kari",ops().every(o=>o.name!=="Kari Dervishi"));
setup(3,1110,"botanisk_hage","evening");check("winter garden closed to Dina",ops().every(o=>o.name!=="Dina Mikkelsen"));
setup(14,660,"botanisk_hage");check("Elena family weekend",ops().every(o=>o.name!=="Elena Stokke"));
setup(21,660,"botanisk_hage");check("Elena returns following week",ops().some(o=>o.name==="Elena Stokke"));
setup(2,660,"akerselva");check("whole river does not count as meeting area",ops().length===0);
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
