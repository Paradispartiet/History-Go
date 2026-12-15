import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {searchAtlas,quizResult,relatedAtlasItems} from "../js/leksikon/dikotomiatlas.mjs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const data=JSON.parse(read("data/leksikon/sprak/dikotomiatlas/preview.json"));
test("all original conflict IDs, references and meta drafts survive",()=>{
 assert.equal(data.articles.length,408);
 assert.equal(new Set(data.articles.map(a=>a.id)).size,408);
 assert.equal(data.articles.filter(a=>a.kind==="conflict").length,57);
 assert.equal(data.articles.filter(a=>a.kind==="meta").length,8);
 assert.equal(data.articles.filter(a=>a.kind==="general").length,343);
 assert.ok(data.articles.filter(a=>a.kind==="general").every(a=>a.external_sources.length&&a.example_origin==="constructed"));
 assert.equal(data.articles.reduce((n,a)=>n+(a.source_refs?.length??0),0),58);
 assert.ok(data.articles.every(a=>a.status==="editorial_draft"));
});
test("candidate groups remain separate, all occurrences are preserved",()=>{
 assert.equal(data.candidates.length,3302);
 assert.equal(data.multi.length,4);
 assert.equal(new Set(data.candidates.map(p=>p.id)).size,3302);
 assert.equal(data.candidates.reduce((n,p)=>n+p.wordings.length,0)+data.multi.length,3326);
 assert.equal([...data.candidates,...data.multi].reduce((n,p)=>n+p.occurrences,0),14330);
 assert.ok(data.candidates.every(p=>p.status==="unreviewed"));
});
test("both poles, normalization and filters",()=>{
 for(const query of ["autoritet","tillit"])assert.ok(searchAtlas(data,{query,limit:60}).items.some(a=>a.id==="conflict:autoritet_vs_tillit"));
 for(const query of ["varm","kald"])assert.ok(searchAtlas(data,{query,subject:"sprak",limit:60}).items.some(a=>a.id==="general:varm_kald"));
 assert.ok(searchAtlas(data,{subject:"filosofi",limit:60}).items.some(a=>a.id==="general:kropp_sinn"));
 assert.equal(searchAtlas(data,{query:"  TEORI  "}).total,searchAtlas(data,{query:"teori"}).total);
 assert.equal(searchAtlas(data,{subject:"by",limit:60}).total,28);
 assert.equal(searchAtlas(data,{query:"zzqqzzqq"}).total,0);
});
test("view selection and pagination",()=>{
 assert.equal(searchAtlas(data).total,408);
 assert.equal(searchAtlas(data,{view:"candidates"}).total,3302);
 assert.equal(searchAtlas(data,{view:"multi"}).total,4);
 assert.equal(searchAtlas(data,{view:"candidates",page:9999}).page,110);
 assert.equal(searchAtlas(data,{view:"candidates",limit:1000}).items.length,60);
});
test("quiz scores and incomplete answers",()=>{
 const q=data.quiz.questions;
 assert.equal(q.length,273);
 assert.equal(new Set(q.map(x=>x.id)).size,273);
 assert.ok(q.every(x=>typeof x.id==='string'&&x.id.length));
 assert.deepEqual(q.slice(0,6).map(x=>x.id),['legacy-q1','legacy-q2','legacy-q3','legacy-q4','legacy-q5','legacy-q6']);
 assert.deepEqual([0,1,2].map(i=>q.filter(x=>x.correct_index===i).length),[91,91,91]);
 assert.deepEqual(quizResult(q,q.map(x=>x.correct_index)),{answered:273,correct:273,total:273});
 assert.deepEqual(quizResult(q,[]),{answered:0,correct:0,total:273});
});
test("menu links to standalone preview, page links back",()=>{
 assert.match(read("index.html"),/id="btnDikotomiatlas"[^>]*href="dikotomiatlas.html"/);
 const page=read("dikotomiatlas.html");
 assert.match(page,/href="index.html"/);
 assert.match(page,/src="js\/leksikon\/dikotomiatlas.mjs"/);
 assert.match(page,/href="css\/dikotomiatlas.css"/);
 assert.match(page,/Redaksjonell forhåndsvisning/);
});

