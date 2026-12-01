const palette=['#245885','#a34d17','#467358','#765494','#596978'];
const levels=['Recusa clara','Intenção baixa','Indecisão','Intenção alta','Intenção muito alta'];
const percentage=new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:1});
const types={
  bars:['Atividade por grupo','Compare contagens de sessões, respostas e ações. Uma pessoa pode iniciar várias sessões.'],
  ssr:['Distribuição de intenção por SSR','Cada coluna mostra o peso médio atribuído a um nível. A média inclui somente respostas com SSR calculada.'],
  funnel:['Percurso de leitura','As barras usam o total de sessões como base. A última etapa inclui apenas aberturas de amostra em sessões com resposta.'],
  donut:['Situação da revisão humana','As fatias mostram a situação da revisão entre as respostas registradas, incluindo as que continuaram sem classificação.'],
  line:['Respostas acumuladas por dia','A linha soma as respostas pela data do registro. Para registros antigos, usa a data de início da sessão. As datas seguem o horário local.']
};
const node=(tag,label='',className='')=>{
  const el=document.createElement(tag);
  el.textContent=label;
  if(className)el.className=className;
  return el;
};
function groupsFor(records){
  const groups=new Map([['demo:A', {label:'Sinopse A',rows:[]}],['demo:B',{label:'Sinopse B',rows:[]}]]);
  for(const record of records){
    const key=record.book?'book:'+record.book:'demo:'+record.version;
    if(!groups.has(key))groups.set(key,{label:record.book||record.version,rows:[]});
    groups.get(key).rows.push(record);
  }
  return groups;
}
function legend(entries){
  const list=node('ul','','chart-legend');
  for(const [label,color] of entries){
    const item=node('li',label);
    const swatch=node('span','','chart-swatch');
    swatch.style.backgroundColor=color;
    swatch.setAttribute('aria-hidden','true');
    item.prepend(swatch);
    list.append(item);
  }
  return list;
}
function dataTable(headers,rows){
  const details=node('details','','chart-data');
  const table=node('table');
  const head=node('thead'), body=node('tbody'), top=node('tr');
  for(const label of headers){const cell=node('th',label);cell.scope='col';top.append(cell);}
  head.append(top);
  for(const row of rows){
    const tr=node('tr');
    row.forEach((label,index)=>{
      const cell=node(index?'td':'th',String(label));
      if(!index)cell.scope='row';
      tr.append(cell);
    });
    body.append(tr);
  }
  table.append(head,body);
  details.append(node('summary','Ver dados em tabela'),table);
  return details;
}
function horizontalBar(label,value,max,color,formatted=String(value)){
  const row=node('div','','chart-bar-row');
  const track=node('div','','chart-track');
  const bar=node('span');
  bar.style.width=(max?value/max*100:0)+'%';
  bar.style.backgroundColor=color;
  track.append(bar);
  row.append(node('span',label),track,node('strong',formatted));
  return row;
}
function bars(figure,groups,opened){
  const definitions=[
    ['Sessões',r=>Boolean(r)],['Respostas',r=>Boolean(r.response)],
    ['Amostras abertas',opened],['Cliques na obra',r=>r.bookLinkOpened],
    ['Cliques no audiolivro',r=>r.audioLinkOpened]
  ];
  const totals=groups.map(({label,rows})=>[label,...definitions.map(([,predicate])=>rows.filter(predicate).length)]);
  const maximum=Math.max(0,...totals.map(row=>row[1]));
  if(!maximum){figure.append(node('p','Ainda não há sessões neste recorte.'));return;}
  figure.append(legend(definitions.map(([label],i)=>[label,palette[i]])));
  for(const [label,...values] of totals){
    const group=node('div','','chart-group');
    group.append(node('h5',label));
    values.forEach((value,i)=>group.append(horizontalBar(definitions[i][0],value,maximum,palette[i])));
    figure.append(group);
  }
  figure.append(dataTable(['Grupo',...definitions.map(([label])=>label)],totals));
}
function ssr(figure,rows){
  const rated=rows.filter(r=>r.response&&r.weights?.length===5);
  if(!rated.length){figure.append(node('p','Ainda não há pontuações neste recorte. Use “Calcular SSR” em uma resposta.'));return;}
  const means=levels.map((_,i)=>rated.reduce((sum,r)=>sum+r.weights[i],0)/rated.length);
  const columns=node('div','','chart-columns');
  means.forEach((value,i)=>{
    const column=node('div','','chart-column');
    const track=node('div','','chart-column-track');
    const bar=node('span');
    bar.style.height=value*100+'%';bar.style.backgroundColor=palette[i];
    track.append(bar);
    column.append(node('strong',percentage.format(value)),track,node('span',String(i+1)));
    columns.append(column);
  });
  figure.append(node('p',`${rated.length} de ${rows.filter(r=>r.response).length} respostas com SSR.`),columns,
    legend(levels.map((label,i)=>[`${i+1} · ${label}`,palette[i]])),
    dataTable(['Nível','Peso médio'],levels.map((label,i)=>[`${i+1} · ${label}`,percentage.format(means[i])])));
}
function funnel(figure,rows,opened){
  if(!rows.length){figure.append(node('p','Ainda não há sessões neste recorte.'));return;}
  const responded=rows.filter(r=>r.response);
  const stages=[['Sessões iniciadas',rows.length],['Respostas registradas',responded.length],['Amostras abertas após resposta',responded.filter(opened).length]];
  const visual=node('div','','chart-funnel');
  stages.forEach(([name,value],i)=>visual.append(horizontalBar(name,value,rows.length,palette[i],`${value} · ${percentage.format(value/rows.length)}`)));
  figure.append(visual,legend(stages.map(([label],i)=>[label,palette[i]])),
    dataTable(['Etapa','Total','% das sessões'],stages.map(([name,value])=>[name,value,percentage.format(value/rows.length)])));
}
function donut(figure,rows){
  const responses=rows.filter(r=>r.response);
  if(!responses.length){figure.append(node('p','Ainda não há respostas para revisar neste recorte.'));return;}
  const slices=[
    ['Pendente',responses.filter(r=>!r.review).length],
    ['Revisada com nota',responses.filter(r=>['1','2','3','4','5'].includes(r.review)).length],
    ['Não classificável',responses.filter(r=>r.review==='Não classificável').length]
  ];
  let cursor=0;
  const stops=slices.map(([,value],i)=>{
    const start=cursor;cursor+=value/responses.length*100;
    return `${palette[i]} ${start}% ${cursor}%`;
  });
  const chart=node('div','','chart-donut');
  chart.style.backgroundImage='conic-gradient('+stops.join(',')+')';
  chart.append(node('strong',String(responses.length)));
  const wrap=node('div','','chart-donut-wrap');
  wrap.append(chart,legend(slices.map(([label,value],i)=>[`${label} · ${value} (${percentage.format(value/responses.length)})`,palette[i]])));
  figure.append(wrap,dataTable(['Situação','Respostas','%'],slices.map(([label,value])=>[label,value,percentage.format(value/responses.length)])));
}
function line(figure,rows){
  const counts=new Map();
  for(const record of rows.filter(r=>r.response)){
    const date=new Date(record.respondedAt??record.date);
    if(Number.isNaN(date.getTime()))continue;
    const key=[date.getFullYear(),date.getMonth()+1,date.getDate()].map(n=>String(n).padStart(2,'0')).join('-');
    counts.set(key,(counts.get(key)||0)+1);
  }
  if(!counts.size){figure.append(node('p','Ainda não há respostas com data neste recorte.'));return;}
  let total=0;
  const points=[...counts].sort(([a],[b])=>a.localeCompare(b)).map(([key,count])=>({date:key,day:Date.parse(key)/86400000,count,total:total+=count}));
  const display=key=>key.split('-').reverse().join('/');
  const canvas=node('canvas','','chart-line');
  canvas.width=1000;canvas.height=320;
  canvas.setAttribute('aria-label','Linha de respostas acumuladas; consulte os valores na tabela abaixo.');
  canvas.setAttribute('role','img');
  const ctx=canvas.getContext('2d');
  if(ctx){
    const left=75,right=920,top=32,bottom=257;
    const last=points.at(-1);
    const x=point=>left+(last.day===points[0].day?0:(point.day-points[0].day)/(last.day-points[0].day))*(right-left);
    const y=value=>bottom-value/total*(bottom-top);
    const ticks=[...new Set([0,Math.round(total/2),total])];
    ctx.font='24px system-ui';
    ctx.fillStyle='#14243b';
    ctx.strokeStyle='#d9dde4';
    for(const value of ticks){
      ctx.beginPath();ctx.moveTo(left,y(value));ctx.lineTo(right,y(value));ctx.stroke();
      ctx.fillText(String(value),8,y(value)+8);
    }
    ctx.strokeStyle=palette[0];ctx.lineWidth=5;
    ctx.beginPath();
    points.forEach((point,i)=>i?ctx.lineTo(x(point),y(point.total)):ctx.moveTo(x(point),y(point.total)));
    ctx.stroke();
    ctx.fillStyle=palette[0];
    for(const point of points){ctx.beginPath();ctx.arc(x(point),y(point.total),6,0,Math.PI*2);ctx.fill();}
    ctx.fillText(display(points[0].date),left,300);
    if(points.length>1){ctx.textAlign='right';ctx.fillText(display(last.date),right,300);}
    figure.append(canvas);
  }
  figure.append(legend([['Respostas acumuladas',palette[0]]]));
  if(points.length===1)figure.append(node('p','Há respostas em apenas um dia. A evolução aparecerá conforme houver novas datas.'));
  figure.append(dataTable(['Data','Respostas no dia','Acumulado'],points.map(p=>[display(p.date),p.count,p.total])));
}
export function renderResultsChart(records,opened){
  const select=document.getElementById('chartScope');
  const type=document.getElementById('chartType');
  const figure=document.getElementById('resultsChart');
  const groups=groupsFor(records);
  const chosen=select.value;
  select.replaceChildren();
  for(const [key,label] of [['','Todos os resultados'],...[...groups].map(([key,{label}])=>[key,label])]){
    const option=node('option',label);option.value=key;select.append(option);
  }
  select.value=groups.has(chosen)?chosen:'';
  function draw(){
    const filtered=select.value?[groups.get(select.value)]:[...groups.values()];
    const rows=filtered.flatMap(g=>g.rows);
    const mode=type.value;
    const [title,description]=types[mode];
    const caption=node('figcaption');
    caption.append(node('h4',title),node('p',description));
    figure.replaceChildren(caption);
    if(mode==='bars')bars(figure,filtered,opened);
    if(mode==='ssr')ssr(figure,rows);
    if(mode==='funnel')funnel(figure,rows,opened);
    if(mode==='donut')donut(figure,rows);
    if(mode==='line')line(figure,rows);
  }
  select.onchange=type.onchange=draw;
  draw();
}
