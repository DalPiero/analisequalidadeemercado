import { setupEditorialAssessment } from './editorial-assessment.js';
import { readerChoices, readerDecisionGroups } from './reader-decisions.js';
import { analyzeBookText } from './book-analysis.js';
import { recommendations } from './recommendations.js';
import { downloadReport } from './reports.js';
import { renderResultsChart } from './charts.js';
const $ = id => document.getElementById(id);
$('toggleFlow').onclick=()=>{
  const show=$('readingFlow').hidden;
  $('readingFlow').hidden=!show;
  $('toggleFlow').setAttribute('aria-expanded',String(show));
  $('toggleFlow').textContent=show?'Ocultar fluxo':'Mostrar fluxo';
};
$('flowSearch').onclick=()=>{$('query').focus({preventScroll:true});};
$('flowUpload').onclick=()=>{
  $('bookDetails').open=true;
  $('bookTitle').focus({preventScroll:true});
};
let selectedBook=null;
const books = [
  ['2026 — O Ano de Fazer o Tempo Viver','Poesia sobre tempo, começo e recomeço.','poemas poesia versos tempo começo recomeço'],
  ['A Arte Silenciosa da Memória','Obra sobre memória.','memória lembrança recordação'],
  ['O Valor do Esforço','Obra sobre esforço, preço e valor.','esforço trabalho valor dedicação']
];
const clean = text => text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
$('search').addEventListener('submit', event => {
  event.preventDefault();
  const tokens = [...new Set(clean($('query').value).match(/[a-z0-9]+/g) ?? [])].filter(x=>x.length>3);
  const ranked = books.map(([title, description, terms]) => ({title, description, count:tokens.filter(x=>clean(title+' '+terms).split(/\W+/).includes(x)).length})).filter(x=>x.count).sort((a,b)=>b.count-a.count);
  $('found').replaceChildren();
  if(!ranked.length) $('found').textContent='Nenhuma correspondência na seleção inicial. Abra o catálogo publicado e adicione o título e a URL da obra escolhida.';
  for(const book of ranked) {
    const row=element('div','','book-result');
    const choose=element('button','Usar na próxima pergunta','secondary');
    choose.type='button';
    choose.onclick=()=>selectBook(book);
    row.append(element('strong',book.title),element('p',book.description),choose);
    $('found').append(row);
  }
});

