import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {imageMime} from './materials.mjs';

const run=promisify(execFile);
const MiB=1024*1024;
const fail=message=>Object.assign(Error(message),{status:422});

export async function readPdfBook(bytes,page,signal){
 if(bytes.subarray(0,5).toString()!=='%PDF-')throw fail('书籍链接没有返回可读取的 PDF');
 const dir=await mkdtemp(join(tmpdir(),'plant-book-'));
 try{
  const file=join(dir,'book.pdf');
  await writeFile(file,bytes);
  const options={timeout:6500,maxBuffer:MiB,signal};
  const scope=['-f',String(page),'-l',String(page+7)];
  const {stdout}=await run('/usr/bin/pdftotext',[...scope,'-enc','UTF-8','-layout',file,'-'],options);
  const text=stdout.split('\f').map((value,index)=>value.trim()?'PDF 页 '+(page+index)+'\n'+value.trim():'').filter(Boolean).join('\n\n').slice(0,24000);
  const images=[],warnings=[];
  if(!text)warnings.push('这些页没有可提取的正文。扫描文字需要可检索的 PDF 或另行提供摘录');
  try{
   const {stdout:list}=await run('/usr/bin/pdfimages',[...scope,'-list',file],options);
   const byPage=new Map();
   for(const line of list.split('\n')){
    const match=line.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(\d+)\s+(\d+)\s/);
    if(!match)continue;
    const [,p,,type,w,h]=match;
    if(!byPage.has(Number(p)))byPage.set(Number(p),[]);
    byPage.get(Number(p)).push({type,w:Number(w),h:Number(h)});
   }
   for(const [p,sizes] of byPage){
    if(images.length>=3)break;
    if(sizes.length>20||sizes.reduce((total,{w,h})=>total+w*h,0)>10000000)continue;
    const prefix='page-'+p;
    await run('/usr/bin/pdfimages',['-f',String(p),'-l',String(p),'-png',file,join(dir,prefix)],options);
    const names=(await readdir(dir)).filter(name=>name.startsWith(prefix+'-')).sort();
    for(const [i,name] of names.entries()){
     const info=sizes[i];
     if(!info||info.type!=='image'||info.w<200||info.h<160)continue;
     const picture=await readFile(join(dir,name));
     if(picture.length>2*MiB||imageMime(picture)!=='image/png')continue;
     images.push({mime:'image/png',bytes:picture,page:p});
     if(images.length===3)break;
    }
   }
  }catch(error){
   signal.throwIfAborted();
   warnings.push(error.code==='ENOENT'?'安装 Poppler 后可提取书中图片':'部分 PDF 图片无法提取');
  }
  if(!text&&!images.length)throw fail('这一段没有可读取的文字或书中图片，请检查页码或更换公开 PDF');
  return {text,images,book:true,video:false,warnings};
 }catch(error){
  if(error.code==='ENOENT')throw fail('服务器需安装 poppler-utils 才能导入 PDF 书籍');
  if(error.status)throw error;
  throw fail('无法读取所选 PDF 页。请确认文件公开、可下载且页码有效');
 }finally{await rm(dir,{recursive:true,force:true})}
}
