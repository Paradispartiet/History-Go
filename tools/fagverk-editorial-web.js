/* Existing History Go account bridge; no editorial data stored in browser storage. */
(() => {
 'use strict';
 const origin='https://history-go-backend.onrender.com';
 const endpoints={'/api/worklist':'/worklist','/api/reviews':'/reviews','/api/source-worklist':'/source-worklist','/api/source-reviews':'/source-reviews'};
 let clientPromise=null,client=null,identity=null,epoch=0;
 const listeners=new Set();
 function lost(message){epoch++;identity=null;for(const callback of listeners)callback(message)}
 async function getClient(){
  if(!clientPromise)clientPromise=(async()=>{
   const resolved=await window.HistoryGoAHAAuth?.getClient?.();
   if(!resolved?.auth)throw Error('Innloggingen er utilgjengelig.');
   client=resolved;
   client.auth.onAuthStateChange((event,session)=>{
    if(event==='INITIAL_SESSION')return;
    if(event==='SIGNED_OUT'||(identity&&session?.user?.id!==identity))lost();
   });
   return client;
  })().catch(error=>{clientPromise=null;throw error});
  return clientPromise;
 }
 async function request(path,decision){
  if(!Object.hasOwn(endpoints,path))throw Error('Ugyldig registerendepunkt.');
  const before=epoch,auth=await getClient();
  const result=await auth.auth.getSession(),session=result.data?.session;
  if(result.error||!session?.access_token||!session.user?.id||session.user.is_anonymous){
   lost('Logg inn med History Go-kontoen.');throw Error('Logg inn med History Go-kontoen.');
  }
  if(before!==epoch||(identity&&identity!==session.user.id)){
   lost();throw Error('Innloggingen er endret. Oppdater arbeidslisten.');
  }
  identity=session.user.id;
  const headers={Authorization:'Bearer '+session.access_token,Accept:'application/json'};
  const options={headers,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'};
  if(decision){
   const {version,reviewerId,...payload}=decision;
   if(path!=='/api/reviews'&&path!=='/api/source-reviews')throw Error('Ugyldig vurdering.');
   headers['Content-Type']='application/json';options.method='POST';options.body=JSON.stringify(payload);
  }
  let response;
  try{response=await fetch(origin+'/api/v1/fagverk/editorial'+endpoints[path],options)}
  catch{throw Error('Kunne ikke kontakte registeret. Oppdater før nytt forsøk.')}
  if(before!==epoch)throw Error('Innloggingen er endret. Oppdater arbeidslisten.');
  if(response.status===401||response.status===403){const message='Ingen redaksjonstilgang. Logg inn med godkjent administratorkonto.';lost(message);throw Error(message)}
  if(response.status===409)throw Error('Arbeidslisten er utdatert. Oppdater før ny vurdering.');
  if(response.status===503)throw Error('Registeret er ikke aktivert eller midlertidig utilgjengelig.');
  if(!response.ok)throw Error('Vurderingen ble ikke bekreftet av registeret.');
  return response.json();
 }
 window.HGFagverkEditorial=Object.freeze({request,onIdentityLost(callback){listeners.add(callback)}});
})();
