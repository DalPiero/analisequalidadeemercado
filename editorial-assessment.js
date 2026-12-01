import {pdfReport,docxReport} from './reports.js';
import {readerChoices} from './reader-decisions.js';

const criteria=[
  ['fit','Aderência ao catálogo','Coleção, público, extensão e formatos previstos.'],
  ['original','Qualidade do original','Clareza da proposta, estrutura, voz e nível de revisão.'],
  ['demand','Interesse do público','Sinais de leitura, compra, recomendação e barreiras.'],
  ['position','Posicionamento','Obras comparáveis, diferenciação e canais de divulgação.'],
  ['production','Viabilidade de produção','Equipe, prazo, projeto gráfico e distribuição.']
];
const decisions={pending:'Em avaliação',contact:'Conversar com o autor',request:'Investigar pendências',pass:'Não avançar neste momento'};
const currency=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const integer=new Intl.NumberFormat('pt-BR');
const numeric=value=>value==null||String(value).trim()===''?null:Number(value);
export function economics(input){
  const [fixed,revenue,variable,units]=['fixed','revenue','variable','units'].map(key=>numeric(input[key]));
  if([fixed,revenue,variable].some(v=>v===null||!Number.isFinite(v)||v<0))return null;
  const unitCents=Math.round(revenue*100)-Math.round(variable*100);
  const fixedCents=Math.round(fixed*100);
  return {margin:unitCents/100,breakEven:unitCents>0?Math.ceil(fixedCents/unitCents):null,
    balance:units!==null&&Number.isInteger(units)&&units>=0?(unitCents*units-fixedCents)/100:null};
}
export function contactMessage(title,author){
  const name=author?.trim();
  return `Olá${name?', '+name:''}! Gostaria de conversar sobre a possibilidade de publicação de “${title}”. Você poderia compartilhar uma amostra do original e informar a situação dos direitos de publicação e a disponibilidade para uma conversa? Este é um contato inicial para avaliação editorial. Obrigado!`;
}
export function contactUrl(phone,message){
  const digits=phone.replace(/\D/g,'');
  if(!/^[1-9]\d{7,14}$/.test(digits)||!message.trim())return '';
  return 'https://wa.me/'+digits+'?text='+encodeURIComponent(message);
}
export function editorialEntries(input,records,now=new Date()){
  const entries=[];
  const add=(kind,text)=>entries.push({kind,text});
  const head=text=>add('heading',text);
  const body=text=>add('body',text);
  add('title','Parecer preliminar de viabilidade editorial');
  body('Biblioteca Dal Piero | '+now.toLocaleString('pt-BR'));
  head('Obra e adequação ao portfólio');
  body(input.title+' | Autoria: '+(input.author||'Por informar'));
  body('Sinopse: '+(input.synopsis||'Por informar.'));
  body('Público e linha editorial: '+(input.audience||'Por definir.'));
  head('Critérios avaliados pela editora');
  for(const [key,label] of criteria){
    const value=input[key]||'Em aberto';
    body(label+' | '+value+'. '+(input[key+'Notes']||'Sem evidência registrada.'));
  }
  head('Reações de leitores neste navegador');
  const rows=records.filter(row=>row.book?.trim().toLocaleLowerCase('pt-BR')===input.title.toLocaleLowerCase('pt-BR'));
  const reactions=rows.filter(row=>Object.hasOwn(readerChoices,row.readerDecision));
  body(`${rows.length} sessões vinculadas ao título e ${reactions.length} reações declaradas. Os dados descrevem este recorte local e não confirmam vendas.`);
  if(reactions.length){
    for(const [key,label] of Object.entries(readerChoices)){
      body(label+' | '+reactions.filter(row=>row.readerDecision===key).length+' de '+reactions.length+'.');
    }
  }
  head('Direitos e cenário econômico');
  body('Situação informada dos direitos: '+input.rights+'. A confirmação formal fica a cargo da editora.');
  const scenario=economics(input);
  if(!scenario)body('Cenário em aberto. Informe custos fixos, receita líquida e custo variável por exemplar para calcular a margem.');
  else{
    body('Margem estimada por exemplar: '+currency.format(scenario.margin)+'.');
    body(scenario.breakEven===null?'A margem por exemplar não é positiva. O cenário não tem ponto de equilíbrio calculável pelo volume previsto.':'Ponto de equilíbrio estimado: '+integer.format(scenario.breakEven)+' exemplares.');
    if(scenario.balance!==null)body('Resultado estimado no volume informado: '+currency.format(scenario.balance)+'.');
    body('Os cálculos dependem dos valores informados e descrevem um cenário, sem previsão de venda.');
  }
  head('Decisão editorial e próximos passos');
  body(decisions[input.decision]||decisions.pending);
  body(input.notes||'Justificativa e próximos passos por registrar.');
  return entries;
}
const create=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};
function download(format,entries){
  const url=URL.createObjectURL(format==='pdf'?pdfReport(entries):docxReport(entries));
  const link=create('a','');
  link.href=url;link.download='parecer-de-viabilidade-editorial.'+format;document.body.append(link);
  link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
export function setupEditorialAssessment({getBook,getReaderRows}){
  const $=id=>document.getElementById(id);
  const form=$('editorialForm'), phone=$('editorialPhone'), message=$('editorialMessage'), link=$('editorialWhatsApp');
  let entries=[];
  for(const [key,label,hint] of criteria){
    const block=create('div',''), caption=create('label',label), notesLabel=create('label','Evidência ou observação');
    const select=create('select',''), notes=create('textarea','');
    caption.htmlFor=select.id='criterion-'+key;select.name=key;
    notesLabel.htmlFor=notes.id='criterion-notes-'+key;notes.name=key+'Notes';notes.maxLength=700;notes.placeholder=hint;
    for(const option of ['Em aberto','Favorável','Requer atenção','Desfavorável'])select.append(create('option',option));
    block.append(caption,select,notesLabel,notes);$('editorialCriteria').append(block);
  }
  function invalidate(){
    $('editorialResult').hidden=true;$('editorialContact').hidden=true;
    $('editorialStatus').textContent='Dados alterados. Gere o parecer atualizado.';
  }
  form.addEventListener('input',()=>{if(entries.length)invalidate();});
  $('editorialUseBook').onclick=()=>{
    const book=getBook();
    if(!book)return;
    $('editorialTitle').value=book.title;$('editorialSynopsis').value=book.description||'';
    if(entries.length)invalidate();
  };
  function updateLink(){
    const href=contactUrl(phone.value,message.value);
    if(href)link.href=href;
    else link.removeAttribute('href');
    link.setAttribute('aria-disabled',String(!href));
  }
  phone.oninput=message.oninput=updateLink;
  form.onsubmit=event=>{
    event.preventDefault();
    const fields=Object.fromEntries([...new FormData(form)].map(([key,value])=>[key,value.trim()]));
    if(!fields.title){$('editorialStatus').textContent='Informe o título da obra.';return;}
    entries=editorialEntries(fields,getReaderRows());
    $('editorialReport').replaceChildren(...entries.slice(1).map(({kind,text})=>create(kind==='heading'?'h4':'p',text)));
    $('editorialResult').hidden=false;$('editorialStatus').textContent='Parecer gerado.';
    $('editorialContact').hidden=fields.decision!=='contact';
    if(! $('editorialContact').hidden){
      message.value=contactMessage(fields.title,fields.author);
      updateLink();
    }
    $('editorialResultTitle').focus();
  };
  $('editorialPdf').onclick=()=>download('pdf',entries);
  $('editorialDocx').onclick=()=>download('docx',entries);
  $('editorialCopy').onclick=async()=>{
    try{await navigator.clipboard.writeText(message.value);$('editorialStatus').textContent='Mensagem copiada.';}
    catch{message.focus();message.select();$('editorialStatus').textContent='Selecione e copie a mensagem no campo de texto.';}
  };
}
