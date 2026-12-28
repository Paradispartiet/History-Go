import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd(),pack=JSON.parse(fs.readFileSync('data/quiz/film_tv/film_tv_subject_pathways_v1.json'));
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
 const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+name);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);res.end();return}
 res.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({headless:true});
 for(const viewport of [{width:390,height:844},{width:1280,height:900}]){
 const context=await browser.newContext({viewport}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/fagverk.html?subject=film_tv&education=1',{waitUntil:'domcontentloaded'});
 const starts=page.locator('#educationPractice button').filter({hasText:'Start fagforløp'});
 await starts.first().waitFor({state:'visible',timeout:60000});assert.equal(await starts.count(),5);
 fs.mkdirSync('artifacts/film-pathway',{recursive:true});
 await page.screenshot({path:'artifacts/film-pathway/menu-'+viewport.width+'.png',fullPage:true});
 for(const [index,set] of pack.sets.entries()){
 await starts.nth(index).click();await page.locator('#quizModal').waitFor({state:'visible'});
 for(const q of set.questions){
 await page.waitForFunction(text=>document.querySelector('#quizQuestion')?.textContent?.trim()===text,q.question,{timeout:20000});
 await page.getByRole('button',{name:q.answer,exact:true}).click();
 }
 await page.locator('#quizSummaryModal').waitFor({state:'visible',timeout:20000});
 assert.match(await page.locator('#quizSummaryLead').textContent(),/5 av 5 riktige/);
 assert.equal(await page.locator('#educationPracticeReview article').count(),5);
 assert(await page.locator('#educationPracticeReview article a').count()>=5);
 await page.locator('#quizSummaryClose').click();await page.locator('#quizSummaryModal').waitFor({state:'detached'});
 }
 const entries=await page.evaluate(()=>JSON.parse(localStorage.getItem('hg_knowledge_entries_v2')||'[]'));
 const wanted=new Map(pack.sets.flatMap(s=>s.questions).map(q=>[q.primary_knowledge_unit_id,q]));
 const captured=entries.filter(e=>wanted.has(e.knowledge_unit_id));
 assert.equal(captured.length,23,'three shared claims must not create duplicate entries');
 for(const item of captured)assert.equal(item.subject_id,wanted.get(item.knowledge_unit_id).subject_id);
 const progress=await page.evaluate(()=>JSON.parse(localStorage.getItem('quiz_progress')||'{}'));
 assert(!progress.film_tv?.completed?.length,'practice must not grant geographic mastery');
 assert.deepEqual(errors,[]);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'horizontal overflow');
 await page.screenshot({path:'artifacts/film-pathway/completed-'+viewport.width+'.png',fullPage:true});
 console.log('Film Academy '+viewport.width+': 25/25 correct, 23 canonical memory entries, literature owner preserved, five source reviews.');
 await context.close();
 }
}finally{if(browser)await browser.close();server.close()}
