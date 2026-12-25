// 9D-50: isolated deterministic freight replay. Explicit synthetic routes and quotes only.
// Not yet wired into the minute calendar, business ledger or production planner.
export function replayFreight(seed, events, now) {
  const nat=n=>Number.isSafeInteger(n)&&n>=0;
  const str=s=>typeof s==="string"&&s.trim().length>0;
  const require=(ok,msg)=>{if(!ok)throw Error(msg)};
  const add=(a,b)=>{const c=a+b;require(nat(c),"Unsafe amount");return c};
  const mul=(a,b)=>{const c=a*b;require(nat(c),"Unsafe amount");return c};
  require(seed?.synthetic===true&&nat(now)&&Array.isArray(seed.businesses)&&Array.isArray(seed.drivers)&&Array.isArray(events),"Invalid freight seed");
  const businesses=new Map(),drivers=new Map(),shipments=new Map();
  for(const b of seed.businesses){
    require(str(b.id)&&str(b.placeId)&&nat(b.cashOre)&&!businesses.has(b.id)&&b.stock&&typeof b.stock==="object"&&!Array.isArray(b.stock),"Invalid business");
    const stock=new Map(Object.entries(b.stock));
    require([...stock].every(([k,v])=>str(k)&&nat(v)),"Invalid stock");
    businesses.set(b.id,{id:b.id,placeId:b.placeId,cashOre:b.cashOre,reservedOre:0,stock,reservedStock:new Map()});
  }
  for(const d of seed.drivers){
    require(str(d.id)&&!drivers.has(d.id)&&businesses.has(d.employerId)&&nat(d.cashOre),"Invalid driver");
    drivers.set(d.id,{...d,activeShipment:null});
  }
  const change=(m,k,n)=>m.set(k,add(m.get(k)??0,n));
  const available=(b,k)=>(b.stock.get(k)??0)-(b.reservedStock.get(k)??0);
  let last=0;
  for(const e of events){
    require(nat(e.minute)&&e.minute>=last&&e.minute<=now&&str(e.id),"Invalid freight event time or ID");last=e.minute;
    if(e.kind==="order"){
      require(!shipments.has(e.id),"Duplicate shipment");
      const supplier=businesses.get(e.supplierId),buyer=businesses.get(e.buyerId),carrier=businesses.get(e.carrierId),driver=drivers.get(e.driverId);
      require(supplier&&buyer&&carrier&&new Set([supplier.id,buyer.id,carrier.id]).size===3&&driver?.employerId===carrier.id&&!driver.activeShipment,"Invalid freight parties or unavailable driver");
      require(e.route?.synthetic===true&&e.route.from===supplier.placeId&&e.route.to===buyer.placeId&&nat(e.route.minutes)&&e.route.minutes>0&&nat(e.route.distanceMeters)&&e.route.distanceMeters>0,"Invalid route");
      require(nat(e.freightOre)&&e.freightOre>0&&nat(e.wageOre)&&e.wageOre>0&&Array.isArray(e.lines)&&e.lines.length>0,"Invalid freight pricing");
      const keys=new Set();let goodsOre=0;
      for(const line of e.lines){
        require(str(line.productId)&&!keys.has(line.productId)&&nat(line.units)&&line.units>0&&nat(line.unitPriceOre)&&line.unitPriceOre>0,"Invalid order line");
        keys.add(line.productId);require(available(supplier,line.productId)>=line.units,"Insufficient supplier stock");
        goodsOre=add(goodsOre,mul(line.units,line.unitPriceOre));
      }
      const totalOre=add(goodsOre,e.freightOre);
      require(buyer.cashOre-buyer.reservedOre>=totalOre&&carrier.cashOre-carrier.reservedOre>=e.wageOre,"Unfunded freight");
      buyer.reservedOre=add(buyer.reservedOre,totalOre);carrier.reservedOre=add(carrier.reservedOre,e.wageOre);
      for(const line of e.lines)change(supplier.reservedStock,line.productId,line.units);
      driver.activeShipment=e.id;
      shipments.set(e.id,{id:e.id,supplierId:supplier.id,buyerId:buyer.id,carrierId:carrier.id,driverId:driver.id,route:{...e.route},lines:e.lines.map(x=>({...x})),goodsOre,freightOre:e.freightOre,wageOre:e.wageOre,totalOre,orderedMinute:e.minute,status:"reserved",dueMinute:null});
      continue;
    }
    const s=shipments.get(e.id);require(s,"Unknown shipment");
    const supplier=businesses.get(s.supplierId),buyer=businesses.get(s.buyerId),carrier=businesses.get(s.carrierId),driver=drivers.get(s.driverId);
    if(e.kind==="dispatch"||e.kind==="cancel"){
      require(s.status==="reserved","Shipment not reserved");
      for(const line of s.lines){
        change(supplier.reservedStock,line.productId,-line.units);
        if(e.kind==="dispatch")change(supplier.stock,line.productId,-line.units);
      }
      if(e.kind==="dispatch"){s.status="in_transit";s.dispatchedMinute=e.minute;s.dueMinute=add(e.minute,s.route.minutes);}
      else{buyer.reservedOre=add(buyer.reservedOre,-s.totalOre);carrier.reservedOre=add(carrier.reservedOre,-s.wageOre);driver.activeShipment=null;s.status="cancelled";}
    }else if(e.kind==="delay"){
      require(s.status==="in_transit"&&nat(e.extraMinutes)&&e.extraMinutes>0,"Invalid delay");
      s.dueMinute=add(Math.max(s.dueMinute,e.minute),e.extraMinutes);
    }else if(e.kind==="deliver"){
      require(s.status==="in_transit"&&e.minute>=s.dueMinute,"Delivery before arrival or already settled");
      for(const line of s.lines)change(buyer.stock,line.productId,line.units);
      buyer.reservedOre=add(buyer.reservedOre,-s.totalOre);buyer.cashOre=add(buyer.cashOre,-s.totalOre);
      supplier.cashOre=add(supplier.cashOre,s.goodsOre);
      carrier.reservedOre=add(carrier.reservedOre,-s.wageOre);carrier.cashOre=add(add(carrier.cashOre,s.freightOre),-s.wageOre);
      driver.cashOre=add(driver.cashOre,s.wageOre);driver.activeShipment=null;s.status="delivered";s.deliveredMinute=e.minute;
    }else throw Error("Unknown freight event");
  }
  return {synthetic:true,minute:now,businesses:[...businesses.values()].map(b=>({...b,stock:Object.fromEntries(b.stock),reservedStock:Object.fromEntries(b.reservedStock)})),drivers:[...drivers.values()],shipments:[...shipments.values()]};
}
