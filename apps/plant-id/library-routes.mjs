import {open,rm,statfs,mkdir} from 'node:fs/promises';
import {existsSync,readdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {summarizeMaterial} from './model.mjs';
import {materialUploadLimit} from './materials.mjs';
import {sourceUrl} from './material-sources.mjs';
import {createBookIndex} from './book-index.mjs';
import {createSourceCatalog} from './source-catalog.mjs';
const bookUploadLimit=1024*1024*1024,bookUploadChunkLimit=4*1024*1024;
const uploadUrl=value=>typeof value==='string'&&/^upload:\/\/[a-f0-9-]{36}\/[^#\s]+$/i.test(value);
export function createLibraryRoutes({sql,dataDirectory,materials,config,fetchImpl,now,bookDownloader,materialSourceReader,fail,json,limit,recordId,body,account}){
 let publishing=false,learning=false;
 const bookUploadDirectory=join(dataDirectory,'book-uploads');
 const books=createBookIndex(sql,{materials,config,fetchImpl,now,download:bookDownloader,uploadDirectory:bookUploadDirectory});
 if(existsSync(bookUploadDirectory)){
  const activeBookUploads=books.activeUploadDirs();
  for(const entry of readdirSync(bookUploadDirectory,{withFileTypes:true})){
   const full=resolve(bookUploadDirectory,entry.name);
   if(!activeBookUploads.has(full))rmSync(full,{recursive:true,force:true});
  }
 }
 const bookUploads=new Map();
 const dropBookUpload=id=>{
  const session=bookUploads.get(id);
  if(!session)return;
  bookUploads.delete(id);
  void rm(session.dir,{recursive:true,force:true}).catch(()=>{});
 };
 const sourceCatalog=createSourceCatalog(sql);
 async function route({request,user,path,url,readJson}){
  function authorizeLibrary(){
   if(account(request)?.id!==user.id)throw fail('登录已失效，请重新登录',401);
   if(!materials.isAdmin(user.id))throw fail('需要资料库管理员权限',403);
  }
  if(path==='api/material-edits'){
   if(request.method==='GET')return json({items:materials.myRequests(user.id)});
   if(request.method!=='POST')throw fail('不支持此操作',405);
   limit('material-edit:'+user.id,12,60000);
   const input=await readJson();
   if(!recordId(input.materialId))throw fail('资料编号无效');
   if(account(request)?.id!==user.id)throw fail('登录已失效，请重新登录',401);
   return json({id:materials.requestEdit(input.materialId,user.id,input)},201);
  }
  if(path==='api/admin/material-edits'){
   authorizeLibrary();
   if(request.method==='GET'){
    const offset=Number(url.searchParams.get('offset')||0);
    if(!Number.isSafeInteger(offset)||offset<0)throw fail('页码无效');
    return json(materials.reviewQueue(offset));
   }
   if(request.method!=='POST')throw fail('不支持此操作',405);
   const input=await readJson();
   if(!recordId(input.id)||!['approve','reject'].includes(input.decision))throw fail('审核操作无效');
   authorizeLibrary();
   materials.review(input.id,input.decision==='approve');
   return json({ok:true});
  }
  if(path==='api/submissions'){
   if(request.method==='GET'){
    const status=url.searchParams.get('status')||'',offset=Number(url.searchParams.get('offset')||0);
    if(!Number.isSafeInteger(offset)||offset<0)throw fail('页码无效');
    return json(materials.mySubmissions(user.id,{status,offset}));
   }
   if(request.method==='DELETE'){
    const id=url.searchParams.get('id');
    if(!recordId(id))throw fail('资料编号无效');
    if(!materials.removeSubmission(id,user.id))throw fail('投稿资料不存在',404);
    return json({ok:true});
   }
   if(request.method!=='POST')throw fail('不支持此操作',405);
   const id=url.searchParams.get('id'),append=url.searchParams.get('append')==='1';
   if((id!==null||append)&&!recordId(id))throw fail('资料编号无效');
   if(!append)limit('user-submissions:'+user.id,15,60000);
   const authorizeUser=()=>{if(account(request)?.id!==user.id)throw fail('登录已失效，请重新登录',401)};
   const raw=await body(request,materialUploadLimit);
   let form;
   try{form=await new Response(raw,{headers:{'Content-Type':request.headers.get('Content-Type')||''}}).formData()}
   catch{throw fail('请用资料表单提交内容')}
   if(append)return json({id:await materials.appendSubmission(id,user.id,form,authorizeUser)},201);
   return json({id:await materials.saveSubmission(user.id,form,authorizeUser,id)},id?200:201);
  }
  if(path==='api/admin/submissions'){
   authorizeLibrary();
   if(request.method==='GET'){
    const offset=Number(url.searchParams.get('offset')||0);
    if(!Number.isSafeInteger(offset)||offset<0)throw fail('页码无效');
    return json(materials.submissionQueue(offset));
   }
   if(request.method!=='POST')throw fail('不支持此操作',405);
   const contentType=(request.headers.get('Content-Type')||'').toLowerCase();
   let id,decision,rejectReason='',form=null,edited=null;
   if(contentType.includes('multipart/form-data')){
    const raw=await body(request,materialUploadLimit);
    try{form=await new Response(raw,{headers:{'Content-Type':request.headers.get('Content-Type')||''}}).formData()}
    catch{throw fail('请用审核表单提交内容')}
    id=form.get('id');decision=form.get('decision');rejectReason=form.get('rejectReason')??'';
   }else{
    const input=await readJson();
    id=input.id;decision=input.decision;rejectReason=input.rejectReason??'';
    if(['chineseName','latinName','aliases','taxon','title','note','link','links','sourceDetail','removeAttachment'].some(k=>Object.hasOwn(input,k))){
     edited=input;
    }
   }
   if(!recordId(id)||!['approve','reject'].includes(decision))throw fail('审核操作无效');
   authorizeLibrary();
   return json({ok:true,...await materials.reviewSubmission(id,user.id,authorizeLibrary,{decision,rejectReason,form,edited})});
  }
  if(path==='api/admin/source-catalog'){
   authorizeLibrary();
   if(request.method!=='GET')throw fail('不支持此操作',405);
   const category=url.searchParams.get('category')||'',offset=Number(url.searchParams.get('offset')||0);
   if(category.length>300||!Number.isSafeInteger(offset)||offset<0)throw fail('来源筛选无效');
   return json(sourceCatalog(category,offset));
  }
  if(path==='api/admin/book-imports'&&request.method==='GET'){
   authorizeLibrary();
   return json({items:books.recent()});
  }
  if(path==='api/admin/book-uploads'){
   authorizeLibrary();
   if(request.method!=='POST')throw fail('不支持此操作',405);
   limit('book-upload-init:'+user.id,30,60000);
   const input=await readJson();
   if(!recordId(input.materialId))throw fail('书籍资料编号无效');
   const material=materials.get(input.materialId);
   if(!material)throw fail('书籍资料不存在',404);
   if(material.sourceKind!=='book')throw fail('仅支持在书籍导入中上传整本 PDF');
   const rawName=typeof input.filename==='string'?input.filename.trim():'';
   if(!rawName||rawName.length>180)throw fail('书籍文件名无效');
   if(!Number.isSafeInteger(input.size)||input.size<=0)throw fail('书籍 PDF 文件不能为空');
   if(input.size>bookUploadLimit)throw fail('书籍 PDF 文件不能超过 1 GiB',413);
   await mkdir(bookUploadDirectory,{recursive:true,mode:0o700});
   const disk=await statfs(bookUploadDirectory);
   if(disk.bavail*disk.bsize<input.size)throw fail('服务器临时存储空间不足，无法上传这份 PDF',507);
   for(const [id,item] of bookUploads)if(!item.busy&&now()-item.created>6*3600*1000)dropBookUpload(id);
   if(bookUploads.size>=8)throw fail('当前上传任务过多，请稍后重试',429);
   authorizeLibrary();
   const uploadId=randomUUID(),dir=join(bookUploadDirectory,uploadId),file=join(dir,'book.pdf');
   await mkdir(dir,{recursive:true,mode:0o700});
   const filename=rawName.replace(/[\x00-\x1f\x7f/\\]/g,'_').replace(/\.pdf$/i,'').slice(-116)+'.pdf';
   bookUploads.set(uploadId,{id:uploadId,owner:user.id,materialId:input.materialId,filename,size:input.size,received:0,dir,file,busy:false,created:now()});
   return json({uploadId,chunkSize:bookUploadChunkLimit},201);
  }
  const bookUploadMatch=/^api\/admin\/book-uploads\/([a-f0-9-]{36})(?:\/(complete))?$/.exec(path);
  if(bookUploadMatch){
   authorizeLibrary();
   const [,uploadId,action]=bookUploadMatch;
   const session=bookUploads.get(uploadId);
   if(!session)throw fail('上传会话不存在或已过期',404);
   if(session.owner!==user.id)throw fail('无权操作此上传任务',403);
   if(!action&&request.method==='GET')return json({received:session.received,size:session.size});
   if(!action&&request.method==='DELETE'){
    if(session.busy)throw fail('当前分片正在写入，请稍后取消',409);
    dropBookUpload(uploadId);
    return json({ok:true});
   }
   if(request.method!=='POST')throw fail('不支持此操作',405);
   if(action==='complete'){
    if(session.busy)throw fail('分片正在写入，请稍候',409);
    if(session.received!==session.size)throw fail('书籍文件尚未上传完整');
    if(!materials.get(session.materialId)){dropBookUpload(uploadId);throw fail('书籍资料已删除',404)}
    session.busy=true;
    try{
     const signature=Buffer.alloc(5),handle=await open(session.file,'r');
     try{await handle.read(signature,0,5,0)}finally{await handle.close()}
     authorizeLibrary();
     if(signature.toString()!=='%PDF-'){dropBookUpload(uploadId);throw fail('上传的文件不是有效的 PDF',422)}
     const sourceKey='upload://'+session.id+'/'+encodeURIComponent(session.filename);
     const id=books.enqueueFile(session.materialId,sourceKey,session.file);
     bookUploads.delete(uploadId);
     return json({queued:true,id},202);
    }finally{session.busy=false}
   }
   if(session.busy)throw fail('请按顺序上传分片',409);
   const offset=Number(url.searchParams.get('offset'));
   if(!url.searchParams.has('offset')||!Number.isSafeInteger(offset)||offset<0)throw fail('分片偏移无效');
   if(offset!==session.received)throw fail('分片顺序不一致，请重新上传',409);
   session.busy=true;
   try{
    const chunk=await body(request,bookUploadChunkLimit);
    if(account(request)?.id!==user.id||!materials.isAdmin(user.id))throw fail('登录已失效，请重新登录',401);
    if(bookUploads.get(uploadId)!==session)throw fail('上传会话已结束',404);
    if(!chunk.length)throw fail('分片数据为空');
    if(session.received+chunk.length>session.size||session.received+chunk.length>bookUploadLimit){
     dropBookUpload(uploadId);
     throw fail('上传文件超出声明大小或 1 GiB 上限',413);
    }
    if(offset===0&&(chunk.length<5||chunk.subarray(0,5).toString()!=='%PDF-')){
     dropBookUpload(uploadId);
     throw fail('上传的文件不是有效的 PDF',422);
    }
    const disk=await statfs(session.dir);
    if(disk.bavail*disk.bsize<chunk.length){dropBookUpload(uploadId);throw fail('服务器临时存储空间不足，无法继续上传',507)}
    try{
     const handle=await open(session.file,offset===0?'w':'a',0o600);
     try{await handle.writeFile(chunk)}catch(error){
      // A failed write may have appended a partial chunk; keep the acknowledged offset consistent.
      try{await handle.truncate(offset)}catch{dropBookUpload(uploadId)}
      throw error;
     }finally{await handle.close()}
    }catch(error){
     if(error.code==='ENOSPC'||error.code==='EDQUOT'){dropBookUpload(uploadId);throw fail('服务器临时存储空间不足，无法继续上传',507)}
     throw error;
    }
    session.received+=chunk.length;
    session.created=now();
    return json({received:session.received,size:session.size});
   }finally{session.busy=false}
  }
  if(path==='api/admin/material-sources'){
   authorizeLibrary();
   if(!['POST','DELETE'].includes(request.method))throw fail('不支持此操作',405);
   const input=await readJson();
   if(!recordId(input.materialId)||typeof input.url!=='string'||input.url.length>2048)throw fail('资料编号或链接格式无效');
   let source;
   if(request.method==='DELETE'&&uploadUrl(input.url))source=input.url;
   else{
    try{
     const parsed=sourceUrl(input.url),page=new URL(input.url).hash.match(/^#page=([1-9]\d{0,5})$/);
     if(page)parsed.hash='page='+page[1];
     source=parsed.href;
    }catch{throw fail('请输入可公开访问的 HTTP 或 HTTPS 来源链接')}
   }
   authorizeLibrary();
   if(request.method==='DELETE'){
    materials.removeSource(input.materialId,source);
    books.remove(input.materialId,source);
    return json({ok:true});
   }
   const material=materials.get(input.materialId);
   if(!material)throw fail('资料不存在',404);
   const parsed=new URL(source);
   if(input.fullBook===true||(!parsed.hash&&parsed.pathname.toLowerCase().endsWith('.pdf'))){
    parsed.hash='';
    return json({queued:true,id:books.enqueue(input.materialId,parsed.href)},202);
   }
   if(!config.key)throw fail('请先配置视觉模型',503);
   if(learning)throw fail('正在整理另一条来源，请稍后重试',429);
   learning=true;
   try{
    const signal=AbortSignal.any([request.signal,AbortSignal.timeout(95000)]);
    let content;
    try{content=await materialSourceReader(source,signal,{book:material.sourceKind==='book'})}
    catch(error){if(error.status)throw error;throw fail('来源暂时无法读取，请检查链接是否公开可访问',422)}
    const note=await summarizeMaterial({config,taxon:material.taxon,...content,signal,fetchImpl});
    signal.throwIfAborted();
    authorizeLibrary();
    if(materials.get(input.materialId)?.taxon!==material.taxon)throw fail('植物名称已变化，请重新整理来源',409);
    materials.addSource(input.materialId,source,typeof note==='string'?note:note.note,note.figures);
    return json({ok:true,warnings:content.warnings||[]});
   }finally{learning=false}
  }
  if(path==='api/admin/materials'){
   authorizeLibrary();
   if(request.method==='GET'){
    const offset=Number(url.searchParams.get('offset')||0);
    if(!Number.isSafeInteger(offset)||offset<0)throw fail('页码无效');
    return json(materials.list(offset,url.searchParams.get('kind')==='book'?'book':''));
   }
   const id=url.searchParams.get('id'),append=url.searchParams.get('append')==='1';
   if((id!==null||append)&&!recordId(id))throw fail('资料编号无效');
   if(!append)limit('admin-materials:'+user.id,30,60000);
   if(request.method==='POST'){
    if(publishing)throw fail('资料正在发布，请稍后重试',429);
    publishing=true;
    try{
     const raw=await body(request,materialUploadLimit);
     let form;
     try{form=await new Response(raw,{headers:{'Content-Type':request.headers.get('Content-Type')||''}}).formData()}
     catch{throw fail('请用资料表单提交内容')}
     if(append)return json({id:await materials.append(id,form,authorizeLibrary)},201);
     return json({id:await materials.save(form,authorizeLibrary,id)},id?200:201);
    }finally{publishing=false}
   }
   if(!recordId(id))throw fail('资料编号无效');
   if(!materials.remove(id))throw fail('资料不存在',404);
   for(const [uploadId,session] of bookUploads)if(session.materialId===id&&!session.busy)dropBookUpload(uploadId);
   return json({ok:true});
  }
  if(path==='api/materials'&&request.method==='GET'){
   const names=url.searchParams.getAll('name');
   if(names.length>2||names.some(name=>name.length>150))throw fail('植物名称过长或数量过多');
   return json({items:materials.matches(names)});
  }
  if(path.startsWith('api/book-image/')&&request.method==='GET'){
   limit('book-image:'+user.id,100,60000);
   const id=path.slice('api/book-image/'.length),photo=recordId(id)&&materials.bookImage(id);
   if(!photo)return json({error:'图片不存在'},404);
   return new Response(photo.bytes,{headers:{'Content-Type':photo.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  if(path.startsWith('api/material-file/')&&request.method==='GET'){
   limit('material-file:'+user.id,100,60000);
   const id=path.slice('api/material-file/'.length);
   if(!recordId(id))throw fail('附件不存在',404);
   return materials.file(id)||json({error:'附件不存在'},404);
  }
  if(path.startsWith('api/submission-file/')&&request.method==='GET'){
   limit('submission-file:'+user.id,100,60000);
   const id=path.slice('api/submission-file/'.length);
   if(!recordId(id))throw fail('附件不存在',404);
   return materials.submissionFile(id,user.id)||json({error:'附件不存在'},404);
  }
  return null;
 }
 return {books,route,close(){for(const id of [...bookUploads.keys()])dropBookUpload(id);books.close()}};
}
