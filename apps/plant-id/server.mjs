import http from 'node:http';
import {Readable} from 'node:stream';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync,readdirSync,chmodSync,realpathSync,existsSync,rmSync} from 'node:fs';
import {open,rm,statfs,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {randomBytes,randomUUID,createHash,scrypt as scryptCallback,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {identify,recognizeText,modelConfiguration,summarizeMaterial} from './model.mjs';
import {enrichIdentification,findKnowledge,knowledgeContext,reviewPlantNames} from './knowledge.mjs';
import {createReferences} from './references.mjs';
import {comparisonEntries,comparisonContext,attachComparisons} from './cultivar-comparison.mjs';
import {createPlantChats,threadPlantIdentity} from './chats.mjs';
import {createObservations,observationSubject} from './observations.mjs';
import {createPlantSources,localFacts,localPhotos,localPhotoFiles} from './plant-sources.mjs';
import {createDshAnswer} from './dsh/ask.mjs';
import {createAskCredentials} from './dsh/credentials.mjs';
import {askProviderRegistry,publicAskProviders,routeForQuestion,validApiKey} from './dsh/providers.mjs';
import {knowledgeMcp,plantKnowledge} from './dsh/mcp.mjs';
import {createArchiveTaxonomy} from './archive-taxonomy.mjs';
import {createMaterials,imageMime,materialUploadLimit} from './materials.mjs';
import {createBookIndex} from './book-index.mjs';
import {createSourceCatalog} from './source-catalog.mjs';
import {readPublicSource,sourceUrl} from './material-sources.mjs';
const scrypt=promisify(scryptCallback),hash=value=>createHash('sha256').update(value).digest('hex'),base='/plant-id/';
const bookUploadLimit=1024*1024*1024,bookUploadChunkLimit=4*1024*1024;
const uploadUrl=value=>typeof value==='string'&&/^upload:\/\/[a-f0-9-]{36}\/[^#\s]+$/i.test(value);
const fail=(message,status=400,code)=>Object.assign(Error(message),{status,code});
const plainReply=text=>text.replace(/!\[[^\]\n]*\]\([^\n]*?\)/g,'')
 .replace(/\[([^\]\n]+)\]\(https?:\/\/[^\s)]+\)/g,'$1')
 .replace(/^[ \t]*(?:#{1,6}|[-+*])\s+/gm,'').replace(/[∗＊*]/g,'').trim();
const turnRound=(previous,stored)=>Number.isSafeInteger(stored)&&stored>previous?stored:previous+1;
const positive=(value,fallback)=>{const n=Number(value??fallback);if(!Number.isInteger(n)||n<1||n>100000)throw Error('识别限额配置无效');return n};
async function body(request,limit){const reader=request.body?.getReader();if(!reader)return new Uint8Array();let size=0,parts=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw fail('提交内容过大，请减少照片或文字',413)}parts.push(value)}}finally{reader.releaseLock()}return Buffer.concat(parts)}
const filingFooter='<footer class="site-filing"><a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">蜀ICP备2026066760号</a></footer>';
export function createPlantId({dataDirectory,origin='https://gloriouscarnivorousplants.top',env=process.env,fetchImpl=fetch,referenceFetch=fetch,now=Date.now,dshAnswer,archiveSocket,materialSourceReader=readPublicSource,bookDownloader}={}){
 const site=new URL(origin);if(site.origin!==origin||!['https:','http:'].includes(site.protocol)||site.protocol==='http:'&&!['localhost','127.0.0.1'].includes(site.hostname))throw Error('应用来源必须是 HTTPS 域名');
 const config=modelConfiguration(env),concurrency=positive(env.PLANT_ID_CONCURRENCY,2),secure=site.protocol==='https:',cookieName=secure?'__Secure-plant_id_session':'plant_id_session',cookie=value=>`${cookieName}=${value}; Path=${base}; HttpOnly; SameSite=Strict; ${secure?'Secure; ':''}Max-Age=${value?604800:0}`;
 if(!dataDirectory)throw Error('请配置独立应用的数据目录');mkdirSync(dataDirectory,{recursive:true,mode:0o700});chmodSync(dataDirectory,0o700);
 const sql=new DatabaseSync(join(dataDirectory,'plant-id.sqlite'));sql.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT NOT NULL UNIQUE,password TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS session_owner ON sessions(owner);
 CREATE TABLE IF NOT EXISTS ask_credentials(owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,provider TEXT NOT NULL,sealed BLOB NOT NULL,PRIMARY KEY(owner,provider));
 CREATE TABLE IF NOT EXISTS threads(id TEXT PRIMARY KEY,owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,created INTEGER NOT NULL,updated INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS thread_owner ON threads(owner,updated);
 CREATE TABLE IF NOT EXISTS thread_plants(thread TEXT PRIMARY KEY REFERENCES threads(id) ON DELETE CASCADE,owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,plant_key TEXT NOT NULL DEFAULT '',plant_label TEXT NOT NULL DEFAULT '');
 CREATE INDEX IF NOT EXISTS thread_plants_owner ON thread_plants(owner,plant_key);
 CREATE TABLE IF NOT EXISTS turns(id TEXT PRIMARY KEY,thread TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,description TEXT NOT NULL,answer TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS turn_thread ON turns(owner,thread,created);
 CREATE TABLE IF NOT EXISTS care_notes(
  id TEXT PRIMARY KEY, thread TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, subject TEXT NOT NULL,
  note TEXT NOT NULL, created INTEGER NOT NULL
 );
 CREATE INDEX IF NOT EXISTS care_note_scope ON care_notes(thread,owner,subject,created);
 CREATE UNIQUE INDEX IF NOT EXISTS care_note_unique ON care_notes(thread,owner,subject,note);
`);chmodSync(join(dataDirectory,'plant-id.sqlite'),0o600);
 const active=new Set(),rates=new Map();let authJobs=0;
 function limit(key,max,span){let entry=rates.get(key);if(!entry||entry.until<=now())entry={count:0,until:now()+span};entry.count++;rates.delete(key);rates.set(key,entry);if(rates.size>2000)rates.delete(rates.keys().next().value);if(entry.count>max)throw fail('操作过于频繁，请稍后重试',429)}
 const references=createReferences(referenceFetch);
 const archiveTaxonomy=createArchiveTaxonomy(archiveSocket);
 const plantSources=createPlantSources(referenceFetch,sql,now);
 const dshDirectory=env.PLANT_ID_DSH_RUNTIME||'/opt/plant-id/dsh-runtime';
 const askDsh=dshAnswer||createDshAnswer(dshDirectory);
 const askProviders=askProviderRegistry(env);
 const askCredentials=createAskCredentials(sql,dataDirectory);
 const dshAvailable=Boolean(dshAnswer)||existsSync(join(dshDirectory,'node_modules/@deepseek-ai/dsh-sdk-client/package.json'));
 let asking=false,publishing=false,learning=false;
 const historyLimit=10;
 const savedRounds=sql.prepare("SELECT json_extract(answer,'$.round') AS round FROM turns WHERE thread=? AND owner=? ORDER BY created,rowid");
 const lastTurn=sql.prepare('SELECT id,description,answer FROM turns WHERE thread=? AND owner=? ORDER BY created DESC,rowid DESC LIMIT 1');
 const askTurn=sql.prepare(`SELECT id,answer FROM turns
  WHERE thread=? AND owner=? AND (? IS NULL OR id=?)
  ORDER BY created DESC,rowid DESC LIMIT 1`);
 const recordId=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
 const observations=createObservations(sql,now);
 const chats=createPlantChats(sql,now);
 const materials=createMaterials(sql,now);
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
 const materialEvidenceFor=names=>[...books.evidence(names),...materials.evidence(names)].slice(0,8);
 const sourceCatalog=createSourceCatalog(sql);
 function questionRecord(owner,{chatId=null,threadId=null,turnId=null,candidateIndex}){
  const fromChat=id=>{
   if(!recordId(id))throw fail('植物会话编号无效',400,'ask_record_required');
   const found=chats.get(owner,id);
   if(!found)throw fail('这条植物会话已不存在',404,'ask_record_missing');
   const {chat,record}=found;
   const canShare=Boolean(findKnowledge(chat.plant,chat.rank))||/^(?:species|genus|family):/.test(chat.subject);
   return {saved:null,chat,chatId:chat.id,plant:chat.plant,rank:chat.rank,
    subject:{key:chat.subject,label:chat.label,canShare},record};
  };
  if(threadId){
   if(!recordId(threadId))throw fail('请先保存一条识别记录，再从记录中提问',400,'ask_record_required');
   if(turnId!==null&&!recordId(turnId))throw fail('识别结果无效',400,'ask_record_required');
   const saved=askTurn.get(threadId,owner,turnId,turnId);
   if(saved){
    const answer=enrichIdentification(JSON.parse(saved.answer));
    const candidates=Array.isArray(answer.candidates)?answer.candidates.slice(0,4):[];
    if(candidateIndex!==undefined&&(!Number.isInteger(candidateIndex)||!candidates[candidateIndex]))throw fail('这条记录中没有该候选植物');
    const name=candidate=>String(candidate?.scientificName||candidate?.name||'').trim().slice(0,120);
    const candidate=candidates[candidateIndex??0],plant=name(candidate);
    const subject=observationSubject(plant,typeof candidate?.rank==='string'?candidate.rank:'',String(candidate?.displayName||candidate?.name||'').slice(0,120),threadId);
    const record={summary:String(answer.summary||'').slice(0,1000),candidates:candidates.map(name).filter(Boolean)};
    return {saved,chat:null,chatId:chatId||null,plant,rank:typeof candidate?.rank==='string'?candidate.rank:'',subject,record};
   }
   if(chatId)return fromChat(chatId);
   throw fail('这条识别记录已不存在，请从现有记录中提问',404,'ask_record_missing');
  }
  if(chatId)return fromChat(chatId);
  throw fail('请先保存一条识别记录，再从记录中提问',400,'ask_record_required');
 }
 const listThreadsForPrune=sql.prepare(`SELECT t.id,coalesce(nullif(tp.plant_key,''),'thread:'||t.id) AS plant_key
  FROM threads t LEFT JOIN thread_plants tp ON tp.thread=t.id
  WHERE t.owner=? ORDER BY t.updated DESC,t.rowid DESC`);
 const upsertThreadPlant=sql.prepare('INSERT OR REPLACE INTO thread_plants(thread,owner,plant_key,plant_label) VALUES (?,?,?,?)');
 const deleteThread=sql.prepare('DELETE FROM threads WHERE id=? AND owner=?');
 function pruneOwner(owner){
  const rows=listThreadsForPrune.all(owner);
  const seen=new Set(),perKey=new Map();
  let kept=0;
  for(const row of rows){
   const key=row.plant_key||('thread:'+row.id);
   if(!seen.has(key)){
    if(seen.size>=historyLimit){deleteThread.run(row.id,owner);continue}
    seen.add(key);perKey.set(key,1);kept++;
   }else if((perKey.get(key)||0)<5&&kept<30){
    perKey.set(key,(perKey.get(key)||0)+1);kept++;
   }else{
    deleteThread.run(row.id,owner);
   }
  }
 }
 const refreshTitle=`UPDATE threads SET title=(
  SELECT coalesce(nullif(substr(trim(description),1,40),''),nullif((SELECT plant_label FROM thread_plants WHERE thread=threads.id),''),'照片识别')
  FROM turns WHERE thread=threads.id ORDER BY created,rowid LIMIT 1
 )`;
 const refreshOwnerTitles=sql.prepare(refreshTitle+' WHERE owner=?');
 sql.exec('BEGIN IMMEDIATE');
 try{
  sql.exec('DELETE FROM threads WHERE NOT EXISTS (SELECT 1 FROM turns WHERE thread=threads.id)');
  const unindexed=sql.prepare(`SELECT t.id,t.owner,(SELECT answer FROM turns WHERE thread=t.id ORDER BY created DESC,rowid DESC LIMIT 1) AS answer
   FROM threads t LEFT JOIN thread_plants tp ON tp.thread=t.id WHERE tp.thread IS NULL`).all();
  for(const row of unindexed){
   let parsed=null;try{parsed=JSON.parse(row.answer||'null')}catch{}
   const identity=threadPlantIdentity(row.id,parsed);
   upsertThreadPlant.run(row.id,row.owner,identity.key,identity.label);
  }
  sql.exec(refreshTitle);
  for(const {owner} of sql.prepare('SELECT DISTINCT owner FROM threads').all())pruneOwner(owner);
  sql.exec('COMMIT');
 }catch(error){sql.exec('ROLLBACK');sql.close();throw error}
 function account(request){const raw=request.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);if(!raw||!/^[a-f0-9]{64}$/.test(raw))return null;return sql.prepare('SELECT users.id,users.username FROM sessions JOIN users ON users.id=sessions.owner WHERE sessions.token=? AND sessions.expires>?').get(hash(raw),now())||null}
 const json=(value,status=200,extra={})=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',...extra}});
 const files=new Map([['', ['index.html','text/html; charset=utf-8']],['compat.js',['compat.js','text/javascript; charset=utf-8']],['botanical-art.js',['botanical-art.js','text/javascript; charset=utf-8']],['app.js',['app.js','text/javascript; charset=utf-8']],['style.css',['style.css','text/css; charset=utf-8']],['icon.svg',['icon.svg','image/svg+xml']],['apps',['apps.html','text/html; charset=utf-8']],['history',['index.html','text/html; charset=utf-8']],['chats',['index.html','text/html; charset=utf-8']],['contribute',['contribute.html','text/html; charset=utf-8']],['contribute.js',['contribute.js','text/javascript; charset=utf-8']],['account',['account.html','text/html; charset=utf-8']],['account.js',['account.js','text/javascript; charset=utf-8']],['ask.js',['ask.js','text/javascript; charset=utf-8']]]);
 files.set('admin',['admin.html','text/html; charset=utf-8']);
 files.set('admin/sources',['admin.html','text/html; charset=utf-8']);
 files.set('admin/reviews',['admin.html','text/html; charset=utf-8']);
 files.set('admin/books',['admin.html','text/html; charset=utf-8']);
 files.set('admin.js',['admin.js','text/javascript; charset=utf-8']);
 files.set('rain-paper.webp',['rain-paper.webp','image/webp']);
 for(const n of [0,5,14,18,21,31,42,54,63,72,77,84])files.set('waiting-icons/plant-'+n+'.webp',['waiting-icons/plant-'+n+'.webp','image/webp']);
 for(const file of localPhotoFiles)files.set(file,[file,'image/jpeg']);
 function comparisonPhoto(names,images){
  if(!images.length||images.length>=3)return null;
  const taxa=[...new Set(names.filter(Boolean))];
  if(taxa.length!==1)return null;
  const book=materials.bookPhotos(taxa[0])[0];
  const local=localPhotos(taxa[0])[0];
  const stored=book&&materials.bookImage(book.id);
  const bytes=stored?Buffer.from(stored.bytes):local?readFileSync(new URL('./public'+local.src.slice('/plant-id'.length),import.meta.url)):null;
  return bytes&&bytes.length<=10*1024*1024-images.reduce((sum,image)=>sum+image.bytes.length,0)?
   {name:taxa[0],mime:stored?.mime||'image/jpeg',bytes}:null;
 }
 const publicResources=new Map();
 async function plantGallery(name,rank,signal){
  const photos=[...materials.bookPhotos(name),...localPhotos(name)].slice(0,4);
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(3500)]);
  try{
   const result=await references.gallery(name,rank,deadline);
   return {photos,reading:result.reading,unavailable:false};
  }catch{return {photos,unavailable:!photos.length}}
 }
 function selectionFrom(params){
  return {chatId:params.get('chatId'),threadId:params.get('threadId'),turnId:params.get('turnId'),
   candidateIndex:params.has('candidateIndex')?Number(params.get('candidateIndex')):undefined};
 }
 function uniqueSources(facts){
  return [...new Map(facts.filter(fact=>fact.url).map(({title,url})=>[url,{title,url}])).values()];
 }
 function publicResponse(request,path){
  const [file,type]=files.get(path),html=type.startsWith('text/html');
  const app=html&&(/\bPlantIdClient\/|\bElectron\/|; wv\)/.test(request.headers.get('User-Agent')||''));
  const key=path+(app?':client':'');
  let resource=publicResources.get(key);
  if(!resource){
   let content=readFileSync(new URL('./public/'+file,import.meta.url),type.startsWith('image/')&&type!=='image/svg+xml'?null:'utf8');
   if(app)content=content.replace('class="id-app"','class="id-app id-native"');
   if(path==='history'){
    content=content.replace('data-view="identify"','data-view="history"')
     .replace('<title>植物识别','<title>识别记录')
     .replaceAll('href="/plant-id/" aria-current="page"','href="/plant-id/"')
     .replaceAll('class="id-nav-item" href="/plant-id/history"','class="id-nav-item" href="/plant-id/history" aria-current="page"')
     .replace('id="history" class="history" hidden','id="history" class="history"')
     .replace('id="identify-view"','id="identify-view" hidden');
   }
   if(path==='chats'){
    content=content.replace('data-view="identify"','data-view="chats"')
     .replace('<title>植物识别','<title>植物会话')
     .replaceAll('href="/plant-id/" aria-current="page"','href="/plant-id/"')
     .replaceAll('class="id-nav-item" href="/plant-id/chats"','class="id-nav-item" href="/plant-id/chats" aria-current="page"')
     .replace('id="chats" class="history" hidden','id="chats" class="history"')
     .replace('id="identify-view"','id="identify-view" hidden');
   }
   // Avoid a duplicate from proxies configured to insert text before </body>.
   if(html)content=content.replace(/<\/body>(?=\s*(?:<\/html>)?\s*$)/i,app?'':filingFooter);
   resource={content,etag:'"'+hash(content)+'"'};
   publicResources.set(key,resource);
  }
  const headers={'Content-Type':type,'Cache-Control':path.startsWith('admin')&&html?'private, no-store':'no-cache','ETag':resource.etag,'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...(html?{Vary:'User-Agent'}:{})};
  const validators=(request.headers.get('If-None-Match')||'').split(',').map(value=>value.trim().replace(/^W\//,''));
  if(validators.includes('*')||validators.includes(resource.etag))return new Response(null,{status:304,headers});
  return new Response(request.method==='HEAD'?null:resource.content,{headers});
 }
 async function route(request,{ip='local'}={}){
  const url=new URL(request.url);if(url.origin!==origin)return json({error:'请求来源无效'},403);
  if(url.pathname==='/plant-id')return new Response(null,{status:308,headers:{Location:base}});
  if(!url.pathname.startsWith(base))return json({error:'页面不存在'},404);
  const path=url.pathname.slice(base.length);
  if(request.method==='GET'&&['ocr','ocr/','history/','chats/','contribute/','account/'].includes(path)){
   return new Response(null,{status:302,headers:{Location:path==='history/'?base+'history':path==='chats/'?base+'chats':path==='contribute/'?base+'contribute':path==='account/'?base+'account':base,'Cache-Control':'no-store'}});
  }
  if(path==='contribute'){
   const user=account(request);
   if(user&&materials.isAdmin(user.id))return new Response(null,{status:303,headers:{Location:base+'admin','Cache-Control':'private, no-store'}});
  }
  if(['admin','admin/books','admin/reviews','admin/sources'].includes(path)){
   const user=account(request);
   if(!user)return new Response(null,{status:303,headers:{Location:base,'Cache-Control':'private, no-store'}});
   if(!materials.isAdmin(user.id))throw fail('此页面仅限识植助手管理员访问',403);
  }
  if((request.method==='GET'||request.method==='HEAD')&&files.has(path))return publicResponse(request,path);
  if(request.method==='GET'&&path==='healthz')return json({status:'ok'});
  if(path==='mcp'){
   const caller=request.headers.get('Origin');
   if(caller&&caller!==origin)return json({error:'请求来源无效'},403);
   if(request.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
   limit('mcp:'+ip,90,60000);
   let message;
   try{message=JSON.parse((await body(request,8192)).toString())}
   catch(error){if(error.status)throw error;return json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}},400)}
   return knowledgeMcp(message,{origin,lookupSources:name=>plantSources(name,request.signal)});
  }
  if(!path.startsWith('api/'))return json({error:'页面不存在'},404);
  if(!['GET','POST','DELETE'].includes(request.method))return json({error:'不支持此操作'},405);
  if(request.method!=='GET'&&request.headers.get('Origin')!==origin)return json({error:'请求来源无效'},403);
  if(path==='api/session'&&request.method==='GET'){const user=account(request);return json({user,isLibraryAdmin:materials.isAdmin(user?.id),configured:Boolean(config.key),model:config.model,provider:config.providerName,dshAvailable,askProviders:publicAskProviders(askProviders),savedAskProviders:user?askCredentials.list(user.id):[],historyLimit,registration:env.PLANT_ID_REGISTRATION!=='false'})}
  if(['api/login','api/register'].includes(path)&&request.method==='POST'){
   limit('auth:'+ip,25,15*60000);if(authJobs>=4)throw fail('登录服务繁忙，请稍后重试',429);
   let input;try{input=JSON.parse((await body(request,8192)).toString())}catch(error){if(error.status)throw error;throw fail('账号格式无效')}
   const username=typeof input.username==='string'?input.username.trim().toLowerCase():'',password=input.password;
   if(!/^[a-z0-9_]{3,32}$/.test(username)||typeof password!=='string'||password.length<6||password.length>256)throw fail('账号需为 3 至 32 位字母、数字或下划线，密码需为 6 至 256 个字符');
   authJobs++;try{
    let user=sql.prepare('SELECT * FROM users WHERE username=?').get(username);
    if(path==='api/register'){
     if(env.PLANT_ID_REGISTRATION==='false')throw fail('暂未开放注册',403);limit('register:'+ip,5,86400000);if(user)throw fail('该账号已注册',409);
     const salt=randomBytes(16).toString('hex'),derived=await scrypt(password,salt,64);user={id:randomUUID(),username};
     try{sql.prepare('INSERT INTO users VALUES (?,?,?,?)').run(user.id,username,salt+':'+derived.toString('hex'),now())}catch{throw fail('该账号已注册',409)}
    }else{const [salt,expected]=(user?.password||'missing:'+Buffer.alloc(64).toString('hex')).split(':'),derived=await scrypt(password,salt,64);if(!user||!timingSafeEqual(derived,Buffer.from(expected,'hex')))throw fail('账号或密码错误',401)}
    sql.prepare('DELETE FROM sessions WHERE expires<=?').run(now());const token=randomBytes(32).toString('hex');sql.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hash(token),user.id,now()+604800000);return json({user:{id:user.id,username}},200,{'Set-Cookie':cookie(token)});
   }finally{authJobs--}
  }
  const user=account(request);if(!user)return json({error:'请先登录识植助手，植藏账号不能用于此应用'},401);
  if(path==='api/account'&&request.method==='GET'){
   const isLibraryAdmin=materials.isAdmin(user.id);
   const created=sql.prepare('SELECT created FROM users WHERE id=?').get(user.id)?.created||null;
   const threadCount=sql.prepare('SELECT COUNT(*) AS n FROM threads WHERE owner=?').get(user.id).n;
   const chatCount=sql.prepare('SELECT COUNT(*) AS n FROM plant_chats WHERE owner=?').get(user.id).n;
   const observationCount=sql.prepare('SELECT COUNT(*) AS n FROM plant_observations WHERE owner=?').get(user.id).n;
   const savedAskProviders=askCredentials.list(user.id);
   if(isLibraryAdmin){
    const materialCount=sql.prepare('SELECT COUNT(*) AS n FROM library_materials').get().n;
    const pendingSubmissions=sql.prepare("SELECT COUNT(*) AS n FROM library_submissions WHERE status='pending'").get().n;
    const pendingEdits=sql.prepare("SELECT COUNT(*) AS n FROM library_edit_requests WHERE status='pending'").get().n;
    return json({user,isLibraryAdmin:true,created,summary:{threadCount,chatCount,observationCount,materialCount,pendingSubmissions,pendingEdits,savedAskProvidersCount:savedAskProviders.length}});
   }
   const submissionRows=sql.prepare('SELECT status,COUNT(*) AS n FROM library_submissions WHERE owner=? GROUP BY status').all(user.id);
   const submissions={total:0,pending:0,approved:0,rejected:0};
   for(const row of submissionRows){submissions.total+=row.n;if(row.status in submissions)submissions[row.status]=row.n}
   return json({user,isLibraryAdmin:false,created,summary:{threadCount,chatCount,observationCount,submissions,savedAskProvidersCount:savedAskProviders.length}});
  }
  async function readJson(){
   try{
    const input=JSON.parse((await body(request,16384)).toString());
    if(!input||typeof input!=='object'||Array.isArray(input))throw fail('请求格式无效');
    return input;
   }catch(error){if(error.status)throw error;throw fail('请求格式无效')}
  }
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
  if(path==='api/logout'&&request.method==='POST'){const raw=request.headers.get('Cookie').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'=')).slice(cookieName.length+1);sql.prepare('DELETE FROM sessions WHERE token=?').run(hash(raw));return json({ok:true},200,{'Set-Cookie':cookie('')})}
  if(path==='api/threads'&&request.method==='GET'){return json({threads:sql.prepare(`SELECT t.id,t.title,coalesce(tp.plant_label,'') AS plantLabel,
   coalesce(nullif(tp.plant_key,''),'thread:'||t.id) AS plantKey,t.created,t.updated
   FROM threads t LEFT JOIN thread_plants tp ON tp.thread=t.id WHERE t.owner=? ORDER BY t.updated DESC,t.id`).all(user.id)})}
  if(path==='api/threads'&&request.method==='DELETE'){sql.prepare('DELETE FROM threads WHERE owner=?').run(user.id);return json({ok:true})}
  const match=/^api\/threads\/([a-f0-9-]{36})$/.exec(path);
  if(match){
   const thread=sql.prepare('SELECT * FROM threads WHERE id=? AND owner=?').get(match[1],user.id);
   if(!thread)throw fail('记录不存在',404);
   if(request.method==='DELETE'){sql.prepare('DELETE FROM threads WHERE id=? AND owner=?').run(thread.id,user.id);return json({ok:true})}
   if(request.method==='GET'){
    let round=0;
    const turns=sql.prepare('SELECT id,description,answer,created FROM turns WHERE thread=? AND owner=? ORDER BY created,rowid')
     .all(thread.id,user.id).map(turn=>{
      const answer=JSON.parse(turn.answer);
      round=turnRound(round,answer.round);
      return {...turn,answer:enrichIdentification({...answer,round})};
     });
    return json({thread,turns});
   }
  }
  if(path==='api/chats'){
   if(request.method==='GET'){
    const q=url.searchParams.get('q')||'';
    if(q.length>120)throw fail('搜索关键词过长');
    return json({chats:chats.list(user.id,q)});
   }
   if(request.method!=='POST')throw fail('不支持此操作',405);
   limit('plant-chat:'+user.id,30,60000);
   const input=await readJson();
   const plantName=typeof input.plantName==='string'?input.plantName.trim():'';
   if(!plantName||plantName.length>120)throw fail('请输入 1 至 120 字的植物名称');
   if(account(request)?.id!==user.id)throw fail('登录已失效，请重新登录',401);
   const matched=findKnowledge(plantName);
   const plant=matched?.name||plantName,rank=matched?.rank||'';
   const subject=observationSubject(plant,rank,plantName,randomUUID());
   const opened=chats.ensure(user.id,{subject,plant,rank});
   if(!opened)throw fail('植物会话数量已达上限，请先清理一条旧会话',409);
   return json(opened,opened.messages.length?200:201);
  }
  if(path==='api/chats/resolve'&&request.method==='GET'){
   const {saved,plant,rank,subject}=questionRecord(user.id,selectionFrom(url.searchParams));
   const found=chats.resolve(user.id,subject.key);
   return json({chat:found?.chat||null,label:subject.label,plant,rank,canShare:subject.canShare,turnId:saved?.id||null,messages:found?.messages||[]});
  }
  const chatMatch=/^api\/chats\/([a-f0-9-]{36})$/.exec(path);
  if(chatMatch){
   const chatId=chatMatch[1];
   if(request.method==='GET'){
    const found=chats.get(user.id,chatId);
    if(!found)throw fail('植物会话不存在',404);
    return json(found);
   }
   if(request.method==='DELETE'){
    if(!chats.remove(user.id,chatId))throw fail('植物会话不存在',404);
    return json({ok:true});
   }
   throw fail('不支持此操作',405);
  }
  if(path==='api/observation-library'&&request.method!=='POST'){
   if(request.method==='DELETE'){
    const id=url.searchParams.get('id');
    if(!recordId(id))throw fail('观察记忆无效');
    if(!observations.remove(user.id,id))throw fail('观察记忆不存在',404);
   }
   return json({notes:observations.all(user.id)});
  }
  if(path==='api/ask/memory'){
   const params=url.searchParams;
   const selection=selectionFrom(params);
   let edit;
   if(request.method==='POST'){
    limit('observation:'+user.id,30,60000);
    try{edit=JSON.parse((await body(request,4096)).toString())}
    catch(error){if(error.status)throw error;throw fail('观察记忆格式无效')}
    if(account(request)?.id!==user.id)throw fail('登录已失效，请重新登录',401);
   }
   const {saved,chatId:resolvedChatId,subject}=questionRecord(user.id,selection);
   if(request.method==='POST'){
    const note=typeof edit?.note==='string'?edit.note.trim():'',share=edit?.share??false;
    if(!note||note.length>300||typeof share!=='boolean')throw fail('每条观察记忆需填写 1 至 300 个字符');
    if(share&&!subject.canShare)throw fail('请先核对植物学名，再贡献到共享资料库');
    if(!observations.save(user.id,subject,note,share))throw fail('观察记忆已达上限，请先删除一条',409);
   }
   if(request.method==='DELETE'){
    const id=params.get('id');
    if(!recordId(id))throw fail('观察记忆无效');
    if(!observations.remove(user.id,id,subject.key))throw fail('观察记忆不存在',404);
   }
   return json({label:subject.label,canShare:subject.canShare,turnId:saved?.id||null,chatId:resolvedChatId||null,notes:observations.list(user.id,subject.key)});
  }
  if(path==='api/ask/images'&&request.method==='GET'){
   limit('ask-images:'+user.id,20,60000);
   const selection=selectionFrom(url.searchParams);
   const {saved,chat,chatId,plant,rank,subject,record}=questionRecord(user.id,selection);
   const matched=findKnowledge(plant,rank),name=matched?.name||plant;
   const photos=[...materials.bookPhotos(name),...localPhotos(name)].slice(0,4);
   if(account(request)?.id!==user.id)throw fail('登录已失效，请重新登录',401);
   const targetOk=chat?Boolean(chats.get(user.id,chat.id)):Boolean(askTurn.get(selection.threadId,user.id,saved.id,saved.id));
   if(!targetOk)throw fail('这条识别记录已不存在',404,'ask_record_missing');
   const text=photos.length?'找到 '+photos.length+' 张「'+subject.label+'」的参考图片。':
    '本次没有查到学名匹配、可在对话中展示的植物参考图。';
   const savedChatId=chats.recordExchange(user.id,{chatId:chat?.id||chatId,subject,plant,rank,record,question:'我想要更多图片',answer:text,meta:{images:photos}});
   return json({text,images:photos,chatId:savedChatId});
  }
  if(path==='api/ask'&&request.method==='POST'){
   if(!dshAvailable)throw fail('植物问答的 DSH 运行时尚未安装，请联系管理员',503);
   if(asking)throw fail('植物问答正在处理另一请求，请稍后再试',429);
   limit('dsh-question:'+user.id,10,60000);
   asking=true;
   try{
    let input;
    try{input=JSON.parse((await body(request,48*1024)).toString())}
    catch(error){if(error.status)throw error;throw fail('问答提交格式无效')}
    if(!input||typeof input!=='object')throw fail('问答提交格式无效');
    const {apiKey:submittedKey,rememberKey=false,provider='deepseek',model='',question,chatId=null,threadId=null,turnId=null,candidateIndex,history=[]}=input;
    const {saved,chat,chatId:resolvedChatId,plant,rank,record,subject}=questionRecord(user.id,{chatId,threadId,turnId,candidateIndex});
    if(submittedKey!==undefined&&!validApiKey(submittedKey)||typeof rememberKey!=='boolean')throw fail('请填写所选平台的 API Key');
    if(['baseURL','endpoint','url'].some(field=>Object.hasOwn(input,field)))throw fail('请选择站点已配置的服务商');
    const route=routeForQuestion(askProviders,provider,model);
    if(!route)throw fail('请选择受支持的服务商和模型');
    if(typeof question!=='string'||!question.trim()||question.length>2000)throw fail('问题最多 2000 字');
    if(!Array.isArray(history)||history.length>4||history.some(item=>!item||
     typeof item.question!=='string'||item.question.length>2000||typeof item.answer!=='string'||item.answer.length>3000))throw fail('问答上下文过长或格式无效');
    const sealed=submittedKey===undefined?askCredentials.find(user.id,route):null;
    let apiKey=submittedKey?.trim();
    if(sealed){
     try{apiKey=askCredentials.open(user.id,route,sealed)}
     catch{
      throw fail('已保存的 API Key 无法读取，请重新填写',422,'ask_key_invalid');
     }
    }
    if(!apiKey)throw fail('请先填写所选平台的 API Key',400,'ask_key_required');
    const knowledge=await plantKnowledge(plant);
    const matched=findKnowledge(plant,rank);
    const taxonomyName=matched?.name||plant;
    const [fresh,gallery]=await Promise.all([
     plantSources(taxonomyName,request.signal),
     plantGallery(taxonomyName,matched?.rank||rank,request.signal),
    ]);
    const specific=localFacts(taxonomyName);
    const evidence=[...specific,...fresh.filter(item=>!specific.some(fact=>fact.kind===item.kind))];
    if(gallery.reading)evidence.push({kind:'overview',title:'维基百科 · 物种条目',url:gallery.reading.url,text:gallery.reading.text});
    const focus=/^(这个的外表|这株植物的外表)[？?。]?$/.test(question.trim())?'appearance':
     /^(这个的得名由来|这株植物的得名由来)[？?。]?$/.test(question.trim())?'etymology':'';
    const verified=evidence.find(item=>item.kind===focus);
    const mentioned=await reviewPlantNames({name:'',description:question,commonSearch:async()=>[]});
    const materialNames=[taxonomyName,subject.label,...mentioned.map(hint=>hint.name)];
    evidence.push(...materialEvidenceFor(materialNames));
    for(const hint of mentioned){
     if(!hint.name||knowledge.length>=5||knowledge.some(item=>item.name===hint.name))continue;
     const [entry]=await plantKnowledge(hint.name);
     if(entry)knowledge.push(entry);
    }
    let result;
    try{
     result=verified?{text:verified.text,model:null,truncated:false}:await askDsh({apiKey,route,question:question.trim(),plant,record,
      history:history.map(({question,answer})=>({question,answer})),knowledge,observationNotes:observations.list(user.id,subject.key).slice(0,12).map(item=>item.note),
      communityObservations:observations.shared(user.id,subject),evidence,signal:request.signal});
    }catch(error){
     if(error.code==='ask_key_invalid'&&sealed)askCredentials.remove(user.id,route,sealed);
     throw error;
    }
    if(account(request)?.id!==user.id)throw fail('登录已失效，请重新登录',401);
    const targetOk=chat?Boolean(chats.get(user.id,chat.id)):Boolean(askTurn.get(threadId,user.id,saved.id,saved.id));
    if(!targetOk)throw fail('这条识别记录已不存在，请从现有记录中提问',404,'ask_record_missing');
    if(!verified&&rememberKey&&submittedKey!==undefined&&!request.signal.aborted)askCredentials.save(user.id,route,apiKey);
    const sources=uniqueSources([...evidence,...materials.matches(materialNames).flatMap(item=>item.links?.length?item.links.map(url=>({title:item.title,url})):[{title:item.title,url:item.link||item.file}]),...knowledge.flatMap(entry=>[
     {title:entry.name+' · '+entry.sourceName,url:entry.source},
     ...(entry.traits?[{title:entry.traits.sourceName,url:entry.traits.source}]:[]),
    ])]);
    const denial=/^(?:抱歉[，。\s]*)?(?:(?:目前|本次|暂时|我)\s*){0,3}(?:没有|未能|未|没能)(?:查到|找到|检索到|获取到)(?:该植物|这种植物|这株植物)?(?:的)?(?:任何)?(?:相关)?资料(?:[，。；：\s]|$)/;
    const genericDenial=denial.test(result.text);
    const text=!genericDenial?result.text:evidence.length?
     '本次核对到的资料：\n'+evidence.map(item=>item.title+'：'+item.text).join('\n'):knowledge.length?
     '本次核对到的名录记录：'+knowledge.map(item=>item.name+(item.family?'（'+item.family+'）':'')).join('、')+'。专题资料仍待核对。':
     '本次未找到可核对的物种资料。';
    const cleanText=plainReply(text);
    const images=(focus==='appearance'||/外观|外表|长什么样|形态|辨别|区分/.test(question))?gallery.photos:undefined;
    const truncated=!genericDenial&&result.truncated;
    const savedChatId=chats.recordExchange(user.id,{chatId:chat?.id||resolvedChatId,subject,plant,rank,record,question:question.trim(),answer:cleanText,
     meta:{model:result.model,provider:route.label,truncated,sources,...(images?{images}:{})}});
    return json({text:cleanText,model:result.model,provider:route.label,truncated,
     savedKey:Boolean(sealed||!verified&&rememberKey&&submittedKey!==undefined),sources,chatId:savedChatId,
     ...(images?{images}:{})});
   }finally{asking=false}
  }
  if(path==='api/reference'&&request.method==='GET'){
   limit('reference:'+user.id,120,60000);
   const name=url.searchParams.get('name')||'',rank=url.searchParams.get('rank')||'';
   if(rank.length>80)throw fail('分类层级过长');
   try{
    const book=materials.bookPhotos(name)[0];
    if(book)return json({photo:book});
    return json(await references.lookup(name,rank,request.signal));
   }
   catch{throw fail('参考图暂时无法加载',503)}
  }
  const referenceImage=/^api\/reference-image\/((?:wm-)?\d{1,16})$/.exec(path);
  if(referenceImage&&request.method==='GET'){
   limit('reference-image:'+user.id,120,60000);
   try{
    const photo=await references.image(referenceImage[1],request.signal);
    if(!photo)return json({error:'参考图不可用'},404);
    return new Response(photo.bytes,{headers:{'Content-Type':photo.type,'Cache-Control':'private, max-age=600','X-Content-Type-Options':'nosniff'}});
   }catch{throw fail('参考图暂时无法加载',503)}
  }
  if((path==='api/identify'||path==='api/ocr')&&request.method==='POST'){
   const ocr=path==='api/ocr';
   if(!config.key)throw fail('识别服务尚未配置，请联系网站管理员开通视觉模型',503);
   if(active.has(user.id)||active.size>=concurrency)throw fail('识别服务忙，请等待当前识别完成',429);
   active.add(user.id);try{
    const raw=await body(request,(ocr?6:11)*1024*1024);let form;try{form=await new Response(raw,{headers:{'Content-Type':request.headers.get('Content-Type')||''}}).formData()}catch{throw fail('照片提交格式无效')}
    const text=form.get('text')||'',name=form.get('plantName')||'',threadId=form.get('threadId')||'';if(typeof name!=='string'||name.length>120||typeof text!=='string'||text.length>6000||typeof threadId!=='string'||threadId&&!/^[a-f0-9-]{36}$/.test(threadId))throw fail('文字或记录格式无效');
    if(form.get('consent')!=='yes')throw fail('请先同意将本轮照片和描述发送给视觉模型');
    const photos=form.getAll('images');
    if(photos.length>3)throw fail('每轮最多三张识别副本，合计不超过 10 MiB');
    let total=0;
    for(const photo of photos){
     if(typeof photo==='string'||photo.size>5*1024*1024||!photo.size)throw fail('识别副本单张不能超过 5 MiB');
     total+=photo.size;
    }
    if(total>10*1024*1024)throw fail('每轮最多三张识别副本，合计不超过 10 MiB');
    if(ocr&&(photos.length!==1||text||name||threadId))throw fail('文字识别每次需要一张照片');
    if(!photos.length&&!text.trim()&&!name.trim())throw fail('请上传照片，或填写植物名称与特征');
    const images=[];
    for(const photo of photos){
     const bytes=Buffer.from(await photo.arrayBuffer()),mime=imageMime(bytes);
     if(!mime||mime!==photo.type||(ocr||config.provider==='bigmodel')&&mime==='image/webp')throw fail(ocr?'请选择有效的 JPG 或 PNG 图片':'请选择有效的 JPG、PNG 或 WebP 图片');
     images.push({bytes,mime});
    }
    const thread=threadId?sql.prepare('SELECT * FROM threads WHERE id=? AND owner=?').get(threadId,user.id):null;if(threadId&&!thread)throw fail('记录不存在',404);
    const previous=thread?enrichIdentification(JSON.parse(lastTurn.get(threadId,user.id)?.answer||'null')):null;
    if(ocr){
     const result=await recognizeText({config,image:images[0],signal:request.signal,fetchImpl});
     if(account(request)?.id!==user.id)throw fail('登录已失效，请重新登录',401);
     return json(result);
    }
    const nameReview=await reviewPlantNames({name,description:text,previous,commonSearch:references.commonNames,signal:request.signal});
    const textWithoutLabel=text.trim().replace(/^(?:学名|名称)[：:]\s*/,'').replace(/[？?。]$/,'').trim();
    const nameOnly=!images.length&&!previous&&(Boolean(name.trim()&&!textWithoutLabel)||
     nameReview.some(review=>review.input===textWithoutLabel&&Boolean(textWithoutLabel)));
    const facts=knowledgeContext(text,previous,nameReview);
    const cachedCandidates=[...(previous?.candidates||[]),...nameReview.filter(hint=>hint.name).map(hint=>({scientificName:hint.name}))];
    const initial=comparisonEntries({name,text,candidates:cachedCandidates});
    const deadline=AbortSignal.any([request.signal,AbortSignal.timeout(85000)]);
    const options={config,images,text,plantName:name,nameOnly,signal:deadline,fetchImpl};
    const baseNames=[name,textWithoutLabel,...cachedCandidates.map(candidate=>candidate.scientificName)];
    const initialMaterials=materialEvidenceFor(baseNames);
    let archiveClues=await archiveTaxonomy(baseNames,deadline);
    const reference=comparisonPhoto(nameReview.filter(hint=>hint.rank==='species'&&hint.kind!=='spelling').map(hint=>hint.name),images);
    let rows=initial,refinement='',answer=await identify({...options,previous,reference,
     archiveClues,materialEvidence:initialMaterials,knowledge:[facts,comparisonContext(initial)].filter(Boolean).join('\n\n')});
    if(!answer){
     if(account(request)?.id!==user.id)throw fail('登录已失效，请重新登录',401);
     if(!thread)throw fail('本次识别未生成可用结果，请稍后重试。',502,'identify_invalid_result');
     const saved=lastTurn.get(threadId,user.id);
     if(!saved)throw fail('识别记录已删除，未恢复记录',409);
     const round=savedRounds.all(threadId,user.id).reduce((value,turn)=>turnRound(value,turn.round),0);
     return json({reused:true,threadId,turnId:saved.id,description:saved.description,
      answer:enrichIdentification({...JSON.parse(saved.answer),round})});
    }
    const knownArchiveNames=new Set(archiveClues.map(taxon=>taxon.name));
    let newArchiveSpecies=[];
    let materialEvidence=initialMaterials;
    if(answer.candidates.length&&!deadline.aborted){
     const candidateNames=answer.candidates.flatMap(candidate=>[candidate.scientificName,candidate.name]);
     materialEvidence=materialEvidenceFor([...baseNames,...candidateNames]);
     // Query again once photo candidates are available. The bridge reads current archive state.
     archiveClues=await archiveTaxonomy([...candidateNames,...baseNames],deadline);
     newArchiveSpecies=archiveClues.filter(taxon=>taxon.rank==='species'&&!knownArchiveNames.has(taxon.name));
    }
    if(images.length&&form.get('refine')==='yes'&&answer.resolution?.rank!=='species'&&!deadline.aborted){
     const expanded=comparisonEntries({name,text,candidates:[...cachedCandidates,...answer.candidates]});
     const known=new Set(initial.map(entry=>entry.id));
     const archiveRefinement=answer.resolution?.rank!=='species'&&newArchiveSpecies.length;
     const newMaterial=materialEvidence.filter(item=>!initialMaterials.some(previous=>previous.title===item.title&&previous.text===item.text));
     const materialRefinement=answer.resolution?.rank!=='species'&&newMaterial.length;
     if(archiveRefinement||materialRefinement||expanded.some(entry=>entry.traits&&entry.kind!=='locality'&&!known.has(entry.id))){
      const initialAnswer=answer;
      refinement='checked';
      try{
       const knownLabel=answer.candidates[0];
       const checkedReference=reference||comparisonPhoto([findKnowledge(knownLabel?.scientificName||'','species')?.name],images);
       const checked=await identify({...options,previous:initialAnswer,refining:true,reference:checkedReference,archiveClues,materialEvidence,
        knowledge:[facts,comparisonContext(expanded)].join('\n\n')});
       if(!checked)refinement='first-result';
       else{
        const top=checked.candidates[0];
        const visibleIds=new Set((checked.comparisons||[]).filter(item=>item.visible.length).map(item=>item.id));
        const topSpecies=findKnowledge(top?.scientificName||'','species')?.name;
        const publishedMatch=expanded.some(entry=>entry.kind==='species'&&entry.taxon===topSpecies&&visibleIds.has(entry.id));
        const archiveMatch=checked.observations.visible.length&&newArchiveSpecies.some(taxon=>taxon.name===topSpecies);
        const materialMatch=topSpecies&&checked.observations.visible.length&&newMaterial.some(item=>item.taxon===topSpecies);
        const newSpecies=checked.resolution?.rank==='species'&&initialAnswer.resolution?.rank!=='species'&&
         top?.evidence?.length&&(publishedMatch||archiveMatch||materialMatch);
        const newComparisons=expanded.some(entry=>entry.traits&&entry.kind!=='locality'&&visibleIds.has(entry.id));
        if(newSpecies||newComparisons){
         answer=newSpecies?checked:{...initialAnswer,comparisons:checked.comparisons};
         rows=expanded;
        }
       }
      }catch{refinement='first-result'}
     }else refinement='no-new-evidence';
    }
    attachComparisons(answer,rows,images.length>0);
    if(account(request)?.id!==user.id)throw fail('登录已失效，请重新登录',401);
    if(nameReview.length)answer.nameReview=nameReview;
    if(refinement)answer.refinement=refinement;
    const id=thread?.id||randomUUID(),turnId=randomUUID(),created=now();
    const identity=threadPlantIdentity(id,answer,name);
    sql.exec('BEGIN IMMEDIATE');
    try{
     if(thread){
      if(!sql.prepare('SELECT id FROM threads WHERE id=? AND owner=?').get(id,user.id))throw fail('记录已删除，未恢复记录',409);
     }else sql.prepare('INSERT INTO threads VALUES (?,?,?,?,?)').run(id,user.id,text.trim().slice(0,40)||identity.label||'照片识别',created,created);
     answer.round=savedRounds.all(id,user.id).reduce((round,turn)=>turnRound(round,turn.round),0)+1;
     sql.prepare('INSERT INTO turns VALUES (?,?,?,?,?,?)').run(turnId,id,user.id,text,JSON.stringify(answer),created);
     upsertThreadPlant.run(id,user.id,identity.key,identity.label);
     sql.prepare('UPDATE threads SET updated=? WHERE id=? AND owner=?').run(created,id,user.id);
     pruneOwner(user.id);refreshOwnerTitles.run(user.id);sql.exec('COMMIT');
    }catch(error){sql.exec('ROLLBACK');throw error}
    return json({threadId:id,turnId,answer:{...enrichIdentification(answer),...(archiveClues.length?{archiveClues}:{})}});
   }finally{active.delete(user.id)}
  }
  return json({error:'接口不存在'},404);
 }
 return {sql,async fetch(request,options){try{return await route(request,options)}catch(error){return json({error:error.status?error.message:'服务暂时无法完成操作，请稍后重试',...(error.status&&error.code?{code:error.code}:{})},error.status||500)}},close(){for(const id of [...bookUploads.keys()])dropBookUpload(id);books.close();sql.close()}};
}
export function listen(app,{origin,port=3110,host='127.0.0.1'}={}){
 const server=http.createServer(async(req,res)=>{const abort=new AbortController();res.on('close',()=>{if(!res.writableEnded)abort.abort()});try{const request=new Request(new URL(req.url,origin),{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Readable.toWeb(req),duplex:'half'}:{}),signal:abort.signal});const local=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);const response=await app.fetch(request,{ip:local?(req.headers['x-real-ip']||req.socket.remoteAddress):req.socket.remoteAddress});res.writeHead(response.status,Object.fromEntries(response.headers));if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end()}catch{res.writeHead(500);res.end('请求失败')}});server.requestTimeout=120000;server.headersTimeout=15000;server.listen(port,host);return server;
}
// Node resolves the release symlink in import.meta.url, but retains it in argv.
function isEntryPoint(){
 const entry=process.argv[1];
 if(!entry)return false;
 try{return realpathSync(entry)===fileURLToPath(import.meta.url)}
 catch(error){if(error.code==='ENOENT')return false;throw error}
}

if(isEntryPoint()){
 const origin=process.env.PLANT_ID_ORIGIN||'https://gloriouscarnivorousplants.top';
 const app=createPlantId({origin,dataDirectory:process.env.PLANT_ID_DATA_DIR||'/var/lib/plant-id'});
 const server=listen(app,{origin,port:Number(process.env.PLANT_ID_PORT||3110)});
 server.on('listening',()=>console.log('识植助手已在本机端口 '+server.address().port+' 启动'));
 for(const name of ['SIGTERM','SIGINT']){
  process.on(name,()=>server.close(()=>{app.close();process.exit(0)}));
 }
}
