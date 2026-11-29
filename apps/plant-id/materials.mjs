import {randomUUID} from 'node:crypto';
import {extname} from 'node:path';
import {findKnowledge} from './knowledge.mjs';

const MiB=1024*1024;
export const materialUploadLimit=6*MiB;
const textExtensions=new Set(['.txt','.md','.csv','.json']);
const fail=(message,status=400)=>Object.assign(Error(message),{status});
const normalize=value=>value.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const key=value=>normalize(findKnowledge(value)?.name||value);
const filePath=id=>'/plant-id/api/material-file/'+id;
const columns='id,taxon,title,note,link,filename,mime,size,created';

export function imageMime(bytes){
 if(bytes.length>3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
 if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
 if(bytes.length>12&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP')return 'image/webp';
 return null;
}

function value(form,name,max){
 const raw=form.get(name)??'';
 if(typeof raw!=='string'||raw.trim().length>max)throw fail('资料字段过长或格式不正确');
 return raw.trim();
}

async function readMaterial(form){
 const chineseName=value(form,'chineseName',150);
 const latinName=value(form,'latinName',150);
 const aliases=value(form,'aliases',600).split(/[、，,；;\r\n]+/).map(name=>name.trim()).filter(Boolean);
 if(aliases.length>12||aliases.some(name=>name.length>150))throw fail('最多填写 12 个别名，每个最多 150 字');
 const names=[
  ...(chineseName?[{kind:'chineseName',name:chineseName}]:[]),
  ...(latinName?[{kind:'latinName',name:latinName}]:[]),
  ...aliases.map(name=>({kind:'alias',name})),
 ];
 const taxon=latinName||chineseName||aliases[0]||value(form,'taxon',150);
 const title=value(form,'title',150),note=value(form,'note',6000);
 const inputLink=value(form,'link',2048);
 let link='';
 if(inputLink){
  let url;
  try{url=new URL(inputLink)}catch{throw fail('请输入完整的网址')}
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw fail('网址需使用 HTTP 或 HTTPS，且不包含登录凭据');
  link=url.href;
 }
 if(!taxon||!title)throw fail('请至少填写一种植物名称，并填写资料标题');
 const files=form.getAll('attachment').filter(file=>typeof file==='string'||file.size||file.name);
 if(files.length>1)throw fail('每条资料可上传一个附件');
 let bytes=null,mime='',filename='',excerpt='';
 if(files.length){
  const file=files[0];
  if(typeof file==='string'||!file.size)throw fail('附件为空或格式无效');
  if(file.size>5*MiB)throw fail('单个附件最多 5 MiB',413);
  filename=file.name.replace(/[\x00-\x1f\x7f/\\]/g,'_').slice(-150);
  bytes=Buffer.from(await file.arrayBuffer());
  const ext=extname(filename).toLowerCase();
  mime=imageMime(bytes);
  if(!mime){
   if(ext==='.pdf'&&bytes.subarray(0,5).toString()==='%PDF-')mime='application/pdf';
   else if(ext==='.docx'&&bytes.subarray(0,4).equals(Buffer.from([80,75,3,4])))mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
   else if(textExtensions.has(ext)){
    if(bytes.includes(0))throw fail('文本附件需使用 UTF-8 编码');
    try{
     excerpt=new TextDecoder('utf-8',{fatal:true}).decode(bytes).trim().slice(0,6000);
    }catch{throw fail('文本附件需使用 UTF-8 编码')}
    mime='text/plain; charset=utf-8';
   }else throw fail('支持 JPG、PNG、WebP、PDF、DOCX 和 UTF-8 的 TXT、MD、CSV、JSON');
  }
 }
 if(!note&&!link&&!bytes)throw fail('请填写正文、添加链接或上传附件');
 return {taxon:findKnowledge(taxon)?.name||taxon,names,title,note,link,filename,mime,bytes,excerpt};
}

export function createMaterials(sql,now){
 sql.exec(`CREATE TABLE IF NOT EXISTS material_admins(owner TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS library_materials(
  id TEXT PRIMARY KEY, taxon_key TEXT NOT NULL, taxon TEXT NOT NULL, title TEXT NOT NULL, note TEXT NOT NULL,
  link TEXT NOT NULL, filename TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, attachment BLOB, excerpt TEXT NOT NULL,
  created INTEGER NOT NULL
 );
 CREATE INDEX IF NOT EXISTS library_materials_taxon ON library_materials(taxon_key,created DESC,id DESC);
 CREATE INDEX IF NOT EXISTS library_materials_recent ON library_materials(created DESC,id DESC);
 CREATE TABLE IF NOT EXISTS library_material_names(
  material_id TEXT NOT NULL REFERENCES library_materials(id) ON DELETE CASCADE,
  position INTEGER NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, name_key TEXT NOT NULL,
  PRIMARY KEY(material_id,position)
 );
 CREATE INDEX IF NOT EXISTS library_material_names_search ON library_material_names(name_key,material_id);`);
 const admin=sql.prepare('SELECT 1 FROM material_admins WHERE owner=?');
 const recent=sql.prepare(`SELECT ${columns} FROM library_materials ORDER BY created DESC,id DESC LIMIT 31 OFFSET ?`);
 const matched=sql.prepare(`SELECT ${columns},excerpt FROM library_materials
  WHERE id IN (SELECT id FROM library_materials WHERE taxon_key=?
   UNION SELECT material_id FROM library_material_names WHERE name_key=?)
  ORDER BY created DESC,id DESC LIMIT 12`);
 const readNames=sql.prepare('SELECT kind,name FROM library_material_names WHERE material_id=? ORDER BY position');
 const stored=sql.prepare('SELECT filename,mime,attachment FROM library_materials WHERE id=? AND size>0');
 const remove=sql.prepare('DELETE FROM library_materials WHERE id=?');
 const insert=sql.prepare('INSERT INTO library_materials VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
 const insertName=sql.prepare('INSERT INTO library_material_names VALUES (?,?,?,?,?)');
 const usage=sql.prepare('SELECT count(*) AS total,coalesce(sum(size),0) AS bytes FROM library_materials');
 function expose({mime,...row}){
  const names=readNames.all(row.id);
  return {...row,chineseName:names.find(name=>name.kind==='chineseName')?.name||'',
   latinName:names.find(name=>name.kind==='latinName')?.name||'',
   aliases:names.filter(name=>name.kind==='alias').map(name=>name.name),
   file:row.filename?filePath(row.id):null,image:mime?.startsWith('image/')||false};
 }
 function search(names){
  const rows=new Map();
  for(const name of new Set(names.filter(name=>typeof name==='string'&&name.trim()&&name.length<=150).map(key))){
   for(const row of matched.all(name,name))rows.set(row.id,row);
   if(rows.size>=12)break;
  }
  return [...rows.values()].slice(0,12);
 }
 return {
  isAdmin:owner=>Boolean(owner&&admin.get(owner)),
  list(offset){
   const rows=recent.all(offset);
   return {items:rows.slice(0,30).map(expose),more:rows.length>30};
  },
  async add(form,authorize){
   const item=await readMaterial(form);
   authorize();
   const id=randomUUID();
   sql.exec('BEGIN IMMEDIATE');
   try{
    const {total,bytes}=usage.get(),size=item.bytes?.length||0;
    if(total>=2000||bytes+size>200*MiB)throw fail('资料库已达容量上限，请先删除不需要的资料',409);
    insert.run(id,key(item.taxon),item.taxon,item.title,item.note,item.link,item.filename,item.mime,size,item.bytes,item.excerpt,now());
    item.names.forEach(({kind,name},position)=>insertName.run(id,position,kind,name,key(name)));
    sql.exec('COMMIT');
   }catch(error){sql.exec('ROLLBACK');throw error}
   return id;
  },
  remove:id=>Number(remove.run(id).changes)>0,
  matches:names=>search(names).map(({excerpt,...row})=>expose({...row,note:(row.note||excerpt).slice(0,1000)})),
  evidence:names=>search(names).filter(row=>row.note||row.excerpt).slice(0,4).map(row=>({
   kind:'admin-material',title:row.title,taxon:row.taxon,
   text:[row.note,row.excerpt].filter(Boolean).join('\n').slice(0,1500),
   url:row.link||(row.filename?filePath(row.id):''),
  })),
  file(id){
   const row=stored.get(id);
   if(!row)return null;
   const disposition=row.mime.startsWith('image/')?'inline':'attachment';
   return new Response(row.attachment,{headers:{
    'Content-Type':row.mime,'Content-Disposition':disposition+"; filename*=UTF-8''"+encodeURIComponent(row.filename).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16)),
    'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",
   }});
  },
 };
}
