// Opt-in simulation pilot: authored public-area, library, games and restaurant arrival encounters only. No real event, geolocation, payment or automatic invitation.
(function(scope,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;if(scope)scope.CivicationPopulationRuntimeAdapterFactory=api;})(typeof window!=="undefined"?window:null,function factory(){
"use strict";
const PLACE="st_hanshaugen_park",SECOND="sognsvann",ACTIVITIES=new Set(["gåtur","rolig gåtur","spasertur","rolig spasertur","ettermiddagstur","kveldstur","søndagstur"]);
const RIVER_MEETINGS=Object.freeze({
 "candidate_private_b02_009:0":"kuba_parken",
 "candidate_private_b02_014:1":"myralokka",
 "candidate_academic_b03_008:0":"myralokka",
 "candidate_academic_b03_014:1":"kuba_parken",
 "candidate_academic_b03_018:1":"kuba_parken",
 "candidate_health_b04_004:0":"myralokka",
 "candidate_public_b05_012:0":"kuba_parken",
 "candidate_public_b05_017:1":"myralokka",
 "candidate_culture_b06_010:1":"myralokka",
 "candidate_culture_b06_011:1":"kuba_parken",
 "candidate_culture_b06_015:1":"kuba_parken"
});
const VIGELAND_MEETINGS=Object.freeze({"candidate_private_b02_006:0":"skissetur","candidate_academic_b03_006:1":"skissetur","candidate_academic_b03_007:1":"utendørstur","candidate_culture_b06_001:1":"skissetur"});
const GARDEN_MEETINGS=Object.freeze({"candidate_private_b02_003:1":"hagetur","candidate_academic_b03_005:0":"hagetur","candidate_academic_b03_016:1":"hagetur","candidate_health_b04_013:1":"hageprat og tur","candidate_public_b05_007:0":"hagevandring"});
const BIRD_MEETINGS=Object.freeze({"candidate_private_b02_017:0":"fugletur","candidate_academic_b03_011:1":"fuglekikking","candidate_health_b04_007:0":"fuglekikking","candidate_culture_b06_003:1":"fugletitting"});
const LIBRARY_MEETINGS=Object.freeze({"candidate_private_b02_001:0":"lesesirkel","candidate_private_b02_015:0":"poesikveld","candidate_private_b02_020:0":"modellverksted","candidate_private_b02_023:0":"vitenskapsforedrag","candidate_academic_b03_010:1":"lyrikkveld","candidate_health_b04_008:0":"poesikveld","candidate_health_b04_009:0":"historieforedrag","candidate_health_b04_010:1":"lesesirkel","candidate_health_b04_017:0":"kartforedrag","candidate_public_b05_009:0":"poesi","candidate_public_b05_011:1":"lesesirkel","candidate_public_b05_018:0":"historiske romaner","candidate_culture_b06_012:0":"forfattersamtale","candidate_sport_b07_008:1":"historisk foredrag"});
const GAME_MEETINGS=Object.freeze({"candidate_private_b02_006:1":"sjakkparti","candidate_private_b02_008:1":"brettspillkveld","candidate_academic_b03_001:0":"sjakk","candidate_academic_b03_009:1":"brettspill","candidate_academic_b03_014:0":"sjakk","candidate_health_b04_002:1":"kortspill","candidate_health_b04_005:0":"sjakk","candidate_public_b05_002:0":"sjakk","candidate_public_b05_006:0":"brettspill"});
const CAFE_MEETINGS=Object.freeze({"candidate_sport_b07_004:1":"lunsj med en venn"});
const LOCAL_LIBRARY_MEETINGS=Object.freeze({"candidate_private_b02_011:1":"tegneserieutstilling","candidate_health_b04_012:1":"håndarbeidsgruppe"});
const FITNESS_MEETINGS=Object.freeze({"candidate_private_b02_015:1":"styrkeøkt","candidate_academic_b03_013:0":"styrketrening","candidate_health_b04_005:1":"styrketrening","candidate_public_b05_005:1":"styrketrening","candidate_culture_b06_002:0":"styrketrening","candidate_culture_b06_008:0":"sirkeltrening","candidate_culture_b06_014:0":"mobilitetstrening","candidate_sport_b07_003:0":"styrke og bevegelighet","candidate_sport_b07_010:0":"styrketrening","candidate_sport_b07_012:0":"lett styrketrening"});
const POOL_MEETINGS=Object.freeze({"candidate_private_b02_001:1":"svømmetrening","candidate_private_b02_013:1":"svømming","candidate_academic_b03_015:0":"svømmetrening","candidate_health_b04_001:1":"svømming","candidate_public_b05_015:1":"svømming"});
const FOOTBALL_MEETINGS=Object.freeze({"candidate_academic_b03_012:0":"fotball","candidate_health_b04_008:1":"mosjonsfotball","candidate_public_b05_002:1":"fotball","candidate_public_b05_008:0":"fotball","candidate_culture_b06_007:0":"vennefotball","candidate_culture_b06_012:1":"vennefotball"});
const ART_MEETINGS=Object.freeze({"candidate_private_b02_024:0":{place:"nasjonalmuseet",activity:"galleribesøk"},"candidate_private_b02_022:1":{place:"operahuset",activity:"arkitekturvandring"}});
const RIVER_ACTIVITIES=new Set(["byvandring","naturtur","fototur","historievandring","fotografi","naturvandring","langtur","fotografering"]);
const norm=s=>String(s??"").normalize("NFKC").trim().toLocaleLowerCase("nb-NO");
const weekdays=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
/** @param {any} w
 * @param {{source?: any, locations?: any, proposals?: any, historyPeople?: any, friends?: any, place?: any, secondPlace?: any, myralokka?: any, kuba?: any, vigeland?: any, garden?: any, birdHide?: any, library?: any, games?: any, engebret?: any, localLibrary?: any, fitnessPark?: any, pool?: any, football?: any, museum?: any, opera?: any, cultureReviewData?: any, cultureRehearsal?: any, householdConfig?: any}} [options] */
function create(w,{source,locations,proposals,historyPeople,friends,place,secondPlace,myralokka,kuba,vigeland,garden,birdHide,library,games,engebret,localLibrary,fitnessPark,pool,football,museum,opera,cultureReviewData,cultureRehearsal,householdConfig}={}){
 const schedule=w.CivicationPopulationSchedule,encounters=w.CivicationPopulationEncounters,engine=w.CivicationRelationshipEngine;
 if(!schedule||!encounters||!engine||!Array.isArray(friends?.friends)||!historyPeople?.categories||!Array.isArray(proposals?.rows)||place?.id!==PLACE||!Number.isFinite(place.lat)||!Number.isFinite(place.lon))throw Error("Pilot data incomplete");
 if(secondPlace?.id!==SECOND||!Number.isFinite(secondPlace.lat)||!Number.isFinite(secondPlace.lon))throw Error("Second pilot place incomplete");
 if(myralokka?.id!=="myralokka"||kuba?.id!=="kuba_parken"||![myralokka,kuba].every(p=>p.coordRole==="area_anchor"&&p.coordStatus==="verified_geometry"&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)))throw Error("River meeting area incomplete");
 if(vigeland?.id!=="vigelandsparken"||vigeland.coordType!=="park_anchor"||vigeland.coordStatus!=="verified_geometry"||!Number.isFinite(vigeland.lat)||!Number.isFinite(vigeland.lon))throw Error("Vigeland meeting area incomplete");
 if(garden?.id!=="botanisk_hage"||garden.coordType!=="area_center"||garden.coordStatus!=="verified_geometry"||!Number.isFinite(garden.lat)||!Number.isFinite(garden.lon))throw Error("Garden meeting area incomplete");
 if(birdHide?.id!=="ostensjovannet_fugletarn"||birdHide.coordType!=="bird_hide_building_center"||birdHide.coordStatus!=="verified_geometry"||!Number.isFinite(birdHide.lat)||!Number.isFinite(birdHide.lon))throw Error("Bird hide meeting area incomplete");
 if(library?.id!=="deichman_bjorvika"||library.coordType!=="address_point"||library.coordStatus!=="verified"||!Number.isFinite(library.lat)||!Number.isFinite(library.lon))throw Error("Library meeting venue incomplete");
 if(games?.id!=="house_of_nerds"||games.coordType!=="address_point"||games.coordStatus!=="verified"||!Number.isFinite(games.lat)||!Number.isFinite(games.lon))throw Error("Games meeting venue incomplete");
 if(engebret?.id!=="cafe_engebret"||engebret.coordType!=="address_point"||engebret.coordStatus!=="verified"||!Number.isFinite(engebret.lat)||!Number.isFinite(engebret.lon))throw Error("Restaurant meeting venue incomplete");
 if(localLibrary?.id!=="deichman_grunerlokka"||localLibrary.coordType!=="address_point"||localLibrary.coordStatus!=="verified"||!Number.isFinite(localLibrary.lat)||!Number.isFinite(localLibrary.lon))throw Error("Local library meeting venue incomplete");
 if(fitnessPark?.id!=="furuset_aktivitetspark"||fitnessPark.coordType!=="park_center"||fitnessPark.coordStatus!=="verified"||!Number.isFinite(fitnessPark.lat)||!Number.isFinite(fitnessPark.lon))throw Error("Outdoor fitness meeting area incomplete");
 if(pool?.id!=="toyenbadet"||pool.coordType!=="address_point"||pool.coordStatus!=="verified"||!Number.isFinite(pool.lat)||!Number.isFinite(pool.lon))throw Error("Swimming venue incomplete");
 if(football?.id!=="daelenenga_idrettspark"||football.coordType!=="sports_complex_composite_anchor"||football.coordStatus!=="verified_geometry"||!Number.isFinite(football.lat)||!Number.isFinite(football.lon))throw Error("Football meeting area incomplete");
 if(museum?.id!=="nasjonalmuseet"||opera?.id!=="operahuset"||![museum,opera].every(p=>p.coordType==="address_point"&&p.coordStatus==="verified"&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)))throw Error("Art and architecture meeting venue incomplete");
 const placeNames={[PLACE]:place.name,[SECOND]:secondPlace.name,myralokka:myralokka.name,kuba_parken:kuba.name,vigelandsparken:vigeland.name,botanisk_hage:garden.name,ostensjovannet_fugletarn:birdHide.name,deichman_bjorvika:library.name,house_of_nerds:games.name,cafe_engebret:engebret.name,deichman_grunerlokka:localLibrary.name,furuset_aktivitetspark:fitnessPark.name,toyenbadet:pool.name,daelenenga_idrettspark:football.name,nasjonalmuseet:museum.name,operahuset:opera.name};
 const population=schedule.buildPopulation(source,locations);
 const historical=Object.values(historyPeople.categories).flat();
 if(historical.length!==historyPeople.person_count)throw Error("Historical identity catalog incomplete");
 const names=new Set([...historical,...friends.friends].map(p=>norm(p.name))),ids=new Set([...historical,...friends.friends].map(p=>norm(p.id)));
 const profileNames=new Map();
 for(const p of population)profileNames.set(norm(p.name),(profileNames.get(norm(p.name))||0)+1);
 const bindings=proposals.rows.filter(r=>r.status==="place_proposed"&&r.place_options?.length===1&&((r.location_category_id==="park"&&((ACTIVITIES.has(r.activity)&&(r.place_options[0]===PLACE&&r.activity!=="søndagstur"||r.place_options[0]===SECOND&&r.activity==="søndagstur"))||(r.place_options[0]==="akerselva"&&RIVER_ACTIVITIES.has(r.activity)&&Object.prototype.hasOwnProperty.call(RIVER_MEETINGS,r.routine_id))||(r.place_options[0]==="vigelandsparken"&&Object.prototype.hasOwnProperty.call(VIGELAND_MEETINGS,r.routine_id)&&VIGELAND_MEETINGS[r.routine_id]===r.activity)||(r.place_options[0]==="botanisk_hage"&&Object.prototype.hasOwnProperty.call(GARDEN_MEETINGS,r.routine_id)&&GARDEN_MEETINGS[r.routine_id]===r.activity)||(r.place_options[0]==="ostensjovannet"&&Object.prototype.hasOwnProperty.call(BIRD_MEETINGS,r.routine_id)&&BIRD_MEETINGS[r.routine_id]===r.activity)))||(r.location_category_id==="culture"&&r.place_options[0]==="deichman_bjorvika"&&Object.prototype.hasOwnProperty.call(LIBRARY_MEETINGS,r.routine_id)&&LIBRARY_MEETINGS[r.routine_id]===r.activity)||(r.location_category_id==="cafe"&&r.place_options[0]==="house_of_nerds"&&Object.prototype.hasOwnProperty.call(GAME_MEETINGS,r.routine_id)&&GAME_MEETINGS[r.routine_id]===r.activity)||(r.location_category_id==="cafe"&&r.place_options[0]==="cafe_engebret"&&Object.prototype.hasOwnProperty.call(CAFE_MEETINGS,r.routine_id)&&CAFE_MEETINGS[r.routine_id]===r.activity)||(r.location_category_id==="culture"&&r.place_options[0]==="deichman_grunerlokka"&&Object.prototype.hasOwnProperty.call(LOCAL_LIBRARY_MEETINGS,r.routine_id)&&LOCAL_LIBRARY_MEETINGS[r.routine_id]===r.activity)||(r.location_category_id==="gym"&&r.place_options[0]==="furuset_aktivitetspark"&&Object.prototype.hasOwnProperty.call(FITNESS_MEETINGS,r.routine_id)&&FITNESS_MEETINGS[r.routine_id]===r.activity)||(r.location_category_id==="gym"&&r.place_options[0]==="toyenbadet"&&Object.prototype.hasOwnProperty.call(POOL_MEETINGS,r.routine_id)&&POOL_MEETINGS[r.routine_id]===r.activity)||(r.location_category_id==="football"&&r.place_options[0]==="daelenenga_idrettspark"&&Object.prototype.hasOwnProperty.call(FOOTBALL_MEETINGS,r.routine_id)&&FOOTBALL_MEETINGS[r.routine_id]===r.activity)||(r.location_category_id==="culture"&&Object.prototype.hasOwnProperty.call(ART_MEETINGS,r.routine_id)&&ART_MEETINGS[r.routine_id].place===r.place_options[0]&&ART_MEETINGS[r.routine_id].activity===r.activity))).filter(r=>{
  const p=population.find(p=>p.candidate_id===r.candidate_id),q=p?.routines.find(q=>q.routine_id===r.routine_id);
  return !!q&&q.activity===r.activity&&q.location_category_id===r.location_category_id&&!names.has(norm(p.name))&&!ids.has(norm(p.candidate_id))&&!ids.has(norm("npc:"+p.candidate_id))&&profileNames.get(norm(p.name))===1;
 });
 const meetingBindings=bindings.map(r=>({...r,meetingPlace:r.place_options[0]==="akerselva"?RIVER_MEETINGS[r.routine_id]:r.place_options[0]==="ostensjovannet"?"ostensjovannet_fugletarn":r.place_options[0],river:r.place_options[0]==="akerselva",departure:["akerselva","vigelandsparken","botanisk_hage","ostensjovannet","deichman_bjorvika","house_of_nerds","cafe_engebret","deichman_grunerlokka","furuset_aktivitetspark","toyenbadet","daelenenga_idrettspark","nasjonalmuseet","operahuset"].includes(r.place_options[0])}));
 const reconciledIds=[...new Set(bindings.map(r=>r.candidate_id))],pilot=population.filter(p=>reconciledIds.includes(p.candidate_id));
 const enabled=()=>w.CIVICATION_POPULATION_INVITATIONS_ENABLED===true;
 function getCharacterDirectoryData(){return enabled()?{source,population:pilot,reconciledIds:reconciledIds.slice(),placeNames:{...placeNames}}:null;}
 function getAbsoluteMinute(){const c=w.CivicationCalendar?.getClock?.();return Number.isSafeInteger(c?.dayIndex)&&c.dayIndex>=1&&Number.isInteger(c.currentMinutes)&&c.currentMinutes>=0&&c.currentMinutes<1440?(c.dayIndex-1)*1440+c.currentMinutes:null;}
 function context(){
  if(!enabled())return null;
  const cal=w.CivicationCalendar,c=cal?.getClock?.(),now=getAbsoluteMinute(),iso=cal?.getGameDate?.(c?.dayIndex),t=w.CivicationTravelState?.getState?.(),here=t?.currentLocation;
  if(now===null||!iso||!Object.prototype.hasOwnProperty.call(placeNames,here?.placeId||"")||here.status!=="arrived"||here.dayIndex!==c.dayIndex||!Number.isInteger(here.calendarMinute)||here.calendarMinute>c.currentMinutes||t.activeTrip||t.currentDestination||t.pendingTravelRequest)return null;
  const phaseMap={morning:"morning",forenoon:"leisure",lunch:"leisure",afternoon:"leisure",dinner:"evening",evening:"evening"};
  const phase=phaseMap[c.phase];if(!phase||c.isLoggedIn===true)return null;
  const weekday=weekdays[new Date(iso+"T00:00:00Z").getUTCDay()],time=String(Math.floor(c.currentMinutes/60)).padStart(2,"0")+":"+String(c.currentMinutes%60).padStart(2,"0");
  const active=schedule.activitiesAt(pilot,weekday,time),verifiedBindings=active.filter(a=>meetingBindings.some(b=>{
   if(b.routine_id!==a.routine_id||b.meetingPlace!==here.placeId)return false;
   if(!b.departure)return true;
   const person=pilot.find(p=>p.candidate_id===a.candidate_id),routine=person?.routines.find(r=>r.routine_id===a.routine_id);
   if(!routine||routine.weekday!==weekday)return false;
   const [hours,minutes]=routine.start.split(":").map(Number),start=hours*60+minutes;
   // Conservative recurring simulation policy: outdoor garden 07–17, Apr–Sep 07–21.
   // Source: https://www.nhm.uio.no/besok/apningstider-hele-aret.html
   // Never infer exceptional real-time closures. Require entire authored visit within hours.
   if(b.meetingPlace==="botanisk_hage"){
    const month=Number(iso.slice(5,7)),close=month>=4&&month<=9?1260:1020;
    if(start<420||start+routine.duration_minutes>close)return false;
    // Authored alternating family weekends: first simulation week available.
    if(a.candidate_id==="candidate_private_b02_003"&&Math.floor((c.dayIndex-1)/7)%2===1)return false;
   }
   // Simulated public lobby arrival, not a confirmed real event or ticket.
   if(b.meetingPlace==="deichman_bjorvika"){
    const weekend=weekday==="saturday"||weekday==="sunday",open=weekend?600:480,close=weekend?1080:1320;
    if(start<open||start+routine.duration_minutes>close)return false;
   }
   // Intersection of the conflicting hours on the venue's own website.
   // https://houseofnerds.no/house-of-nerds-oslo-vulkan
   // Fictional brief arrival greetings only; no admission, game booking or spending.
   if(b.meetingPlace==="house_of_nerds"){
    if(weekday==="monday")return false;
    const weekend=weekday==="saturday"||weekday==="sunday",open=weekend?840:960,close=weekday==="friday"||weekday==="saturday"?1500:1380;
    if(start<open||start+routine.duration_minutes>close)return false;
   }
   // Conservative lunch-only simulation, official hours checked 2026-12-13:
   // https://www.engebret-cafe.no/ (weekday lunch 11:30–14:30 in Nov–Dec;
   // ordinary weekdays from 11:30; Saturdays evening only; Sundays closed).
   // A brief greeting at arrival, never a table reservation or free meal.
   if(b.meetingPlace==="cafe_engebret"){
    if(weekday==="saturday"||weekday==="sunday"||start<690||start+routine.duration_minutes>870)return false;
   }
   // Staffed library access only: no assumption of an Oslonøkkelen entitlement.
   // https://www.barnasnorge.no/aktiviteter/deichman-grunerlokka
   if(b.meetingPlace==="deichman_grunerlokka"){
    const open=weekday==="sunday"?720:weekday==="friday"?660:600;
    const close=weekday==="sunday"?1080:["tuesday","wednesday","thursday"].includes(weekday)?1140:960;
    if(start<open||start+routine.duration_minutes>close)return false;
   }
   // Municipal source lists training apparatus under summer facilities.
   // https://www.oslo.kommune.no/natur-kultur-og-fritid/idrett/idrettsanlegg/furuset-aktivitetspark
   // April–October is an authored simulation season, not a published opening calendar.
   if(b.meetingPlace==="furuset_aktivitetspark"){
    const month=Number(iso.slice(5,7));
    if(month<4||month>10)return false;
   }
   // Municipal Tøyenbadet ordinary ticket hours, observed 2026-12-13.
   // https://www.oslo.kommune.no/natur-kultur-og-fritid/svommehaller-i-oslo/toyenbadet/
   // Entrance greeting only, before paid access. No ticket, capacity or lane allocation.
   // Conservatively suspend recurring meetings over the festive period in the simulation.
   if(b.meetingPlace==="toyenbadet"){
    const md=iso.slice(5,10);
    if(md>="12-24"||md<="01-03")return false;
    const weekend=weekday==="saturday"||weekday==="sunday",open=weekend?600:420,close=weekend?990:1170;
    if(start<open||start+routine.duration_minutes>close)return false;
   }
   // Dælenenga is a sports-complex area marker, not a reserved pitch.
   // https://www.oslo.kommune.no/natur-kultur-og-fritid/idrett/idrettsanlegg/dalenenga-idrettsplass/
   // Authored simulated arrival only; actual pitch use must be confirmed separately.
   // Museum forecourt greeting only, before paid gallery access.
   // https://www.visitoslo.com/no/attraksjon/nasjonalmuseet
   if(b.meetingPlace==="nasjonalmuseet"){
    const close=["tuesday","wednesday"].includes(weekday)?1200:1020;
    if(weekday==="monday"||start<600||start+routine.duration_minutes>close)return false;
   }
   // Opera public foyer, no ticket or roof access implied.
   // https://www.operaen.no/ditt-besok/apningstider-og-praktisk-informasjon/
   if(b.meetingPlace==="operahuset"){
    const open=weekday==="sunday"?720:660;
    if(start<open||start+routine.duration_minutes>960)return false;
   }
   return c.currentMinutes>=start&&c.currentMinutes<start+Math.min(10,routine.duration_minutes);
  })).map(a=>({routine_id:a.routine_id,occurrence_day_index:c.dayIndex,status:"confirmed",contact_allowed:true,activity_id:(meetingBindings.some(b=>b.routine_id===a.routine_id&&b.river)?"simulated_river_departure:":here.placeId==="vigelandsparken"?"simulated_vigeland_departure:":here.placeId==="botanisk_hage"?"simulated_garden_departure:":here.placeId==="ostensjovannet_fugletarn"?"simulated_quiet_bird_hide:":here.placeId==="deichman_bjorvika"?"simulated_library_arrival:":here.placeId==="house_of_nerds"?"simulated_games_arrival:":here.placeId==="cafe_engebret"?"simulated_cafe_arrival:":here.placeId==="deichman_grunerlokka"?"simulated_local_library_arrival:":here.placeId==="furuset_aktivitetspark"?"simulated_outdoor_fitness_arrival:":here.placeId==="toyenbadet"?"simulated_pool_entrance:":here.placeId==="daelenenga_idrettspark"?"simulated_football_arrival:":here.placeId==="nasjonalmuseet"?"simulated_museum_forecourt:":here.placeId==="operahuset"?"simulated_opera_foyer:":"simulated_park_walk:")+a.routine_id,location_id:"place:"+here.placeId,location_category_id:["deichman_bjorvika","deichman_grunerlokka","nasjonalmuseet","operahuset"].includes(here.placeId)?"culture":(here.placeId==="house_of_nerds"||here.placeId==="cafe_engebret")?"cafe":(here.placeId==="furuset_aktivitetspark"||here.placeId==="toyenbadet")?"gym":here.placeId==="daelenenga_idrettspark"?"football":"park"}));
  const relationships={};for(const id of reconciledIds){const fid="npc:"+id,r=w.CivicationFriendMessages?.getSocialRelationship?.(fid);if(r)relationships[fid]=r;}
  return {context:{dayIndex:c.dayIndex,weekday,time,phase,locationId:"place:"+here.placeId,playerPresent:true,locationVerified:true,verifiedBindings,reconciledIds},relationships};
 }
 // Read-only canonical projection, separate from public encounters and persistent relationships.
 function getCultureReviewStatus(){
  const unavailable=()=>Object.freeze({status:"unavailable",reviewedRoutines:0,sourceObservations:0,projectedCandidates:0,activeCharacters:0,invitationExecution:false});
  if(!enabled()||!cultureReviewData||!w.CivicationPopulationCultureCalendar||!w.CivicationPopulationTimeline||!w.CivicationPopulationCultureFlex||!w.CivicationPopulationCultureChoice||!w.CivicationPopulationCultureSharedIntentions)return unavailable();
  const {review,manifest,observations,eventFiles}=cultureReviewData;
  if(review?.schema!=="civication_population_culture_event_review_v1"||!Array.isArray(review.rows)||!Array.isArray(review.reviewed_event_bindings)||!Array.isArray(manifest?.files)||!eventFiles||observations?.schema!=="civication_culture_source_observations_v1"||!Array.isArray(observations.observations))return unavailable();
  const cal=w.CivicationCalendar,c=cal?.getClock?.(),anchor=cal?.getGameDate?.(1),now=getAbsoluteMinute();
  if(now===null||!anchor||!Number.isSafeInteger(c?.dayIndex)||c.dayIndex>364997)return unavailable();
  try{
   const occurrences=w.CivicationPopulationTimeline.occurrences(population,anchor,c.dayIndex,c.dayIndex+3);
   const projected=w.CivicationPopulationCultureCalendar.project({review,manifest,eventFiles,occurrences,clock:{startDateISO:anchor,dayIndex:c.dayIndex,currentMinutes:c.currentMinutes}});
   return Object.freeze({status:"review_only",reviewedRoutines:review.rows.length,sourceObservations:observations.observations.length,projectedCandidates:projected.length,activeCharacters:0,invitationExecution:false});
  }catch(error){return unavailable();}
 }
 // Explicit fictional rehearsal. Never uses source observations as live clearance or touches player funds.
 const rehearsalProfiles=Object.freeze([
  {id:"candidate_health_b04_006",activity:"filmklubb",interest:"film",original:5460,budget:250,price:100,eventId:"fixture_maja_film_20261216",place:"cinemateket_oslo",title:"Fanny og Alexander",start:5430,end:5618},
  {id:"candidate_culture_b06_017",activity:"filmvisning",interest:"filmvisning",original:5460,budget:180,price:100,eventId:"fixture_maja_film_20261216",place:"cinemateket_oslo",title:"Fanny og Alexander",start:5430,end:5618},
  {id:"candidate_public_b05_013",activity:"teater",interest:"teater",original:5430,budget:1000,price:810,eventId:"fixture_rakel_theatre_20261216",place:"oslo_nye_teater_hovedscenen",title:"Snøfall",start:5400,end:5525}
 ]);
 function getCultureRehearsalStatus(candidateId="candidate_health_b04_006"){
  const off=()=>({status:"unavailable",live_activation:false});
  if(!enabled()||!cultureRehearsal||new URLSearchParams(w.location?.search||"").get("cultureRehearsal")!=="1")return off();
  const review=cultureRehearsal,cal=w.CivicationCalendar,choice=w.CivicationPopulationCultureChoice,store=w.CivicationPopulationCultureRehearsalStore;
  if(review.schema!=="civication_culture_first_activity_review_v1"||review.runtime_activation!==false||review.candidate_id!=="candidate_health_b04_006"||review.routine_id!=="candidate_health_b04_006:0"||review.event_observation?.runtime_minutes!==188||review.place_id!=="cinemateket_oslo"||!choice||!store||!cal||!w.CivicationPopulationTimeline)return off();
  try{
   const anchor="2026-12-13";
   if(cal.getGameDate(1)!==anchor)return {status:"calendar_mismatch",live_activation:false};
   const spec=rehearsalProfiles.find(x=>x.id===candidateId);
   if(!spec)return off();
   const candidate=population.find(p=>p.candidate_id===spec.id);
   const profile=source.batches.flatMap(b=>b.people).find(p=>p.candidate_id===spec.id);
   if(!profile?.interests?.includes(spec.interest))return off();
   if(!candidate)return off();
   const occurrences=w.CivicationPopulationTimeline.occurrences([candidate],anchor,1,7);
   const occurrence=occurrences.find(o=>o.routine_id===spec.id+":0"&&o.game_date==="2026-12-16"&&o.activity===spec.activity);
   if(!occurrence||occurrence.start_absolute_minute!==spec.original||occurrence.duration_minutes!==60)return off();
   // Deliberately synthetic event ID and clearances, only in this explicitly enabled browser rehearsal.
   const event={event_id:spec.eventId,place_id:spec.place,title:spec.title,start_absolute_minute:spec.start,end_absolute_minute:spec.end,status:"canonical_reviewed",source_verified:true,interest_match_confirmed:true,end_verified:true};
   const clearance={candidate_id:candidate.candidate_id,occurrence_id:occurrence.occurrence_id,event_id:event.event_id,flexibility_approved:true,private_constraints_cleared:true,work_and_care_cleared:true,access_confirmed:true,timeline_complete:true,travel_before_minutes:30,travel_after_minutes:30,available_from:spec.start-30,available_through:spec.end+32,budget_nok:spec.budget,price_nok:spec.price,travel_cost_nok:0,price_verified:true,travel_verified:true};
   const selection=choice.choose({candidate,occurrence,options:[{event,clearance,tags_reviewed:true,interest_tags:[spec.interest]}],timeline:occurrences,clockMinute:2160,preferences:{candidate_id:candidate.candidate_id,reviewed:true,interests:[{tag:spec.interest,weight:90}]},history:{candidate_id:candidate.candidate_id,complete:true,completed_event_ids:[]}});
   if(!selection)return off();
   const now=getAbsoluteMinute();
   if(now===null||now<2160)return {status:"not_yet_scheduled",live_activation:false};
   const result=store.tickCharacter({calendar:cal,storage:w.localStorage,selection,readHistorical:true,authorization:{mode:"fictional_test_only",approved:true,candidate_id:candidate.candidate_id,occurrence_id:occurrence.occurrence_id,event_id:event.event_id,budget_ore:spec.budget*100}});
   if(!result.ok)return {status:"held",reason:result.reason,live_activation:false};
   return {status:result.record.status,candidate_id:candidate.candidate_id,event_id:event.event_id,name:candidate.name,title:event.title,remaining_ore:result.remaining_ore,charged_ore:result.record.charged_ore,completed:result.completed_event_ids.length,live_activation:false};
  }catch(error){return off();}
 }
 // Reuse the same character ledger for the accepted second activity.
 function getAgreedCultureExecution(agreement){
  if(!agreement?.ok||agreement.mode!=="fictional_test_only"||agreement.status!=="mutually_agreed_simulation"||agreement.live_activation!==false||agreement.booking!==false||agreement.charged!==false)return [];
  const cal=w.CivicationCalendar,choice=w.CivicationPopulationCultureChoice,store=w.CivicationPopulationCultureRehearsalStore,now=getAbsoluteMinute();
  if(cal?.getGameDate?.(1)!=="2026-12-13"||!choice||!store||now===null||now<12600||!Array.isArray(agreement.members)||agreement.members.length!==2)return [];
  return agreement.members.map(member=>{
   const held=()=>({candidate_id:member.candidate_id,name:member.name,status:"held",live_activation:false});
   try{
    const spec=rehearsalProfiles.find(s=>s.id===member.candidate_id);
    const candidate=population.find(p=>p.candidate_id===member.candidate_id);
    if(!spec||!candidate||!Number.isSafeInteger(member.balance_ore)||!Number.isSafeInteger(member.planned_cost_ore)||member.planned_cost_ore<0||member.balance_ore<member.planned_cost_ore)return held();
    const occurrences=w.CivicationPopulationTimeline.occurrences([candidate],"2026-12-13",9,12);
    const occurrence=occurrences.find(o=>o.game_date==="2026-12-23"&&o.routine_id===spec.id+":0"&&o.activity===spec.activity&&o.start_absolute_minute===15540);
    if(!occurrence)return held();
    const event={event_id:agreement.event_id,place_id:agreement.place_id,title:agreement.title,start_absolute_minute:agreement.start_absolute_minute,end_absolute_minute:agreement.end_absolute_minute,status:"canonical_reviewed",source_verified:true,interest_match_confirmed:true,end_verified:true};
    const clearance={candidate_id:spec.id,occurrence_id:occurrence.occurrence_id,event_id:event.event_id,flexibility_approved:true,private_constraints_cleared:true,work_and_care_cleared:true,access_confirmed:true,timeline_complete:true,travel_before_minutes:30,travel_after_minutes:30,available_from:15510,available_through:15690,budget_nok:member.balance_ore/100,price_nok:member.planned_cost_ore/100,travel_cost_nok:0,price_verified:true,travel_verified:true};
    const selection=choice.choose({candidate,occurrence,options:[{event,clearance,tags_reviewed:true,interest_tags:[spec.interest]}],timeline:occurrences,clockMinute:12600,preferences:{candidate_id:spec.id,reviewed:true,interests:[{tag:spec.interest,weight:90}]},history:{candidate_id:spec.id,complete:true,completed_event_ids:[spec.eventId]}});
    if(!selection)return held();
    const r=store.tickCharacter({calendar:cal,storage:w.localStorage,selection,authorization:{mode:"fictional_test_only",approved:true,candidate_id:spec.id,occurrence_id:occurrence.occurrence_id,event_id:event.event_id,budget_ore:spec.budget*100}});
    if(!r.ok)return held();
    return {candidate_id:spec.id,name:candidate.name,event_id:event.event_id,title:event.title,status:r.record.status,remaining_ore:r.remaining_ore,charged_ore:r.record.charged_ore,completed:r.completed_event_ids.length,live_activation:false};
   }catch(error){return held();}
  });
 }
 function getCultureRehearsalPopulation(){
  if(!enabled()||new URLSearchParams(w.location?.search||"").get("cultureRehearsal")!=="1")return {rows:[],sharedAttendance:[],live_activation:false};
  const rows=rehearsalProfiles.map(spec=>getCultureRehearsalStatus(spec.id));
  const active=rows.filter(r=>r.status==="attending"&&r.event_id);
  const sharedAttendance=[...new Set(active.map(r=>r.event_id))].map(event_id=>({event_id,members:active.filter(r=>r.event_id===event_id).map(r=>r.name)})).filter(x=>x.members.length>1);
  const social=w.CivicationPopulationCultureSocialRehearsal;
  const conversation=w.CivicationCalendar?.getGameDate?.(1)==="2026-12-13"&&social?social.converse({engine:w.CivicationRelationshipEngine,storage:w.localStorage,clockMinute:getAbsoluteMinute(),rows,enabled:true}):null;
  const followup=conversation?.ok&&social?.followup?social.followup({engine:w.CivicationRelationshipEngine,storage:w.localStorage,clockMinute:getAbsoluteMinute(),rows,enabled:true}):null;
  const agreement=followup?.ok&&social?.agreement?social.agreement({engine:w.CivicationRelationshipEngine,storage:w.localStorage,clockMinute:getAbsoluteMinute(),rows,enabled:true,population,timeline:w.CivicationPopulationTimeline,choice:w.CivicationPopulationCultureChoice}):null;
  const secondActivity=getAgreedCultureExecution(agreement);
  const secondConversation=agreement?.ok&&social?.secondConversation?social.secondConversation({engine:w.CivicationRelationshipEngine,storage:w.localStorage,clockMinute:getAbsoluteMinute(),rows,secondActivity,enabled:true,population,timeline:w.CivicationPopulationTimeline,choice:w.CivicationPopulationCultureChoice}):null;
  const networkEngine=w.CivicationPopulationSocialNetwork;
  const networkOpportunities=networkEngine?.opportunities?.({source,population,enabled:true})||null;
  const anchor=w.CivicationCalendar?.getGameDate?.(1);
  const day=w.CivicationCalendar?.getClock?.()?.dayIndex;
  const meetingPlan=anchor&&Number.isSafeInteger(day)&&day>=1&&day<=364994?networkEngine?.planMeetings?.({source,population,proposals,timeline:w.CivicationPopulationTimeline,anchor,fromDay:day,throughDay:day+6,enabled:true}):null;
  const meetingReview=networkEngine?.reviewWindows?.({plan:meetingPlan,population,meetingBindings,anchor,enabled:true})||null;
  const garden=networkEngine?.gardenInteraction?.({storage:w.localStorage,review:meetingReview,clockMinute:getAbsoluteMinute(),anchor,enabled:true})||null;
  const gardenRepeat=networkEngine?.repeatGarden?.({storage:w.localStorage,review:meetingReview,clockMinute:getAbsoluteMinute(),anchor,enabled:true})||null;
  const additionalInteractions=[...(networkEngine?.additionalArrivalInteractions?.({storage:w.localStorage,review:meetingReview,clockMinute:getAbsoluteMinute(),anchor,enabled:true})||[]),...(gardenRepeat?[gardenRepeat]:[])];
  const baseSocialNetwork=networkEngine?.replayRehearsal?.({engine:w.CivicationRelationshipEngine,population,clockMinute:getAbsoluteMinute(),enabled:true,conversation,followup,secondConversation,garden,additionalInteractions})||null;
  const groupInput={source,population,proposals,timeline:w.CivicationPopulationTimeline,network:baseSocialNetwork,anchor,clockMinute:getAbsoluteMinute(),enabled:true};
  const groupIntroduction=networkEngine?.introducePoetryGroup?.({...groupInput,storage:w.localStorage,meetingBindings})||null;
  const poetryCircle=groupIntroduction?.ok&&groupIntroduction.status==="completed"?networkEngine?.poetryCircle?.({...groupInput,storage:w.localStorage,meetingBindings})||null:null;
  const cyclingCircle=networkEngine?.cyclingCircle?.({...groupInput,storage:w.localStorage,poetryCircle})||null;
  const circleInteractions=[...(poetryCircle?.ok&&poetryCircle.status==="completed"?poetryCircle.interactions:[]),...(cyclingCircle?.ok?cyclingCircle.interactions:[])];
  const preRestaurantNetwork=groupIntroduction?.ok&&groupIntroduction.status==="completed"?networkEngine.replayRehearsal({engine:w.CivicationRelationshipEngine,population,clockMinute:getAbsoluteMinute(),enabled:true,conversation,followup,secondConversation,garden,additionalInteractions:[...additionalInteractions,...groupIntroduction.interactions,...circleInteractions]}):baseSocialNetwork;
  const groupPlans=networkEngine?.groupPlans?.({...groupInput,network:preRestaurantNetwork})||null;
  const interestCircles=networkEngine?.interestCircles?.({storage:w.localStorage,network:preRestaurantNetwork,population,clockMinute:getAbsoluteMinute(),anchor,enabled:true,secondActivity,secondConversation})||null;
  const charters=[...(poetryCircle?.ok?[poetryCircle.charter]:[]),...(interestCircles?.ok?interestCircles.circles:[]),...(cyclingCircle?.ok&&cyclingCircle.charter?[cyclingCircle.charter]:[])];
  const now=getAbsoluteMinute();
  const appointments=poetryCircle?.ok&&poetryCircle.status==="agreed"&&poetryCircle.appointment?.start_absolute_minute>=now?[{...poetryCircle.appointment,circle_id:poetryCircle.charter.id,status:"agreed",member_ids:poetryCircle.appointment.consenting_ids}]:[];
  const membershipIndex=networkEngine?.membershipIndex?.({population,circles:charters,appointments,clockMinute:now,enabled:true})||null;
  const socialNeeds=networkEngine?.rehearsalNeeds?.({population,cyclingCircle,clockMinute:now,anchor,enabled:true})||null;
  const dailyRhythm=networkEngine?.rehearsalDailyRhythm?.({population,timeline:w.CivicationPopulationTimeline,anchor,clockMinute:now,cyclingCircle,enabled:true})||null;
  const weeklyRhythm=networkEngine?.rehearsalWeek?.({population,timeline:w.CivicationPopulationTimeline,anchor,clockMinute:now,cyclingCircle,enabled:true})||null;
  const householdReferences=networkEngine?.rehearsalHouseholds?.({source,config:householdConfig,calculator:w.CivicationNokBudget,weeklyRhythm,enabled:true})||null;
  const monthlyHouseholds=networkEngine?.rehearsalMonth?.({source,config:householdConfig,calculator:w.CivicationNokBudget,clockMinute:now,anchor,enabled:true})||null;
  const householdFood=networkEngine?.rehearsalFood?.({config:householdConfig,monthlyHouseholds,clockMinute:now,enabled:true})||null;
  const restaurantVisit=networkEngine?.restaurantMeeting?.({storage:w.localStorage,anchor,clockMinute:now,population,timeline:w.CivicationPopulationTimeline,network:preRestaurantNetwork,food:householdFood,menu:"explicit_fixture_only",enabled:true})||null;
  const restaurantFood=restaurantVisit?.ok&&restaurantVisit.status==="completed"?networkEngine?.restaurantFoodProjection?.({food:householdFood,visit:restaurantVisit,enabled:true})||null:null;
  const socialNetwork=restaurantFood?.ok&&groupIntroduction?.ok&&groupIntroduction.status==="completed"?networkEngine.replayRehearsal({engine:w.CivicationRelationshipEngine,population,clockMinute:now,enabled:true,conversation,followup,secondConversation,garden,additionalInteractions:[...additionalInteractions,...groupIntroduction.interactions,...circleInteractions,...restaurantVisit.interactions]}):preRestaurantNetwork;
  const economicRegistry=networkEngine?.populationEconomicRegistry?.({source,config:householdConfig,calculator:w.CivicationNokBudget,clockMinute:now,anchor,enabled:true})||null;
  const expandedHouseholds=networkEngine?.expandedMonth?.({source,config:householdConfig,calculator:w.CivicationNokBudget,clockMinute:now,anchor,enabled:true})||null;
  const expandedFood=networkEngine?.expandedFood?.({config:householdConfig,expanded:expandedHouseholds,clockMinute:now,enabled:true})||null;
  const restaurantChoices=networkEngine?.rehearsalRestaurantChoices?.({population,network:socialNetwork,food:restaurantFood?.ok?restaurantFood:householdFood,expandedFood,clockMinute:now,enabled:true})||null;
  const culturePriceReview=economicRegistry?.ok&&cultureReviewData?networkEngine?.documentedCulturePriceReview?.({activityBudgets:economicRegistry.activity_budgets,review:cultureReviewData.review,observations:cultureReviewData.observations,firstReview:cultureRehearsal,enabled:true})||null:null;
  const socialPriorities=networkEngine?.rehearsalPriorities?.({population,timeline:w.CivicationPopulationTimeline,anchor,clockMinute:now,memberIndex:membershipIndex,network:socialNetwork,enabled:true,needs:weeklyRhythm?.ok?weeklyRhythm.rows[0].needs:dailyRhythm?.ok?dailyRhythm.needs:socialNeeds})||null;
  const economicSocialPriorities=economicRegistry?.ok?networkEngine?.rehearsalPriorities?.({population,timeline:w.CivicationPopulationTimeline,anchor,clockMinute:now,memberIndex:membershipIndex,network:socialNetwork,enabled:true,activityBudgets:economicRegistry.activity_budgets,needs:weeklyRhythm?.ok?weeklyRhythm.rows[0].needs:dailyRhythm?.ok?dailyRhythm.needs:socialNeeds})||null:null;
  let agentIntelligence=null,agentMemory=null,agentDailyPlans=null,agentActionHistory=null;
  if(economicRegistry?.ok&&socialNetwork?.ok&&Number.isSafeInteger(day)&&day>=1&&day<365000){
   try{
    const occurrences=w.CivicationPopulationTimeline.occurrences(population,anchor,day,day+1);
    const knownNeeds=[...(weeklyRhythm?.ok?weeklyRhythm.rows.map(r=>r.needs):[]),dailyRhythm?.needs,socialNeeds].filter(n=>n?.ok&&n.clockMinute===now);
    const needs=[...new Map(knownNeeds.map(n=>[n.candidate_id,n])).values()];
    agentMemory=networkEngine.populationAgentMemory({source,activityBudgets:economicRegistry.activity_budgets,network:socialNetwork,storage:w.localStorage,anchor,clockMinute:now,enabled:true});
    const actionInput={source,storage:w.localStorage,anchor,clockMinute:now,enabled:true};
    const priorActions=networkEngine.populationAgentActionHistory(actionInput);
    if(agentMemory?.ok&&priorActions?.ok)agentIntelligence=networkEngine.populationAgentIntelligence({source,activityBudgets:economicRegistry.activity_budgets,network:socialNetwork,occurrences,needs,culturePriceReview,agentMemory,actionHistory:priorActions,clockMinute:now,enabled:true});
    if(agentIntelligence?.ok)agentDailyPlans=networkEngine.populationAgentDailyPlans({source,intelligence:agentIntelligence,occurrences,storage:w.localStorage,anchor,clockMinute:now,enabled:true});
    if(agentDailyPlans?.ok)agentActionHistory=networkEngine.populationAgentActionHistory(actionInput);
   }catch(error){agentIntelligence=null;}
  }
  return {rows,sharedAttendance,conversation,followup,agreement,secondActivity,secondConversation,socialNetwork,networkOpportunities,meetingPlan,meetingReview,garden,additionalInteractions,groupPlans,groupIntroduction,poetryCircle,interestCircles,cyclingCircle,membershipIndex,socialPriorities,economicSocialPriorities,socialNeeds,dailyRhythm,weeklyRhythm,householdReferences,monthlyHouseholds,householdFood,restaurantVisit,restaurantFood,restaurantChoices,expandedHouseholds,expandedFood,economicRegistry,culturePriceReview,agentIntelligence,agentMemory,agentDailyPlans,agentActionHistory,live_activation:false,relationship_change:false,send_invitation:false};
 }
 function getEncounterOpportunities(){const x=context();return x?encounters.opportunitiesAt(schedule,pilot,x.context,engine,x.relationships):[];}
 // First pilot only supports a player explicitly greeting an NPC in the
 // simulated public meeting area. Reply is an authored simulation policy, never a
 // response from an actual person. Distant relations remain filtered out.
 function greet(eventId){
  const x=context(),bridge=w.CivicationFriendMessages;
  if(!x||typeof bridge?.savePopulationEncounterRelationship!=="function")return {ok:false,reason:"not_ready"};
  const r=encounters.applyEncounter({schedule,population:pilot,context:x.context,engine,relationships:x.relationships,eventId,playerApproached:true,npcResponse:"reply"});
  if(!r.ok)return r;
  const saved=bridge.savePopulationEncounterRelationship(r.relationship);
  if(saved?.ok!==true||saved.relationship?.friendId!==r.relationship.friendId)return {ok:false,reason:saved?.reason||"relationship_storage_unavailable"};
  return {ok:true,relationship:saved.relationship,summary:r.summary,persisted:true,storedByExistingBridge:true};
 }
 return Object.freeze({getCharacterDirectoryData,getAbsoluteMinute,getCultureReviewStatus,getCultureRehearsalStatus,getCultureRehearsalPopulation,getEncounterOpportunities,greet,getPilotStatus:()=>({candidates:pilot.length,routines:bindings.length,kind:"fictional_public_park_encounters",enabled:enabled(),invitationExecution:false})});
}
return Object.freeze({create});
});
