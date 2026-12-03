import http from 'node:http';
import https from 'node:https';
import {lookup} from 'node:dns/promises';
import {isIPv4} from 'node:net';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,statfs,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {createWriteStream} from 'node:fs';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {imageMime} from './materials.mjs';
import {readPdfBook} from './book-source.mjs';

const execute=promisify(execFile),MiB=1024*1024;
const failure=message=>Object.assign(Error(message),{status:422});
export function sourceUrl(value,base){
 const url=new URL(value,base);
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.port||url.href.length>2048)
  throw failure('请输入可公开访问的 HTTP 或 HTTPS 来源链接');
 url.hash='';
 return url;
}
export function publicIPv4(address){
 if(!isIPv4(address))return false;
 const [a,b,c]=address.split('.').map(Number);
 return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||
 a===192&&(b===168||b===0&&(c===0||c===2)||b===88&&c===99)||a===100&&b>=64&&b<=127||
 a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113);
}

async function openSource(input,signal,redirects=3){
 const url=sourceUrl(input);
 signal.throwIfAborted();
 const {address}=await lookup(url.hostname,{family:4});
 if(!publicIPv4(address))throw failure('链接指向不可访问的网络地址');
 const transport=url.protocol==='https:'?https:http;
 const response=await new Promise((resolve,reject)=>{
  const request=transport.get(url,{family:4,agent:false,signal,
   lookup:(_host,options,done)=>options.all?done(null,[{address,family:4}]):done(null,address,4),
   headers:{'User-Agent':'PlantIdReference/1.0','Accept-Encoding':'identity'},
  },resolve);
  request.once('error',reject);
 });
 if([301,302,303,307,308].includes(response.statusCode)&&response.headers.location&&redirects){
  response.destroy();
  return openSource(sourceUrl(response.headers.location,url),signal,redirects-1);
 }
 if(response.statusCode!==200){response.destroy();throw failure('来源返回 HTTP '+response.statusCode)}
 return {url,response};
}

export async function downloadBook(url,path,signal){
 const disk=await statfs(dirname(path));
 const available=disk.bavail*disk.bsize;
 const limit=1024*MiB;
 const {response}=await openSource(url,signal);
 const announced=Number(response.headers['content-length']);
 if(announced>limit){response.destroy();throw failure('PDF 超过 1 GiB')}
 if(announced>available){response.destroy();throw failure('服务器临时存储空间不足，无法下载这份 PDF')}
 response.setTimeout(90000,()=>response.destroy(failure('PDF 下载长时间未收到数据，请重试')));
 let size=0;
 const count=new Transform({transform(chunk,_encoding,callback){
  size+=chunk.length;
  if(size>limit)return callback(failure('PDF 超过 1 GiB'));
  if(size>available)return callback(failure('服务器临时存储空间不足，无法下载这份 PDF'));
  callback(null,chunk);
 }});
 try{await pipeline(response,count,createWriteStream(path,{flags:'wx',mode:0o600}),{signal})}
 catch(error){
  if(error.code==='ENOSPC'||error.code==='EDQUOT')throw failure('服务器临时存储空间不足，无法下载这份 PDF');
  throw error;
 }
}

async function fetchSource(input,signal,limit){
 const {url,response}=await openSource(input,signal);
 const type=String(response.headers['content-type']||'').toLowerCase();
 const maximum=Math.min(limit,type.startsWith('video/')||type.includes('application/pdf')||url.pathname.toLowerCase().endsWith('.pdf')?12*MiB:2*MiB);
 if(Number(response.headers['content-length'])>maximum){response.destroy();throw failure('来源内容超过导入体积限制')}
 const chunks=[];
 let size=0;
 for await(const chunk of response){
  size+=chunk.length;
  if(size>maximum)throw failure('来源内容超过导入体积限制');
  chunks.push(chunk);
 }
 return {url,type,bytes:Buffer.concat(chunks)};
}