test("language patterns stay separate from opposition articles",()=>{
 assert.equal(data.patterns.length,12);
 assert.equal(new Set(data.patterns.map(p=>p.id)).size,12);
 assert.ok(data.patterns.every(p=>p.kind==="pattern"&&p.title&&p.external_sources.length));
 assert.equal(searchAtlas(data,{view:"patterns"}).total,12);
 assert.ok(searchAtlas(data,{view:"patterns",query:"både"}).items.some(p=>p.id==="pattern:baade_og"));
});
test("original recovery is separate from new reconstruction",()=>{
 const r=data.research;
 assert.equal(r.original.exact_pairs_recovered,0);
 assert.equal(r.categories.length,16);
 assert.ok(r.categories.every(c=>c.proposals.length===8));
 const all=r.categories.flatMap(c=>c.proposals);
 assert.equal(all.length,128);
 assert.equal(new Set(all.map(p=>p.id)).size,128);
 assert.ok(all.every(p=>p.status==="new_editorial_proposal_not_original"));
 assert.equal(all.filter(p=>p.candidate_id).length,71);
 assert.equal(all.filter(p=>p.article_id).length,9);
 assert.equal(searchAtlas(data,{view:"research"}).total,128);
 assert.equal(searchAtlas(data,{view:"research",subject:"teater"}).total,8);
});

test("social analysis articles and bidirectional connections",()=>{
 const all=[...data.articles,...data.patterns];
 const fresh=data.articles.filter(a=>a.editorial_source.endsWith("dikotomier-psykologi-sosiologi-pilot-01.json"));
 assert.equal(fresh.length,16);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),18);
 assert.ok(fresh.every(a=>a.related_article_ids.every(id=>all.some(x=>x.id===id))));
 const us=data.articles.find(a=>a.id==="general:oss_dem");
 const group=data.articles.find(a=>a.id==="general:inngruppe_utgruppe");
 assert.ok(relatedAtlasItems(data,us).some(a=>a.id===group.id));
 assert.ok(relatedAtlasItems(data,group).some(a=>a.id===us.id));
 assert.deepEqual(searchAtlas(data,{itemId:group.id}).items.map(a=>a.id),[group.id]);
 assert.equal(searchAtlas(data,{itemId:"unknown"}).total,0);
 assert.ok(searchAtlas(data,{subject:"sosiologi",query:"symbolsk"}).items.some(a=>a.id==="general:symbolsk_grense_sosial_grense"));
});

test("philosophical distinctions and references",()=>{
 const all=[...data.articles,...data.patterns];
 const fresh=data.articles.filter(a=>a.editorial_source.endsWith("dikotomier-filosofi-idehistorie-pilot-01.json"));
 assert.equal(fresh.length,20);
 assert.ok(fresh.every(a=>a.subjects.includes("filosofi")&&a.external_sources.length&&a.example_origin==="constructed"));
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),24);
 assert.ok(fresh.every(a=>a.related_article_ids.every(id=>all.some(x=>x.id===id))));
 const contrary=fresh.find(a=>a.id==="general:kontraer_kontradiktorisk");
 assert.ok(searchAtlas(data,{subject:"filosofi",query:"kontrær"}).items.some(a=>a.id===contrary.id));
 assert.ok(relatedAtlasItems(data,contrary).some(a=>a.id==="general:sant_usant"));
 assert.ok(relatedAtlasItems(data,data.articles.find(a=>a.id==="general:sant_usant")).some(a=>a.id===contrary.id));
 assert.equal(data.quiz.questions.filter(q=>q.id.startsWith("philosophy-q")).length,12);
});

test("cultural ordering and semiotics remain distinct from original research",()=>{
 const fresh=data.articles.filter(a=>a.editorial_source.endsWith("dikotomier-kulturelle-ordningssystemer-pilot-01.json"));
 assert.equal(fresh.length,12);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),15);
 assert.ok(fresh.every(a=>a.example_origin==="constructed"&&a.external_sources.length));
 assert.ok(searchAtlas(data,{subject:"sprak",query:"markert"}).items.some(a=>a.id==="general:markert_umarkert"));
 const mark=data.articles.find(a=>a.id==="general:markert_umarkert");
 assert.ok(relatedAtlasItems(data,mark).some(a=>a.id==="general:opposisjon_hierarki"));
});

