import { readerDecisionGroups } from './reader-decisions.js';
import { recommendations } from './recommendations.js';

const pct = new Intl.NumberFormat('pt-BR', {style:'percent', maximumFractionDigits:1});
const count = new Intl.NumberFormat('pt-BR');
const ratio = (part, whole) => whole ? pct.format(part / whole) : 'sem base de cálculo';
const levels = ['Recusa clara', 'Intenção baixa', 'Indecisão', 'Intenção alta', 'Intenção muito alta'];

export function reportEntries(records, scope, label, opened, now = new Date(), book = null){
  const groupKey = r => r.book ? 'book:'+r.book : 'demo:'+r.version;
  const rows = scope ? records.filter(r => groupKey(r)===scope) : records;
  const responses = rows.filter(r => r.response);
  const scored = responses.filter(r => Array.isArray(r.weights) && r.weights.length===5);
  const reviewed = responses.filter(r => ['1','2','3','4','5'].includes(r.review)).length;
  const unclassified = responses.filter(r => r.review==='Não classificável').length;
  const pending = responses.length-reviewed-unclassified;
  const sample = responses.filter(opened).length;
  const result = [];
  const add = (kind, text) => result.push({kind,text});
  const heading = text => add('heading',text);
  const paragraph = text => add('body',text);
  add('title','Relatório de interpretação dos resultados');
  paragraph('Biblioteca Dal Piero | Laboratório de Leitura');
  paragraph('Recorte: '+label+' | Gerado em '+now.toLocaleString('pt-BR'));
  paragraph('Destinado a editores, leitores, escritores, bibliotecários e mediadores de leitura.');
  heading('Resumo do recorte');
  paragraph(`${count.format(rows.length)} sessões, ${count.format(responses.length)} respostas, ${count.format(scored.length)} respostas com SSR e ${count.format(sample)} amostras abertas após resposta.`);
  if(!rows.length)paragraph('O recorte não contém sessões. As seções seguintes explicam como interpretar os resultados quando houver dados.');
  heading('Decisões declaradas após a sinopse');
  paragraph('Cada resposta registra uma reação principal. As opções de preço e relevância descrevem a percepção do leitor. Intenção declarada e clique são sinais distintos, e nenhum deles confirma uma compra.');
  const decisionGroups=readerDecisionGroups(rows);
  if(!decisionGroups.length)paragraph('Nenhuma decisão ou clique de acesso registrado no recorte.');
  for(const group of decisionGroups){
    paragraph(group.label+' | '+group.total+' decisões registradas.');
    for(const [choice,value] of group.counts)paragraph(choice+': '+value+' ('+ratio(value,group.total)+').');
    paragraph(group.links.join(' | ')+'.');
  }
  heading('1. Barras agrupadas | Atividade por grupo');
  paragraph('Cada barra conta sessões que registraram uma ação. A mesma sessão pode aparecer em mais de uma barra. Os acessos à obra e ao audiolivro registram cliques no link, sem medir leitura, escuta integral ou compra.');
  const groups = new Map();
  for(const row of rows){
    const key = groupKey(row);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(row);
  }
  for(const entries of groups.values()){
    const first = entries[0];
    paragraph(`${first.book||'Sinopse '+first.version}: ${entries.length} sessões, ${entries.filter(r=>r.response).length} respostas, ${entries.filter(opened).length} amostras abertas, ${entries.filter(r=>r.bookLinkOpened).length} cliques na obra e ${entries.filter(r=>r.audioLinkOpened).length} cliques no audiolivro.`);
  }
  paragraph('Quem compara sinopses deve considerar quantas sessões cada versão recebeu. Uma contagem maior pode refletir uma exposição maior.');
  heading('2. Colunas SSR | Distribuição da intenção escrita');
  paragraph('A avaliação por similaridade semântica compara a resposta aberta com frases de referência. As colunas mostram o peso médio de cada nível entre as respostas calculadas. Os pesos descrevem a intenção expressa e não estimam a probabilidade de uma compra.');
  paragraph(`Cobertura da SSR: ${scored.length} de ${responses.length} respostas (${ratio(scored.length,responses.length)}).`);
  if(scored.length){
    levels.forEach((name,i)=>{
      const mean = scored.reduce((sum,r)=>sum+r.weights[i],0)/scored.length;
      paragraph(`${i+1}. ${name}: ${pct.format(mean)} de peso médio.`);
    });
  }else paragraph('Nenhuma resposta com pontuação disponível. No painel, use “Calcular SSR”.');
  heading('3. Funil | Percurso de leitura');
  paragraph('O funil acompanha sessões iniciadas, respostas e aberturas de amostra depois da resposta. As porcentagens das etapas usam as sessões como base.');
  paragraph(`Sessões: ${rows.length}. Respostas: ${responses.length} (${ratio(responses.length,rows.length)} das sessões). Aberturas após resposta: ${sample} (${ratio(sample,rows.length)} das sessões e ${ratio(sample,responses.length)} das respostas).`);
  paragraph('Uma queda entre etapas indica onde investigar. A disponibilidade da amostra, o acesso ao botão e a clareza da apresentação podem contribuir para essa diferença.');
  heading('4. Rosca | Situação da revisão humana');
  paragraph('As fatias mostram o andamento da revisão entre as respostas. “Não classificável” indica que o texto não permite atribuir um nível com segurança e merece permanecer registrado como tal.');
  for(const [name,value] of [['Pendente',pending],['Revisada com nota',reviewed],['Não classificável',unclassified]]){
    paragraph(`${name}: ${value} (${ratio(value,responses.length)}).`);
  }
  heading('5. Linha | Respostas acumuladas por dia');
  paragraph('A linha soma as respostas registradas ao longo do tempo. Para registros antigos sem data da resposta, usa a data da sessão. As datas seguem o horário local.');
  const days = new Map();
  for(const r of responses){
    const d = new Date(r.respondedAt??r.date);
    if(Number.isNaN(d.getTime()))continue;
    const key=[d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
    days.set(key,(days.get(key)||0)+1);
  }
  let total=0;
  for(const [day,value] of [...days].sort(([a],[b])=>a.localeCompare(b))){
    paragraph(`${day.split('-').reverse().join('/')}: ${value} no dia, ${total+=value} no acumulado.`);
  }
  if(!days.size)paragraph('Não há respostas com data no recorte.');
  if(days.size===1)paragraph('Há registros em um único dia. A evolução aparecerá quando houver mais datas.');
  if(book?.analysis){
    const {wordCount,blocks,terms,excerpt}=book.analysis;
    heading('Análise automática do texto original');
    paragraph(book.title);
    paragraph(`${count.format(wordCount)} palavras reconhecidas e ${count.format(blocks)} blocos de texto.`);
    if(terms.length)paragraph('Termos recorrentes: '+terms.map(([word,n])=>word+' ('+n+')').join(', ')+'.');
    paragraph('Trecho inicial: '+excerpt);
    paragraph('A análise lexical descreve o texto importado. A SSR descreve a intenção expressa nas respostas dos leitores.');
  }
  heading('Recomendações por público');
  for(const {audience,paragraphs} of recommendations){
    heading(audience);
    paragraphs.forEach(paragraph);
  }
  heading('Alcance e limites');
  paragraph('O relatório usa registros deste navegador. Sessões podem se repetir, e os dados de teste podem representar um grupo pequeno. Interprete os valores como evidência exploratória e mantenha a revisão humana nas decisões editoriais.');
  paragraph('Referência metodológica: Maier et al., Semantic Similarity Elicitation of Likert Ratings (2025), https://arxiv.org/abs/2510.08338.');
  return result;
}

const encoder = new TextEncoder();
const xml = text => String(text).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replace(/[<>&]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;'}[c]));
const crcTable = Uint32Array.from({length:256},(_,i)=>{
  for(let bit=0;bit<8;bit++)i=(i>>>1)^((i&1)?0xedb88320:0);
  return i>>>0;
});
function zip(files){
  const sections=[], central=[];
  let offset=0,size=0;
  for(const [name,contents] of files){
    const filename=encoder.encode(name), bytes=encoder.encode(contents);
    let crc=0xffffffff;
    for(const byte of bytes)crc=crcTable[(crc^byte)&255]^(crc>>>8);
    crc=(crc^0xffffffff)>>>0;
    const local=new Uint8Array(30), lv=new DataView(local.buffer);
    const entry=new Uint8Array(46), ev=new DataView(entry.buffer);
    lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(12,33,true);
    lv.setUint32(14,crc,true);lv.setUint32(18,bytes.length,true);lv.setUint32(22,bytes.length,true);lv.setUint16(26,filename.length,true);
    ev.setUint32(0,0x02014b50,true);ev.setUint16(4,20,true);ev.setUint16(6,20,true);ev.setUint16(14,33,true);
    ev.setUint32(16,crc,true);ev.setUint32(20,bytes.length,true);ev.setUint32(24,bytes.length,true);ev.setUint16(28,filename.length,true);ev.setUint32(42,offset,true);
    sections.push(local,filename,bytes);central.push(entry,filename);
    offset+=local.length+filename.length+bytes.length;size+=entry.length+filename.length;
  }
  const end=new Uint8Array(22), view=new DataView(end.buffer);
  view.setUint32(0,0x06054b50,true);view.setUint16(8,files.length,true);view.setUint16(10,files.length,true);
  view.setUint32(12,size,true);view.setUint32(16,offset,true);
  return [...sections,...central,end];
}
export function docxReport(entries){
  const text=entries.map(({kind,text})=>{
    const style=kind==='title'?'Title':kind==='heading'?'Heading1':'Normal';
    const level=kind==='heading'?'<w:outlineLvl w:val="0"/>':'';
    const keep=kind==='body'?'':'<w:keepNext/>';
    const size=kind==='title'?42:kind==='heading'?28:22;
    return `<w:p><w:pPr><w:pStyle w:val="${style}"/>${keep}<w:spacing w:after="140"/>${level}</w:pPr><w:r><w:rPr>${kind==='body'?'':'<w:b/>'}<w:color w:val="14243B"/><w:sz w:val="${size}"/><w:lang w:val="pt-BR"/></w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
  }).join('');
  const prefix='<?xml version="1.0" encoding="UTF-8"?>';
  return new Blob(zip([
    ['[Content_Types].xml',prefix+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels',prefix+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml',prefix+`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${text}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr></w:body></w:document>`]
  ]),{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}

const winAnsi=new Map([['€',128],['‘',145],['’',146],['“',147],['”',148],['•',149],['–',150],['—',151],['…',133],['™',153]]);
function pdfText(text){
  return Array.from(text,c=>{
    const code=winAnsi.get(c)??c.codePointAt(0);
    if(code>=32&&code<127)return /[()\\]/.test(c)?'\\'+c:c;
    if(code>=160&&code<=255||winAnsi.has(c))return '\\'+code.toString(8).padStart(3,'0');
    return '?';
  }).join('');
}
function wrap(text,max){
  const lines=[];
  let line='';
  for(const word of text.split(/\s+/)){
    if(!word)continue;
    if(line && line.length+1+word.length>max){lines.push(line);line='';}
    if(word.length>max){
      for(let i=0;i<word.length;i+=max)lines.push(word.slice(i,i+max));
    }else line+=(line?' ':'')+word;
  }
  if(line)lines.push(line);
  return lines;
}
export function pdfReport(entries){
  const pages=[];
  let instructions=[], y=784;
  const emit=(line,x,y,size,font='F1')=>`BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${pdfText(line)}) Tj ET\n`;
  function nextPage(){
    pages.push(instructions);
    instructions=[];y=784;
  }
  for(const {kind,text} of entries){
    const size=kind==='title'?20:kind==='heading'?13:10.5;
    const step=size+5;
    const lines=wrap(text,Math.floor(495/(size*.59)));
    if(kind!=='body'&&y-lines.length*step<85)nextPage();
    for(const line of lines){
      if(y<57)nextPage();
      instructions.push(emit(line,50,y,size,kind==='body'?'F1':'F2'));
      y-=step;
    }
    y-=kind==='body'?5:9;
  }
  if(instructions.length)nextPage();
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>5+i*2+' 0 R').join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  ];
  pages.forEach((page,i)=>{
    const index=5+i*2;
    const content='0.08 0.14 0.23 rg\n'+page.join('')+emit('Biblioteca Dal Piero | Página '+(i+1)+' de '+pages.length,50,30,9);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${index+1} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}endstream`);
  });
  let file='%PDF-1.4\n';
  const locations=[0];
  objects.forEach((object,i)=>{
    locations.push(file.length);
    file+=(i+1)+' 0 obj\n'+object+'\nendobj\n';
  });
  const xref=file.length;
  file+=`xref\n0 ${locations.length}\n0000000000 65535 f \n`;
  for(const offset of locations.slice(1))file+=String(offset).padStart(10,'0')+' 00000 n \n';
  file+=`trailer\n<< /Size ${locations.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Blob([file],{type:'application/pdf'});
}
export function downloadReport(format,records,scope,label,opened,book=null){
  const entries=reportEntries(records,scope,label,opened,new Date(),book);
  const url=URL.createObjectURL(format==='pdf'?pdfReport(entries):docxReport(entries));
  const link=document.createElement('a');
  link.href=url;
  link.download='relatorio-laboratorio-de-leitura.'+format;
  document.body.append(link);
  link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