function decode(value){
 return value.replace(/&(amp|quot|apos|lt|gt|nbsp|#\d+|#x[0-9a-f]+);/gi,(entity,name)=>{
  if(name[0]!=='#')return {amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '}[name.toLowerCase()]||entity;
  const number=name[1].toLowerCase()==='x'?parseInt(name.slice(2),16):Number(name.slice(1));
  return number<=0x10ffff?String.fromCodePoint(number):entity;
 });
}
function markup(source){
 const body=source.replace(/<(script|style|noscript|nav|footer|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ');
 const text=decode(body.replace(/<!--[\s\S]*?-->|<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
 const media=[];
 for(const match of body.matchAll(/<(meta|video|source|img|track)\b([^<>]*)>/gi)){
  const [,tag,attrs]=match;
  const values=Object.fromEntries(Array.from(attrs.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g),
   ([,name,a,b,c])=>[name.toLowerCase(),decode(a??b??c)]));
  const property=values.property||values.name||'';
  const src=values.src||(tag.toLowerCase()==='meta'&&/^og:(image|video)(:url|:secure_url)?$/.test(property)?values.content:'');
  if(src&&!media.some(item=>item.src===src))media.push({src,track:tag.toLowerCase()==='track',video:tag.toLowerCase()==='video'||property.startsWith('og:video')||values.type?.startsWith('video/')});
  if(media.length===16)break;
 }
 return {text:text.slice(0,18000),media};
}

async function videoFrames(bytes,signal){
 if(bytes.toString('ascii',4,8)!=='ftyp')throw failure('视频需提供可直接下载的 MP4');
 const folder=await mkdtemp(join(tmpdir(),'plant-source-'));
 try{
  const file=join(folder,'clip.mp4');
  await writeFile(file,bytes);
  const frames=[];
  for(const second of [0,5,15]){
   try{
    const {stdout}=await execute('/usr/bin/ffmpeg',['-nostdin','-v','error','-threads','1','-filter_threads','1',
     '-ss',String(second),'-protocol_whitelist','file,pipe','-f','mov','-enable_drefs','0','-i',file,
     '-map','0:v:0','-frames:v','1','-vf','scale=960:960:force_original_aspect_ratio=decrease',
     '-an','-c:v','mjpeg','-f','image2pipe','pipe:1'],
    {encoding:'buffer',timeout:4000,maxBuffer:MiB,signal});
    if(stdout.length)frames.push({mime:'image/jpeg',bytes:stdout});
   }catch(error){if(error.code==='ENOENT')throw failure('服务器需安装 ffmpeg 才能整理视频');signal.throwIfAborted()}
  }
  if(!frames.length)throw failure('视频未能提取可用画面');
  return frames;
 }finally{await rm(folder,{recursive:true,force:true})}
}

export async function readPublicSource(url,signal,{book=false}={}){
 const deadline=AbortSignal.any([signal,AbortSignal.timeout(22000)]);
 const first=await fetchSource(url,deadline,12*MiB);
 const page=Number(new URL(url).hash.match(/^#page=(\d{1,6})$/)?.[1]||1);
 if(first.bytes.subarray(0,5).toString()==='%PDF-')return readPdfBook(first.bytes,page,deadline);
 const images=[],warnings=[];
 let text='',video=false;
 async function absorb(resource,track=false){
  const {bytes,type}=resource,mime=imageMime(bytes);
  if(mime==='image/jpeg'||mime==='image/png'){if(images.length<3)images.push({mime,bytes});return}
  if(type.startsWith('video/')&&images.length<3){
   images.push(...(await videoFrames(bytes,deadline)).slice(0,3-images.length));video=true;return;
  }
  if(track&&(type.startsWith('text/')||bytes.toString('ascii',0,6)==='WEBVTT')){
   text=(text+'\n字幕：'+bytes.toString('utf8').slice(0,6000)).slice(0,24000);return;
  }
  throw failure('未读取到支持的图片或视频');
 }
 if(first.type.includes('html')){
  const html=first.bytes.toString('utf8'),page=markup(html);
  text=page.text;
  const media=page.media.filter(item=>item.video||item.track).slice(0,3);
  media.push(...page.media.filter(item=>!item.video&&!item.track).slice(0,3));
  for(const item of media){
   if(deadline.aborted||images.length>=3&&!item.track)continue;
   try{await absorb(await fetchSource(sourceUrl(item.src,first.url),deadline,item.video?12*MiB:2*MiB),item.track)}
   catch{if(warnings.length===0)warnings.push('部分内嵌媒体无法读取')}
  }
  if(!video&&!warnings.length&&/<(?:video|iframe)\b/i.test(html))warnings.push('未读取到网页播放器中的视频画面');
 }else if(first.type.startsWith('text/'))text=first.bytes.toString('utf8').slice(0,18000);
 else await absorb(first);
 if(!text.trim()&&!images.length)throw failure('来源中没有可读取的文字、照片或视频画面');
 return {text,images,video,warnings,book};
}
