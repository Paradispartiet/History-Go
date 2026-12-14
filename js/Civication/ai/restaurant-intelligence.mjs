// 9D-1. Historical Fysen rows are price evidence, not kitchen availability.
// Never infer ingredients, allergies, freshness or exact prices from dish names.
const text=x=>typeof x==='string'&&x.trim().length>0;
const int=x=>Number.isSafeInteger(x)&&x>=0;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const tags=x=>Array.isArray(x)&&x.every(text)&&new Set(x).size===x.length;
const https=s=>typeof s==='string'&&/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:[/?#][^\s\\]*)?$/i.test(s);
export function reviewArchivedMenu(response,{restaurantSlug,asOfDate}={}){
 if(response?.source!=='verified-menu-archive'||response.realtime!==false||!text(restaurantSlug)||!/^\d{4}-\d{2}-\d{2}$/.test(asOfDate)||!Array.isArray(response.results)||!text(response.archiveDate)||!Number.isFinite(Date.parse(response.archiveDate))||response.archiveDate.slice(0,10)>asOfDate)throw Error('Invalid archive review');
 const seen=new Set(),rows=[];
 for(const d of response.results){
  if(d?.restaurant?.slug!==restaurantSlug||d.restaurant.city?.toLowerCase()!=='oslo'||d.currency!=='NOK'||d.priceKind!=='exact'||!int(d.priceMinor)||d.priceMinor>5000000||!text(d.name)||!https(d.menu?.sourceUrl)||!Number.isFinite(Date.parse(d.menu?.observedAt))||d.menu.observedAt.slice(0,10)>asOfDate)continue;
  const id=JSON.stringify([restaurantSlug,d.name,d.priceMinor,d.menu.sourceUrl,d.menu.observedAt]);
  if(seen.has(id))continue;seen.add(id);
  rows.push({id,restaurantSlug,name:d.name,priceOre:d.priceMinor,currency:'NOK',sourceUrl:d.menu.sourceUrl,observedAt:d.menu.observedAt,archiveDate:response.archiveDate,status:'historical_price_review_only',availability:'unknown',ingredients:'unknown',activationAllowed:false});
 }
 return rows;
}
// Only separately authored synthetic dishes may be executed by the pilot.
export function validSyntheticMenu(e){
 return e?.kind==='culture-meal'&&e.syntheticAdmission===true&&e.syntheticExactPrice===true&&Array.isArray(e.syntheticMenu)&&e.syntheticMenu.length>0&&new Set(e.syntheticMenu.map(d=>d?.id)).size===e.syntheticMenu.length&&e.syntheticMenu.every(d=>text(d?.id)&&text(d.name)&&int(d.priceOre)&&d.priceOre<=5000000&&tags(d.foodTags)&&d.syntheticExactPrice===true);
}
export function chooseSyntheticDish(e,preferences,maxPriceOre,memory=[]){
 if(!validSyntheticMenu(e)||!int(maxPriceOre)||!Array.isArray(memory))return null;
 const p=preferences??{avoidTags:[],preferredTags:[]};
 if(!tags(p.avoidTags)||!tags(p.preferredTags))return null;
 const score=d=>d.foodTags.filter(t=>p.preferredTags.includes(t)).length*2+Math.min(3,memory.filter(m=>m.kind==='meal-choice'&&m.dishId===d.id&&m.placeId===e.placeId&&m.outcome==='completed').length);
 return e.syntheticMenu.filter(d=>d.priceOre<=maxPriceOre&&!d.foodTags.some(t=>p.avoidTags.includes(t))).sort((a,b)=>score(b)-score(a)||a.priceOre-b.priceOre||cmp(a.id,b.id))[0]??null;
}