test("argumentation and ideology drafts are present and navigable",()=>{
 const all=[...data.articles,...data.patterns];
 for(const [suffix,n,quizPrefix,qn] of [["dikotomier-argumentasjon-pilot-01.json",9,"argument-q",6],["dikotomier-ideologi-pilot-01.json",12,"ideology-q",9]]){
  const fresh=data.articles.filter(a=>a.editorial_source.endsWith(suffix));
  assert.equal(fresh.length,n);
  assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.external_sources.length&&a.related_article_ids.every(id=>all.some(x=>x.id===id))));
  assert.equal(data.quiz.questions.filter(q=>q.id.startsWith(quizPrefix)).length,qn);
 }
 const core=data.articles.find(a=>a.id==="general:kjerne_periferi");
 assert.ok(searchAtlas(data,{subject:"politikk",query:"kjernebegrep"}).items.some(a=>a.id===core.id));
 assert.ok(relatedAtlasItems(data,core).some(a=>a.id==="general:del_helhet"));
});

test("rhetorical distinctions, source links and quiz",()=>{
 const all=[...data.articles,...data.patterns];
 const fresh=data.articles.filter(a=>a.editorial_source.endsWith("dikotomier-retorikk-pilot-01.json"));
 assert.equal(fresh.length,12);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>all.some(x=>x.id===id))));
 assert.equal(data.quiz.questions.filter(q=>q.id.startsWith("rhetoric-q")).length,9);
 const euf=fresh.find(a=>a.id==="general:eufemisme_dysfemisme");
 assert.ok(searchAtlas(data,{subject:"sprak",query:"dysfemisme"}).items.some(a=>a.id===euf.id));
 assert.ok(relatedAtlasItems(data,euf).some(a=>a.id==="general:utsagn_implikatur"));
 assert.ok(relatedAtlasItems(data,all.find(a=>a.id==="general:utsagn_implikatur")).some(a=>a.id===euf.id));
});

test("phenomenological distinctions and links",()=>{
 const all=[...data.articles,...data.patterns];
 const fresh=data.articles.filter(a=>a.editorial_source.endsWith("dikotomier-fenomenologi-pilot-01.json"));
 assert.equal(fresh.length,12);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>all.some(x=>x.id===id))));
 assert.equal(data.quiz.questions.filter(q=>q.id.startsWith("phenomenology-q")).length,9);
 const body=fresh.find(a=>a.id==="general:levd_kropp_objektivert_kropp");
 assert.ok(searchAtlas(data,{subject:"filosofi",query:"levd kropp"}).items.some(a=>a.id===body.id));
 assert.ok(relatedAtlasItems(data,body).some(a=>a.id==="general:kropp_sinn"));
 assert.ok(relatedAtlasItems(data,all.find(a=>a.id==="general:kropp_sinn")).some(a=>a.id===body.id));
});

test("existential distinctions and links",()=>{
 const all=[...data.articles,...data.patterns];
 const fresh=data.articles.filter(a=>a.editorial_source.endsWith("dikotomier-eksistens-pilot-01.json"));
 assert.equal(fresh.length,12);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>all.some(x=>x.id===id))));
 assert.equal(data.quiz.questions.filter(q=>q.id.startsWith("existence-q")).length,9);
 const fact=fresh.find(a=>a.id==="general:faktisitet_transcendens");
 assert.ok(searchAtlas(data,{subject:"filosofi",query:"faktisitet",limit:60}).items.some(a=>a.id===fact.id));
 assert.ok(relatedAtlasItems(data,fact).some(a=>a.id==="general:fri_vilje_determinisme"));
 assert.ok(relatedAtlasItems(data,all.find(a=>a.id==="general:fri_vilje_determinisme")).some(a=>a.id===fact.id));
});

test("ethical distinctions and links",()=>{
 const all=[...data.articles,...data.patterns];
 const fresh=data.articles.filter(a=>a.editorial_source.endsWith("dikotomier-moralfilosofi-pilot-01.json"));
 assert.equal(fresh.length,12);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>all.some(x=>x.id===id))));
 assert.equal(data.quiz.questions.filter(q=>q.id.startsWith("ethics-q")).length,9);
 const item=fresh.find(a=>a.id==="general:kontroll_moralsk_flaks");
 assert.ok(searchAtlas(data,{subject:"filosofi",query:"moralsk flaks",limit:60}).items.some(a=>a.id===item.id));
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id==="general:intensjon_konsekvens"));
 assert.ok(relatedAtlasItems(data,all.find(a=>a.id==="general:intensjon_konsekvens")).some(a=>a.id===item.id));
});

