import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const r='.',read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const code=fs.readFileSync('js/i18n.js','utf8'),pack=read('data/i18n/content/quizzes/pt.json'),proof=[
  {
    "target": "criciuma_estadio_heriberto_hulse",
    "source": "data/quiz/sport/criciuma_estadio_heriberto_hulse_sets.json",
    "card": "data/quizcards/sport/criciuma_estadio_heriberto_hulse_quizcard_v1.json"
  },
  {
    "target": "criciuma_capela_sao_roque",
    "source": "data/quiz/kunst/criciuma_capela_sao_roque_sets.json",
    "card": "data/quizcards/kunst/criciuma_capela_sao_roque_quizcard_v1.json"
  },
  {
    "target": "criciuma_teatro_elias_angeloni",
    "source": "data/quiz/scenekunst/criciuma_teatro_elias_angeloni_sets.json",
    "card": "data/quizcards/scenekunst/criciuma_teatro_elias_angeloni_quizcard_v1.json"
  },
  {
    "target": "criciuma_praca_nereu_ramos",
    "source": "data/quiz/by/criciuma_praca_nereu_ramos_sets.json",
    "card": "data/quizcards/by/praca-quizcard.json"
  },
  {
    "target": "criciuma_catedral_sao_jose",
    "source": "data/quiz/historie/criciuma_catedral_sao_jose_sets.json",
    "card": "data/quizcards/historie/catedral-quizcard.json"
  },
  {
    "target": "criciuma_casa_londres",
    "source": "data/quiz/naeringsliv/criciuma_casa_londres_sets.json",
    "card": "data/quizcards/naeringsliv/criciuma_casa_londres_quizcard_v1.json"
  },
  {
    "target": "criciuma_capela_sao_bras",
    "source": "data/quiz/historie/criciuma_capela_sao_bras_sets.json",
    "card": "data/quizcards/historie/criciuma_capela_sao_bras_quizcard_v1.json"
  },
  {
    "target": "criciuma_capela_sao_sebastiao",
    "source": "data/quiz/historie/criciuma_capela_sao_sebastiao_sets.json",
    "card": "data/quizcards/historie/criciuma_capela_sao_sebastiao_quizcard_v1.json"
  },
  {
    "target": "criciuma_casa_do_vo_justi",
    "source": "data/quiz/historie/criciuma_casa_do_vo_justi_sets.json",
    "card": "data/quizcards/historie/criciuma_casa_do_vo_justi_quizcard_v1.json"
  },
  {
    "target": "criciuma_gruta_lourdes",
    "source": "data/quiz/historie/criciuma_gruta_lourdes_sets.json",
    "card": "data/quizcards/historie/criciuma_gruta_lourdes_quizcard_v1.json"
  },
  {
    "target": "criciuma_monumento_ao_mineiro",
    "source": "data/quiz/historie/criciuma_monumento_ao_mineiro_sets.json",
    "card": "data/quizcards/historie/criciuma_monumento_ao_mineiro_quizcard_v1.json"
  },
  {
    "target": "criciuma_mina_octavio_fontana",
    "source": "data/quiz/naeringsliv/criciuma_mina_octavio_fontana_sets.json",
    "card": "data/quizcards/naeringsliv/criciuma_mina_octavio_fontana_quizcard_v1.json"
  },
  {
    "target": "criciuma_praca_da_chamine",
    "source": "data/quiz/naeringsliv/criciuma_praca_da_chamine_sets.json",
    "card": "data/quizcards/naeringsliv/criciuma_praca_da_chamine_quizcard_v1.json"
  },
  {
    "target": "criciuma_locomovel_praca_da_chamine",
    "source": "data/quiz/naeringsliv/criciuma_locomovel_praca_da_chamine_sets.json",
    "card": "data/quizcards/naeringsliv/criciuma_locomovel_praca_da_chamine_quizcard_v1.json"
  },
  {
    "target": "criciuma_avenida_centenario",
    "source": "data/quiz/by/criciuma_avenida_centenario_sets.json",
    "card": "data/quizcards/by/criciuma_avenida_centenario_quizcard_v1.json"
  },
  {
    "target": "criciuma_mirante_realdo_guglielmi",
    "source": "data/quiz/by/criciuma_mirante_realdo_guglielmi_sets.json",
    "card": "data/quizcards/by/criciuma_mirante_realdo_guglielmi_quizcard_v1.json"
  },
  {
    "target": "criciuma_parque_da_prefeitura",
    "source": "data/quiz/by/criciuma_parque_da_prefeitura_sets.json",
    "card": "data/quizcards/by/criciuma_parque_da_prefeitura_quizcard_v1.json"
  },
  {
    "target": "criciuma_parque_das_nacoes",
    "source": "data/quiz/by/criciuma_parque_das_nacoes_sets.json",
    "card": "data/quizcards/by/nacoes-quizcard.json"
  },
  {
    "target": "criciuma_parque_dos_imigrantes",
    "source": "data/quiz/by/criciuma_parque_dos_imigrantes_sets.json",
    "card": "data/quizcards/by/imigrantes-quizcard.json"
  },
  {
    "target": "criciuma_praca_do_congresso",
    "source": "data/quiz/by/criciuma_praca_do_congresso_sets.json",
    "card": "data/quizcards/by/congresso-quizcard.json"
  },
  {
    "target": "criciuma_terminal_central",
    "source": "data/quiz/by/criciuma_terminal_central_sets.json",
    "card": "data/quizcards/by/criciuma_terminal_central_quizcard_v1.json"
  },
  {
    "target": "criciuma_arquivo_historico_pedro_milanez",
    "source": "data/quiz/historie/criciuma_arquivo_historico_pedro_milanez_sets.json",
    "card": "data/quizcards/historie/criciuma_arquivo_historico_pedro_milanez_quizcard_v1.json"
  },
  {
    "target": "criciuma_caixa_de_embarque",
    "source": "data/quiz/historie/criciuma_caixa_de_embarque_sets.json",
    "card": "data/quizcards/historie/criciuma_caixa_de_embarque_quizcard_v1.json"
  },
  {
    "target": "criciuma_cedoc_unesc",
    "source": "data/quiz/historie/criciuma_cedoc_unesc_sets.json",
    "card": "data/quizcards/historie/criciuma_cedoc_unesc_quizcard_v1.json"
  },
  {
    "target": "criciuma_estacao_ferroviaria_replica",
    "source": "data/quiz/historie/criciuma_estacao_ferroviaria_replica_sets.json",
    "card": "data/quizcards/historie/estacao-quizcard.json"
  },
  {
    "target": "criciuma_galeria_octavia_gaidzinski",
    "source": "data/quiz/kunst/criciuma_galeria_octavia_gaidzinski_sets.json",
    "card": "data/quizcards/kunst/criciuma_galeria_octavia_gaidzinski_quizcard_v1.json"
  },
  {
    "target": "criciuma_igreja_nossa_senhora_salete",
    "source": "data/quiz/historie/criciuma_igreja_nossa_senhora_salete_sets.json",
    "card": "data/quizcards/historie/criciuma_igreja_nossa_senhora_salete_quizcard_v1.json"
  },
  {
    "target": "criciuma_monumento_as_etnias",
    "source": "data/quiz/historie/criciuma_monumento_as_etnias_sets.json",
    "card": "data/quizcards/historie/criciuma_monumento_as_etnias_quizcard_v1.json"
  },
  {
    "target": "criciuma_memorial_agente_ferroviario_mario_ghisi",
    "source": "data/quiz/historie/criciuma_memorial_agente_ferroviario_mario_ghisi_sets.json",
    "card": "data/quizcards/historie/criciuma_memorial_agente_ferroviario_mario_ghisi_quizcard_v1.json"
  },
  {
    "target": "criciuma_museu_augusto_casagrande",
    "source": "data/quiz/historie/criciuma_museu_augusto_casagrande_sets.json",
    "card": "data/quizcards/historie/criciuma_museu_augusto_casagrande_quizcard_v1.json"
  },
  {
    "target": "criciuma_casa_da_cultura",
    "source": "data/quiz/kunst/criciuma_casa_da_cultura_sets.json",
    "card": "data/quizcards/kunst/criciuma_casa_da_cultura_quizcard_v1.json"
  },
  {
    "target": "criciuma_castelo_britanico",
    "source": "data/quiz/kunst/criciuma_castelo_britanico_sets.json",
    "card": "data/quizcards/kunst/criciuma_castelo_britanico_quizcard_v1.json"
  },
  {
    "target": "criciuma_centro_cultural_jorge_zanatta",
    "source": "data/quiz/kunst/criciuma_centro_cultural_jorge_zanatta_sets.json",
    "card": "data/quizcards/kunst/criciuma_centro_cultural_jorge_zanatta_quizcard_v1.json"
  },
  {
    "target": "criciuma_cruz_sao_paulo_apostolo",
    "source": "data/quiz/kunst/criciuma_cruz_sao_paulo_apostolo_sets.json",
    "card": "data/quizcards/kunst/criciuma_cruz_sao_paulo_apostolo_quizcard_v1.json"
  },
  {
    "target": "criciuma_biblioteca_donatila_borba",
    "source": "data/quiz/litteratur/criciuma_biblioteca_donatila_borba_sets.json",
    "card": "data/quizcards/litteratur/criciuma_biblioteca_donatila_borba_quizcard_v1.json"
  },
  {
    "target": "criciuma_pavilhao_jose_ijair_conti",
    "source": "data/quiz/media/criciuma_pavilhao_jose_ijair_conti_sets.json",
    "card": "data/quizcards/media/criciuma_pavilhao_jose_ijair_conti_quizcard_v1.json"
  },
  {
    "target": "criciuma_casarao_atafona",
    "source": "data/quiz/naeringsliv/criciuma_casarao_atafona_sets.json",
    "card": "data/quizcards/naeringsliv/criciuma_casarao_atafona_quizcard_v1.json"
  },
  {
    "target": "criciuma_parque_ecologico_jose_milanese",
    "source": "data/quiz/natur/criciuma_parque_ecologico_jose_milanese_sets.json",
    "card": "data/quizcards/natur/criciuma_parque_ecologico_jose_milanese_quizcard_v1.json"
  },
  {
    "target": "criciuma_rio_criciuma",
    "source": "data/quiz/natur/criciuma_rio_criciuma_sets.json",
    "card": "data/quizcards/natur/criciuma_rio_criciuma_quizcard_v1.json"
  },
  {
    "target": "criciuma_museu_zoologia_parque_das_nacoes",
    "source": "data/quiz/natur/criciuma_museu_zoologia_parque_das_nacoes_sets.json",
    "card": "data/quizcards/natur/criciuma_museu_zoologia_parque_das_nacoes_quizcard_v1.json"
  },
  {
    "target": "criciuma_paco_municipal",
    "source": "data/quiz/politikk/criciuma_paco_municipal_sets.json",
    "card": "data/quizcards/politikk/criciuma_paco_municipal_quizcard_v1.json"
  },
  {
    "target": "criciuma_ct_antenor_angeloni",
    "source": "data/quiz/sport/criciuma_ct_antenor_angeloni_sets.json",
    "card": "data/quizcards/sport/criciuma_ct_antenor_angeloni_quizcard_v1.json"
  },
  {
    "target": "criciuma_ginasio_walmir_orsi",
    "source": "data/quiz/sport/criciuma_ginasio_walmir_orsi_sets.json",
    "card": "data/quizcards/sport/criciuma_ginasio_walmir_orsi_quizcard_v1.json"
  }
];
const doc={documentElement:{},querySelectorAll:()=>[],getElementById:()=>null,addEventListener:()=>{}};
const window={setInterval:()=>0,clearInterval:()=>{},dispatchEvent:()=>{},setTimeout:()=>0};
const context=vm.createContext({window,document:doc,localStorage:{getItem:()=>'nb',setItem:()=>{}},navigator:{language:'nb'},console,Event:class{},fetch:async f=>{if(f==='data/i18n/content/quizzes/pt.json')return {ok:true,json:async()=>pack};if(!fs.existsSync(r+'/'+f))return {ok:false,status:404};return {ok:true,json:async()=>read(r+'/'+f)}}});
vm.runInContext(code,context);const api=window.HG_I18N;await api.setLang('pt');
let questions=0,perms=0,cards=0,fallbacks=0;
function permutations(a){return a.length?a.flatMap((x,i)=>permutations(a.filter((_,j)=>i!==j)).map(y=>[x,...y])):[[]]}
for(const row of proof){const src=read(r+'/'+row.source),card=read(r+'/'+row.card).cards.find(x=>x.targetId===row.target),snapshot=JSON.stringify([src,card]),t=pack.targets[row.target];for(const set of src.sets){assert.equal(api.localizeQuizSetTitle(row.target,set,set.title),t.sets[set.set_id].title);
for(const q of set.questions){const e=t.entries[q.quiz_id];for(const order of permutations(q.options.map((_,i)=>i))){const view=api.localizeQuizQuestion(q,{options:order.map(i=>q.options[i]),answerIndex:order.indexOf(q.answerIndex)},row.target);assert.equal(view.question,e.question);assert.equal(JSON.stringify(view.options),JSON.stringify(order.map(i=>e.options[i])));assert.equal(view.answerIndex,order.indexOf(q.answerIndex));assert.equal(view.options[view.answerIndex],e.options[q.answerIndex]);assert.equal(view.knowledge,e.knowledge);perms++}let stale={...q,question:q.question+'!'};assert.equal(api.localizeQuizQuestion(stale,{options:q.options,answerIndex:q.answerIndex},row.target).question,stale.question);fallbacks++;questions++}}
const translated=api.localizeQuizCard(card);assert.equal(translated.subtitle,t.cards[card.card_id].subtitle,'Legacy sourceQuestionId/sourceQuizId card should localize without changing its canonical data');for(const [i,q] of translated.questions.entries()){const orig=card.questions[i],e=t.entries[orig.sourceQuizId];assert.equal(q.question,e.question);assert.equal(JSON.stringify(q.options),JSON.stringify(e.options));assert.equal(q.answerIndex,orig.answerIndex);assert.equal(q.answer,e.options[orig.answerIndex]);assert.equal(translated.answerKey[i].answer,q.answer);cards++}
let stale={...card,questions:card.questions.map((q,i)=>i?q:{...q,question:q.question+'!'})};assert.equal(api.localizeQuizCard(stale),stale);let wrong={...card,questions:card.questions.map((q,i)=>i?q:{...q,sourceQuestionId:q.sourceQuestionId+'x'})};assert.equal(api.localizeQuizCard(wrong),wrong);fallbacks+=2;for(const q of card.questions.filter(q=>t.cards[card.card_id].cardSources?.[q.sourceQuizId])){const staleLinks={...card,questions:card.questions.map(x=>x.sourceQuizId===q.sourceQuizId?{...x,knowledge_unit_ids:[...(x.knowledge_unit_ids||[]),"stale_unit"]}:x)};assert.equal(api.localizeQuizCard(staleLinks),staleLinks);assert.equal(JSON.stringify(translated.questions.find(x=>x.sourceQuizId===q.sourceQuizId).knowledge_unit_ids),JSON.stringify(q.knowledge_unit_ids));assert.equal(translated.questions.find(x=>x.sourceQuizId===q.sourceQuizId).primary_knowledge_unit_id,q.primary_knowledge_unit_id);const orig=src.sets.flatMap(x=>x.questions).find(x=>x.quiz_id===q.sourceQuizId);const cardMetadata={...orig,primary_knowledge_unit_id:q.primary_knowledge_unit_id,knowledge_unit_ids:q.knowledge_unit_ids};assert.equal(api.localizeQuizQuestion(cardMetadata,{options:orig.options,answerIndex:orig.answerIndex},row.target).question,orig.question);fallbacks+=2;}assert.equal(JSON.stringify([src,card]),snapshot)}
await api.setLang('nb');for(const row of proof){const card=read(r+'/'+row.card).cards.find(x=>x.targetId===row.target);assert.equal(api.localizeQuizCard(card),card)}
assert.equal(proof.length,43);assert.equal(questions,903);assert.equal(perms,21672);assert.equal(cards,430);assert.equal(fallbacks,1013);
console.log(JSON.stringify({questions,permutations:perms,cardQuestions:cards,fallbacks,canonicalUnchanged:true}));
