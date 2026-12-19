// Worker owns only the synthetic preview state; no player storage.
import {createSocietyPreview,advanceSocietyPreview,societyPreviewView} from './society-preview.mjs';
let state=null;
self.addEventListener('message',({data})=>{
 const id=data?.id;
 try{
  let candidate;
  if(data.action==='start'){
   if(state)throw Error('Preview already started');
   candidate=createSocietyPreview(data.count);
  }else if(data.action==='advance'){
   if(!state)throw Error('Preview not started');
   candidate=advanceSocietyPreview(state,data.minutes);
  }else throw Error('Unknown preview action');
  const view=societyPreviewView(candidate);
  state=candidate;
  self.postMessage({id,ok:true,view});
 }catch(error){
  self.postMessage({id,ok:false,error:String(error)});
 }
});