const sinopses = {
  A:'Uma antologia de poemas sobre o tempo, a memória e os recomeços. Cada texto convida a interromper a pressa e olhar de novo para o que parecia conhecido.',
  B:'E se o tempo pudesse voltar pela voz de um poema? Esta antologia reúne versos para ler em voz baixa, reconhecer lembranças e imaginar o que ainda pode começar.'
};
const anchors = [
  ['Eu definitivamente não abriria a amostra agora.','É pouco provável que eu abra a amostra agora.','Ainda estou em dúvida se abriria a amostra agora.','Eu provavelmente abriria a amostra agora.','Eu certamente abriria a amostra agora.'],
  ['Eu seguiria adiante sem abrir o trecho.','Minha tendência seria deixar o trecho passar.','Ainda não decidi se começaria a ler o trecho.','Minha tendência seria começar a ler o trecho.','Assim que visse o link, eu abriria o trecho para ler.']
];
const key='dal-piero-ssr-v1';
const maxWords=800000;
function validateWords(text) {
  let count=0;
  const words=/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu;
  while(words.exec(text)){
    if(++count>maxWords) throw new Error('O limite é de 800.000 palavras.');
  }
  if(!count) throw new Error('Insira um texto com pelo menos uma palavra.');
  return count;
}
async function readBookFile(file) {
  if(!/\.(txt|md|markdown)$/i.test(file.name)) throw new Error('Use um arquivo TXT ou Markdown em UTF-8.');
  if(file.size>64*1024*1024) throw new Error('O arquivo deve ter até 64 MB e 800.000 palavras.');
  const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
  return {text,wordCount:validateWords(text)};
}
function httpUrl(raw) {
  if(!raw.trim())return '';
  const url=new URL(raw);
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw new Error('Informe uma URL HTTP ou HTTPS sem credenciais.');
  return url.href;
}
function linkTo(url,label) {
  const link=element('a',label);link.href=url;link.target='_blank';link.rel='noopener noreferrer';return link;
}
function selectBook(book,scroll=true){
  selectedBook=book;
  $('editorialUseBook').disabled=!book;
  sessionStorage.removeItem(trialKey);
  renew();render();
  if(scroll)$('teste').scrollIntoView({block:'start'});
}
function catalogMetadata(){
  return {
    title:$('bookTitle').value.trim(), description:$('bookSynopsis').value.trim(),
    url:httpUrl($('bookUrl').value), audio:httpUrl($('audioUrl').value),
    buy:httpUrl($('buyUrl').value), print:httpUrl($('printUrl').value), free:httpUrl($('freeUrl').value)
  };
}
$('bookForm').onsubmit=event=>{
  event.preventDefault();
  try{
    const metadata=catalogMetadata();
    if(!metadata.title)throw new Error('Informe o título ou escolha um arquivo.');
    const book=importedBook?.file===$('bookFile').files[0]&&importedBook?{...importedBook,...metadata}:metadata;
    if(book.analysis){importedBook=book;renderBookAnalysis();}
    selectBook(book);
    $('bookStatus').textContent='Obra vinculada à próxima pergunta.';
  }catch(error){$('bookStatus').textContent=error.message;}
};
$('bookFile').onchange=()=>{
  const file=$('bookFile').files[0];
  if(file)void importBook(file,true);
};
$('resetBook').onclick=()=>selectBook(null);
function stored() {
  try {
    const rows=JSON.parse(localStorage.getItem(key));
    return Array.isArray(rows)?rows:[];
  } catch { return []; }
}
function update(fn) { const rows=stored(); fn(rows); localStorage.setItem(key,JSON.stringify(rows)); }
const trialKey='dal-piero-trial-v1';
function startTrial() {
  const next={id:crypto.randomUUID(), version:selectedBook?'Obra':(crypto.getRandomValues(new Uint8Array(1))[0]%2?'A':'B'), book:selectedBook?.title};
  update(rows=>rows.push({...next, date:new Date().toISOString()}));
  sessionStorage.setItem(trialKey,JSON.stringify(next));
  return next;
}
let trial;
function renew() {
  try {
    trial=JSON.parse(sessionStorage.getItem(trialKey));
    if (!trial || (trial.book??'')!==(selectedBook?.title??'') || !stored().some(r=>r.id===trial.id)) trial=startTrial();
    const record=stored().find(r=>r.id===trial.id);
    $('surveyTitle').textContent=selectedBook?.title??'O Tempo que Volta em Verso';
    $('synopsis').textContent=selectedBook?.description||sinopses[trial.version]||'Sinopse ainda não cadastrada para esta obra.';
    const sampleAvailable=Boolean(!selectedBook||selectedBook.text);
    $('response').labels[0].textContent=selectedBook
      ? 'O que você faria se pudesse começar a ler “'+selectedBook.title+'” agora? Por quê?'
      : 'O que você faria se uma amostra gratuita estivesse disponível agora? Por quê?';
    $('bookLinks').replaceChildren();
    if(selectedBook?.url){
      const link=linkTo(selectedBook.url,'Abrir página da obra');
      link.addEventListener('click',()=>recordBookLink(record.id,'bookLinkOpened'));
      $('bookLinks').append(link);
    }
    if(selectedBook?.audio){
      const link=linkTo(selectedBook.audio,'Abrir audiolivro');
      link.addEventListener('click',()=>recordBookLink(record.id,'audioLinkOpened'));
      $('bookLinks').append(link);
    }
    for(const [field,label] of [['buy','Comprar versão digital'],['print','Comprar livro impresso'],['free','Ler ou baixar gratuitamente']]){
      if(!selectedBook?.[field])continue;
      const link=linkTo(selectedBook[field],label);
      link.addEventListener('click',()=>recordBookLink(record.id,'readerLink_'+field));
      $('bookLinks').append(link);
    }
    if(!selectedBook?.buy&&!selectedBook?.print&&!selectedBook?.free){
      $('bookLinks').append(linkTo('https://bit.ly/Livros_Publicados','Consultar opções no catálogo do autor'));
    }
    $('resetBook').hidden=!selectedBook;
    $('useBookText').disabled=!selectedBook?.text || Boolean(longJob?.running);
    $('demoSample').hidden=Boolean(selectedBook);
    $('customSample').hidden=!selectedBook;
    $('customSample').replaceChildren();
    if(selectedBook?.text)$('customSample').textContent=selectedBook.text.slice(0,2200);
    $('openSample').textContent=selectedBook?'Abrir trecho do arquivo':'Abrir amostra demonstrativa';
    $('submitSurvey').disabled=Boolean(record.readerDecision);
    $('readerDecision').value=record.readerDecision??'';
    $('readerDecision').disabled=Boolean(record.readerDecision);
    $('readerReason').value=record.readerReason??'';
    $('readerReason').disabled=Boolean(record.readerDecision);
    $('response').disabled=Boolean(record.response);
    $('response').value=record.response??'';
    $('openSample').hidden=!(record.readerDecision||record.response) || !sampleAvailable;
    $('sample').hidden=!sampleWasOpened(record) || !sampleAvailable;
    $('surveyStatus').textContent=(record.readerDecision||record.response)?'Resposta registrada neste navegador.':'';
  } catch { $('surveyStatus').textContent='O navegador bloqueou o armazenamento local. Habilite-o para participar.'; $('submitSurvey').disabled=true; }
}
$('newTrial').onclick=()=>{sessionStorage.removeItem(trialKey);renew();render()};
$('survey').onsubmit=event=>{
  event.preventDefault();
  const decision=$('readerDecision').value;
  if(!Object.hasOwn(readerChoices,decision))return;
  const response=$('response').value.trim(), reason=$('readerReason').value.trim();
  update(rows=>{
    const record=rows.find(r=>r.id===trial.id);
    if(!record||record.readerDecision)return;
    record.readerDecision=decision;record.readerReason=reason;
    if(response&&!record.response){record.response=response;record.respondedAt=new Date().toISOString();}
  });
  renew();render();
  const record=stored().find(row=>row.id===trial.id);
  if(record?.response&&!record.weights)void analyze(record);
};
$('openSample').onclick=()=>{
  update(rows=>{
    const row=rows.find(r=>r.id===trial.id);
    if(row){row.opened=true;row.sampleOpened=true;}
  });
  renew();render();
};
function recordBookLink(id,field){
  try {
    update(rows=>{
      const row=rows.find(r=>r.id===id);
      if(row)row[field]=true;
    });
    render();
  } catch {
    $('surveyStatus').textContent='O navegador não conseguiu registrar o acesso ao link.';
  }
}
function sampleWasOpened(record){
  return record.book?record.sampleOpened:record.opened;
}

