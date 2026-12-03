import {randomUUID} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve,sep} from 'node:path';
import {findKnowledge} from './knowledge.mjs';
import {downloadBook} from './material-sources.mjs';
import {indexPdfPages,extractBookFigures} from './book-source.mjs';
import {summarizeMaterial} from './model.mjs';

const fold=value=>value.normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
export function createBookIndex(sql,{materials,config,fetchImpl,now,download=downloadBook,uploadDirectory}={}){
 sql.exec(`CREATE TABLE IF NOT EXISTS library_books(
  id TEXT PRIMARY KEY, material_id TEXT NOT NULL REFERENCES library_materials(id) ON DELETE CASCADE,
  url TEXT NOT NULL,local_path TEXT NOT NULL DEFAULT '',status TEXT NOT NULL,created INTEGER NOT NULL,total INTEGER NOT NULL DEFAULT 0,
  processed INTEGER NOT NULL DEFAULT 0,readable INTEGER NOT NULL DEFAULT 0,message TEXT NOT NULL DEFAULT ''
 );
 CREATE INDEX IF NOT EXISTS library_books_status ON library_books(status,created);
 CREATE INDEX IF NOT EXISTS library_books_source ON library_books(material_id,url);
 CREATE TABLE IF NOT EXISTS library_book_pages(
  book_id TEXT NOT NULL REFERENCES library_books(id) ON DELETE CASCADE,
  page INTEGER NOT NULL,body TEXT NOT NULL, UNIQUE(book_id,page)
 );
 CREATE VIRTUAL TABLE IF NOT EXISTS library_book_search USING fts5(body,content='library_book_pages',content_rowid='rowid',tokenize='trigram');
 CREATE TRIGGER IF NOT EXISTS library_book_page_insert AFTER INSERT ON library_book_pages BEGIN
  INSERT INTO library_book_search(rowid,body) VALUES(new.rowid,new.body);
 END;
 CREATE TRIGGER IF NOT EXISTS library_book_page_delete AFTER DELETE ON library_book_pages BEGIN
  INSERT INTO library_book_search(library_book_search,rowid,body) VALUES('delete',old.rowid,old.body);
 END;`);
 if(!sql.prepare('PRAGMA table_info(library_books)').all().some(column=>column.name==='local_path')){
  sql.exec("ALTER TABLE library_books ADD COLUMN local_path TEXT NOT NULL DEFAULT ''");
 }
 const byId=sql.prepare('SELECT * FROM library_books WHERE id=?');
 const existing=sql.prepare("SELECT id FROM library_books WHERE material_id=? AND url=? AND status IN ('queued','reading') ORDER BY created DESC LIMIT 1");
 const next=sql.prepare("SELECT * FROM library_books WHERE status IN ('queued','reading') ORDER BY created,id LIMIT 1");
 const add=sql.prepare("INSERT INTO library_books(id,material_id,url,local_path,status,created) VALUES (?,?,?,?,'queued',?)");
 const status=sql.prepare("UPDATE library_books SET status=?,message=? WHERE id=?");
 const clearPath=sql.prepare("UPDATE library_books SET local_path='' WHERE id=?");
 const start=sql.prepare("UPDATE library_books SET total=?,processed=0,readable=0 WHERE id=?");
 const progress=sql.prepare("UPDATE library_books SET processed=?,readable=readable+? WHERE id=?");
 const clearPages=sql.prepare('DELETE FROM library_book_pages WHERE book_id=?');
 const addPage=sql.prepare('INSERT INTO library_book_pages VALUES(?,?,?)');
 const older=sql.prepare("DELETE FROM library_books WHERE material_id=? AND url=? AND id<>? AND status IN ('ready','failed')");
 const bySource=sql.prepare('SELECT id,local_path FROM library_books WHERE material_id=? AND url=?');
 const cancel=sql.prepare('DELETE FROM library_books WHERE material_id=? AND url=?');
 const activeLocalPaths=sql.prepare("SELECT local_path FROM library_books WHERE local_path<>'' AND status IN ('queued','reading')");
 const recent=sql.prepare(`SELECT b.*,m.title FROM library_books b JOIN library_materials m ON m.id=b.material_id
  ORDER BY b.created DESC,b.id DESC LIMIT 40`);
 const relevant=sql.prepare(`SELECT page,body FROM library_book_pages WHERE book_id=? AND instr(lower(body),?)>0 ORDER BY page LIMIT 16`);
 const fts=sql.prepare(`SELECT p.page,p.body,b.url,m.title FROM library_book_search
  JOIN library_book_pages p ON p.rowid=library_book_search.rowid JOIN library_books b ON b.id=p.book_id
  JOIN library_materials m ON m.id=b.material_id
  WHERE library_book_search MATCH ? AND b.status='ready' ORDER BY rank LIMIT 4`);
 const short=sql.prepare(`SELECT p.page,p.body,b.url,m.title FROM library_book_pages p
  JOIN library_books b ON b.id=p.book_id JOIN library_materials m ON m.id=b.material_id
  WHERE b.status='ready' AND instr(p.body,?)>0 LIMIT 4`);
 let running=null,closed=false;
 const uploadRoot=uploadDirectory?resolve(uploadDirectory):null;
 const cleanupTarget=localPath=>{
  if(!localPath)return null;
  const dir=dirname(resolve(localPath));
  return uploadRoot&&dir.startsWith(uploadRoot+sep)?dir:localPath;
 };
 function transaction(callback){
  sql.exec('BEGIN IMMEDIATE');
  try{callback();sql.exec('COMMIT')}catch(error){sql.exec('ROLLBACK');throw error}
 }
 function ensure(id,signal){
  signal.throwIfAborted();
  if(!byId.get(id))throw Error('导入任务已移除');
 }
 async function process(job,controller){
  let folder,localTarget;
  const downloadSignal=AbortSignal.any([controller.signal,AbortSignal.timeout(2*60*60*1000)]);
  let signal=downloadSignal;
  try{
   clearPages.run(job.id);
   let file=job.local_path;
   if(file){
    localTarget=cleanupTarget(file);
    status.run('reading','正在读取已上传书籍',job.id);
    if(!existsSync(file))throw Object.assign(Error('上传的书籍文件已不存在，请重新上传'),{status:422});
   }else{
    status.run('reading','正在下载或读取',job.id);
    folder=await mkdtemp(join(tmpdir(),'plant-full-book-'));
    file=join(folder,'book.pdf');
    await download(job.url,file,downloadSignal);
   }
   ensure(job.id,downloadSignal);
   signal=AbortSignal.any([controller.signal,AbortSignal.timeout(45*60*1000)]);
   ensure(job.id,signal);
   await indexPdfPages(file,{
    signal,start:total=>start.run(total,job.id),
    chunk(first,pages){
     ensure(job.id,signal);
     transaction(()=>{
      let readable=0;
      for(const [index,value] of pages.entries()){
       const body=value.normalize('NFKC').replace(/\s+/g,' ').trim();
       addPage.run(job.id,first+index,body);
       if(body)readable++;
      }
      progress.run(first+pages.length-1,readable,job.id);
     });
    },
   });
   ensure(job.id,signal);
   const current=materials.get(job.material_id);
   const row=byId.get(job.id);
   let figures=[],notice='';
   const matches=current.taxon?relevant.all(job.id,fold(current.taxon)).slice(0,8):[];
   if(matches.length&&config.key){
    try{
     const images=await extractBookFigures(file,matches.map(match=>match.page),signal);
     if(images.length){
      const result=await summarizeMaterial({config,taxon:current.taxon,book:true,images,
       text:matches.map(match=>'PDF 页 '+match.page+'\n'+match.body.slice(0,2000)).join('\n'),signal,fetchImpl});
      figures=result.figures;
     }
    }catch{notice='。参考图未整理，文字索引仍可用'}
   }
   ensure(job.id,signal);
   if(materials.get(job.material_id)?.taxon!==current.taxon)throw Error('植物名称已修改，请重新导入');
   const message='已读取 '+row.total+' 页，'+row.readable+' 页有可提取文字'+notice;
   materials.addSource(job.material_id,job.url,'整本 PDF · '+message,figures);
   if(localTarget){await rm(localTarget,{recursive:true,force:true}).catch(()=>{});localTarget=null}
   transaction(()=>{clearPath.run(job.id);status.run('ready',message,job.id);older.run(job.material_id,job.url,job.id)});
  }catch(error){
   if(!closed&&byId.get(job.id)){
    clearPages.run(job.id);
    const message=signal.reason?.name==='TimeoutError'?
     (signal===downloadSignal?'PDF 下载超过 2 小时，请检查来源后重试':'PDF 索引超过 45 分钟，请检查文件后重试'):
     error.status?error.message:'导入未完成，请确认 PDF 文件有效后重试';
    status.run('failed',message,job.id);
   }
  }finally{
   if(job.local_path&&!closed){
    clearPath.run(job.id);
    if(localTarget)await rm(localTarget,{recursive:true,force:true}).catch(()=>{});
   }
   if(folder)await rm(folder,{recursive:true,force:true}).catch(()=>{});
  }
 }
 function pump(){
  if(closed||running)return;
  const job=next.get();
  if(!job)return;
  const controller=new AbortController();
  running={job,controller};
  process(job,controller).catch(()=>{}).finally(()=>{running=null;pump()});
 }
 queueMicrotask(pump);
 return {
  enqueue(materialId,url){
   const other=existing.get(materialId,url);
   if(other)return other.id;
   const id=randomUUID();
   add.run(id,materialId,url,'',now());pump();return id;
  },
  enqueueFile(materialId,url,localPath){
   const id=randomUUID();
   add.run(id,materialId,url,localPath,now());pump();return id;
  },
  activeUploadDirs:()=>new Set(activeLocalPaths.all().map(row=>cleanupTarget(row.local_path)).filter(Boolean)),
  recent:()=>recent.all(),
  remove(materialId,url){
   const jobs=bySource.all(materialId,url);
   cancel.run(materialId,url);
   if(running?.job.material_id===materialId&&running.job.url===url)running.controller.abort();
   for(const job of jobs){
    const target=cleanupTarget(job.local_path);
    if(target)void rm(target,{recursive:true,force:true}).catch(()=>{});
   }
  },
  close(){closed=true;running?.controller.abort()},
  evidence(names){
   const rows=new Map();
   for(const value of new Set(names.filter(value=>typeof value==='string').map(fold))){
    if(value.length<2||value.length>110||!/^\p{Script=Han}{2,30}$/u.test(value)&&!findKnowledge(value))continue;
    const hits=value.length>=3?fts.all('"'+value.replaceAll('"','""')+'"'):short.all(value);
    for(const row of hits){
     const http=/^https?:\/\//i.test(row.url);
     const keyUrl=row.url.split('#')[0]+'#page='+row.page;
     const offset=Math.max(0,fold(row.body).indexOf(value)-180);
     rows.set(keyUrl,{kind:'book-page',title:row.title+' · PDF 第 '+row.page+' 页',taxon:findKnowledge(value)?.name||value,
      text:row.body.replace(/\s+/g,' ').trim().slice(offset,offset+950),url:http?keyUrl:''});
    }
    if(rows.size>=4)break;
   }
   return [...rows.values()].slice(0,4);
  },
 };
}
