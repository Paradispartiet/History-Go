'use strict';
// Canonical workday evidence; no new clock or employer claims.
(function(root){
function createPortfolio(root){
 const KEY="career_work_evidence_v1",VERSION=1;
 const str=x=>typeof x==="string"?x.trim():"";
 const enabled=()=>new URLSearchParams(root.location?.search||"").get("civicationCVPilot")==="1";
 const scope=p=>{try{return str(root.CivicationCareerRoleResolver?.resolveCareerRoleScope?.(p))||str(p?.role_scope||p?.role_key||p?.role_id);}catch{return "";}};
 const employer=p=>str(p?.brand_id||p?.employer_id);
 const dateOK=d=>typeof d==="string"&&/^calendar-day:[1-9]\d{0,7}$/.test(d);
 function identity(p){
  if(!p||typeof p!=="object")return null;
  const start=str(p.achieved_at),title=str(p.title),career=str(p.career_id),role=scope(p),employerId=employer(p);
  if(!start||!Number.isFinite(Date.parse(start))||!title||!career||!role||role==="unknown"||[start,title,career,role,employerId].some(x=>x.length>240))return null;
  return {id:JSON.stringify([start,career,role,title,employerId]),start,title,career,role,employerId};
 }
 function rows(state){
  const raw=state?.[KEY];
  if(raw===undefined)return [];
  if(!Array.isArray(raw)||raw.length>5000||raw.some(x=>!x||x.version!==VERSION||typeof x.employmentId!=="string"||x.employmentId.length>1400||!dateOK(x.day))||new Set(raw.map(x=>x.day)).size!==raw.length)return null;
  return raw;
 }
 function startIdentity(active,rt){
  if(!enabled())return null;
  const p=identity(active);
  if(!p||!dateOK(rt?.started_date)||rt.role_scope!==p.role||str(rt.employer_id)!==p.employerId)return null;
  return p.id;
 }
 // Pure patch; workday runtime persists this with its own canonical completion.
 function completionPatch(state,active,prior,next,date){
  if(!enabled()||!dateOK(date)||prior?.active!==true||prior.started_date!==date||next?.active!==false||prior.completed_dates?.[date]===true||next.completed_dates?.[date]!==true||next.workday_day_index!==Number(prior.workday_day_index||0)+1)return {};
  const p=identity(active),list=rows(state);
  if(!p||!list||list.length>=5000||list.some(x=>x.day===date)||prior.portfolio_employment_id!==p.id||prior.role_scope!==p.role||str(prior.employer_id)!==p.employerId)return {};
  return {[KEY]:[...list,{version:VERSION,employmentId:p.id,day:date}]};
 }
 function history(){
  try{const r=JSON.parse(root.localStorage.getItem("hg_job_history_v1")||"[]");return Array.isArray(r)?r.filter(x=>x&&typeof x==="object"):[];}catch{return [];}
 }
 function view(state,active){
  const list=rows(state);if(!list)return {ok:false,reason:"INVALID_EVIDENCE"};
  const positions=[...(active?[{p:active,active:true}]:[]),...history().map(p=>({p,active:false}))];
  const seen=new Set(),attestations=[];
  for(const item of positions){
   const p=identity(item.p);if(!p||seen.has(p.id))continue;seen.add(p.id);
   const days=list.filter(x=>x.employmentId===p.id).map(x=>x.day).sort((a,b)=>Number(a.split(":")[1])-Number(b.split(":")[1]));
   attestations.push({employmentId:p.id,title:p.title,career:p.career,role:p.role,employerId:p.employerId,employerName:str(item.p.brand_name),start:p.start,end:item.active?"":str(item.p.ended_at),active:item.active,days,referenceEligible:!item.active&&!!p.employerId&&Number.isFinite(Date.parse(item.p.ended_at))&&Date.parse(item.p.ended_at)>=Date.parse(p.start)&&days.length>=5});
  }
  return {ok:true,attestations};
 }
 const roleMap={
  retail_assistant_tariff_1:["ekspeditor"],
  cleaner_day_virke_2026:["renholder"],
  warehouse_virke_2026:["lager_og_driftsmedarbeider","arbeider"]
 };
 function referenceRoute(state,offer){
  if(!enabled()||offer?.career_id!=="naeringsliv"||!Object.prototype.hasOwnProperty.call(roleMap,offer?.nok_job_id))return false;
  try{
   const v=view(state,root.CivicationState?.getActivePosition?.());
   return v.ok&&v.attestations.some(a=>!a.active&&a.career==="naeringsliv"&&a.referenceEligible&&roleMap[offer.nok_job_id].includes(a.role));
  }catch{return false;}
 }
 return {enabled,startIdentity,completionPatch,view,referenceRoute};
}
if(typeof module!=='undefined'&&module.exports){module.exports={createPortfolio};}else{root.CivicationWorkPortfolio=createPortfolio(root);}
})(typeof window!=='undefined'?window:globalThis);
