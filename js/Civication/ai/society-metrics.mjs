// Read-only, deterministic longitudinal metrics for the synthetic pilot.
import {reconcileEconomy} from './household-economy.mjs';
import {jobCapacity} from './career-education.mjs';
export function societySnapshot(s){
 if(s.synthetic!==true||s.authority!=='minute-calendar')throw Error('Synthetic pilot required');
 const day=Math.floor(s.calendar.minute/1440);
 const accounts=Object.keys(s.economy.accounts).map(id=>reconcileEconomy(s,id));
 const actors=Object.values(s.career.actors);
 const balances=accounts.map(a=>a.balanceOre).sort((a,b)=>a-b);
 const total=balances.reduce((n,b)=>n+b,0);
 const gini=total===0?0:balances.reduce((n,b,i)=>n+(2*(i+1)-balances.length-1)*b,0)/(balances.length*total);
 const sum=k=>accounts.reduce((n,a)=>n+a[k],0);
 return {minute:s.calendar.minute,day,population:Object.keys(s.calendar.agents).length,careerParticipants:actors.length,employed:actors.filter(a=>a.jobId!==null).length,qualified:actors.filter(a=>a.certificates.length>0).length,certificates:actors.reduce((n,a)=>n+a.certificates.length,0),hires:s.career.hires.length,promotions:s.career.hires.filter(h=>h.previousJobId!==null).length,jobLosses:s.career.losses?.length??0,positions:s.career.catalog.jobs.reduce((n,j)=>n+jobCapacity(s.career,j,day),0),cashOre:total,earnedOre:sum('earnedOre'),paidWagesOre:sum('paidWagesOre'),aidOre:sum('aidOre'),arrearsOre:sum('arrearsOre'),spentOre:sum('spentOre'),cashGini:gini,accountCount:accounts.length,ledgerErrors:accounts.filter(a=>!a.ok).length,conversations:s.social.conversations.length,groupActivities:s.groups.completed.length,completedEvents:(s.calendar.archive?.completedEvents??0)+s.calendar.legs.filter(l=>l.type==='event'&&l.status==='completed').length};
}
