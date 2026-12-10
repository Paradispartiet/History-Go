// Read-only inventory of references that must be resolved before deleting the retired Psyko room.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const root = execFileSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8'}).trim();
const tracked = execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8',maxBuffer:64*1024*1024}).split('\0').filter(Boolean);
const candidate = /^(?:js\/psychologyRoom\.js|css\/psychologyRoom\.css|data\/psychology\/[^/]+)$/;
const candidates = tracked.filter(p=>candidate.test(p));
const patterns = [
 ['obsolete-profile-entry', /profileInsightRoomEntry/],
 ['old-room-runtime', /(?:psychologyRoom\.js|window\.PsychologyRoom\b|\.PsychologyRoom\b|psychologyRoomOverlay)/],
 ['old-room-styles', /(?:psychologyRoom\.css|psychology-room-panel)/],
 ['psychology-data', /(?:data\/psychology\/|psychology_theor(?:ies|y_coverage_v1)\.json|psychology_(?:tests|exercises|paths|phenomena|badges)\.json|cbt_tools\.json|module_text_config\.json)/],
 ['legacy-navigation', /(?:HGPsychologyRoomEntry|btnOpenPsychologyRoom|room=psychology)/],
 ['recovery-contract', /(?:psychologyPrivateBackup\.js|psyko-recovery\.html|hg_psychology_(?:profile|sessions|insights|path_progress|path_reflections|workbench|inner_map)_v1)/]
];
const textExtension = /\.(?:js|mjs|cjs|ts|tsx|jsx|html|css|json|ya?ml|md|py|sh|txt)$/i;
const rows=[]; const unreadable=[]; let inspected=0;
for (const file of tracked) {
 if (!textExtension.test(file) || file === 'scripts/audit-psyko-retirement-dependencies.mjs') continue;
 let source;
 try {source=fs.readFileSync(path.join(root,file),'utf8');}
 catch(error){unreadable.push({file,reason:error.code||'read-error'});continue;}
 inspected++;
 const kinds=new Map();
 for(const [i,line] of source.split(/\r?\n/).entries()){
   for(const [kind,regex] of patterns) if(regex.test(line)){
     const list=kinds.get(kind)||[];list.push(i+1);kinds.set(kind,list);
   }
 }
 if(kinds.size) rows.push({file,category:candidate.test(file)?'candidate':file.startsWith('tests/')?'test':file.startsWith('.github/')?'ci':file.startsWith('docs/')||file.endsWith('.md')?'documentation':'other',references:Object.fromEntries(kinds)});
}
const external=rows.filter(r=>r.category!=='candidate');
const counts=Object.fromEntries([...new Set(external.map(r=>r.category))].sort().map(k=>[k,external.filter(r=>r.category===k).length]));
const report={revision:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),tracked:tracked.length,inspected,candidates,counts,unreadable,references:external};
console.log(JSON.stringify(report,null,2));
if(unreadable.length) process.exitCode=1;