test("epistemological distinctions and links",()=>{
 const all=[...data.articles,...data.patterns];
 const fresh=data.articles.filter(a=>a.editorial_source.endsWith("dikotomier-erkjennelse-pilot-01.json"));
 assert.equal(fresh.length,12);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>all.some(x=>x.id===id))));
 assert.equal(data.quiz.questions.filter(q=>q.id.startsWith("epistemology-q")).length,9);
 const item=fresh.find(a=>a.id==="general:entydig_bestemmelse_underbestemmelse");
 assert.ok(searchAtlas(data,{subject:"filosofi",query:"underbestemmelse",limit:60}).items.some(a=>a.id===item.id));
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id==="general:observasjon_teori"));
 assert.ok(relatedAtlasItems(data,all.find(a=>a.id==="general:observasjon_teori")).some(a=>a.id===item.id));
});

test("epistemological supplement preserves parallel pilot",()=>{
 const all=[...data.articles,...data.patterns];
 const fresh=data.articles.filter(a=>a.editorial_source.endsWith("dikotomier-epistemologi-pilot-01.json"));
 assert.equal(fresh.length,6);
 assert.ok(fresh.every(a=>a.related_article_ids.every(id=>all.some(x=>x.id===id))));
 assert.equal(data.quiz.questions.filter(q=>q.id.startsWith("epistemology-supplement-q")).length,6);
 assert.equal(data.articles.filter(a=>a.id==="general:skepsis_dogmatisme").length,1);
 const item=fresh.find(a=>a.id==="general:fravaer_belegg_belegg_fravaer");
 assert.ok(searchAtlas(data,{query:"belegg for fravær",limit:60}).items.some(a=>a.id===item.id));
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id==="general:bekreftelse_manglende_bekreftelse"));
});

test("scientific methodology distinctions and links",()=>{
 const all=[...data.articles,...data.patterns];
 const fresh=data.articles.filter(a=>a.editorial_source.endsWith("dikotomier-vitenskap-metode-pilot-01.json"));
 assert.equal(fresh.length,12);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>all.some(x=>x.id===id))));
 assert.equal(data.quiz.questions.filter(q=>q.id.startsWith("science-method-q")).length,9);
 const item=fresh.find(a=>a.id==="general:korrelasjon_kausalitet");
 assert.ok(searchAtlas(data,{subject:"vitenskap",itemId:item.id,query:"kausalitet"}).items.some(a=>a.id===item.id));
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id==="general:observasjon_teori"));
 assert.ok(relatedAtlasItems(data,all.find(a=>a.id==="general:observasjon_teori")).some(a=>a.id===item.id));
});


test("hermeneutic pilot preserves existing distinctions and navigation",()=>{
 const fresh=data.articles.filter(a=>a.editorial_source.endsWith("dikotomier-hermeneutikk-pilot-01.json"));
 assert.equal(fresh.length,11);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),22);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>data.articles.some(x=>x.id===id))));
 assert.equal(data.articles.filter(a=>a.id==="general:del_helhet").length,1);
 const item=data.articles.find(a=>a.id==="general:tekst_kontekst");
 const whole=data.articles.find(a=>a.id==="general:del_helhet");
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id===whole.id));
 assert.ok(relatedAtlasItems(data,whole).some(a=>a.id===item.id));
 assert.ok(searchAtlas(data,{itemId:item.id,query:"tekst kontekst"}).items.some(a=>a.id===item.id));
 const questions=data.quiz.questions.filter(q=>q.id.startsWith("hermeneutics-q"));
 assert.equal(questions.length,9);
 assert.deepEqual([0,1,2].map(i=>questions.filter(q=>q.correct_index===i).length),[3,3,3]);
});


test("dialectics distinctions preserve existing articles and navigation",()=>{
 const fresh=data.articles.filter(a=>a.editorial_source.endsWith("dikotomier-dialektikk-pilot-01.json"));
 assert.equal(fresh.length,12);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),24);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>data.articles.some(x=>x.id===id))));
 const item=data.articles.find(a=>a.id==="general:abstrakt_negasjon_bestemt_negasjon");
 assert.ok(searchAtlas(data,{itemId:item.id,query:"bestemt negasjon"}).items.some(a=>a.id===item.id));
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id==="general:bekreftelse_nektelse"));
 assert.ok(relatedAtlasItems(data,data.articles.find(a=>a.id==="general:bekreftelse_nektelse")).some(a=>a.id===item.id));
 assert.equal(data.articles.filter(a=>a.id==="general:umiddelbarhet_formidling").length,1);
 const questions=data.quiz.questions.filter(q=>q.id.startsWith("dialectics-q"));
 assert.equal(questions.length,9);
 assert.deepEqual([0,1,2].map(i=>questions.filter(q=>q.correct_index===i).length),[3,3,3]);
});


