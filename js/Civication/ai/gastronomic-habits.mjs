// 9D-3: read-only synthetic restaurant discovery. No bookings or ledger mutations.
import {validSyntheticMenu} from './restaurant-intelligence.mjs';
const text=x=>typeof x==='string'&&x.trim().length>0;
const int=x=>Number.isSafeInteger(x)&&x>=0;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const tags=x=>Array.isArray(x)&&x.every(text)&&new Set(x).size===x.length;
const occasions=['everyday','social','special'];
const tastes=['fish','vegetarian','meat','soup','pasta','grain'];
const styles=[
 {id:'value',taste:12,price:8,travel:3,habit:3,novelty:1},
 {id:'habit',taste:12,price:4,travel:4,habit:10,novelty:0},
 {id:'curious',taste:12,price:4,travel:2,habit:1,novelty:9},
 {id:'gastronomic',taste:20,price:2,travel:2,habit:5,novelty:4}
];
// Explicitly fictional trial preferences, assigned by sorted candidate ID, not demographics.
export function createGastronomicProfiles(collection){
 const people=collection?.batches?.flatMap(b=>b.people??[]);
 if(!Array.isArray(people)||people.some(p=>!text(p?.candidate_id))||new Set(people.map(p=>p.candidate_id)).size!==people.length)throw Error('invalid editorial candidates');
 return Object.fromEntries(people.map(p=>p.candidate_id).sort(cmp).map((id,i)=>[id,{
  candidateId:id,synthetic:true,activationAllowed:false,styleId:styles[i%4].id,
  preferredTags:[tastes[i%6],tastes[(i+1+Math.floor(i/6)%4)%6]],avoidTags:[],dietarySafety:'unknown'
 }]));
}
// Completed meals establish familiarity, not necessarily satisfaction.
// Duplicate event IDs are ignored; conflicting duplicates excluded.
export function gastronomicHistory(memory,asOfMinute,{windowMinutes=40320}={}){
 if(!Array.isArray(memory)||!int(asOfMinute)||!int(windowMinutes)||windowMinutes===0)throw Error('invalid meal history');
 const byId=new Map(),conflicts=new Set();
 for(const m of memory){
  if(m?.kind!=='meal-choice'||m.outcome!=='completed'||!text(m.eventId)||!text(m.placeId)||!text(m.dishId)||!int(m.minute)||m.minute>asOfMinute||m.minute<asOfMinute-windowMinutes||!int(m.priceOre))continue;
  const key=JSON.stringify([m.placeId,m.dishId,m.minute,m.priceOre]);
  if(byId.has(m.eventId)&&byId.get(m.eventId).key!==key)conflicts.add(m.eventId);
  else byId.set(m.eventId,{key,m});
 }
 const venues=new Map(),dishes=new Map();
 for(const [id,{m}] of byId){
  if(conflicts.has(id))continue;
  const add=(map,k)=>{const old=map.get(k)??{count:0,lastMinute:0};map.set(k,{count:old.count+1,lastMinute:Math.max(old.lastMinute,m.minute)})};
  add(venues,m.placeId);add(dishes,JSON.stringify([m.placeId,m.dishId]));
 }
 const ranked=[...venues].map(([placeId,v])=>({placeId,...v})).sort((a,b)=>b.count-a.count||b.lastMinute-a.lastMinute||cmp(a.placeId,b.placeId));
 return {venues:ranked,dishes:Object.fromEntries(dishes),habitualPlaces:ranked.filter(v=>v.count>=3),completedMeals:ranked.reduce((n,v)=>n+v.count,0)};
}
export function rankSyntheticRestaurants({profile,actor,options,memory=[],asOfMinute,occasion='everyday',maxTotalOre,protectedOre,committedOre=0,maxTripMinutes=120}={}){
 const style=styles.find(s=>s.id===profile?.styleId);
 if(profile?.synthetic!==true||!style||!tags(profile.preferredTags)||!tags(profile.avoidTags)||!text(actor?.placeId)||!int(actor.balanceOre)||!Array.isArray(options)||!int(asOfMinute)||!int(maxTotalOre)||!int(protectedOre)||!int(committedOre)||!int(maxTripMinutes)||!occasions.includes(occasion))throw Error('invalid restaurant review');
 const history=gastronomicHistory(memory,asOfMinute);
 const ceiling=Math.min(maxTotalOre,actor.balanceOre-protectedOre-committedOre),candidates=[],seen=new Set();
 if(new Set(options.map(o=>o?.id)).size!==options.length)throw Error('duplicate restaurant options');
 for(const o of options){
  const e=o?.event,r=o?.route;
  if(!text(o?.id)||!validSyntheticMenu(e)||!text(e.placeId)||!tags(o.occasions)||!o.occasions.includes(occasion)||o.occasions.some(x=>!occasions.includes(x))||!int(o.mealMinutes)||o.mealMinutes===0||!int(o.startMinute)||!int(o.endMinute)||!r||r.synthetic!==true||r.from!==actor.placeId||r.to!==e.placeId||r.returnTo!==actor.placeId||!int(r.outMinutes)||!int(r.backMinutes)||!int(r.outOre)||!int(r.backOre))continue;
  const travelMinutes=r.outMinutes+r.backMinutes,travelOre=r.outOre+r.backOre;
  if(!int(travelMinutes)||!int(travelOre)||!int(travelMinutes+o.mealMinutes)||travelMinutes+o.mealMinutes>maxTripMinutes||o.startMinute<asOfMinute+r.outMinutes||o.startMinute+o.mealMinutes+r.backMinutes>o.endMinute||o.endMinute-asOfMinute>maxTripMinutes)continue;
  for(const d of e.syntheticMenu){
   const totalOre=d.priceOre+travelOre;
   if(!int(totalOre)||totalOre>ceiling||d.foodTags.some(t=>profile.avoidTags.includes(t)))continue;
   const visits=history.venues.find(v=>v.placeId===e.placeId)?.count??0,dishVisits=history.dishes[JSON.stringify([e.placeId,d.id])]?.count??0;
   const match=d.foodTags.filter(t=>profile.preferredTags.includes(t)).length;
   const components={taste:match*style.taste,price:-Math.ceil(totalOre/1000)*style.price,travel:-Math.ceil(travelMinutes/5)*style.travel,habit:Math.min(5,visits)*style.habit+Math.min(3,dishVisits),novelty:visits===0?style.novelty:0};
   candidates.push({optionId:o.id,placeId:e.placeId,dishId:d.id,dishName:d.name,totalOre,mealOre:d.priceOre,travelOre,travelMinutes,occasion,score:Object.values(components).reduce((n,v)=>n+v,0),components,status:'synthetic_review_only',activationAllowed:false});
  }
 }
 candidates.sort((a,b)=>b.score-a.score||a.totalOre-b.totalOre||cmp(a.optionId,b.optionId)||cmp(a.dishId,b.dishId));
 return candidates.filter(c=>{if(seen.has(c.placeId))return false;seen.add(c.placeId);return true});
}
