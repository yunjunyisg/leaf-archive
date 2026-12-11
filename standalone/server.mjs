import {readFileSync} from 'node:fs';
import {classificationWriteDatabase} from './taxonomy-labels.mjs';
import {globalBoundaryRoutes} from './global-boundaries.mjs';
import {taxonomyRoutes} from './taxonomy.mjs';
import {profileRoutes} from './profile.mjs';
import {withAccountUi,accountUiClient,compatClient} from './account-ui.mjs';
import {accountDeletionRoutes,cleanupDeletedObjects} from './account-deletion.mjs';
import {withFilingFooter} from './filing.mjs';
import {sessionAccount,isAdmin,recordActivity,accountSecurity} from './access.mjs';
import {adminRoutes} from './admin.mjs';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createGzip} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import worker from '../dist/server/index.js';
import {openDatabase,diskBucket} from './storage.mjs';
import {createLocalAuth} from './local-auth.mjs';
import {recognitionLookup,recognitionServer,recognitionSocket} from './recognition-sharing.mjs';
const launcher=readFileSync(new URL('./launcher-page.html',import.meta.url),'utf8');
const presentation=readFileSync(new URL('./ui.css',import.meta.url),'utf8');
export function createApp({dataDirectory,origin,env={}}){
 const site=new URL(origin);if(site.protocol!=='https:'||site.pathname!=='/'||site.search||site.hash)throw Error('SITE_ORIGIN 必须是 HTTPS 网站根地址');
 const database=openDatabase(dataDirectory),BUCKET=diskBucket(path.join(dataDirectory,'objects'),{sql:database.sql}),login=createLocalAuth(database.sql);
 // Ignore caller-supplied identity and runtime TRUST_SITES_IDENTITY, including forwarded headers.
 const bindings={...env,DB:database.DB,BUCKET,TRUST_SITES_IDENTITY:'false'};
 const app={database,BUCKET,origin:site.origin,recognitionLookup:recognitionLookup(database.sql),async fetch(request,ip){
  const headers=new Headers(request.headers);headers.delete('oai-authenticated-user-id');headers.delete('oai-authenticated-user-email');
  const url=new URL(request.url);if(url.origin!==site.origin)return new Response('Invalid site origin',{status:400});
  request=new Request(request,{headers});
  const htmlPage=response=>withFilingFooter(response,headers.get('User-Agent')||'');
  if(url.pathname==='/healthz')return Response.json({status:'ok'},{headers:{'Cache-Control':'no-store'}});
  if(!['GET','HEAD','OPTIONS'].includes(request.method)&&request.headers.get('Origin')!==site.origin)return new Response('请求来源无效',{status:403});
  if(url.pathname==='/compat.js')return new Response(request.method==='HEAD'?null:compatClient,{headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}});
  if(url.pathname==='/account-ui.js')return new Response(accountUiClient,{headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}});
  if(['GET','HEAD'].includes(request.method)){
   const publicHeaders={'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'};
   if(url.pathname==='/ui.css')return new Response(request.method==='HEAD'?null:presentation,{headers:{...publicHeaders,'Content-Type':'text/css; charset=utf-8'}});
   if(url.pathname==='/'){
    const rootHeaders={'Cache-Control':'no-store',Vary:'User-Agent','X-Content-Type-Options':'nosniff'};
    if(/\bLeafArchiveClient\/|; wv\)/.test(headers.get('User-Agent')||''))return new Response(null,{status:302,headers:{...rootHeaders,Location:'/collection'}});
    return htmlPage(new Response(request.method==='HEAD'?null:launcher,{headers:{...rootHeaders,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'"}}));
   }
  }
  const session=sessionAccount(database.sql,request);
  if(request.method==='GET'&&session&&isAdmin(database.sql,session.owner)&&['/auth/local','/auth/register'].includes(url.pathname))return new Response(null,{status:303,headers:{Location:accountSecurity(database.sql,session.owner).must_change?'/auth/change-password':'/admin','Cache-Control':'private, no-store'}});
  const authenticated=await login(request,ip);if(authenticated)return htmlPage(authenticated);
  if(session)recordActivity(database.sql,session.owner);
  if(session&&accountSecurity(database.sql,session.owner).must_change&&url.pathname!=='/api/auth/logout'){
   const headers={'Cache-Control':'private, no-store'};
   if(url.pathname.startsWith('/api/')||url.pathname.startsWith('/images/'))return Response.json({error:'请先修改密码',code:'PASSWORD_CHANGE_REQUIRED',redirect:'/auth/change-password'},{status:403,headers});
   return new Response(null,{status:303,headers:{...headers,Location:'/auth/change-password'}});
  }
  const taxonomy=await taxonomyRoutes(request,{sql:database.sql,session});if(taxonomy)return taxonomy;
  const personal=await profileRoutes(request,{sql:database.sql,bucket:BUCKET,session});if(personal)return htmlPage(personal);
  const deletion=await accountDeletionRoutes(request,{sql:database.sql,bucket:BUCKET,session,ip});if(deletion)return htmlPage(deletion);
  if(session&&isAdmin(database.sql,session.owner)){
   if(['/collection','/collection/', '/origins','/origins/','/classification','/classification/','/offline.html'].includes(url.pathname))return new Response(null,{status:303,headers:{Location:'/admin','Cache-Control':'private, no-store'}});
   if(/^\/api\/(plants|taxa|images)(\/|$)/.test(url.pathname))return Response.json({error:'管理员账号仅提供数据、管理和用户总植物地图功能'},{status:403,headers:{'Cache-Control':'private, no-store'}});
  }
  const administrative=await adminRoutes(request,{sql:database.sql,bucket:BUCKET,dataDirectory,session});if(administrative)return htmlPage(administrative);
  const boundaries=await globalBoundaryRoutes(request);if(boundaries)return boundaries;
  const write=session&&['POST','PUT'].includes(request.method)&&/^\/api\/(plants|taxa)(\/|$)/.test(url.pathname);
  const response=await worker.fetch(request,write?{...bindings,DB:classificationWriteDatabase(database,session.owner)}:bindings);
  if(url.pathname==='/api/auth'&&response.ok){
   const state=await response.json(),admin=Boolean(session&&isAdmin(database.sql,session.owner));
   if(state.user&&session){
    const local=database.sql.prepare('SELECT nickname FROM local_accounts WHERE owner=?').get(session.owner);
    if(local)state.user.nickname=local.nickname;
    if(!admin)state.archiveVersion=database.archiveVersion(session.owner);
   }
   return Response.json({...state,passwordLogin:true,legacyLogin:false,isAdmin:admin},{headers:{'Cache-Control':'private, no-store'}});
  }
  return htmlPage(await withAccountUi(response));
 },close:()=>database.close()};
 const pending=new Map(),handle=app.fetch.bind(app);
 app.fetch=async(request,ip)=>{
  const url=new URL(request.url),session=sessionAccount(database.sql,request);
  if(!session||!['POST','PUT','DELETE'].includes(request.method)||!/^\/api\/(plants|taxa|taxonomy\/(branch|assign))(\/|$)/.test(url.pathname))return handle(request,ip);
  const previous=pending.get(session.owner)||Promise.resolve();let finish;const next=new Promise(resolve=>finish=resolve);pending.set(session.owner,next);
  await previous;try{return await handle(request,ip)}finally{finish();if(pending.get(session.owner)===next)pending.delete(session.owner)}
 };
 return app;
}
export function httpServer(app){
 return createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,app.origin);if(url.origin!==app.origin){res.writeHead(400);res.end();return}
   const chunks=[];let size=0;const bodyLimit=url.pathname==='/api/images'?22*1024*1024:10*1024*1024;
   if(!['GET','HEAD'].includes(req.method))for await(const chunk of req){size+=chunk.length;if(size>bodyLimit){res.writeHead(413);res.end('Request too large');return}chunks.push(chunk)}
   const headers=new Headers();for(const [key,value] of Object.entries(req.headers))if(value!==undefined)headers.set(key,Array.isArray(value)?value.join(', '):value);
   const request=new Request(url,{method:req.method,headers,...(chunks.length?{body:Buffer.concat(chunks)}:{})});
   // The application listens only on loopback; Nginx must overwrite X-Real-IP.
   const clientIp=String(req.headers['x-real-ip']||req.socket.remoteAddress).slice(0,128);
   const response=await app.fetch(request,clientIp);
   for(const [key,value] of response.headers)if(key.toLowerCase()!=='set-cookie')res.setHeader(key,value);
   if(response.headers.getSetCookie().length)res.setHeader('Set-Cookie',response.headers.getSetCookie());
   res.statusCode=response.status;
   if(req.method==='HEAD'||!response.body){res.end();return}
   const compress=/\bgzip\b/.test(req.headers['accept-encoding']||'')&&!response.headers.has('Content-Encoding')&&/^(text\/|application\/(javascript|json))/.test(response.headers.get('Content-Type')||'')&&!response.headers.get('Cache-Control')?.includes('no-transform');
   if(compress){res.setHeader('Content-Encoding','gzip');res.setHeader('Vary','Accept-Encoding');res.removeHeader('Content-Length');await pipeline(Readable.fromWeb(response.body),createGzip(),res)}else await pipeline(Readable.fromWeb(response.body),res);
  }catch{if(!res.headersSent){res.writeHead(500,{'Cache-Control':'no-store'});res.end('服务暂时不可用')}else res.destroy()}
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 process.umask(0o077);
 const app=createApp({dataDirectory:process.env.LEAF_DATA_DIR||'/var/lib/leaf-archive',origin:process.env.SITE_ORIGIN||'https://gloriouscarnivorousplants.top',env:process.env});
 await cleanupDeletedObjects(app.database.sql,app.BUCKET);
 const cleanupTimer=setInterval(()=>cleanupDeletedObjects(app.database.sql,app.BUCKET).catch(()=>{}),30000);cleanupTimer.unref();
 const server=httpServer(app),port=Number(process.env.PORT||3100);server.listen(port,'127.0.0.1',()=>console.log('Leaf Archive listening on 127.0.0.1:'+port));
 const catalog=process.platform==='linux'?recognitionServer(app.recognitionLookup):null;
 catalog?.on('error',error=>console.error('识植助手分类检索接口未能启动：'+error.code));
 catalog?.listen(recognitionSocket);
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{clearInterval(cleanupTimer);catalog?.close();server.close(()=>{app.close();process.exit(0)});setTimeout(()=>process.exit(1),10000).unref()});
}