test("structuralism and poststructuralism pilot links and quiz",()=>{
 const fresh=data.articles.filter(a=>a.editorial_source.endsWith("dikotomier-strukturalisme-pilot-01.json"));
 assert.equal(fresh.length,12);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),24);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>data.articles.some(x=>x.id===id))));
 const item=data.articles.find(a=>a.id==="general:binaer_opposisjon_dekonstruksjon");
 assert.ok(searchAtlas(data,{itemId:item.id,query:"dekonstruksjon"}).items.some(a=>a.id===item.id));
 const prior=data.articles.find(a=>a.id==="general:opposisjon_hierarki");
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id===prior.id));
 assert.ok(relatedAtlasItems(data,prior).some(a=>a.id===item.id));
 assert.equal(data.articles.filter(a=>a.id==="general:tale_skrift").length,1);
 const qs=data.quiz.questions.filter(q=>q.id.startsWith("structuralism-q"));
 assert.equal(qs.length,9);
 assert.deepEqual([0,1,2].map(i=>qs.filter(q=>q.correct_index===i).length),[3,3,3]);
});


test("cognition pilot links and quiz",()=>{
 const fresh=data.articles.filter(a=>a.editorial_source.endsWith("dikotomier-kognisjon-pilot-01.json"));
 assert.equal(fresh.length,12);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),24);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>data.articles.some(x=>x.id===id))));
 const item=data.articles.find(a=>a.id==="general:svart_hvitt_nyansert_tenkning");
 assert.ok(searchAtlas(data,{itemId:item.id,query:"nyansert"}).items.some(a=>a.id===item.id));
 const prior=data.articles.find(a=>a.id==="general:klart_tilfelle_grensetilfelle");
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id===prior.id));
 assert.ok(relatedAtlasItems(data,prior).some(a=>a.id===item.id));
 const qs=data.quiz.questions.filter(q=>q.id.startsWith("cognition-q"));
 assert.equal(qs.length,9);
 assert.deepEqual([0,1,2].map(i=>qs.filter(q=>q.correct_index===i).length),[3,3,3]);
});


test("social psychology pilot links and quiz",()=>{
 const fresh=data.articles.filter(a=>a.editorial_source?.endsWith("dikotomier-sosialpsykologi-pilot-01.json"));
 assert.equal(fresh.length,12);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),24);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>data.articles.some(x=>x.id===id))));
 const item=data.articles.find(a=>a.id==="general:ideologisk_affektiv_polarisering");
 assert.ok(searchAtlas(data,{itemId:item.id,query:"affektiv polarisering"}).items.some(a=>a.id===item.id));
 const prior=data.articles.find(a=>a.id==="general:sak_person");
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id===prior.id));
 assert.ok(relatedAtlasItems(data,prior).some(a=>a.id===item.id));
 const qs=data.quiz.questions.filter(q=>q.id.startsWith("socialpsych-q"));
 assert.equal(qs.length,9);
 assert.deepEqual([0,1,2].map(i=>qs.filter(q=>q.correct_index===i).length),[3,3,3]);
});


test("sociology pilot links and quiz",()=>{
 const fresh=data.articles.filter(a=>a.editorial_source?.endsWith("dikotomier-sosiologi-pilot-01.json"));
 assert.equal(fresh.length,12);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),24);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>data.articles.some(x=>x.id===id))));
 const item=data.articles.find(a=>a.id==="general:rent_urent");
 assert.ok(searchAtlas(data,{itemId:item.id,query:"urent"}).items.some(a=>a.id===item.id));
 const prior=data.articles.find(a=>a.id==="general:hellig_profane");
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id===prior.id));
 assert.ok(relatedAtlasItems(data,prior).some(a=>a.id===item.id));
 assert.equal(data.articles.filter(a=>a.id==="general:hellig_profane").length,1);
 const qs=data.quiz.questions.filter(q=>q.id.startsWith("sociology-q"));
 assert.equal(qs.length,9);
 assert.deepEqual([0,1,2].map(i=>qs.filter(q=>q.correct_index===i).length),[3,3,3]);
});


