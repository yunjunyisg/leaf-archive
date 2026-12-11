import {createHash,randomUUID} from 'node:crypto';
import {extname} from 'node:path';
import {findKnowledge} from './knowledge.mjs';

const MiB=1024*1024;
export const materialUploadLimit=6*MiB;
const textExtensions=new Set(['.txt','.md','.csv','.json']);
const fail=(message,status=400)=>Object.assign(Error(message),{status});
const normalize=value=>value.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const key=value=>normalize(findKnowledge(value)?.name||value);
const filePath=id=>'/plant-id/api/material-file/'+id;
const submissionFilePath=id=>'/plant-id/api/submission-file/'+id;
const columns='id,taxon,title,note,link,filename,mime,size,created';
const maxSubmissionAttachments=10,maxPendingSubmissions=20;

export function imageMime(bytes){
 if(bytes.length>3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
 if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
 if(bytes.length>12&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP')return 'image/webp';
 return null;
}

function value(get,name,max){
 const raw=get(name)??'';
 if(typeof raw!=='string'||raw.trim().length>max)throw fail('资料字段过长或格式不正确');
 return raw.trim();
}

function validSourceLink(raw){
 if(typeof raw!=='string'||raw.trim().length>2048)throw fail('资料字段过长或格式不正确');
 const trimmed=raw.trim();
 if(!trimmed)return '';
 let url;
 try{url=new URL(trimmed)}catch{throw fail('请输入完整的网址')}
 if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw fail('网址需使用 HTTP 或 HTTPS，且不包含登录凭据');
 return url.href;
}

function normalizeMaterialInput({chineseName='',latinName='',aliases='',taxon='',title='',note='',rawLinks=[],sourceKind='',sourceDetail=''}){
 const aliasList=(Array.isArray(aliases)?aliases:String(aliases).split(/[、，,；;\r\n]+/))
  .map(item=>typeof item==='string'?item.trim():'').filter(Boolean);
 if(aliasList.length>12||aliasList.some(item=>item.length>150))throw fail('最多填写 12 个别名，每个最多 150 字');
 const names=[
  ...(chineseName?[{kind:'chineseName',name:chineseName}]:[]),
  ...(latinName?[{kind:'latinName',name:latinName}]:[]),
  ...aliasList.map(name=>({kind:'alias',name})),
 ];
 const resolvedTaxon=latinName||chineseName||aliasList[0]||taxon;
 const links=[],seen=new Set();
 for(const raw of rawLinks){
  const normalized=validSourceLink(raw);
  if(!normalized||seen.has(normalized))continue;
  seen.add(normalized);
  links.push(normalized);
 }
 if(links.length>20)throw fail('每条资料最多填写 20 个来源链接');
 const link=links[0]||'';
 if(sourceKind&&sourceKind!=='book')throw fail('来源类型无效');
 if(!title)throw fail('请填写资料标题');
 if(!resolvedTaxon&&sourceKind!=='book')throw fail('请至少填写一种植物名称，并填写资料标题');
 return {
  taxon:resolvedTaxon?(findKnowledge(resolvedTaxon)?.name||resolvedTaxon):'',
  chineseName,latinName,aliases:aliasList,names,title,note,link,links,sourceKind,sourceDetail,
 };
}

function readMaterial(form){
 const get=name=>form.get(name)??'';
 return normalizeMaterialInput({
  chineseName:value(get,'chineseName',150),
  latinName:value(get,'latinName',150),
  aliases:value(get,'aliases',600),
  taxon:value(get,'taxon',150),
  title:value(get,'title',150),
  note:value(get,'note',6000),
  rawLinks:[...form.getAll('link'),...form.getAll('links')],
  sourceKind:value(get,'sourceKind',20),
  sourceDetail:value(get,'sourceDetail',300),
 });
}

function readSubmissionReviewFields(input){
 const check=(field,max)=>{
  const val=input[field];
  if(val===undefined)return '';
  if(typeof val!=='string'||val.trim().length>max)throw fail('资料字段过长或格式不正确');
  return val.trim();
 };
 const rawLinks=Array.isArray(input.links)?input.links:(typeof input.link==='string'?[input.link]:[]);
 const aliasesVal=Array.isArray(input.aliases)?input.aliases:check('aliases',600);
 if(Array.isArray(input.aliases)&&input.aliases.some(v=>typeof v!=='string'||v.trim().length>150))throw fail('资料字段过长或格式不正确');
 return normalizeMaterialInput({
  chineseName:check('chineseName',150),
  latinName:check('latinName',150),
  aliases:aliasesVal,
  taxon:check('taxon',150),
  title:check('title',150),
  note:check('note',6000),
  rawLinks,
  sourceKind:'',
  sourceDetail:check('sourceDetail',300),
 });
}

async function parseAttachmentFile(file){
 if(typeof file==='string'||!file.size)throw fail('附件为空或格式无效');
 if(file.size>5*MiB)throw fail('单个附件最多 5 MiB',413);
 const filename=file.name.replace(/[\x00-\x1f\x7f/\\]/g,'_').slice(-150)||'attachment';
 const bytes=Buffer.from(await file.arrayBuffer());
 const ext=extname(filename).toLowerCase();
 let mime=imageMime(bytes),excerpt='';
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
 return {filename,mime,bytes,excerpt};
}

async function readAttachment(form){
 const files=form.getAll('attachment').filter(file=>typeof file==='string'||file.size||file.name);
 if(!files.length)return null;
 if(files.length!==1)throw fail('每次请求上传一个附件');
 return parseAttachmentFile(files[0]);
}

async function readAttachments(form,limit=maxSubmissionAttachments){
 const files=form.getAll('attachment').filter(file=>typeof file==='string'||file.size||file.name);
 if(files.length>limit)throw fail('每次最多上传 '+limit+' 份附件');
 const parsed=[];
 for(const file of files)parsed.push(await parseAttachmentFile(file));
 return parsed;
}

function buildSubmissionChanges(submitted,approved){
 const diffs=[];
 const compare=(field,label,before,after)=>{
  const left=before||'',right=after||'';
  if(left!==right)diffs.push({field,label,before:left,after:right});
 };
 compare('chineseName','中文正式名',submitted.chineseName,approved.chineseName);
 compare('aliases','别名',submitted.aliases.join('、'),approved.aliases.join('、'));
 compare('latinName','拉丁／英文名',submitted.latinName,approved.latinName);
 compare('title','资料标题',submitted.title,approved.title);
 compare('sourceDetail','出处说明',submitted.sourceDetail,approved.sourceDetail);
 compare('links','来源链接',submitted.links.join('\n'),approved.links.join('\n'));
 compare('note','资料正文或摘录',submitted.note,approved.note);
 compare('attachments','附件',submitted.attachments.join('、'),approved.attachments.join('、'));
 return diffs;
}

function attachmentResponse(row){
 const disposition=row.mime.startsWith('image/')?'inline':'attachment';
 return new Response(row.attachment,{headers:{
  'Content-Type':row.mime,'Content-Disposition':disposition+"; filename*=UTF-8''"+encodeURIComponent(row.filename).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16)),
  'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",
 }});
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
 CREATE INDEX IF NOT EXISTS library_material_names_search ON library_material_names(name_key,material_id);
 CREATE TABLE IF NOT EXISTS library_material_links(
  material_id TEXT NOT NULL REFERENCES library_materials(id) ON DELETE CASCADE,
  position INTEGER NOT NULL, url TEXT NOT NULL,
  PRIMARY KEY(material_id,position)
 );
 CREATE INDEX IF NOT EXISTS library_material_links_url ON library_material_links(material_id,url);
 CREATE TABLE IF NOT EXISTS library_material_attachments(
  id TEXT PRIMARY KEY, material_id TEXT NOT NULL REFERENCES library_materials(id) ON DELETE CASCADE,
  filename TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, attachment BLOB NOT NULL, excerpt TEXT NOT NULL
 );
 CREATE INDEX IF NOT EXISTS library_material_attachments_parent ON library_material_attachments(material_id);
 CREATE TABLE IF NOT EXISTS library_source_labels(
  material_id TEXT PRIMARY KEY REFERENCES library_materials(id) ON DELETE CASCADE,kind TEXT NOT NULL,detail TEXT NOT NULL
 );
 CREATE TABLE IF NOT EXISTS library_learned_sources(
  material_id TEXT NOT NULL REFERENCES library_materials(id) ON DELETE CASCADE,
  url TEXT NOT NULL, note TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(material_id,url)
 );
 CREATE TABLE IF NOT EXISTS library_book_figures(
  id TEXT PRIMARY KEY, material_id TEXT NOT NULL, url TEXT NOT NULL, taxon_key TEXT NOT NULL,
  page INTEGER, mime TEXT NOT NULL, bytes BLOB NOT NULL,
  FOREIGN KEY(material_id,url) REFERENCES library_learned_sources(material_id,url) ON DELETE CASCADE
 );
 CREATE INDEX IF NOT EXISTS library_book_figure_taxon ON library_book_figures(taxon_key);
 CREATE INDEX IF NOT EXISTS library_book_figure_source ON library_book_figures(material_id,url);
 CREATE TABLE IF NOT EXISTS library_edit_requests(
  id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  material_id TEXT NOT NULL REFERENCES library_materials(id) ON DELETE CASCADE,
  base_revision TEXT NOT NULL, changes TEXT NOT NULL, reason TEXT NOT NULL,
  status TEXT NOT NULL, created INTEGER NOT NULL, reviewed INTEGER
 );
 CREATE INDEX IF NOT EXISTS library_edit_queue ON library_edit_requests(status,created DESC);
 CREATE TABLE IF NOT EXISTS library_submissions(
  id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL, published_material_id TEXT REFERENCES library_materials(id) ON DELETE SET NULL,
  taxon TEXT NOT NULL, chinese_name TEXT NOT NULL, latin_name TEXT NOT NULL, aliases TEXT NOT NULL,
  title TEXT NOT NULL, source_detail TEXT NOT NULL, links TEXT NOT NULL, note TEXT NOT NULL,
  reject_reason TEXT NOT NULL DEFAULT '', admin_modified INTEGER NOT NULL DEFAULT 0,
  admin_changes TEXT NOT NULL DEFAULT '[]', reviewed_by TEXT,
  created INTEGER NOT NULL, updated INTEGER NOT NULL, reviewed INTEGER
 );
 CREATE INDEX IF NOT EXISTS library_submissions_owner ON library_submissions(owner,updated DESC,id DESC);
 CREATE INDEX IF NOT EXISTS library_submissions_status ON library_submissions(status,updated DESC,id DESC);
 CREATE TABLE IF NOT EXISTS library_submission_attachments(
  id TEXT PRIMARY KEY, submission_id TEXT NOT NULL REFERENCES library_submissions(id) ON DELETE CASCADE,
  filename TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, attachment BLOB NOT NULL, excerpt TEXT NOT NULL
 );
 CREATE INDEX IF NOT EXISTS library_submission_attachments_parent ON library_submission_attachments(submission_id);`);
 const admin=sql.prepare('SELECT 1 FROM material_admins WHERE owner=?');
 const recent=sql.prepare(`SELECT ${columns} FROM library_materials WHERE id NOT IN (SELECT material_id FROM library_source_labels WHERE kind='book') ORDER BY created DESC,id DESC LIMIT 31 OFFSET ?`);
 const recentBooks=sql.prepare(`SELECT ${columns} FROM library_materials WHERE id IN (SELECT material_id FROM library_source_labels WHERE kind='book') ORDER BY created DESC,id DESC LIMIT 31 OFFSET ?`);
 const matched=sql.prepare(`SELECT ${columns},excerpt FROM library_materials
  WHERE id IN (SELECT id FROM library_materials WHERE taxon_key=?
   UNION SELECT material_id FROM library_material_names WHERE name_key=?)
  ORDER BY created DESC,id DESC LIMIT 12`);
 const readNames=sql.prepare('SELECT kind,name FROM library_material_names WHERE material_id=? ORDER BY position');
 const stored=sql.prepare(`SELECT filename,mime,attachment FROM library_material_attachments WHERE id=?
  UNION ALL SELECT filename,mime,attachment FROM library_materials WHERE id=? AND size>0`);
 const attachmentInfo=sql.prepare('SELECT id,filename,mime,size FROM library_material_attachments WHERE material_id=? ORDER BY rowid');
 const excerpts=sql.prepare("SELECT substr(excerpt,1,400) AS excerpt FROM library_material_attachments WHERE material_id=? AND excerpt<>'' ORDER BY rowid DESC LIMIT 4");
 const firstAttachment=sql.prepare('SELECT id FROM library_material_attachments WHERE material_id=? ORDER BY rowid LIMIT 1');
 const current=sql.prepare(`SELECT ${columns} FROM library_materials WHERE id=?`);
 const update=sql.prepare('UPDATE library_materials SET taxon_key=?,taxon=?,title=?,note=?,link=? WHERE id=?');
 const resetNames=sql.prepare('DELETE FROM library_material_names WHERE material_id=?');
 const readLinks=sql.prepare('SELECT url FROM library_material_links WHERE material_id=? ORDER BY position');
 const resetLinks=sql.prepare('DELETE FROM library_material_links WHERE material_id=?');
 const insertLink=sql.prepare('INSERT INTO library_material_links VALUES (?,?,?)');
 const removeAttachment=sql.prepare('DELETE FROM library_material_attachments WHERE id=? AND material_id=?');
 const clearLegacy=sql.prepare("UPDATE library_materials SET filename='',mime='',size=0,attachment=NULL,excerpt='' WHERE id=?");
 const insertAttachment=sql.prepare('INSERT INTO library_material_attachments VALUES (?,?,?,?,?,?,?)');
 const remove=sql.prepare('DELETE FROM library_materials WHERE id=?');
 const insert=sql.prepare('INSERT INTO library_materials VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
 const insertName=sql.prepare('INSERT INTO library_material_names VALUES (?,?,?,?,?)');
 const sourceLabel=sql.prepare("SELECT kind,detail FROM library_source_labels WHERE material_id=?");
 const setSourceLabel=sql.prepare("INSERT OR REPLACE INTO library_source_labels VALUES (?,?,?)");
 const learned=sql.prepare('SELECT url,note FROM library_learned_sources WHERE material_id=? ORDER BY created DESC,url LIMIT 40');
 const saveSource=sql.prepare(`INSERT INTO library_learned_sources VALUES (?,?,?,?)
  ON CONFLICT(material_id,url) DO UPDATE SET note=excluded.note,created=excluded.created`);
 const dropFigures=sql.prepare('DELETE FROM library_book_figures WHERE material_id=? AND url=?');
 const addFigure=sql.prepare('INSERT INTO library_book_figures VALUES (?,?,?,?,?,?,?)');
 const bookFigures=sql.prepare(`SELECT f.id,f.url,f.page,m.title,m.taxon FROM library_book_figures f
  JOIN library_materials m ON m.id=f.material_id AND m.taxon_key=f.taxon_key
  WHERE f.taxon_key=? ORDER BY f.rowid DESC LIMIT 4`);
 const figure=sql.prepare(`SELECT f.mime,f.bytes FROM library_book_figures f
  JOIN library_materials m ON m.id=f.material_id AND m.taxon_key=f.taxon_key WHERE f.id=?`);
 const dropSource=sql.prepare('DELETE FROM library_learned_sources WHERE material_id=? AND url=?');
 const findRequest=sql.prepare('SELECT * FROM library_edit_requests WHERE id=?');
 const pending=sql.prepare(`SELECT r.id,r.material_id,r.changes,r.reason,r.created,u.username,m.title,m.note,m.link
  FROM library_edit_requests r JOIN users u ON u.id=r.owner JOIN library_materials m ON m.id=r.material_id
  WHERE r.status='pending' ORDER BY r.created DESC,r.id LIMIT 31 OFFSET ?`);
 const submitted=sql.prepare(`SELECT r.id,r.changes,r.status,r.created,m.title FROM library_edit_requests r
  JOIN library_materials m ON m.id=r.material_id WHERE r.owner=? ORDER BY r.created DESC,r.id LIMIT 30`);
 const addRequest=sql.prepare("INSERT INTO library_edit_requests VALUES (?,?,?,?,?,?,'pending',?,NULL)");
 const decide=sql.prepare('UPDATE library_edit_requests SET status=?,reviewed=? WHERE id=?');
 const applyEdits=sql.prepare('UPDATE library_materials SET title=?,note=?,link=? WHERE id=?');
 const clearMaterialAttachments=sql.prepare('DELETE FROM library_material_attachments WHERE material_id=?');
 const findSubmission=sql.prepare('SELECT * FROM library_submissions WHERE id=?');
 const insertSubmission=sql.prepare("INSERT INTO library_submissions VALUES (?,?,'pending',NULL,?,?,?,?,?,?,?,?,'',0,'[]',NULL,?,?,NULL)");
 const updateSubmissionDraft=sql.prepare("UPDATE library_submissions SET status='pending',taxon=?,chinese_name=?,latin_name=?,aliases=?,title=?,source_detail=?,links=?,note=?,reject_reason='',admin_modified=0,admin_changes='[]',reviewed_by=NULL,updated=?,reviewed=NULL WHERE id=?");
 const updateSubmissionApproved=sql.prepare("UPDATE library_submissions SET status='approved',published_material_id=?,taxon=?,chinese_name=?,latin_name=?,aliases=?,title=?,source_detail=?,links=?,note=?,reject_reason='',admin_modified=?,admin_changes=?,reviewed_by=?,updated=?,reviewed=? WHERE id=?");
 const rejectSubmissionRow=sql.prepare("UPDATE library_submissions SET status='rejected',reject_reason=?,admin_modified=0,admin_changes='[]',reviewed_by=?,updated=?,reviewed=? WHERE id=?");
 const countPendingSubmissions=sql.prepare("SELECT COUNT(*) AS count FROM library_submissions WHERE owner=? AND status='pending'");
 const mySubmissionsAll=sql.prepare('SELECT * FROM library_submissions WHERE owner=? ORDER BY updated DESC,created DESC,id DESC LIMIT 31 OFFSET ?');
 const mySubmissionsByStatus=sql.prepare('SELECT * FROM library_submissions WHERE owner=? AND status=? ORDER BY updated DESC,created DESC,id DESC LIMIT 31 OFFSET ?');
 const pendingSubmissions=sql.prepare(`SELECT s.*,u.username FROM library_submissions s
  JOIN users u ON u.id=s.owner WHERE s.status='pending' ORDER BY s.updated DESC,s.created DESC,s.id DESC LIMIT 31 OFFSET ?`);
 const removeSubmissionRow=sql.prepare('DELETE FROM library_submissions WHERE id=?');
 const submissionAttachmentRows=sql.prepare('SELECT id,filename,mime,size,attachment,excerpt FROM library_submission_attachments WHERE submission_id=? ORDER BY rowid');
 const submissionAttachmentInfo=sql.prepare('SELECT id,filename,mime,size FROM library_submission_attachments WHERE submission_id=? ORDER BY rowid');
 const insertSubmissionAttachment=sql.prepare('INSERT INTO library_submission_attachments VALUES (?,?,?,?,?,?,?)');
 const removeSubmissionAttachment=sql.prepare('DELETE FROM library_submission_attachments WHERE id=? AND submission_id=?');
 const storedSubmissionAttachment=sql.prepare(`SELECT a.filename,a.mime,a.attachment,s.owner
  FROM library_submission_attachments a JOIN library_submissions s ON s.id=a.submission_id WHERE a.id=?`);
 const reviewFields=['title','note','link'];
 const revision=row=>createHash('sha256').update(JSON.stringify(reviewFields.map(field=>row[field]))).digest('hex');
 function attachments(row){
  const entries=attachmentInfo.all(row.id);
  if(row.filename)entries.unshift(row);
  return entries.map(({id,filename,mime,size})=>({id,filename,size,file:filePath(id),image:mime.startsWith('image/')}));
 }
 function materialLinks(row){
  const list=readLinks.all(row.id).map(entry=>entry.url).filter(Boolean);
  return list.length?list:(row.link?[row.link]:[]);
 }
 function expose({mime,...row}){
  const names=readNames.all(row.id),files=attachments({...row,mime}),first=files[0],label=sourceLabel.get(row.id),links=materialLinks(row);
  return {...row,link:links[0]||'',links,chineseName:names.find(name=>name.kind==='chineseName')?.name||'',
   latinName:names.find(name=>name.kind==='latinName')?.name||'',
   aliases:names.filter(name=>name.kind==='alias').map(name=>name.name),
   sourceKind:label?.kind||'',sourceDetail:label?.detail||'',learned:learned.all(row.id),revision:revision(row),attachments:files,filename:first?.filename||'',
   size:first?.size||0,file:first?.file||null,image:first?.image||false};
 }
 function saveNames(id,names){
  resetNames.run(id);
  names.forEach(({kind,name},position)=>insertName.run(id,position,kind,name,key(name)));
 }
 function saveLinks(id,links){
  resetLinks.run(id);
  links.forEach((url,position)=>insertLink.run(id,position,url));
 }
 function saveAttachment(id,materialId,file){
  insertAttachment.run(id,materialId,file.filename,file.mime,file.bytes.length,file.bytes,file.excerpt);
 }
 function submissionFiles(submissionId){
  return submissionAttachmentInfo.all(submissionId).map(({id,filename,mime,size})=>({id,filename,size,file:submissionFilePath(id),image:mime.startsWith('image/')}));
 }
 function exposeSubmission(row){
  const links=JSON.parse(row.links||'[]'),aliases=JSON.parse(row.aliases||'[]'),changes=JSON.parse(row.admin_changes||'[]');
  return {
   id:row.id,
   status:row.status,
   hasPublished:Boolean(row.published_material_id),
   publishedMaterialId:row.published_material_id||null,
   taxon:row.taxon,
   chineseName:row.chinese_name,
   latinName:row.latin_name,
   aliases,
   title:row.title,
   sourceDetail:row.source_detail,
   links,
   link:links[0]||'',
   note:row.note,
   rejectReason:row.reject_reason||'',
   adminModified:Boolean(row.admin_modified),
   adminChanges:changes,
   attachments:submissionFiles(row.id),
   created:row.created,
   updated:row.updated,
   reviewed:row.reviewed,
   ...(row.username?{username:row.username}:{}),
  };
 }
 function parseRemovals(list){
  const removals=new Set(list);
  if([...removals].some(value=>typeof value!=='string'||!/^[a-f0-9-]{36}$/.test(value)))throw fail('附件编号无效');
  return removals;
 }
 function atomic(write){
  sql.exec('BEGIN IMMEDIATE');
  try{
   const result=write();
   sql.exec('COMMIT');
   return result;
  }catch(error){sql.exec('ROLLBACK');throw error}
 }
 function collectedText(row){
  return [row.note,row.excerpt,...excerpts.all(row.id).map(item=>item.excerpt)].filter(Boolean).join('\n');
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
  get:id=>{const row=current.get(id);return row?{...row,sourceKind:sourceLabel.get(id)?.kind||''}:null},
  addSource(id,url,note,figures=[]){
   atomic(()=>{
    const row=current.get(id);
    if(!row)throw fail('资料不存在',404);
    const existing=learned.all(id);
    if(existing.length>=40&&!existing.some(item=>item.url===url))throw fail('每条资料可保存 40 个已整理来源',409);
    saveSource.run(id,url,note,now());
    dropFigures.run(id,url);
    for(const image of figures.slice(0,3)){
     if(image.bytes.length>2*MiB||!['image/jpeg','image/png'].includes(image.mime)||imageMime(image.bytes)!==image.mime)continue;
     addFigure.run(randomUUID(),id,url,key(row.taxon),image.page||null,image.mime,image.bytes);
    }
   });
  },
  bookPhotos(name){
   if(!name)return [];
   return bookFigures.all(key(name)).map(row=>({
    id:row.id,src:'/plant-id/api/book-image/'+row.id,
    source:/^https?:\/\//i.test(row.url)?(row.page?row.url.split('#')[0]+'#page='+row.page:row.url):'',
    scientificName:row.taxon,attribution:row.title+(row.page?' · PDF 第 '+row.page+' 页':''),
   }));
  },
  bookImage:id=>figure.get(id),
  removeSource(id,url){
   atomic(()=>{
    const row=current.get(id);
    if(!row||!Number(dropSource.run(id,url).changes))throw fail('来源不存在',404);
    if(!row.note&&!row.link&&!sourceLabel.get(id)?.detail&&!attachments(row).length&&!learned.all(id).length)throw fail('请至少保留正文、来源或附件',409);
   });
  },
  requestEdit(id,owner,input){
   const row=current.get(id);
   if(!row)throw fail('资料不存在',404);
   if(input.revision!==revision(row))throw fail('资料已更新，请刷新后重新提交',409);
   const reason=typeof input.reason==='string'?input.reason.trim():'';
   if(!reason||reason.length>1000)throw fail('请填写修改理由或出处，最多 1000 字');
   const changes={};
   for(const [field,max] of [['title',150],['note',6000],['link',2048]]){
    if(!Object.hasOwn(input,field))continue;
    if(typeof input[field]!=='string'||input[field].trim().length>max)throw fail('修改内容格式无效');
    let value=input[field].trim();
    if(field==='title'&&!value)throw fail('资料标题不能为空');
    if(field==='link'&&value){
     let url;
     try{url=new URL(value)}catch{throw fail('来源链接无效')}
     if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw fail('来源链接无效');
     value=url.href;
    }
    if(value!==row[field])changes[field]=value;
   }
   if(!Object.keys(changes).length)throw fail('请填写实际要修改的内容');
   const requestId=randomUUID();
   addRequest.run(requestId,owner,id,revision(row),JSON.stringify(changes),reason,now());
   return requestId;
  },
  myRequests:owner=>submitted.all(owner).map(row=>({...row,changes:JSON.parse(row.changes)})),
  reviewQueue(offset){
   const rows=pending.all(offset);
   return {items:rows.slice(0,30).map(row=>({...row,changes:JSON.parse(row.changes)})),more:rows.length>30};
  },
  review(id,approve){
   return atomic(()=>{
    const request=findRequest.get(id);
    if(!request)throw fail('修改请求不存在',404);
    if(request.status!=='pending')throw fail('修改请求已处理',409);
    if(approve){
     const row=current.get(request.material_id);
     if(revision(row)!==request.base_revision)throw fail('资料已变化，请驳回并让玩家重新提交',409);
     const changes=JSON.parse(request.changes),edited={...row,...changes};
     if(!edited.note&&!edited.link&&!sourceLabel.get(row.id)?.detail&&!attachments(row).length&&!learned.all(row.id).length)throw fail('请至少保留正文、来源或附件',409);
     applyEdits.run(edited.title,edited.note,edited.link,row.id);
     if(Object.hasOwn(changes,'link'))saveLinks(row.id,edited.link?[edited.link]:[]);
    }
    decide.run(approve?'approved':'rejected',now(),id);
   });
  },
  list(offset,kind=''){
   const rows=(kind==='book'?recentBooks:recent).all(offset);
   return {items:rows.slice(0,30).map(expose),more:rows.length>30};
  },
  async save(form,authorize,id){
   const item=readMaterial(form),file=await readAttachment(form);
   const pendingBookUpload=item.sourceKind==='book'&&form.get('pendingBookUpload')==='1';
   const removals=new Set(form.getAll('removeAttachment'));
   if([...removals].some(value=>typeof value!=='string'||!/^[a-f0-9-]{36}$/.test(value)))throw fail('附件编号无效');
   authorize();
   return atomic(()=>{
    const row=id?current.get(id):null;
    if(id&&!row)throw fail('资料不存在',404);
   const kept=row&&!item.note&&!item.link&&!file&&attachments(row).some(file=>!removals.has(file.id));
    if(!item.note&&!item.link&&!item.sourceDetail&&!file&&!kept&&!pendingBookUpload&&!(row&&learned.all(id).length))throw fail('请填写正文、出处、链接或上传附件');
    const materialId=id||randomUUID();
    if(row){
     update.run(key(item.taxon),item.taxon,item.title,item.note,item.link,id);
     for(const attachmentId of removals){
      if(attachmentId===id&&row.filename)clearLegacy.run(id);
      else removeAttachment.run(attachmentId,id);
     }
    }else insert.run(materialId,key(item.taxon),item.taxon,item.title,item.note,item.link,'','',0,null,'',now());
    saveNames(materialId,item.names);
    saveLinks(materialId,item.links);
    if(!row||form.has('sourceKind')||form.has('sourceDetail'))setSourceLabel.run(materialId,item.sourceKind,item.sourceDetail);
    if(file)saveAttachment(id?randomUUID():materialId,materialId,file);
    return materialId;
   });
  },
  async append(id,form,authorize){
   const file=await readAttachment(form);
   if(!file)throw fail('请选择要上传的附件');
   authorize();
   if(!current.get(id))throw fail('资料不存在',404);
   const attachmentId=randomUUID();
   saveAttachment(attachmentId,id,file);
   return attachmentId;
  },
  remove:id=>Number(remove.run(id).changes)>0,
  async saveSubmission(owner,form,authorize,id=null){
   const item=readMaterial(form);
   if(item.sourceKind)throw fail('普通用户仅支持上传植物资料');
   const file=await readAttachment(form);
   const removals=parseRemovals(form.getAll('removeAttachment'));
   authorize();
   return atomic(()=>{
    const row=id?findSubmission.get(id):null;
    if(id&&!row)throw fail('投稿资料不存在',404);
    if(row&&row.owner!==owner)throw fail('无权修改这条资料',403);
    if(!row&&countPendingSubmissions.get(owner).count>=maxPendingSubmissions){
     throw fail('待审核资料数量已达上限（'+maxPendingSubmissions+' 条），请等待审核或修改已有待审核资料',409);
    }
    const existingAttachments=row?submissionAttachmentInfo.all(id):[];
    const keptAttachments=existingAttachments.filter(entry=>!removals.has(entry.id));
    if(keptAttachments.length+(file?1:0)>maxSubmissionAttachments)throw fail('每条资料最多上传 '+maxSubmissionAttachments+' 份附件');
    if(!item.note&&!item.link&&!item.sourceDetail&&!file&&!keptAttachments.length)throw fail('请填写正文、出处、链接或上传附件');
    const submissionId=id||randomUUID();
    const timestamp=now();
    if(row){
     updateSubmissionDraft.run(
      item.taxon,item.chineseName,item.latinName,JSON.stringify(item.aliases),
      item.title,item.sourceDetail,JSON.stringify(item.links),item.note,timestamp,submissionId,
     );
     for(const attachmentId of removals)removeSubmissionAttachment.run(attachmentId,submissionId);
    }else{
     insertSubmission.run(
      submissionId,owner,item.taxon,item.chineseName,item.latinName,JSON.stringify(item.aliases),
      item.title,item.sourceDetail,JSON.stringify(item.links),item.note,timestamp,timestamp,
     );
    }
    if(file)insertSubmissionAttachment.run(randomUUID(),submissionId,file.filename,file.mime,file.bytes.length,file.bytes,file.excerpt);
    return submissionId;
   });
  },
  async appendSubmission(id,owner,form,authorize){
   const file=await readAttachment(form);
   if(!file)throw fail('请选择要上传的附件');
   authorize();
   return atomic(()=>{
    const row=findSubmission.get(id);
    if(!row)throw fail('投稿资料不存在',404);
    if(row.owner!==owner)throw fail('无权修改这条资料',403);
    if(submissionAttachmentInfo.all(id).length>=maxSubmissionAttachments)throw fail('每条资料最多上传 '+maxSubmissionAttachments+' 份附件');
    const attachmentId=randomUUID();
    insertSubmissionAttachment.run(attachmentId,id,file.filename,file.mime,file.bytes.length,file.bytes,file.excerpt);
    return attachmentId;
   });
  },
  removeSubmission(id,owner){
   return atomic(()=>{
    const row=findSubmission.get(id);
    if(!row)return false;
    if(row.owner!==owner)throw fail('无权删除这条资料',403);
    if(row.published_material_id)throw fail('已入选资料库的投稿不能直接删除，可修改后重新提交审核',409);
    return Number(removeSubmissionRow.run(id).changes)>0;
   });
  },
  mySubmissions(owner,{status='',offset=0}={}){
   if(status&&!['pending','approved','rejected'].includes(status))throw fail('审核状态筛选无效');
   const rows=status?mySubmissionsByStatus.all(owner,status,offset):mySubmissionsAll.all(owner,offset);
   return {items:rows.slice(0,30).map(exposeSubmission),more:rows.length>30};
  },
  submissionQueue(offset){
   const rows=pendingSubmissions.all(offset);
   return {items:rows.slice(0,30).map(exposeSubmission),more:rows.length>30};
  },
  async reviewSubmission(id,reviewerId,authorize,{decision,rejectReason='',form=null,edited=null}={}){
   if(!['approve','reject'].includes(decision))throw fail('审核操作无效');
   const formFields=decision==='approve'&&form?readMaterial(form):null;
   if(formFields?.sourceKind)throw fail('普通用户资料不支持设置为书籍');
   const removals=decision==='approve'?parseRemovals(form?form.getAll('removeAttachment'):(Array.isArray(edited?.removeAttachment)?edited.removeAttachment:[])):new Set();
   const addedFiles=decision==='approve'&&form?await readAttachments(form):[];
   authorize();
   return atomic(()=>{
    const row=findSubmission.get(id);
    if(!row)throw fail('投稿资料不存在',404);
    if(row.status!=='pending')throw fail('该投稿已审核处理',409);
    const timestamp=now();
    if(decision==='reject'){
     const reason=typeof rejectReason==='string'?rejectReason.trim():'';
     if(!reason||reason.length>1000)throw fail('请填写审核失败原因（最多 1000 字）');
     rejectSubmissionRow.run(reason,reviewerId,timestamp,timestamp,id);
     return {status:'rejected',publishedMaterialId:row.published_material_id||null};
    }
    const submitted={
     taxon:row.taxon,chineseName:row.chinese_name,latinName:row.latin_name,
     aliases:JSON.parse(row.aliases||'[]'),title:row.title,sourceDetail:row.source_detail,
     links:JSON.parse(row.links||'[]'),note:row.note,
    };
    const beforeAttachments=submissionAttachmentRows.all(id);
    const keptAttachments=beforeAttachments.filter(entry=>!removals.has(entry.id));
    const totalAttachments=keptAttachments.length+addedFiles.length;
    if(totalAttachments>maxSubmissionAttachments)throw fail('每条资料最多上传 '+maxSubmissionAttachments+' 份附件');
    const finalItem=formFields||(edited?readSubmissionReviewFields({...submitted,...edited}):normalizeMaterialInput({
     chineseName:submitted.chineseName,latinName:submitted.latinName,aliases:submitted.aliases,
     taxon:submitted.taxon,title:submitted.title,note:submitted.note,rawLinks:submitted.links,
     sourceDetail:submitted.sourceDetail,
    }));
    if(!finalItem.note&&!finalItem.link&&!finalItem.sourceDetail&&!totalAttachments){
     throw fail('请填写正文、出处、链接或保留至少一份附件');
    }
    for(const attachmentId of removals)removeSubmissionAttachment.run(attachmentId,id);
    for(const file of addedFiles){
     insertSubmissionAttachment.run(randomUUID(),id,file.filename,file.mime,file.bytes.length,file.bytes,file.excerpt);
    }
    const finalAttachments=submissionAttachmentRows.all(id);
    const adminChanges=buildSubmissionChanges(
     {...submitted,attachments:beforeAttachments.map(entry=>entry.filename)},
     {...finalItem,attachments:finalAttachments.map(entry=>entry.filename)},
    );
    const existingPublished=row.published_material_id&&current.get(row.published_material_id)?row.published_material_id:null;
    const publishedId=existingPublished||randomUUID();
    if(existingPublished){
     update.run(key(finalItem.taxon),finalItem.taxon,finalItem.title,finalItem.note,finalItem.link,publishedId);
     clearLegacy.run(publishedId);
     clearMaterialAttachments.run(publishedId);
    }else{
     insert.run(publishedId,key(finalItem.taxon),finalItem.taxon,finalItem.title,finalItem.note,finalItem.link,'','',0,null,'',timestamp);
    }
    saveNames(publishedId,finalItem.names);
    saveLinks(publishedId,finalItem.links);
    setSourceLabel.run(publishedId,'',finalItem.sourceDetail);
    for(const file of finalAttachments){
     insertAttachment.run(randomUUID(),publishedId,file.filename,file.mime,file.size,file.attachment,file.excerpt);
    }
    updateSubmissionApproved.run(
     publishedId,finalItem.taxon,finalItem.chineseName,finalItem.latinName,JSON.stringify(finalItem.aliases),
     finalItem.title,finalItem.sourceDetail,JSON.stringify(finalItem.links),finalItem.note,
     adminChanges.length?1:0,JSON.stringify(adminChanges),reviewerId,timestamp,timestamp,id,
    );
    return {status:'approved',publishedMaterialId:publishedId,adminModified:adminChanges.length>0,adminChanges};
   });
  },
  submissionFile(id,viewerId){
   if(!viewerId)return null;
   const row=storedSubmissionAttachment.get(id);
   if(!row)return null;
   if(row.owner!==viewerId&&!admin.get(viewerId))throw fail('无权查看未公开投稿附件',403);
   return attachmentResponse(row);
  },
  matches:names=>search(names).map(({excerpt,...row})=>({...expose(row),note:collectedText({...row,excerpt}).slice(0,1000)})),
  evidence:names=>search(names).flatMap(row=>{
   const text=collectedText(row).slice(0,1500);
   const fileId=row.filename?row.id:firstAttachment.get(row.id)?.id;
   const sources=learned.all(row.id).slice(0,3).map(source=>({kind:'admin-learned',title:row.title+' · 来源整理',taxon:row.taxon,text:source.note.slice(0,800),url:source.url}));
   if(text)sources.unshift({kind:'admin-material',title:row.title,taxon:row.taxon,text,
    url:materialLinks(row)[0]||(fileId?filePath(fileId):'')});
   return sources;
  }).slice(0,4),
  file(id){
   const row=stored.get(id,id);
   if(!row)return null;
   return attachmentResponse(row);
  },
 };
}