let extractor;
let anchorVectors;
async function getEncoder(){
  if(!extractor) {
    extractor = import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/+esm')
      .then(({pipeline})=>pipeline('feature-extraction','Xenova/paraphrase-multilingual-MiniLM-L12-v2',{dtype:'q8'}))
      .catch(error=>{extractor=undefined;throw error;});
  }
  return extractor;
}
function score(vector, groups){
  const distributions=groups.flatMap(group=>{
    const similarities=group.map(anchor=>anchor.reduce((sum,value,index)=>sum+value*vector[index],0));
    const weights=similarities.map(value=>value-Math.min(...similarities));
    const total=weights.reduce((sum,value)=>sum+value,0);
    return total>1e-7?[weights.map(value=>value/total)]:[];
  });
  return distributions.length===groups.length ? [0,1,2,3,4].map(index=>distributions.reduce((sum,row)=>sum+row[index],0)/groups.length) : null;
}
const activeScores=new Set();
async function analyze(record,button){
  if(activeScores.has(record.id))return;
  activeScores.add(record.id);
  if(button)button.disabled=true;
  const currentButton=button??document.getElementById('score-'+record.id);
  if(currentButton)currentButton.disabled=true;
  $('panelStatus').textContent='Carregando o modelo multilíngue no navegador. A primeira execução pode levar alguns minutos.';
  try {
    const encoder=await getEncoder();
    const options={pooling:'mean',normalize:true};
    if(!anchorVectors) {
      const vectors=(await encoder(anchors.flat(),options)).tolist();
      anchorVectors=[vectors.slice(0,5),vectors.slice(5)];
    }
    const vector=(await encoder(record.response,options)).tolist()[0];
    const result=score(vector,anchorVectors);
    update(rows=>{const current=rows.find(r=>r.id===record.id);if(current) current.weights=result;});
    $('panelStatus').textContent=result?'SSR calculada. Confira a interpretação na revisão humana.':'A comparação ficou inconclusiva. Faça a revisão humana.';
  } catch { $('panelStatus').textContent='O modelo não carregou neste navegador. Tente novamente com internet ou faça a revisão humana.'; if(currentButton)currentButton.disabled=false; }
  finally{activeScores.delete(record.id);render();}
}
function element(tag,text,className){
  const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;return node;
}
function render(){
  const rows=stored();
  renderResultsChart(rows,sampleWasOpened);
  const totals=$('readerTotals'), reactions=$('readerResponses');
  totals.replaceChildren();reactions.replaceChildren();
  const decisionGroups=readerDecisionGroups(rows);
  if(!decisionGroups.length)totals.append(element('p','Nenhuma decisão registrada neste navegador.'));
  for(const group of decisionGroups){
    const summary=element('p',group.label+' · '+group.total+' respostas','stat');
    totals.append(summary);
    const decisions=element('ul');
    for(const [label,value] of group.counts)decisions.append(element('li',label+' · '+value));
    totals.append(decisions,element('p',group.links.join(' · '),'muted'));
  }
  for(const record of rows.filter(r=>r.readerReason&&Object.hasOwn(readerChoices,r.readerDecision)).reverse()){
    reactions.append(element('p',(record.book||'Sinopse '+record.version)+' · '+readerChoices[record.readerDecision]+'. Motivo: '+record.readerReason,'record'));
  }
  $('stats').replaceChildren();$('records').replaceChildren();
  for(const version of ['A','B']){
    const arm=rows.filter(r=>r.version===version);
    $('stats').append(element('p',`Versão ${version} · ${arm.length} sessões · ${arm.filter(r=>r.response).length} respostas · ${arm.filter(sampleWasOpened).length} aberturas`,'stat'));
  }
  const byBook=new Map();
  for(const row of rows.filter(r=>r.book)){
    if(!byBook.has(row.book))byBook.set(row.book,[]);
    byBook.get(row.book).push(row);
  }
  for(const [book,entries] of byBook){
    $('stats').append(element('p',`${book} · ${entries.filter(r=>r.response).length} respostas · ${entries.filter(sampleWasOpened).length} amostras abertas · ${entries.filter(r=>r.bookLinkOpened).length} acessos ao link da obra · ${entries.filter(r=>r.audioLinkOpened).length} acessos ao audiolivro`,'stat'));
  }
  for(const record of rows.filter(r=>r.response).reverse()){
    const item=element('article','','record');
    item.append(element('strong',`${record.book || 'Versão '+record.version} · ${new Date(record.date).toLocaleString('pt-BR')}`),element('p',record.response));
    const ssr=record.weights?.map((p,i)=>`${i+1}: ${(p*100).toFixed(1)}%`).join(' · ');
    item.append(element('p',ssr?'Pesos SSR · '+ssr:'SSR pendente ou inconclusiva.'));
    if(ssr)item.append(element('small','1 = recusa clara · 2 = intenção baixa · 3 = indecisão · 4 = intenção alta · 5 = intenção muito alta.'));
    const btn=element('button',ssr?'Recalcular SSR':'Calcular SSR','secondary');
    btn.id='score-'+record.id;
    btn.disabled=activeScores.has(record.id);
    btn.onclick=()=>analyze(record,btn);
    const select=element('select','');select.setAttribute('aria-label','Avaliação humana desta resposta');
    for(const value of ['', '1','2','3','4','5','Não classificável']){
      const option=element('option',value||'Revisão humana pendente');option.value=value;select.append(option);
    }
    select.value=record.review??'';
    select.onchange=()=>{update(rows=>{rows.find(r=>r.id===record.id).review=select.value;});renderResultsChart(stored(),sampleWasOpened);$('panelStatus').textContent='Revisão humana registrada.';};
    item.append(btn,element('p','Avaliação humana'),select);
    $('records').append(item);
  }
}
$('export').onclick=()=>{
  const cell=value=>{const text=String(value??'');return '"'+(/^[\s]*[=+@-]|^[\t\r\n]/.test(text)?"'":"")+text.replaceAll('"','""')+'"';};
  const lines=[['obra','versao','data','resposta','amostra_aberta','link_obra_aberto','link_audiolivro_aberto','SSR_1','SSR_2','SSR_3','SSR_4','SSR_5','revisao_humana','decisao_do_leitor','motivo_da_decisao','clique_compra_digital','clique_compra_impressa','clique_leitura_gratuita'],...stored().map(r=>[r.book,r.version,r.date,r.response,sampleWasOpened(r)?'sim':'não',r.bookLinkOpened?'sim':'não',r.audioLinkOpened?'sim':'não',...(r.weights??Array(5).fill('')),r.review,readerChoices[r.readerDecision],r.readerReason,...['buy','print','free'].map(key=>r['readerLink_'+key]?'sim':'não')])];
  const url=URL.createObjectURL(new Blob(['\ufeff'+lines.map(row=>row.map(cell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='biblioteca-dal-piero-ssr.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('clear').onclick=()=>{
  if(!confirm('Apagar todas as respostas, revisões e aberturas deste navegador?'))return;
  localStorage.removeItem(key); sessionStorage.removeItem(trialKey);renew();render();
};

const languageCodes='af sq am ar hy as ay az bm eu be bn bho bs bg ca ceb zh co hr cs da dv doi nl en eo et ee fil fi fr fy gl ka de el gn gu ht ha haw he hi hmn hu is ig ilo id ga it ja jv kn kk km rw gom ko kri ku ckb ky lo la lv ln lt lg lb mk mai mg ms ml mt mi mr lus mn my ne no ny or om ps fa pl pt pa qu ro ru sm sa gd nso sr st sn sd si sk sl so es su sw sv tg ta tt te th ti ts tr tk uk ur ug uz vi cy xh yi yo zu'.split(' ');
const names=new Intl.DisplayNames(['pt-BR'],{type:'language'});
const languages=languageCodes.map(code=>[code,names.of(code)]).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR'));
for(const id of ['sourceLang','targetLang']){
  for(const [code,label] of languages){const option=element('option',label);option.value=code;$(id).append(option);}
}
$('sourceLang').value='pt';$('targetLang').value='en';
let outputLanguage='en';
let longJob=null;
let fileLoad=0;
let audioRun=0;
let localTextOnly=false;
let importedBook=null;
const translationInputs=['translate','sourceText','sourceLang','targetLang','consent','translationFile'];
function chunksFor(text,limit=3000){
  const parts=[];
  let start=0;
  while(start<text.length){
    let end=Math.min(start+limit,text.length);
    if(end<text.length){
      for(const separator of ['\n','. ',' ']){
        const boundary=text.lastIndexOf(separator,end-1);
        if(boundary>start+limit/2){end=boundary+separator.length;break;}
      }
      if(/[\uD800-\uDBFF]/.test(text[end-1]))end--;
    }
    parts.push(text.slice(start,end));start=end;
  }
  return parts;
}
function resetTranslation(){
  longJob?.translator?.destroy();
  longJob=null;
  $('translated').value='';
  $('translated').disabled=false;
  $('speak').disabled=true;
  $('downloadTranslation').disabled=true;
  $('translationProgress').hidden=true;
  $('pauseTranslation').hidden=true;
  $('translate').textContent='Traduzir';
  $('translationStatus').textContent='';
  audioRun++;globalThis.speechSynthesis?.cancel();
}
$('useBookText').onclick=()=>{
  if(!selectedBook?.text)return;
  fileLoad++;$('translate').disabled=false;$('translationFile').value='';
  resetTranslation();localTextOnly=true;$('sourceText').value=selectedBook.text;
  $('translationStatus').textContent='Texto da obra selecionada carregado.';
};
$('translationFile').onchange=()=>{
  const file=$('translationFile').files[0];
  if(file)void importBook(file,false);
};
function createLocalTranslator(source,target){
  return globalThis.Translator.create({sourceLanguage:source,targetLanguage:target,monitor(monitor){
    monitor.addEventListener('downloadprogress',event=>{
      $('translationStatus').textContent='Baixando o modelo local · '+Math.round(event.loaded*100)+'%';
    });
  }});
}
function renderBookAnalysis(){
  const section=$('bookAnalysis'), body=$('bookAnalysisBody');
  section.hidden=!importedBook;
  body.replaceChildren();
  if(!importedBook)return;
  const {title,analysis}=importedBook;
  body.append(element('h4',title),
    element('p',`${analysis.wordCount.toLocaleString('pt-BR')} palavras reconhecidas · ${analysis.blocks.toLocaleString('pt-BR')} blocos separados por linhas em branco.`),
    element('p',analysis.terms.length?'Termos recorrentes: '+analysis.terms.map(([word,n])=>word+' ('+n+')').join(', '):'Sem termos recorrentes identificados pelo filtro.'),
    element('blockquote',analysis.excerpt),
    element('p','Análise lexical automática do texto original. As frequências indicam presença de palavras. A intenção do leitor é calculada separadamente, quando uma resposta é registrada.','muted'));
}
async function importBook(file,fromCatalog){
  const request=++fileLoad;
  const status=fromCatalog?$('bookStatus'):$('translationStatus');
  const source=$('sourceLang').value, target=$('targetLang').value;
  resetTranslation();
  setTranslationBusy(true);
  status.textContent='Extraindo o texto e preparando a análise…';
  const formatOk=/\.(txt|md|markdown)$/i.test(file.name)&&file.size<=64*1024*1024;
  let prepared=null;
  let used=false;
  try{
    if(formatOk&&source!==target&&globalThis.Translator){
      try{
        prepared=Promise.resolve(createLocalTranslator(source,target)).then(translator=>({translator}),error=>({error}));
      }catch(error){prepared=Promise.resolve({error});}
    }
    const {text,wordCount}=await readBookFile(file);
    if(request!==fileLoad)return;
    let metadata={};
    if(fromCatalog){
      try{metadata=catalogMetadata();}catch{status.textContent='Texto importado. Corrija os links antes de vinculá-los.';}
    }
    const title=metadata.title||file.name.replace(/\.[^.]+$/,'');
    importedBook={...metadata,title,file,text,analysis:analyzeBookText(text,wordCount)};
    renderBookAnalysis();
    localTextOnly=true;$('sourceText').value=text;
    selectBook(importedBook,false);
    if(fromCatalog){
      if(!$('bookTitle').value.trim())$('bookTitle').value=title;
      if(!status.textContent.includes('Corrija'))status.textContent='Texto extraído, análise gerada e obra vinculada à próxima pergunta.';
    }
    if(source===target){
      updateOutput(text,target);
      $('translationStatus').textContent='Texto extraído e análise gerada. Origem e destino estão no mesmo idioma.';
    }else{
      used=Boolean(prepared);
      await runLongTranslation(text,source,target,prepared);
    }
  }catch(error){
    if(request===fileLoad)status.textContent=error.message;
  }finally{
    if(prepared&&!used)void prepared.then(({translator})=>translator?.destroy());
    if(request===fileLoad)setTranslationBusy(false);
  }
}
function updateOutput(value,language){
  $('translated').value=value;
  outputLanguage=language;$('translated').lang=language;
  $('speak').disabled=!value;
  $('downloadTranslation').disabled=!value;
}
function setTranslationBusy(busy){
  for(const id of translationInputs)$(id).disabled=busy;
  $('useBookText').disabled=busy||!selectedBook?.text;
  $('translated').disabled=busy;
  $('bookFile').disabled=busy;
  $('bookForm').querySelector('button').disabled=busy;
}
async function runLongTranslation(q,source,target,prepared=null){
  if(!globalThis.Translator){
    $('translationStatus').textContent='Texto disponível para tradução. Este navegador não oferece tradução local. Use um Chrome compatível ou abra o Tradutor Dal Piero para documentos.';
    return;
  }
  const status=$('translationStatus');
  let job=longJob;
  if(!job) {
    job={parts:chunksFor(q),output:[],source,target,translator:null,running:false,pause:false};
    longJob=job;
  }
  job.running=true;job.pause=false;
  setTranslationBusy(true);
  $('pauseTranslation').hidden=false;$('pauseTranslation').disabled=false;
  const progress=$('translationProgress');
  progress.hidden=false;progress.max=job.parts.length;progress.value=job.output.length;
  try{
    if(!job.translator){
      status.textContent='Preparando o modelo local de tradução…';
      if(prepared){
        const result=await prepared;
        if(!result.translator)throw result.error;
        job.translator=result.translator;
      }else job.translator=await createLocalTranslator(source,target);
    }
    for(let index=job.output.length;index<job.parts.length&&!job.pause;index++){
      const part=job.parts[index], leading=part.match(/^\s*/)[0], trailing=part.trim()?part.match(/\s*$/)[0]:'';
      const result=part.trim() ? await job.translator.translate(part.trim()) : '';
      job.output.push(leading+result+trailing);
      progress.value=job.output.length;
      status.textContent=`Traduzindo parte ${job.output.length} de ${job.parts.length}…`;
    }
    if(job.output.length===job.parts.length){
      status.textContent='Tradução concluída. Revise o texto e baixe o arquivo TXT.';
      job.translator.destroy();longJob=null;
    }else status.textContent=`Pausada após ${job.output.length} de ${job.parts.length} partes. Retome nesta aba.`;
  }catch{
    job.translator?.destroy();job.translator=null;
    status.textContent='O modelo local não concluiu a tradução neste navegador ou par. Tente retomar ou use o Tradutor Dal Piero para documentos.';
  }finally{
    job.running=false;setTranslationBusy(false);
    updateOutput(job.output.join(''),target);
    $('pauseTranslation').hidden=true;
    $('translate').textContent=longJob?'Retomar tradução':'Traduzir';
  }
}
$('pauseTranslation').onclick=()=>{
  if(longJob?.running){
    longJob.pause=true;$('pauseTranslation').disabled=true;
    $('translationStatus').textContent='Pausando ao concluir a parte atual…';
  }
};
$('downloadTranslation').onclick=()=>{
  const url=URL.createObjectURL(new Blob([$('translated').value],{type:'text/plain;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;
  link.download=longJob?'traducao-parcial.txt':'traducao.txt';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('sourceText').oninput=()=>{
  fileLoad++;$('translate').disabled=false;$('translationFile').value='';
  if(!$('sourceText').value) localTextOnly=false;
  resetTranslation();
};
$('sourceLang').onchange=$('targetLang').onchange=resetTranslation;
$('translation').onsubmit=async event=>{
  event.preventDefault();
  const q=$('sourceText').value, source=$('sourceLang').value,target=$('targetLang').value;
  const status=$('translationStatus');
  try{validateWords(q);}catch(error){status.textContent=error.message;return;}
  if(source===target){
    updateOutput(q,target);status.textContent='Origem e destino iguais. Texto pronto para escutar ou baixar.';return;
  }
  if(localTextOnly||q.length>450||new TextEncoder().encode(q).length>500||longJob){
    await runLongTranslation(q,source,target);return;
  }
  if(!$('consent').checked){status.textContent='Marque a autorização para enviar o trecho ao MyMemory.';return;}
  setTranslationBusy(true);
  $('speak').disabled=true;$('translated').value='';status.textContent='Traduzindo…';
  try{
    let translated=q;
    if(source!==target){
      const url=new URL('https://api.mymemory.translated.net/get');
      url.search=new URLSearchParams({q,langpair:source+'|'+target});
      const response=await fetch(url,{signal:AbortSignal.timeout(20000),referrerPolicy:'no-referrer'});
      const payload=await response.json();
      if(!response.ok||Number(payload.responseStatus)!==200||!payload.responseData?.translatedText)throw new Error('provider');
      translated=payload.responseData.translatedText;
    }
    updateOutput(translated,target);
    status.textContent=source===target?'Origem e destino iguais. Texto pronto para escutar.':'Tradução recebida. Confira o texto antes de compartilhar.';
  }catch{status.textContent='O MyMemory não retornou tradução. Verifique a conexão, tente outro par ou abra o tradutor completo.';}
  finally{setTranslationBusy(false);}
};
$('speak').onclick=()=>{
  const speech=globalThis.speechSynthesis;
  const value=$('translated').value.trim();
  if(!value)return;
  const voice=speech?.getVoices().find(v=>v.localService&&v.lang.toLowerCase().split(/[-_]/)[0]===outputLanguage);
  if(!voice){$('translationStatus').textContent='Nenhuma voz local encontrada para este idioma neste dispositivo.';return;}
  const run=++audioRun;
  speech.cancel();
  const parts=chunksFor(value,420);
  function play(index){
    if(run!==audioRun)return;
    if(index===parts.length){$('translationStatus').textContent='Leitura em áudio concluída.';return;}
    const utterance=new SpeechSynthesisUtterance(parts[index]);
    utterance.voice=voice;utterance.lang=voice.lang;
    utterance.onend=()=>play(index+1);
    utterance.onerror=()=>{if(run===audioRun)$('translationStatus').textContent='O dispositivo não conseguiu reproduzir a voz selecionada.';};
    speech.speak(utterance);
  }
  play(0);
  $('translationStatus').textContent='Reproduzindo com '+voice.name+'.';
};
for(const {audience,paragraphs} of recommendations){
  const section=element('details','','report-recommendation');
  section.append(element('summary','Recomendações para '+audience.toLocaleLowerCase('pt-BR')));
  for(const paragraph of paragraphs)section.append(element('p',paragraph));
  $('reportRecommendations').append(section);
}
for(const [id,format] of [['reportPdf','pdf'],['reportDocx','docx']]){
  $(id).onclick=()=>{
    try{
      const scope=$('chartScope');
      const label=scope.selectedOptions[0]?.textContent??'Todos os resultados';
      const bookReport=importedBook&&(!scope.value||scope.value==='book:'+importedBook.title)?importedBook:null;
      downloadReport(format,stored(),scope.value,label,sampleWasOpened,bookReport);
      $('reportStatus').textContent='Relatório gerado para '+label+'.';
    }catch{
      $('reportStatus').textContent='Não foi possível gerar o relatório. Tente novamente neste navegador.';
    }
  };
}
$('stop').onclick=()=>{audioRun++;globalThis.speechSynthesis?.cancel();$('translationStatus').textContent='Áudio interrompido.';};
renew();render();
setupEditorialAssessment({getBook:()=>selectedBook,getReaderRows:stored});

$('shareSite').onclick=async()=>{
  const status=$('shareSiteStatus');
  const url=document.querySelector('link[rel="canonical"]').href;
  try{
    if(navigator.share){
      await navigator.share({title:document.title,url});
      return;
    }
    await navigator.clipboard.writeText(url);
    status.textContent='Link público copiado.';
  }catch(error){
    if(error.name==='AbortError')return;
    status.textContent='Copie o endereço público: '+url;
  }
  status.hidden=false;
};