test("political philosophy pilot links and quiz",()=>{
 const fresh=data.articles.filter(a=>a.editorial_source?.endsWith("dikotomier-politisk-filosofi-pilot-01.json"));
 assert.equal(fresh.length,12);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),24);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>data.articles.some(x=>x.id===id))));
 const item=data.articles.find(a=>a.id==="general:frihet_likhet");
 assert.ok(searchAtlas(data,{itemId:item.id,query:"frihet"}).items.some(a=>a.id===item.id));
 const prior=data.articles.find(a=>a.id==="general:rettferdighet_urettferdighet");
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id===prior.id));
 assert.ok(relatedAtlasItems(data,prior).some(a=>a.id===item.id));
 const qs=data.quiz.questions.filter(q=>q.id.startsWith("politicalphilosophy-q"));
 assert.equal(qs.length,9);
 assert.deepEqual([0,1,2].map(i=>qs.filter(q=>q.correct_index===i).length),[3,3,3]);
});


test("argumentation pilot and separate candidate review",()=>{
 const pilot=JSON.parse(read("docs/sprakleksikon/dikotomier-retorikk-argumentasjon-pilot-02.json"));
 const fresh=data.articles.filter(a=>a.editorial_source==="docs/sprakleksikon/dikotomier-retorikk-argumentasjon-pilot-02.json");
 assert.equal(fresh.length,12);assert.deepEqual(fresh,pilot.articles);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),24);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.related_article_ids.every(id=>data.articles.some(x=>x.id===id))));
 assert.equal(pilot.candidate_review.length,11);assert.equal(pilot.candidate_review.filter(r=>r.article_id).length,4);
 for(const r of pilot.candidate_review){const c=data.candidates.find(c=>c.id===r.candidate_id);assert.equal(c.status,"unreviewed");assert.deepEqual(c.poles,r.poles);assert.deepEqual(c.wordings,r.wordings);assert.equal(c.occurrences,r.occurrences);if(r.article_id)assert.ok(fresh.find(a=>a.id===r.article_id).candidate_links.includes(c.id));}
 const qs=data.quiz.questions.filter(q=>q.id.startsWith("argumentation25-q"));assert.deepEqual(qs,pilot.quiz.questions);assert.deepEqual([0,1,2].map(i=>qs.filter(q=>q.correct_index===i).length),[4,4,4]);
 const item=data.articles.find(a=>a.id==="general:falskt_dilemma_reelt_dilemma");assert.ok(searchAtlas(data,{itemId:item.id,query:"falskt dilemma"}).items.some(a=>a.id===item.id));
});
test("standalone preview uses login gate and dynamic quiz length",()=>{
 const page=read("dikotomiatlas.html"),module=read("js/leksikon/dikotomiatlas.mjs");assert.ok(page.includes("html:not(.hg-auth-verified) body"));assert.ok(page.includes('src="js/auth/require-login.js'));assert.equal(page.split('src="js/aha.js"').length,2);assert.ok(module.includes("await window.HGLoginGate?.ready"));assert.ok(module.includes('quizIntro.textContent=questions.length.toLocaleString("nb-NO")'));assert.ok(!page.includes("45 flervalgsspørsmål"));
});


test("semantics pilot preserves candidate register and navigable distinctions",()=>{
 const pilot=JSON.parse(read("docs/sprakleksikon/dikotomier-semantikk-pilot-01.json"));
 const fresh=data.articles.filter(a=>a.editorial_source==="docs/sprakleksikon/dikotomier-semantikk-pilot-01.json");
 assert.equal(fresh.length,12);assert.deepEqual(fresh,pilot.articles);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),24);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.relation_type==="analytisk_skille"&&a.external_sources.length&&a.related_article_ids.every(id=>data.articles.some(x=>x.id===id))));
 for(const r of pilot.candidate_review){const c=data.candidates.find(c=>c.id===r.candidate_id);assert.equal(c.status,"unreviewed");assert.deepEqual(c.poles,r.poles);assert.deepEqual(c.wordings,r.wordings);assert.equal(c.occurrences,r.occurrences);}
 const qs=data.quiz.questions.filter(q=>q.id.startsWith("semantics26-q"));assert.deepEqual(qs,pilot.quiz.questions);assert.deepEqual([0,1,2].map(i=>qs.filter(q=>q.correct_index===i).length),[4,4,4]);
 const item=data.articles.find(a=>a.id==="general:hyponymi_meronymi");
 assert.ok(searchAtlas(data,{itemId:item.id,query:"meronymi"}).items.some(a=>a.id===item.id));
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id==="general:del_helhet"));
 assert.ok(relatedAtlasItems(data,data.articles.find(a=>a.id==="general:del_helhet")).some(a=>a.id===item.id));
});


