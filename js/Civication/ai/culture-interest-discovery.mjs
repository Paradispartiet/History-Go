// 9C-2: broad category discovery, distinct from established weekly plans.
const MATCH=Object.freeze({
 film:['Film'],filmklubb:['Film'],filmvisning:['Film'],
 teater:['Teater'],teaterbesøk:['Teater'],
 konsert:['Musikk'],konsertbesøk:['Musikk'],
 dans:['Dans og ballett'],danseforestilling:['Dans og ballett'],
 kunst:['Kunst og museum'],utstillingsbesøk:['Kunst og museum'],
 lesing:['Litteratur'],lyrikk:['Litteratur'],poesi:['Litteratur'],noveller:['Litteratur'],forfattersamtale:['Litteratur'],lesedrama:['Litteratur']
});
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const int=n=>Number.isSafeInteger(n)&&n>=0;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
export function discoverCulture({source,review}){
 if(source?.kind!=='civication_character_editorial_collection'||!Array.isArray(source.batches)||review?.version!==1||!Array.isArray(review.events))throw Error('Invalid culture discovery sources');
 const ids=new Set(),eventIds=new Set(),rows=[];
 for(const e of review.events){
  if(typeof e.eventId!=='string'||eventIds.has(e.eventId)||e.status!=='review_only'||e.availabilityVerified!==false||e.admission!=='unknown')throw Error('Invalid reviewed culture event');
  eventIds.add(e.eventId);
 }
 for(const batch of source.batches)for(const p of batch.people){
  if(typeof p.candidate_id!=='string'||ids.has(p.candidate_id)||!Array.isArray(p.interests)||!p.interests.every(x=>typeof x==='string'))throw Error('Invalid culture profile');
  ids.add(p.candidate_id);
  const interests=[...new Set(p.interests.filter(i=>own(MATCH,i)))].sort(cmp);
  const options=review.events.flatMap(e=>{
   const matches=interests.filter(i=>MATCH[i].includes(e.category));
   return matches.length?[{eventId:e.eventId,matchedInterests:matches,status:'category_interest_only',weeklyRoutineChanged:false,admissionConfirmed:false,scheduleConfirmed:false,activationAllowed:false}]:[];
  });
  if(options.length)rows.push({candidateId:p.candidate_id,options});
 }
 const matched=new Set(rows.flatMap(r=>r.options.map(o=>o.eventId)));
 const byCategory={};
 for(const e of review.events)if(matched.has(e.eventId))byCategory[e.category]=(byCategory[e.category]??0)+1;
 return {version:1,counts:{population:ids.size,characters:rows.length,events:matched.size,links:rows.reduce((n,r)=>n+r.options.length,0),activated:0},byCategory,rows};
}
// A listed price is not an approved ticket quote. An authoritative host must
// supply a separately verified exact total including any fees and route costs.
export function assessCultureBudget({balanceOre,foodReserveOre,committedOre,ticketQuoteOre,travelQuoteOre,exactTicketVerified,exactTravelVerified}={}){
 const values=[balanceOre,foodReserveOre,committedOre,ticketQuoteOre,travelQuoteOre];
 if(!values.every(int)||exactTicketVerified!==true||exactTravelVerified!==true)return {status:'cost_unknown',affordable:null,activationAllowed:false};
 const remaining=balanceOre-foodReserveOre-committedOre-ticketQuoteOre-travelQuoteOre;
 if(!Number.isSafeInteger(remaining))throw Error('Unsafe culture budget');
 return {status:remaining>=0?'budget_sufficient':'budget_insufficient',affordable:remaining>=0,remainingDiscretionaryOre:remaining,activationAllowed:false};
}
