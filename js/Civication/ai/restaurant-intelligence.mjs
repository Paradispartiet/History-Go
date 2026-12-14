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

// Fysen's restaurant-specific endpoint uses items (not search's results).
// Accept a complete sequence from one immutable response snapshot, never a partial menu.
// A source snapshot ID is not an independent cryptographic verification.
export function reviewRestaurantMenuPages(pages,{restaurantSlug,asOfDate}={}){
 if(!Array.isArray(pages)||pages.length===0||!text(restaurantSlug)||!/^\d{4}-\d{2}-\d{2}$/.test(asOfDate))throw Error('invalid menu pages');
 const first=pages[0]?.response,identity=first?.restaurant;
 if(first?.source!=='verified-menu-archive'||first.realtime!==false||!identity||identity.slug!==restaurantSlug||identity.city?.toLowerCase()!=='oslo'||!text(identity.name)||!text(identity.address)||!int(first.count)||first.count===0||first.count>50000||!/^([a-f0-9]{64})$/.test(first.snapshotId??''))throw Error('invalid menu identity');
 const same=r=>r?.slug===identity.slug&&r.name===identity.name&&r.address===identity.address&&r.city===identity.city;
 let expected=0;const items=[];
 for(let i=0;i<pages.length;i++){
  const {offset,response:r}=pages[i]??{};
  if(offset!==expected||r?.source!==first.source||r.realtime!==false||r.snapshotId!==first.snapshotId||r.archiveDate!==first.archiveDate||r.lastRefreshAt!==first.lastRefreshAt||r.count!==first.count||!same(r.restaurant)||!Array.isArray(r.items)||r.items.length===0||r.items.length>50||!r.items.every(d=>same(d?.restaurant)))throw Error('inconsistent menu page');
  items.push(...r.items);expected+=r.items.length;
  if(expected>first.count||r.nextOffset!==(expected<first.count?expected:null)||i<pages.length-1&&r.nextOffset===null)throw Error('invalid menu pagination');
 }
 if(expected!==first.count)throw Error('incomplete menu snapshot');
 const rows=reviewArchivedMenu({source:first.source,realtime:false,archiveDate:first.archiveDate,results:items},{restaurantSlug,asOfDate});
 return {restaurant:{...identity},snapshotId:first.snapshotId,archiveDate:first.archiveDate,observedRows:items.length,reviewedRows:rows.length,excludedOrDuplicateRows:items.length-rows.length,rows,status:'historical_price_review_only',availability:'unknown',activationAllowed:false};
}

// Historical affordability is a budget estimate, not an executable restaurant offer.
// No inferred food tags, opening times, travel costs or dietary safety.
export function reviewHistoricalAffordability(rows,{balanceOre,protectedOre,committedOre=0,quotedTravelOre,maxMealOre}={}){
 if(!Array.isArray(rows)||![balanceOre,protectedOre,committedOre,quotedTravelOre,maxMealOre].every(int))throw Error('invalid historical budget review');
 const available=balanceOre-protectedOre-committedOre-quotedTravelOre,ceiling=Math.min(maxMealOre,available);
 if(ceiling<0)return [];
 return rows.filter(r=>r?.status==='historical_price_review_only'&&r.activationAllowed===false&&r.availability==='unknown'&&r.ingredients==='unknown'&&r.currency==='NOK'&&text(r.id)&&int(r.priceOre)&&r.priceOre<=ceiling&&https(r.sourceUrl)&&Number.isFinite(Date.parse(r.observedAt))).map(r=>({...r,totalEstimateOre:r.priceOre+quotedTravelOre,remainingDiscretionaryOre:available-r.priceOre,status:'historical_budget_estimate_only'})).sort((a,b)=>a.priceOre-b.priceOre||cmp(a.id,b.id));
}