test("pragmatics pilot preserves candidates and semantic distinctions",()=>{
 const pilot=JSON.parse(read("docs/sprakleksikon/dikotomier-pragmatikk-pilot-01.json"));
 const fresh=data.articles.filter(a=>a.editorial_source==="docs/sprakleksikon/dikotomier-pragmatikk-pilot-01.json");
 assert.equal(fresh.length,12);assert.deepEqual(fresh,pilot.articles);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),24);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.relation_type==="analytisk_skille"&&a.external_sources.length&&a.related_article_ids.every(id=>data.articles.some(x=>x.id===id))));
 assert.equal(pilot.candidate_review.length,11);
 for(const r of pilot.candidate_review){const c=data.candidates.find(c=>c.id===r.candidate_id);assert.equal(c.status,"unreviewed");assert.deepEqual(c.poles,r.poles);assert.deepEqual(c.wordings,r.wordings);assert.equal(c.occurrences,r.occurrences);}
 const qs=data.quiz.questions.filter(q=>q.id.startsWith("pragmatics27-q"));assert.deepEqual(qs,pilot.quiz.questions);assert.deepEqual([0,1,2].map(i=>qs.filter(q=>q.correct_index===i).length),[4,4,4]);
 const item=data.articles.find(a=>a.id==="general:assertasjon_presupposisjon");
 assert.ok(searchAtlas(data,{itemId:item.id,query:"presupposisjon"}).items.some(a=>a.id===item.id));
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id==="general:belegg_pastand"));
 assert.ok(relatedAtlasItems(data,data.articles.find(a=>a.id==="general:belegg_pastand")).some(a=>a.id===item.id));
});


test("social interaction pilot distinguishes turn organization and facework",()=>{
 const pilot=JSON.parse(read("docs/sprakleksikon/dikotomier-samtalens-sosiale-orden-pilot-01.json"));
 const fresh=data.articles.filter(a=>a.editorial_source==="docs/sprakleksikon/dikotomier-samtalens-sosiale-orden-pilot-01.json");
 assert.equal(fresh.length,12);assert.deepEqual(fresh,pilot.articles);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),24);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.relation_type==="analytisk_skille"&&a.external_sources.length&&a.related_article_ids.every(id=>data.articles.some(x=>x.id===id))));
 assert.equal(pilot.candidate_review.length,7);assert.equal(pilot.candidate_review.filter(r=>r.article_id).length,1);
 for(const r of pilot.candidate_review){const c=data.candidates.find(c=>c.id===r.candidate_id);assert.equal(c.status,"unreviewed");assert.deepEqual(c.poles,r.poles);assert.deepEqual(c.wordings,r.wordings);assert.equal(c.occurrences,r.occurrences);if(r.article_id)assert.ok(fresh.find(a=>a.id===r.article_id).candidate_links.includes(c.id));}
 const qs=data.quiz.questions.filter(q=>q.id.startsWith("socialinteraction28-q"));assert.deepEqual(qs,pilot.quiz.questions);assert.deepEqual([0,1,2].map(i=>qs.filter(q=>q.correct_index===i).length),[4,4,4]);
 const item=data.articles.find(a=>a.id==="general:epistemisk_deontisk_autoritet");
 assert.ok(searchAtlas(data,{itemId:item.id,query:"deontisk"}).items.some(a=>a.id===item.id));
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id==="general:makt_kunnskap"));
 assert.ok(relatedAtlasItems(data,data.articles.find(a=>a.id==="general:makt_kunnskap")).some(a=>a.id===item.id));
});


