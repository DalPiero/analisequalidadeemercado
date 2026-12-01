const stopWords=new Set(('aos às ainda algo algum alguma alguns algumas aquele aquela cada como com contra das demais desde deve dos ela elas ele eles em entre era essa esse esta este estou foi foram haver isso mais mas menos mesmo minha muito mundo não nas nela nesse nos nova nosso nossa numa onde outra outras outros para pela pelas pelo pelos pode pois porque qual quando quem são seja sem sempre será seus sobre sua suas também tanto toda todas todo todos uma umas uns você vocês the and with this that from have were your their which will would there into then than been about these those could should they them some such only very more most our their over para por con del los las una uno que sus como mais').split(' '));
export function analyzeBookText(text,wordCount){
  const frequencies=new Map();
  const words=/\p{L}[\p{L}\p{M}]{3,}/gu;
  for(const match of text.matchAll(words)){
    const word=match[0].normalize('NFC').toLowerCase();
    if(!stopWords.has(word))frequencies.set(word,(frequencies.get(word)??0)+1);
  }
  const terms=[...frequencies].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'pt')).slice(0,8);
  const passages=text.trim().split(/\r?\n\s*\r?\n/u);
  return {wordCount,blocks:passages.length,terms,excerpt:passages[0].replace(/\s+/g,' ').slice(0,450)};
}
