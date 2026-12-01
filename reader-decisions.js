export const readerChoices={
  buy:'Compraria a versão digital',
  print:'Compraria o livro impresso',
  recommend:'Indicaria o livro',
  free:'Procuraria uma versão gratuita',
  price:'Consideraria o preço alto',
  irrelevant:'Consideraria pouco relevante',
  undecided:'Ainda não decidiu'
};
export function readerDecisionGroups(rows){
  const groups=new Map();
  for(const row of rows){
    const label=row.book||'Sinopse '+row.version;
    const key=row.book?'book:'+row.book:'demo:'+row.version;
    if(!groups.has(key))groups.set(key,{label,rows:[]});
    groups.get(key).rows.push(row);
  }
  return [...groups.values()].flatMap(({label,rows:entries})=>{
    const counts=Object.entries(readerChoices).map(([key,name])=>[name,entries.filter(r=>r.readerDecision===key).length]);
    const total=counts.reduce((sum,[,value])=>sum+value,0);
    const links=[['buy','Compra digital'],['print','Compra impressa'],['free','Leitura gratuita']].map(([key,name])=>[name,entries.filter(r=>r['readerLink_'+key]).length]);
    return total||links.some(([,value])=>value)?[{label,total,counts,links:links.map(([name,value])=>name+': '+value+' cliques')}]:[];
  });
}
