import {readFileSync} from 'node:fs';

function category(url,kind){
 if(kind==='book')return '书籍';
 if(!url)return kind==='attachment'?'手动上传文件':'手动录入';
 const host=new URL(url).hostname.replace(/^www\./,'').toLowerCase();
 for(const [domain,title] of [
  ['douyin.com','抖音'],['tiktok.com','TikTok'],['bilibili.com','哔哩哔哩'],['b23.tv','哔哩哔哩'],
  ['inaturalist.org','iNaturalist'],['youtube.com','YouTube'],['youtu.be','YouTube'],
  ['worldfloraonline.org','World Flora Online'],['gbif.org','GBIF'],['powo.science.kew.org','邱园 POWO'],
  ['iplant.cn','中国植物志'],['wikipedia.org','维基百科'],['wikimedia.org','维基共享资源'],
  ['plantnet.org','Pl@ntNet'],['carnivorousplants.org','ICPS'],['doi.org','论文'],
 ]){
  if(host===domain||host.endsWith('.'+domain))return title;
 }
 return host;
}

const builtin=[
 ['World Flora Online','全球植物学名索引','https://www.worldfloraonline.org/','内置名录'],
 ['GBIF','植物分类与观察样例','https://www.gbif.org/','内置样例'],
 ['iNaturalist','观察记录、中文俗名及参考图','https://www.inaturalist.org/','实时查询与内置样例'],
 ['Pl@ntNet','经 GBIF 收录的植物观察','https://plantnet.org/','内置样例'],
 ['ICPS','食虫植物品种登记','https://cpnames.carnivorousplants.org/Cultivars.php','内置名录'],
 ['邱园 POWO','分类、原产地和别名','https://powo.science.kew.org/','实时查询'],
 ['中国植物志','中国植物资料','https://www.iplant.cn/','实时查询'],
 ['维基百科','物种描述和资料链接','https://www.wikipedia.org/','实时查询'],
 ['维基共享资源','可复用植物参考图','https://commons.wikimedia.org/','实时查询与内置图片'],
 ['植藏','已保存的植物分类线索',null,'站内查询'],
 ['玩家观察','玩家贡献的共享观察记忆',null,'站内查询'],
].map(([category,title,url,mode])=>({category,title,url,mode}));
const data=name=>JSON.parse(readFileSync(new URL('./knowledge/'+name+'.json',import.meta.url),'utf8'));
const citations=[
 ...data('seed').diagnostics.map(row=>[row.sourceName,row.source]),
 ...data('horticultural-notes').flatMap(row=>row.sources),
 ...Object.values(data('species-notes')).flatMap(row=>[
  ...row.facts.map(item=>[item.title,item.url]),...row.images.map(item=>[item.attribution,item.source]),
 ]),
];
for(const [url,title] of new Map(citations.map(([title,url])=>[url,title]))){
 builtin.push({category:category(url),title,url,mode:'内置出处'});
}

export function createSourceCatalog(sql){
 sql.function('library_source_category',{deterministic:true},(url,kind)=>{
  try{return category(url,kind)}catch{return '其他来源'}
 });
 const sources=`WITH sources AS (
  SELECT m.id AS materialId,m.title,m.taxon,ml.url,coalesce(x.detail,'') AS detail,
   library_source_category(ml.url,CASE WHEN x.kind='book' THEN 'book' ELSE '' END) AS category,'手动登记' AS mode,m.created
  FROM library_material_links ml JOIN library_materials m ON m.id=ml.material_id
  LEFT JOIN library_source_labels x ON x.material_id=m.id
  UNION ALL
  SELECT m.id AS materialId,m.title,m.taxon,m.link AS url,coalesce(x.detail,'') AS detail,
   library_source_category(m.link,CASE WHEN x.kind='book' THEN 'book'
    WHEN m.note='' AND (m.size>0 OR EXISTS (SELECT 1 FROM library_material_attachments a WHERE a.material_id=m.id)) THEN 'attachment'
    ELSE '' END) AS category,'手动登记' AS mode,m.created
  FROM library_materials m LEFT JOIN library_source_labels x ON x.material_id=m.id
  WHERE NOT EXISTS (SELECT 1 FROM library_material_links ml WHERE ml.material_id=m.id)
   AND (x.kind='book' OR x.detail<>'' OR m.note<>'' OR m.size>0
   OR EXISTS (SELECT 1 FROM library_material_attachments a WHERE a.material_id=m.id)
   OR NOT EXISTS (SELECT 1 FROM library_learned_sources l WHERE l.material_id=m.id))
  UNION ALL
  SELECT m.id,m.title,m.taxon,l.url,'',library_source_category(l.url,coalesce(x.kind,'')),'模型整理',l.created
  FROM library_learned_sources l JOIN library_materials m ON m.id=l.material_id
  LEFT JOIN library_source_labels x ON x.material_id=m.id
 )`;
 const counts=sql.prepare(sources+' SELECT category,count(*) AS count FROM sources GROUP BY category');
 const rows=sql.prepare(sources+` SELECT materialId,title,taxon,url,detail,category,mode FROM sources
  WHERE category=? ORDER BY created DESC,materialId,url LIMIT 31 OFFSET ?`);
 return (category,offset)=>{
  const totals=new Map(counts.all().map(row=>[row.category,row.count]));
  for(const row of builtin)totals.set(row.category,(totals.get(row.category)||0)+1);
  const categories=[...totals].map(([name,count])=>({name,count})).sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
  if(!category)return {categories,items:[],more:false};
  const fixed=builtin.filter(row=>row.category===category),items=fixed.slice(offset,offset+31);
  if(items.length<31)items.push(...rows.all(category,Math.max(0,offset-fixed.length)).slice(0,31-items.length));
  return {categories,items:items.slice(0,30),more:items.length>30};
 };
}