test("recognition pilot distinguishes social status, redistribution and participation",()=>{
 const pilot=JSON.parse(read("docs/sprakleksikon/dikotomier-anerkjennelse-pilot-01.json"));
 const fresh=data.articles.filter(a=>a.editorial_source==="docs/sprakleksikon/dikotomier-anerkjennelse-pilot-01.json");
 assert.equal(fresh.length,12);assert.deepEqual(fresh,pilot.articles);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),24);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.relation_type==="analytisk_skille"&&a.external_sources.length&&a.related_article_ids.every(id=>data.articles.some(x=>x.id===id))));
 assert.equal(pilot.candidate_review.length,17);assert.equal(pilot.candidate_review.filter(r=>r.article_id).length,4);
 for(const r of pilot.candidate_review){const c=data.candidates.find(c=>c.id===r.candidate_id);assert.equal(c.status,"unreviewed");assert.deepEqual(c.poles,r.poles);assert.deepEqual(c.wordings,r.wordings);assert.equal(c.occurrences,r.occurrences);if(r.article_id)assert.ok(fresh.find(a=>a.id===r.article_id).candidate_links.includes(c.id));}
 const qs=data.quiz.questions.filter(q=>q.id.startsWith("recognition29-q"));assert.deepEqual(qs,pilot.quiz.questions);assert.deepEqual([0,1,2].map(i=>qs.filter(q=>q.correct_index===i).length),[4,4,4]);
 const item=data.articles.find(a=>a.id==="general:anerkjennelse_omfordeling");
 assert.ok(searchAtlas(data,{itemId:item.id,query:"omfordeling"}).items.some(a=>a.id===item.id));
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id==="general:klasse_statusgruppe"));
 assert.ok(relatedAtlasItems(data,data.articles.find(a=>a.id==="general:klasse_statusgruppe")).some(a=>a.id===item.id));
});


test("media pilot preserves high frequency candidates and editorial distinctions",()=>{
 const pilot=JSON.parse(read("docs/sprakleksikon/dikotomier-medier-offentlighet-pilot-01.json"));
 const fresh=data.articles.filter(a=>a.editorial_source==="docs/sprakleksikon/dikotomier-medier-offentlighet-pilot-01.json");
 assert.equal(fresh.length,12);assert.deepEqual(fresh,pilot.articles);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),24);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>data.articles.some(x=>x.id===id))));
 assert.equal(pilot.candidate_review.length,12);
 for(const r of pilot.candidate_review){const c=data.candidates.find(c=>c.id===r.candidate_id);assert.equal(c.status,"unreviewed");assert.deepEqual(c.poles,r.poles);assert.deepEqual(c.wordings,r.wordings);assert.equal(c.occurrences,r.occurrences);assert.ok(fresh.find(a=>a.id===r.article_id).candidate_links.includes(c.id));}
 const qs=data.quiz.questions.filter(q=>q.id.startsWith("media30-q"));assert.deepEqual(qs,pilot.quiz.questions);assert.deepEqual([0,1,2].map(i=>qs.filter(q=>q.correct_index===i).length),[4,4,4]);
 const item=data.articles.find(a=>a.id==="general:framing_kilde");
 assert.ok(searchAtlas(data,{itemId:item.id,query:"framing",subject:"media"}).items.some(a=>a.id===item.id));
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id==="general:tekst_kontekst"));
});


test("sport pilot covers high frequency candidate pairs without changing originals",()=>{
 const pilot=JSON.parse(read("docs/sprakleksikon/dikotomier-idrett-pilot-01.json"));
 const fresh=data.articles.filter(a=>a.editorial_source==="docs/sprakleksikon/dikotomier-idrett-pilot-01.json");
 assert.equal(fresh.length,17);assert.deepEqual(fresh,pilot.articles);
 assert.equal(fresh.reduce((n,a)=>n+a.related_article_ids.length,0),34);
 assert.ok(fresh.every(a=>a.status==="editorial_draft"&&a.example_origin==="constructed"&&a.external_sources.length&&a.related_article_ids.every(id=>data.articles.some(x=>x.id===id))));
 assert.equal(pilot.candidate_review.length,17);assert.equal(pilot.candidate_review.reduce((n,c)=>n+c.occurrences,0),2089);
 for(const r of pilot.candidate_review){const c=data.candidates.find(c=>c.id===r.candidate_id);assert.equal(c.status,"unreviewed");assert.deepEqual(c.poles,r.poles);assert.deepEqual(c.wordings,r.wordings);assert.equal(c.occurrences,r.occurrences);assert.ok(fresh.find(a=>a.id===r.article_id).candidate_links.includes(c.id));}
 const qs=data.quiz.questions.filter(q=>q.id.startsWith("sport31-q"));assert.deepEqual(qs,pilot.quiz.questions);assert.equal(qs.length,18);assert.deepEqual([0,1,2].map(i=>qs.filter(q=>q.correct_index===i).length),[6,6,6]);
 const item=data.articles.find(a=>a.id==="general:bredde_elite");
 assert.ok(searchAtlas(data,{itemId:item.id,query:"bredde",subject:"sport"}).items.some(a=>a.id===item.id));
 assert.ok(relatedAtlasItems(data,item).some(a=>a.id==="general:mulighetslikhet_resultatlikhet"));
});
