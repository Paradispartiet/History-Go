import {test} from 'node:test';
import {replayFreight} from '../js/Civication/ai/business-freight.mjs';
function freightCases(replayFreight) {
 const check=(v,m)=>{if(!v)throw Error(m)};
 const throws=f=>{let yes=false;try{f()}catch{yes=true}check(yes,'Expected rejection')};
 const opening=[{businessId:'supplier',productId:'raw',units:27},{businessId:'buyer',productId:'other',units:27}];
 const order={id:'o',kind:'order',minute:0,shipmentId:'s',supplierId:'supplier',buyerId:'buyer',carrierId:'carrier',productId:'raw',originPlaceId:'a',destinationPlaceId:'b',units:27,goodsOre:135000,freightOre:13500,durationMinutes:30};
 const dispatch={id:'d',kind:'dispatch',minute:10,shipmentId:'s'};
 const deliver={id:'v',kind:'deliver',minute:40,shipmentId:'s',placeId:'b'};
 const consume={id:'c',kind:'consume',minute:41,businessId:'buyer',inputs:[{productId:'raw',units:27},{productId:'other',units:27}]};
 const qty=(r,b,p)=>r.availableStock.find(x=>x.businessId===b&&x.productId===p)?.units??0;
 return [
 ['shipment stock reserved, no material at buyer before arrival',()=>{const r=replayFreight(opening,[order,dispatch],30);check(qty(r,'supplier','raw')===0&&qty(r,'buyer','raw')===0&&r.shipments[0].status==='in-transit'&&r.postings[0].amountOre===148500,'stock or reservation')}],
 ['early production and early or wrong-place delivery rejected',()=>{throws(()=>replayFreight(opening,[order,dispatch,{...consume,minute:20}],20));throws(()=>replayFreight(opening,[order,dispatch,{...deliver,minute:39}],39));throws(()=>replayFreight(opening,[order,dispatch,{...deliver,placeId:'x'}],40))}],
 ['delivery conserves buyer debit and two credits',()=>{const r=replayFreight(opening,[order,dispatch,deliver],40);check(qty(r,'buyer','raw')===27&&r.postings.slice(1).reduce((n,x)=>n+x.amountOre,0)===0&&r.postings[3].amountOre===13500,'settlement')}],
 ['multi-input recipe consumes only after all materials available',()=>{const r=replayFreight(opening,[order,dispatch,deliver,consume],41);check(qty(r,'buyer','raw')===0&&qty(r,'buyer','other')===0&&r.consumed.reduce((n,x)=>n+x.units,0)===54,'recipe');throws(()=>replayFreight(opening,[order,dispatch,deliver,{...consume,inputs:[{productId:'raw',units:27},{productId:'other',units:28}]}],41))}],
 ['cancellation releases stock and reserve only before dispatch',()=>{const x={id:'x',kind:'cancel',minute:5,shipmentId:'s'},r=replayFreight(opening,[order,x],5);check(qty(r,'supplier','raw')===27&&r.postings[1].kind==='release-request','release');throws(()=>replayFreight(opening,[order,dispatch,{...x,minute:11}],11))}],
 ['delay and overdue do not deliver implicitly',()=>{const delay={id:'l',kind:'delay',minute:35,shipmentId:'s',expectedArrival:60};const r=replayFreight(opening,[order,dispatch,delay],61);check(r.shipments[0].overdue&&qty(r,'buyer','raw')===0,'overdue');throws(()=>replayFreight(opening,[order,dispatch,delay,deliver],40));check(qty(replayFreight(opening,[order,dispatch,delay,{...deliver,minute:60}],60),'buyer','raw')===27,'late delivery')}],
 ['duplicate event, shipment and oversold stock fail closed',()=>{throws(()=>replayFreight(opening,[order,order],0));throws(()=>replayFreight(opening,[order,{...order,id:'o2'}],0));throws(()=>replayFreight(opening,[order,{...order,id:'o2',shipmentId:'s2'}],0));throws(()=>replayFreight(opening,[order,dispatch,deliver,{...deliver,id:'v2'}],40))}],
 ['serialized history replays identically without mutating input',()=>{const events=[order,dispatch,deliver,consume], before=JSON.stringify({opening,events});const a=replayFreight(opening,events,41),b=replayFreight(JSON.parse(JSON.stringify(opening)),JSON.parse(JSON.stringify(events)),41);check(JSON.stringify(a)===JSON.stringify(b)&&before===JSON.stringify({opening,events}),'replay')}]
 ];
}
for(const [name,run] of freightCases(replayFreight))test('9D-50 '+name,run);
