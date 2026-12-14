// 9C: explicit editorial venue mappings, not fuzzy name or ticket matching.
// A broad interest match is a review candidate, never an invitation or booking.
const VENUES=Object.freeze({
 'Cinemateket – Lillebil':'cinemateket_oslo','Cinemateket – Tancred':'cinemateket_oslo',
 'Nasjonalmuseet':'nasjonalmuseet','MUNCH':'munch_museet','MUNCH, 9. etasje':'munch_museet','MUNCH, 10. etasje':'munch_museet','MUNCH, Toppsal':'munch_museet',
 'Litteraturhuset':'litteraturhuset','Dansens Hus, Hovedscenen':'dansens_hus_oslo','Dansens Hus, Studioscenen':'dansens_hus_oslo'
});
// Do not map "Oslo Nye Teater" to a specific stage, or the architecture walk
// to an Opera performance. Both require a separate venue/activity review.
// Explicit alternate destinations for voluntary interest-based discovery.
const EXTRA_VENUES=Object.freeze({
 'John Dee':'john_dee','Rockefeller':'rockefeller','Sentrum Scene':'sentrum_scene','Chat Noir':'chat_noir',
 'Det Norske Teatret, Hovudscenen':'det_norske_teatret','Det Norske Teatret, Scene 2':'det_norske_teatret','Det Norske Teatret, Scene 3':'det_norske_teatret',
 'Nationaltheatret':'nationaltheatret','Nationaltheatret, Amfiscenen':'nationaltheatret','Nationaltheatret, Hovedscenen':'nationaltheatret','Nationaltheatret, Kongelosjen':'nationaltheatret','Nationaltheatret, Vestibyle':'nationaltheatret',
 'Jordal Amfi':'jordal_amfi','Nasjonalbiblioteket':'nasjonalbiblioteket',
 'Operaen – Hovedscenen':'operahuset','Operaen – Formidlingssenteret':'operahuset','Operaen, Hovedscenen':'operahuset','Operaen, Scene 2':'operahuset'
});
const MATCH=Object.freeze({
 filmklubb:['Film'],museumstur:['Kunst og museum'],utstillingsbesøk:['Kunst og museum'],galleribesøk:['Kunst og museum'],
 lesedrama:['Litteratur'],danseforestilling:['Dans og ballett']
});
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const minute=s=>typeof s==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):null;
const validUrl=s=>{
 // Conservative source-link grammar; no credentials, backslash or whitespace.
 if(typeof s!=='string'||!/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:[/?#][^\s\\]*)?$/i.test(s))return false;
 if(typeof URL!=='function')return true;
 try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}
};
const money=n=>Number.isFinite(n)&&n>=0&&Number.isSafeInteger(n*100);
export function mappedPlace(venue,expanded=false){return own(VENUES,venue)?VENUES[venue]:expanded&&own(EXTRA_VENUES,venue)?EXTRA_VENUES[venue]:null;}
export function reviewCulture({calendar,proposals,asOfDate,fromDate=asOfDate,throughDate,expanded=false}){
 if(calendar?.version!==1||!Array.isArray(calendar.events)||!Array.isArray(proposals?.rows)||!Array.isArray(proposals?.places)||!validDate(asOfDate)||!validDate(fromDate)||!validDate(throughDate)||fromDate<asOfDate||throughDate<fromDate)throw Error('Invalid culture review');
 const places=new Set(proposals.places.map(p=>p.place)),events=[],seen=new Set(),reasons={};
 const bump=k=>reasons[k]=(reasons[k]??0)+1;
 for(const e of calendar.events){
  if(typeof e.id!=='string'||!e.id||seen.has(e.id))throw Error('Duplicate or missing culture event ID');seen.add(e.id);
  const placeId=mappedPlace(e.venue,expanded);
  if(e.city!=='Oslo'||!placeId||!places.has(placeId)){bump('unmapped_venue');continue;}
  if(!validDate(e.date)||e.date<fromDate||e.date>throughDate){bump('outside_window');continue;}
  if(e.status!=='planlagt'){bump('not_planned');continue;}
  if(!validDate(e.checked)||e.checked>asOfDate||!validUrl(e.url)||typeof e.source!=='string'||!e.source.trim()||typeof e.title!=='string'||!e.title.trim()){bump('missing_source');continue;}
  const startMinute=minute(e.time),endMinute=minute(e.endTime);
  const exactPrice=money(e.price)?Math.round(e.price*100):null;
  const priceFrom=money(e.priceFrom)?Math.round(e.priceFrom*100):null,priceTo=money(e.priceTo)?Math.round(e.priceTo*100):null;
  const durationMinutes=startMinute!==null&&endMinute!==null&&endMinute>startMinute?endMinute-startMinute:null;
  events.push({eventId:e.id,title:e.title,date:e.date,placeId,venue:e.venue,category:e.category,startMinute,endMinute,durationMinutes,exactPriceOre:exactPrice,priceFromOre:priceFrom,priceToOre:priceTo,priceNote:e.priceNote??null,timeNote:e.timeNote??null,source:e.source,sourceUrl:e.url,checked:e.checked,sourceStatus:e.status,status:'review_only',admission:'unknown',availabilityVerified:false});
 }
 const routines=[];
 for(const r of proposals.rows){
  if(!own(MATCH,r.activity)||!Array.isArray(r.place_options))continue;
  const matches=events.filter(e=>r.place_options.includes(e.placeId)&&MATCH[r.activity].includes(e.category));
  if(matches.length)routines.push({routineId:r.routine_id,candidateId:r.candidate_id,activity:r.activity,eventIds:matches.map(e=>e.eventId),status:'interest_match_only',scheduleVerified:false,activationAllowed:false});
 }
 const used=new Set(routines.flatMap(r=>r.eventIds));
 return {version:1,asOfDate,fromDate,throughDate,counts:{sourceEvents:calendar.events.length,mappedReviewEvents:events.length,matchedRoutines:routines.length,matchedCharacters:new Set(routines.map(r=>r.candidateId)).size,matchedEvents:used.size,links:routines.reduce((n,r)=>n+r.eventIds.length,0),exactPriceEvents:events.filter(e=>e.exactPriceOre!==null).length,completeTimeEvents:events.filter(e=>e.durationMinutes!==null).length,activated:0},reasons,events,routines};
}
