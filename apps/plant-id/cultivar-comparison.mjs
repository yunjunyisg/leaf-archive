import {readFileSync} from 'node:fs';

const load=file=>JSON.parse(readFileSync(new URL('./knowledge/'+file,import.meta.url),'utf8'));
const official=load('cultivar-register.json'),notes=load('horticultural-notes.json');
const normalize=value=>String(value||'').normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
const key=(genus,label)=>normalize(genus)+':'+normalize(label);
const entries=new Map();

for(const [genus,records] of Object.entries(official)){
 for(const [name,anchor] of records){
  const label=name.match(/['‘](.+)['’]/)?.[1]||name;
  entries.set(key(genus,label),{genus,label,kind:'cultivar',registrationOnly:true,
   sources:[['ICPS 登记册','https://cpnames.carnivorousplants.org/Cultivars.php?name='+genus+'#'+anchor]]});
 }
}
for(const entry of notes)entries.set(key(entry.genus,entry.label),entry);

function contains(text,label){
 const escaped=normalize(label).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 return /[\p{Script=Han}]/u.test(label)?text.includes(normalize(label)):
  new RegExp('(^|[^a-z0-9])'+escaped+'($|[^a-z0-9])','u').test(text);
}
const genusOf=value=>normalize(value).match(/^[a-z]+(?=\s|$)/)?.[0];
export function comparisonEntries({name='',text='',candidates=[]}={}){
 const description=normalize(name+' '+text);
 const genera=new Set(candidates.map(item=>genusOf(item.scientificName)).filter(Boolean));
 for(const entry of notes)if(contains(description,entry.genus)||entry.aliases.some(alias=>contains(description,alias)))genera.add(normalize(entry.genus));
 const priority=[],neighbors=[];
 for(const [id,entry] of entries){
  const labelMatch=[entry.label,...(entry.aliases||[])].some(alias=>{
   // Common English words and very short registry names require genus context or a quoted label.
   if(entry.registrationOnly&&!genera.has(normalize(entry.genus))&&!normalize(name).includes("'"+normalize(alias)+"'"))return false;
   return contains(description,alias);
  });
  if(labelMatch)priority.push({id,...entry,labelMatch:true});
  else if(entry.traits&&genera.has(normalize(entry.genus)))neighbors.push({id,...entry,labelMatch:false});
 }
 return [...priority,...neighbors].slice(0,8);
}
export function comparisonContext(rows){
 if(!rows.length)return '';
 return '以下是可核查的资料候选。登记名和商品名仅作名称线索；只有实际图像中可见的区分特征才能支持品种候选。产地型或克隆需可追溯来源，不能从外观确认。候选编号必须来自列表。\n'+JSON.stringify(rows.map(({id,label,kind,taxon,traits,limits,labelMatch})=>({id,label,kind,taxon,traits,limits,labelMatch})));
}
export function attachComparisons(answer,rows,hasPhotos){
 const suggested=new Map((answer.comparisons||[]).map(item=>[item.id,item]));
 const comparisons=rows.flatMap(({id,label,kind,taxon,traits,limits,sources,labelMatch,registrationOnly})=>{
  const match=suggested.get(id);
  const visible=hasPhotos&&traits&&kind!=='locality'&&match?.visible?.length?match.visible:[];
  if(!labelMatch&&!visible.length)return [];
  return [{label,kind,taxon,traits,limits,sources,labelMatch,registrationOnly,visible,missing:match?.missing||[]}];
 }).slice(0,5);
 delete answer.comparisons;
 if(comparisons.length)answer.varietyClues=comparisons;
 return answer;
}
