import test from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm,readdir,readFile,writeFile} from 'node:fs/promises';import os from 'node:os';
import {createPlantId,listen} from '../server.mjs';import {modelConfiguration,validateAnswer} from '../model.mjs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createReferences} from '../references.mjs';
import {createMaterials} from '../materials.mjs';
import {enrichIdentification,findKnowledge,reviewPlantNames} from '../knowledge.mjs';
const origin='https://gloriouscarnivorousplants.top',answer={summary:'可能是蒲公英属，需要核对叶片。',observations:{visible:['黄色头状花序'],described:[],uncertain:['叶片未拍清']},candidates:[{name:'蒲公英属',scientificName:'Taraxacum',rank:'属',probability:65,evidence:['黄色花序'],distinguish:['核对叶片和总苞']}],otherProbability:35,followUp:['补拍基生叶与总苞的近照']},image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=','base64');
async function fixture(overrides={}){const directory=await mkdtemp(os.tmpdir()+'/plant-id-test-'),calls=[],env={PLANT_ID_API_KEY:'test-only-not-a-real-key',...overrides.env};let time=Date.now();const app=createPlantId({dataDirectory:directory,origin,env,dshAnswer:overrides.dshAnswer,materialSourceReader:overrides.materialSourceReader,bookDownloader:overrides.bookDownloader,referenceFetch:overrides.referenceFetch,now:()=>time,fetchImpl:overrides.fetchImpl||(async(url,options)=>{calls.push({url,options,body:JSON.parse(options.body)});return Response.json({choices:[{message:{content:JSON.stringify(answer)}}]})})});const f={app,directory,calls,async request(path,{method='GET',cookie,body,headers={}}={}){return app.fetch(new Request(origin+'/plant-id/'+path,{method,headers:{Origin:origin,...(cookie?{Cookie:cookie}:{}),...headers},...(body?{body}: {})}))},async register(name='first_user'){const r=await this.request('api/register',{method:'POST',body:JSON.stringify({username:name,password:'test-password-123'}),headers:{'Content-Type':'application/json'}});assert.equal(r.status,200);return {cookie:r.headers.get('Set-Cookie').split(';')[0],user:(await r.json()).user}},form({threadId='',text='在成都拍摄',plantName='',images=[image],consent='yes'}={}){const form=new FormData();form.set('text',text);if(plantName)form.set('plantName',plantName);form.set('consent',consent);if(threadId)form.set('threadId',threadId);for(const bytes of images)form.append('images',new Blob([bytes],{type:'image/png'}),'leaf.png');return form},advance(ms){time+=ms},async close(){app.close();await rm(directory,{recursive:true,force:true})}};return f}
test('independent accounts, scoped sessions and separate history; actual image bytes reach the mainland vision endpoint',async()=>{const f=await fixture();try{const a=await f.register(),b=await f.register('second_user');const r=await f.request('api/identify',{method:'POST',cookie:a.cookie,body:f.form()});assert.equal(r.status,200);const data=await r.json();assert.equal(data.answer.candidates[0].name,'蒲公英属');assert.equal(data.remaining,undefined);assert.equal(f.calls[0].url,'https://open.bigmodel.cn/api/paas/v4/chat/completions');assert.equal(f.calls[0].body.model,'glm-4.6v-flash');assert.deepEqual(f.calls[0].body.messages[1].content[1].image_url,{url:'data:image/png;base64,'+image.toString('base64')});assert.equal(f.calls[0].body.thinking.type,'disabled');assert.deepEqual((await (await f.request('api/threads',{cookie:b.cookie})).json()).threads,[]);for(const method of ['GET','DELETE'])assert.equal((await f.request('api/threads/'+data.threadId,{method,cookie:b.cookie})).status,404);assert.equal((await f.request('api/threads',{cookie:'leaf_session=forged'})).status,401);assert.ok((await readdir(f.directory)).every(name=>name.startsWith('plant-id.sqlite')));const session=await f.request('api/session',{cookie:a.cookie});assert.equal((await session.json()).provider,'智谱开放平台');const logout=await f.request('api/logout',{method:'POST',cookie:a.cookie});assert.match(logout.headers.get('Set-Cookie'),/Path=\/plant-id\/; HttpOnly; SameSite=Strict; Secure/);assert.equal((await f.request('api/threads',{cookie:a.cookie})).status,401)}finally{await f.close()}});
test('follow-up uses only the selected owner history; deleting a thread does not delete another app or other accounts',async()=>{const f=await fixture();try{const a=await f.register(),b=await f.register('second_user');const data=await(await f.request('api/identify',{method:'POST',cookie:a.cookie,body:f.form()})).json();assert.equal((await f.request('api/identify',{method:'POST',cookie:b.cookie,body:f.form({threadId:data.threadId})})).status,404);const next=await f.request('api/identify',{method:'POST',cookie:a.cookie,body:f.form({threadId:data.threadId,text:'叶缘有锯齿',images:[]})});assert.equal(next.status,200);assert.match(f.calls[1].body.messages[1].content[0].text,/蒲公英属/);assert.equal(f.calls[1].body.messages[1].content.length,1);const turns=(await(await f.request('api/threads/'+data.threadId,{cookie:a.cookie})).json()).turns;assert.equal(turns.length,2);assert.equal((await f.request('api/threads/'+data.threadId,{method:'DELETE',cookie:a.cookie})).status,200);assert.equal(f.app.sql.prepare('SELECT count(*) n FROM turns').get().n,0);assert.equal(f.app.sql.prepare('SELECT count(*) n FROM users').get().n,2)}finally{await f.close()}});
test('origin, consent, malformed images and empty input fail before any paid request',async()=>{const f=await fixture();try{const a=await f.register();assert.equal((await f.request('api/identify',{method:'POST',cookie:a.cookie,body:f.form(),headers:{Origin:'https://other.example'}})).status,403);for(const form of [f.form({consent:'no'}),f.form({images:[Buffer.from('not an image')]}),f.form({images:[],text:''}),f.form({images:[image,image,image,image]})])assert.equal((await f.request('api/identify',{method:'POST',cookie:a.cookie,body:form})).status,400);assert.equal(f.calls.length,0)}finally{await f.close()}});
test('keeps ten plant identification records without counting follow-up rounds toward the limit; old daily limits never block calls',async()=>{
 const f=await fixture({env:{PLANT_ID_DAILY_LIMIT:'1',PLANT_ID_GLOBAL_DAILY_LIMIT:'1'}});
 try{
  const a=await f.register(),b=await f.register('second_user');
  const identify=(user,text,threadId)=>f.request('api/identify',{method:'POST',cookie:user.cookie,body:f.form({text,threadId})});
  const first=await(await identify(a,'最早植物')).json(),second=await(await identify(a,'多轮植物')).json();
  assert.equal(first.answer.round,1);
  // A thread stored before round numbering can still be continued.
  f.app.sql.prepare("UPDATE turns SET answer=json_remove(answer,'$.round') WHERE id=?").run(second.turnId);
  assert.equal((await identify(b,'其他账号结果')).status,200);
  for(let index=0;index<10;index++){
   const response=await identify(a,'补充轮次'+index,second.threadId);
   assert.equal(response.status,200);
   assert.equal((await response.json()).answer.round,index+2);
  }
  assert.equal((await f.request('api/threads/'+first.threadId,{cookie:a.cookie})).status,200);
  const {thread,turns}=await(await f.request('api/threads/'+second.threadId,{cookie:a.cookie})).json();
  assert.equal(thread.title,'多轮植物');
  assert.deepEqual(turns.map(turn=>turn.description),['多轮植物',...Array.from({length:10},(_,i)=>'补充轮次'+i)]);
  assert.deepEqual(turns.map(turn=>turn.answer.round),Array.from({length:11},(_,i)=>i+1));
  for(let index=0;index<9;index++){
   const extra=await identify(a,'新增植物'+index);
   assert.equal(extra.status,200);
  }
  assert.equal((await f.request('api/threads/'+first.threadId,{cookie:a.cookie})).status,404);
  assert.equal((await f.request('api/threads/'+second.threadId,{cookie:a.cookie})).status,200);
  assert.equal((await(await f.request('api/threads',{cookie:a.cookie})).json()).threads.length,10);
  assert.equal(f.app.sql.prepare('SELECT count(*) n FROM turns WHERE owner=?').get(b.user.id).n,1);
  assert.equal(f.calls.length,22);
 }finally{await f.close()}
});
test('unconfigured service is explicit and cannot fabricate results or leak server keys',async()=>{const f=await fixture({env:{PLANT_ID_API_KEY:''}});try{const a=await f.register();assert.equal((await(await f.request('api/session',{cookie:a.cookie})).json()).configured,false);const r=await f.request('api/identify',{method:'POST',cookie:a.cookie,body:f.form()});assert.equal(r.status,503);assert.equal(f.calls.length,0);assert.equal(f.app.sql.prepare('SELECT count(*) n FROM threads').get().n,0);assert.equal((await f.request('persona.txt')).status,404);assert.equal((await f.request('server.mjs')).status,404)}finally{await f.close()}});
test('upstream errors are sanitized, invalid model output never becomes a history entry',async()=>{for(const type of ['authorization','bad-answer','transport']){const f=await fixture({fetchImpl:async()=>{if(type==='transport')throw Error('test-only-not-a-real-key');if(type==='authorization')return new Response('test-only-not-a-real-key',{status:401});return Response.json({choices:[{message:{content:'   '}}]})}});try{const a=await f.register(),r=await f.request('api/identify',{method:'POST',cookie:a.cookie,body:f.form()});assert.ok(r.status>=500);assert.ok(!(await r.text()).includes('test-only-not-a-real-key'));assert.equal(f.app.sql.prepare('SELECT count(*) n FROM threads').get().n,0)}finally{await f.close()}}});
test('in-flight concurrency limits and session revocation prevent late private writes',async()=>{let release;const f=await fixture({env:{PLANT_ID_CONCURRENCY:'1'},fetchImpl:()=>new Promise(resolve=>release=()=>resolve(Response.json({choices:[{message:{content:JSON.stringify(answer)}}]})))});try{const a=await f.register(),b=await f.register('second_user');const pending=f.request('api/identify',{method:'POST',cookie:a.cookie,body:f.form()});while(!release)await new Promise(resolve=>setImmediate(resolve));assert.equal((await f.request('api/identify',{method:'POST',cookie:b.cookie,body:f.form()})).status,429);await f.request('api/logout',{method:'POST',cookie:a.cookie});release();assert.equal((await pending).status,401);assert.equal(f.app.sql.prepare('SELECT count(*) n FROM threads').get().n,0)}finally{await f.close()}});
test('model configuration cannot send secrets to overseas, arbitrary or mismatched endpoints',()=>{for(const input of [{PLANT_ID_BASE_URL:'https://evil.example/api/paas/v4'},{PLANT_ID_BASE_URL:'https://open.bigmodel.cn@evil.example/api/paas/v4'},{PLANT_ID_BASE_URL:'http://open.bigmodel.cn/api/paas/v4'},{PLANT_ID_PROVIDER:'dashscope',PLANT_ID_BASE_URL:'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'},{PLANT_ID_MODEL:'glm-4-flash'},{PLANT_ID_MODEL:'glm-4v-flash'}])assert.throws(()=>modelConfiguration(input));const qwen=modelConfiguration({PLANT_ID_PROVIDER:'dashscope',PLANT_ID_BASE_URL:'https://workspace-test.cn-beijing.maas.aliyuncs.com/compatible-mode/v1',DASHSCOPE_API_KEY:'test'});assert.equal(qwen.key,'test');assert.equal(qwen.providerName,'阿里云百炼');assert.throws(()=>validateAnswer({...answer,otherProbability:90}));assert.deepEqual(validateAnswer(answer),answer)});
test('native HTTP serves a CSP-protected independent page, registration and real multipart transport',async()=>{const f=await fixture(),server=listen(f.app,{origin,port:0});try{await new Promise(resolve=>server.once('listening',resolve));const url='http://127.0.0.1:'+server.address().port;const page=await fetch(url+'/plant-id/');assert.equal(page.status,200);assert.match(page.headers.get('Content-Security-Policy'),/script-src 'self'/);assert.match(await page.text(),/识植助手/);const r=await fetch(url+'/plant-id/api/register',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({username:'http_user',password:'test-password-123'})});assert.equal(r.status,200);const cookie=r.headers.get('Set-Cookie').split(';')[0],result=await fetch(url+'/plant-id/api/identify',{method:'POST',headers:{Origin:origin,Cookie:cookie},body:f.form()});assert.equal(result.status,200);assert.equal((await result.json()).answer.otherProbability,35)}finally{await new Promise(resolve=>server.close(resolve));await f.close()}});
test('reopening prunes legacy histories and keeps sessions and recent results',async()=>{
 const f=await fixture();
 let reopened;
 try{
  const a=await f.register(),sql=f.app.sql;
  for(let index=0;index<13;index++){
   const id=crypto.randomUUID();
   sql.prepare('INSERT INTO threads VALUES (?,?,?,?,?)').run(id,a.user.id,'旧记录'+index,index,index);
   sql.prepare('INSERT INTO turns VALUES (?,?,?,?,?,?)').run(crypto.randomUUID(),id,a.user.id,'结果'+index,JSON.stringify(answer),index);
  }
  assert.ok(!sql.prepare('SELECT password FROM users').get().password.includes('test-password-123'));
  f.app.close();
  reopened=createPlantId({dataDirectory:f.directory,origin,env:{PLANT_ID_API_KEY:'test'}});
  const get=path=>reopened.fetch(new Request(origin+'/plant-id/api/'+path,{headers:{Cookie:a.cookie}}));
  const data=await(await get('session')).json();
  assert.equal(data.user.username,'first_user');
  assert.equal(data.historyLimit,10);
  const {threads}=await(await get('threads')).json();
  assert.deepEqual(threads.map(t=>t.title),Array.from({length:10},(_,i)=>'结果'+(12-i)));
  assert.equal(reopened.sql.prepare('SELECT count(*) n FROM turns').get().n,10);
 }finally{if(reopened)reopened.close();await rm(f.directory,{recursive:true,force:true})}
});
test('login checks passwords, registration can be disabled, and oversized bodies cannot invoke vision',async()=>{const f=await fixture();try{const a=await f.register();const wrong=await f.request('api/login',{method:'POST',body:JSON.stringify({username:'first_user',password:'wrong-password'})});assert.equal(wrong.status,401);const login=await f.request('api/login',{method:'POST',body:JSON.stringify({username:'first_user',password:'test-password-123'})});assert.equal(login.status,200);const large=new Uint8Array(11*1024*1024+1);assert.equal((await f.request('api/identify',{method:'POST',cookie:a.cookie,body:large,headers:{'Content-Type':'multipart/form-data; boundary=test'}})).status,413);assert.equal(f.calls.length,0)}finally{await f.close()}const disabled=await fixture({env:{PLANT_ID_REGISTRATION:'false'}});try{assert.equal((await disabled.request('api/register',{method:'POST',body:JSON.stringify({username:'blocked_user',password:'test-password-123'})})).status,403)}finally{await disabled.close()}});

test('OCR returns plain transcription, ignores old daily quotas and creates no plant history', async () => {
 const original = '捕蝇草 A-17\nDionaea muscipula';
 const calls = [];
 const f = await fixture({env:{PLANT_ID_DAILY_LIMIT:'1'},fetchImpl:async (url,options) => {
  calls.push({url,body:JSON.parse(options.body)});
  return Response.json({choices:[{finish_reason:'stop',message:{content:original}}]});
 }});
 try{
  const {cookie} = await f.register();
  const body = () => f.form({text:''});
  assert.equal((await f.request('ocr')).status,302);
  assert.equal((await f.request('ocr')).headers.get('Location'),'/plant-id/');
  assert.equal((await f.request('api/ocr',{method:'POST',body:body()})).status,401);
  assert.equal((await f.request('api/ocr',{method:'POST',cookie,body:f.form({text:'',consent:'no'})})).status,400);
  assert.equal((await f.request('api/ocr',{method:'POST',cookie,body:f.form({text:'',images:[image,image]})})).status,400);
  const response = await f.request('api/ocr',{method:'POST',cookie,body:body()});
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{text:original,truncated:false});
  assert.equal(calls.length,1);
  assert.equal(calls[0].body.model,'glm-4.6v-flash');
  assert.equal(calls[0].body.messages[0].content[1].image_url.url,'data:image/png;base64,'+image.toString('base64'));
  assert.deepEqual((await (await f.request('api/threads',{cookie})).json()).threads,[]);
  assert.equal((await f.request('api/ocr',{method:'POST',cookie,body:body()})).status,200);
 }finally{await f.close()}
});

test('recognition accepts wrapped JSON, integer percent strings and omitted optional notes', async () => {
 const payload={
  summary:answer.summary,
  candidates:[{name:'蒲公英属',probability:'６５％',evidence:'黄色花序'}],
  otherProbability:'35%',
 };
 const f=await fixture({fetchImpl:async (_url,options)=>{
  const request=JSON.parse(options.body);
  assert.match(request.messages[0].content,/只输出一个简短的 JSON/);
  assert.doesNotMatch(request.messages[0].content,/\| 排名 \|/);
  return Response.json({choices:[{finish_reason:'stop',message:{content:'识别如下：\n```json\n'+JSON.stringify(payload)+'\n```'}}]});
 }});
 try{
  const {cookie}=await f.register();
  const response=await f.request('api/identify',{method:'POST',cookie,body:f.form()});
  assert.equal(response.status,200);
  const result=(await response.json()).answer;
  assert.equal(result.candidates[0].probability,65);
  assert.deepEqual(result.candidates[0].evidence,['黄色花序']);
  assert.deepEqual(result.followUp,[]);
  assert.equal(result.otherProbability,35);
 }finally{await f.close()}
});

test('invalid replies reuse the last saved result in the same thread without exposing raw model output', async () => {
 const replies=[
  {finish_reason:'stop',message:{content:'可能是蒲公英属。请核对基生叶。<script>alert(1)</script>'}},
  {finish_reason:'stop',message:{content:JSON.stringify(answer)}},
  {finish_reason:'length',message:{content:'{"summary":"可能是蒲公英属","candidates":['}},
  {finish_reason:'stop',message:{content:JSON.stringify({...answer,otherProbability:90})}},
  {finish_reason:'stop',message:{}},
  {finish_reason:'sensitive'},
 ];
 let calls=0;
 const f=await fixture({fetchImpl:async ()=>Response.json({choices:[replies[calls++]]})});
 try{
  const {cookie}=await f.register();
  const identify=(text,threadId)=>f.request('api/identify',{method:'POST',cookie,body:f.form({text,threadId})});
  const first=await identify('第一次识别');
  assert.equal(first.status,502);
  assert.equal((await first.json()).code,'identify_invalid_result');
  assert.equal(f.app.sql.prepare('SELECT count(*) n FROM threads').get().n,0);
  const saved=await (await identify('保存的描述')).json();
  for(const _ of replies.slice(2,5)){
   const response=await identify('尝试补充的描述',saved.threadId);
   assert.equal(response.status,200);
   assert.equal(response.headers.get('Cache-Control'),'private, no-store');
   assert.deepEqual(await response.json(),{
    reused:true,threadId:saved.threadId,turnId:saved.turnId,description:'保存的描述',answer:saved.answer,
   });
  }
  const blocked=await identify('内容过滤',saved.threadId);
  assert.equal(blocked.status,502);
  assert.match((await blocked.json()).error,/未能处理本次内容/);
  assert.equal(calls,replies.length);
  assert.equal(f.app.sql.prepare('SELECT count(*) n FROM turns').get().n,1);
 }finally{await f.close()}
});

test('reference photos require exact plant taxon matches, suitable licenses and authenticated same-origin delivery',async()=>{
 const calls=[];
 const f=await fixture({referenceFetch:async (input,options)=>{
  const url=new URL(input);
  calls.push(url);
  assert.equal(options.redirect,'error');
  assert.equal(options.headers.Authorization,undefined);
  if(url.pathname.includes('autocomplete'))return Response.json({results:[
   {id:1,name:'Taraxacum officinale',iconic_taxon_name:'Plantae',rank:'species'},
   {id:42,name:'Taraxacum',iconic_taxon_name:'Plantae',rank:'genus',wikipedia_url:'https://en.wikipedia.org/wiki/Taraxacum'},
  ]});
  if(url.pathname==='/v1/taxa/42')return Response.json({results:[{id:42,name:'Taraxacum',wikipedia_url:'https://en.wikipedia.org/wiki/Taraxacum',wikipedia_summary:'<i>Taraxacum</i> is a genus of flowering plants.'}]});
  if(url.pathname==='/v1/observations'){
   assert.equal(url.searchParams.get('taxon_id'),'42');
   return Response.json({results:[{id:12,taxon:{id:1,name:'Taraxacum officinale',ancestor_ids:[42]},photos:[
    {id:7,license_code:'cc-by-nc',attribution:'A',url:'https://inaturalist-open-data.s3.amazonaws.com/photos/7/square.jpg'},
    {id:8,license_code:'cc-by',attribution:'B',url:'https://example.com/photos/8/square.png'},
    {id:9,license_code:'cc-by',attribution:'C',url:'https://inaturalist-open-data.s3.amazonaws.com/photos/9/square.png'},
   ]}]});
  }
  assert.equal(url.href,'https://inaturalist-open-data.s3.amazonaws.com/photos/9/medium.png');
  return new Response(image,{headers:{'Content-Type':'image/png'}});
 }});
 try{
  const {cookie}=await f.register(),lookup='api/reference?name=Taraxacum&rank='+encodeURIComponent('属');
  assert.equal((await f.request(lookup)).status,401);
  assert.equal((await f.request('api/reference-image/9',{cookie})).status,404);
  const {photo,reading}=await(await f.request(lookup,{cookie})).json();
  assert.deepEqual(photo,{id:'9',scientificName:'Taraxacum officinale',attribution:'C',license:'CC BY',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',source:'https://www.inaturalist.org/observations/12'});
  assert.equal((await f.request('api/reference-image/8',{cookie})).status,404);
  const response=await f.request('api/reference-image/9',{cookie});
  assert.equal(response.headers.get('Content-Type'),'image/png');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()),image);
  assert.deepEqual((await(await f.request('api/reference?name=Unknown',{cookie})).json()),{photo:null});
  assert.equal(reading.text,'Taraxacum is a genus of flowering plants.');
  assert.equal(reading.url,'https://en.wikipedia.org/wiki/Taraxacum');
  assert.equal(calls.length,5);
 }finally{await f.close()}
});

test('local botanical knowledge grounds vision requests and annotates new and historical candidates',async()=>{
 const candidate={...answer.candidates[0],name:'捕蝇草',scientificName:'Dionaea corymbosa',rank:'种',description:'具可闭合捕虫夹的多年生草本。'};
 let context;
 const f=await fixture({fetchImpl:async (_url,options)=>{
  const request=JSON.parse(options.body);
  context=request.messages[0].content;
  assert.equal(request.messages[1].content[1].type,'image_url');
  return Response.json({choices:[{message:{content:JSON.stringify({...answer,candidates:[candidate]})}}]});
 }});
 try{
  const {cookie}=await f.register();
  const response=await f.request('api/identify',{method:'POST',cookie,body:f.form({text:'Dionaea muscipula？'})});
  assert.equal(response.status,200);
  assert.match(context,/Dionaea muscipula \/ species \/ Droseraceae/);
  assert.match(context,/触毛/);
  const data=await response.json();
  const entry=data.answer.candidates[0].knowledge;
  assert.equal(entry.source,'https://www.worldfloraonline.org/taxon/wfo-0000943687');
  assert.equal(entry.gbifSource,'https://www.gbif.org/species/5421410');
  assert.equal(entry.family,'Droseraceae');
  assert.equal(entry.name,'Dionaea muscipula');
  assert.equal(entry.synonym,true);
  assert.deepEqual(new Set(entry.observations.map(row=>row.platform)),new Set(['iNaturalist','Pl@ntNet']));
  assert.equal(entry.traits.name,'Dionaea');
  assert.equal(data.answer.candidates[0].probability,candidate.probability);
  assert.equal(data.answer.candidates[0].description,candidate.description);
  assert.match(context,/典型特征与本轮照片观察区分/);
  const history=await(await f.request('api/threads/'+data.threadId,{cookie})).json();
  assert.deepEqual(history.turns[0].answer.candidates[0].knowledge,entry);
  assert.ok(!f.app.sql.prepare('SELECT answer FROM turns').get().answer.includes('"knowledge"'));
 }finally{await f.close()}
});


test('the WFO index resolves plant names across flowering plants, gymnosperms, ferns and bryophytes',()=>{
 for(const [name,family] of [
  ['Rosa chinensis','Rosaceae'],['Oryza sativa','Poaceae'],['Ginkgo biloba','Ginkgoaceae'],
  ['Dryopteris filix-mas','Dryopteridaceae'],['Marchantia polymorpha','Marchantiaceae'],
 ]){
  const match=findKnowledge(name,'种');
  assert.equal(match.name,name);
  assert.equal(match.family,family);
  assert.equal(match.sourceName,'World Flora Online');
  assert.equal(match.sourceVersion,'2026-06');
  assert.match(match.source,/^https:\/\/www.worldfloraonline.org\/taxon\/wfo-/);
 }
 assert.equal(findKnowledge('Rosa','属').rank,'genus');
 assert.equal(findKnowledge('Rosaceae','科').rank,'family');
 assert.equal(findKnowledge('Rosa chinensis','属'),null);
 assert.equal(findKnowledge('Nonexistentaceae xxyyxzz','种'),null);
});

test('name review resolves accepted names, synonyms and bounded spelling suggestions without guessing abbreviations',async()=>{
 const lookup=(name,description='',previous=null)=>reviewPlantNames({
  name,description,previous,commonSearch:async()=>[],
 });
 for(const [label,kind,accepted] of [
  ['Dionaea muscipula','exact','Dionaea muscipula'],
  ['Dionaea corymbosa','synonym','Dionaea muscipula'],
  ['Dionaea musciupula','spelling','Dionaea muscipula'],
  ['月季','common','Rosa chinensis'],
 ]){
  const [hint]=await lookup(label);
  assert.equal(hint.kind,kind);
  assert.equal(hint.name,accepted);
 }
 assert.deepEqual(await lookup('R. chinensis'),[{input:'R. chinensis',kind:'unmatched'}]);
 const [hint]=await lookup('','我怀疑是 N. ampullaria',{candidates:[{scientificName:'Nepenthes',rank:'属'}]});
 assert.equal(hint.name,'Nepenthes ampullaria');
 assert.equal(hint.kind,'expanded');
 const inline=await lookup('','可能是 rosa chinensis');
 assert.equal(inline[0].name,'Rosa chinensis');
});

test('species results reconcile ordensis with the verified name in new and historical records',async()=>{
 const candidate={...answer.candidates[0],name:'茅膏菜',rank:'种'};
 const species={...answer,summary:'照片显示茅膏菜属植物，符合drosera ordensis特征',
  resolution:{rank:'species',reason:'可见叶柄及毛被'},
  candidates:[
   {...candidate,scientificName:'Drosera ordensis',probability:85},
   {...candidate,scientificName:'drosera ordensis',probability:10},
   {...candidate,scientificName:'Drosera petiolaris',probability:3},
  ],otherProbability:2};
 const f=await fixture({fetchImpl:async()=>Response.json({choices:[{message:{content:JSON.stringify(species)}}]})});
 try{
  const {cookie}=await f.register();
  const result=await f.request('api/identify',{method:'POST',cookie,body:f.form({text:'',plantName:'ordensis'})});
  assert.equal(result.status,200);
  const {answer:current,threadId,turnId}=await result.json();
  assert.equal(current.candidates[0].displayName,'银匙茅膏菜');
  assert.deepEqual(current.candidates.map(({scientificName,probability})=>[scientificName,probability]),[
   ['Drosera ordensis',85],['Drosera petiolaris',3],
  ]);
  assert.equal(current.otherProbability,12);
  assert.equal(current.nameReview[0].kind,'epithet');
  assert.equal(current.nameReview[0].name,'Drosera ordensis');
  assert.equal(current.nameReview[0].source,'https://www.worldfloraonline.org/taxon/wfo-0000946083');
  f.app.sql.prepare('UPDATE turns SET answer=? WHERE id=?').run(JSON.stringify({
   ...species,nameReview:[{input:'ordensis',kind:'unmatched'}],
  }),turnId);
  const history=await (await f.request('api/threads/'+threadId,{cookie})).json();
  assert.equal(history.turns[0].answer.nameReview[0].name,'Drosera ordensis');
  assert.equal(history.turns[0].answer.candidates[0].displayName,'银匙茅膏菜');
  assert.deepEqual(history.turns[0].answer.candidates,current.candidates);
  assert.equal(history.turns[0].answer.otherProbability,12);
  const textOnly=await(await f.request('api/identify',{method:'POST',cookie,body:f.form({text:'ordensis',images:[]})})).json();
  assert.equal(textOnly.answer.resolution.rank,'undetermined');
  assert.equal(textOnly.answer.nameReview[0].name,'Drosera ordensis');
  const ambiguous=await reviewPlantNames({name:'chinensis',description:'',commonSearch:async()=>[]});
  assert.deepEqual(ambiguous,[{input:'chinensis',kind:'unmatched'}]);
 }finally{await f.close()}
});

test('candidate deduplication combines a verified synonym with its accepted taxon',()=>{
 const candidate={name:'捕蝇草',rank:'种'};
 const result=enrichIdentification({...answer,candidates:[
  {...candidate,scientificName:'Dionaea muscipula',probability:65},
  {...candidate,scientificName:'Dionaea corymbosa',probability:20},
 ],otherProbability:15});
 assert.equal(result.candidates.length,1);
 assert.equal(result.candidates[0].knowledge.name,'Dionaea muscipula');
 assert.equal(result.candidates[0].probability,65);
 assert.equal(result.otherProbability,35);
});

test('follow-up uses the prior genus and new evidence to support a species result',async()=>{
 const payloads=[];
 const genus={...answer,candidates:[{...answer.candidates[0],name:'猪笼草属',scientificName:'Nepenthes',rank:'属'}],resolution:{rank:'genus',reason:'只看清叶端卷须和笼口'}};
 const species={...answer,candidates:[{...answer.candidates[0],name:'苹果猪笼草',scientificName:'Nepenthes ampullaria',rank:'种'}],resolution:{rank:'species',reason:'补拍显示植株基部有簇生短壶状下位笼及狭小反折笼盖'}};
 const f=await fixture({fetchImpl:async (_url,options)=>{
  payloads.push(JSON.parse(options.body));
  return Response.json({choices:[{message:{content:JSON.stringify(payloads.length===1?genus:species)}}]});
 }});
 try{
  const {cookie}=await f.register();
  const submit=body=>f.request('api/identify',{method:'POST',cookie,body});
  const initial=await(await submit(f.form({text:'叶端有卷须'}))).json();
  assert.equal(initial.answer.resolution.rank,'genus');
  const next=await(await submit(f.form({threadId:initial.threadId,plantName:'N. ampullaria',text:'盲端笼盖狭小反折，近照可见基部簇生短壶状下位笼'}))).json();
  assert.equal(next.answer.resolution.rank,'species');
  assert.equal(next.answer.nameReview[0].kind,'expanded');
  assert.equal(next.answer.candidates[0].knowledge.name,'Nepenthes ampullaria');
  assert.match(payloads[1].messages[0].content,/仍不足时保留保守层级/);
  assert.match(payloads[1].messages[1].content[0].text,/"rank":"genus"/);
  assert.match(payloads[1].messages[1].content[0].text,/狭小反折/);
  assert.equal(payloads.length,2);
 }finally{await f.close()}
});

test('only explicit common names go to the lookup service and a name alone cannot establish a specimen as a species',async()=>{
 const calls=[];
 const f=await fixture({
  referenceFetch:async input=>{
   const query=new URL(input);
   calls.push(query.searchParams.get('q'));
   return Response.json({results:[
    {name:'Ginkgo biloba',rank:'species',iconic_taxon_name:'Plantae',matched_term:'公孙树'},
    {name:'Fungus',rank:'species',iconic_taxon_name:'Fungi',matched_term:'公孙树'},
   ]});
  },
  fetchImpl:async ()=>{
   const result={...answer,candidates:[{...answer.candidates[0],scientificName:'Ginkgo biloba',rank:'种'}],resolution:{rank:'species',reason:'仅根据标签'}};
   return Response.json({choices:[{message:{content:JSON.stringify(result)}}]});
  },
 });
 try{
  const {cookie}=await f.register();
  const call=body=>f.request('api/identify',{method:'POST',cookie,body});
  await call(f.form({text:'名称：公孙树，我在私人庭院拍摄'}));
  assert.deepEqual(calls,[]);
  const response=await call(f.form({text:'',images:[],plantName:'公孙树'}));
  assert.equal(response.status,200);
  const {answer:result}=await response.json();
  assert.equal(result.nameReview[0].name,'Ginkgo biloba');
  assert.equal(result.resolution.rank,'undetermined');
  assert.deepEqual(calls,['公孙树']);
 }finally{await f.close()}
});

test('identification, history and chats have independent navigation and content',async()=>{
 const f=await fixture();
 try{
  const home=await(await f.request('')).text();
  assert.match(home,/id="history" class="history" hidden/);
  assert.match(home,/id="chats" class="history" hidden/);
  assert.doesNotMatch(home,/href="\/plant-id\/ocr"/);
  const history=await(await f.request('history')).text();
  assert.match(history,/data-view="history"/);
  assert.match(history,/href="\/plant-id\/history" aria-current="page"/);
  assert.match(history,/id="identify-view" hidden/);
  assert.doesNotMatch(history,/id="history" class="history" hidden/);
  const chats=await(await f.request('chats')).text();
  assert.match(chats,/data-view="chats"/);
  assert.match(chats,/href="\/plant-id\/chats" aria-current="page"/);
  assert.match(chats,/id="identify-view" hidden/);
  assert.doesNotMatch(chats,/id="chats" class="history" hidden/);
 }finally{await f.close()}
});

test('public asset validators preserve browser and installed-client variants without caching private API data',async()=>{
 const f=await fixture();
 try{
  for(const path of ['app.js','style.css','icon.svg','ask.js']){
   const first=await f.request(path),etag=first.headers.get('ETag');
   assert.equal(first.status,200);
   assert.ok(etag);
   assert.equal((await f.request(path,{headers:{'If-None-Match':'"older", W/'+etag}})).status,304);
   const head=await f.request(path,{method:'HEAD'});
   assert.equal(head.status,200);
   assert.equal(head.headers.get('ETag'),etag);
   assert.equal(await head.text(),'');
  }
  const page=await f.request('history'),browserVersion=page.headers.get('ETag');
  assert.match(await page.text(),/蜀ICP备2026066760号/);
  const native=await f.request('history',{headers:{'User-Agent':'PlantIdClient/1','If-None-Match':browserVersion}});
  assert.equal(native.status,200);
  assert.notEqual(native.headers.get('ETag'),browserVersion);
  assert.doesNotMatch(await native.text(),/蜀ICP备/);
  assert.equal((await f.request('history',{headers:{'If-None-Match':browserVersion}})).status,304);
  const session=await f.request('api/session',{headers:{'If-None-Match':'*'}});
  assert.equal(session.status,200);
  assert.match(session.headers.get('Cache-Control'),/no-store/);
 }finally{await f.close()}
});

test('a Commons fallback verifies the exact article and license before proxying its image',async()=>{
 const name='Rosa chinensis';
 const lookup=async url=>{
  const source=new URL(url);
  if(source.hostname==='en.wikipedia.org')return Response.json({query:{pages:[{title:name,pageimage:'Rosa_chinensis.jpg'}]}});
  if(source.hostname==='commons.wikimedia.org')return Response.json({query:{pages:[{pageid:791,title:'File:Rosa chinensis.jpg',imagerepository:'local',imageinfo:[{
   thumburl:'https://thumb.wikimedia.org/wikipedia/commons/thumb/x/rosa.jpg/500px-rosa.jpg',
   extmetadata:{LicenseShortName:{value:'CC BY-SA 4.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by-sa/4.0/'},Artist:{value:'<b>Botanist</b>'}},
  }]}]}});
  if(source.hostname==='thumb.wikimedia.org')return new Response(image,{headers:{'Content-Type':'image/png'}});
  return Response.json({results:[]});
 };
 const f=await fixture({referenceFetch:lookup});
 try{
  const {cookie,user}=await f.register();
  const id=crypto.randomUUID(),turn=crypto.randomUUID(),sql=f.app.sql;
  sql.prepare('INSERT INTO threads VALUES (?,?,?,?,?)').run(id,user.id,'月季',1,1);
  sql.prepare('INSERT INTO turns VALUES (?,?,?,?,?,?)').run(turn,id,user.id,'月季',JSON.stringify({candidates:[{scientificName:name}]}),1);
  const response=await f.request('api/ask/images?threadId='+id,{cookie});
  assert.deepEqual((await response.json()).images,[]);
  const referenceService=createReferences(lookup);
  const {photos:[photo]}=await referenceService.gallery(name,'species',AbortSignal.timeout(3000));
  assert.equal(photo.attribution,'Botanist');
  assert.match(photo.src,/wm-791$/);
  assert.equal((await referenceService.image('wm-791',AbortSignal.timeout(3000))).type,'image/png');
 }finally{await f.close()}
});

test('photo refinement requests one extra comparison only when opted into and a published comparison becomes available',async()=>{
 const sample=await readFile(new URL('../public/photos/drosera-ordensis-mirama.jpg',import.meta.url));
 const genus={...answer,summary:'只能先判断为茅膏菜属',resolution:{rank:'genus',reason:'基生莲座和捕虫叶可见。'},
  candidates:[{...answer.candidates[0],name:'茅膏菜属',scientificName:'Drosera',rank:'属'}]};
 const species={...answer,summary:'优先考虑银匙茅膏菜',resolution:{rank:'species',reason:'叶柄近叶片处较宽并有密毛。'},
  candidates:[{...answer.candidates[0],name:'银匙茅膏菜',scientificName:'Drosera ordensis',rank:'种',evidence:['近叶片处叶柄较宽']}],
  comparisons:[{id:'drosera:drosera ordensis',visible:['叶柄近叶片处较宽'],missing:['需要比例尺']},
   {id:'invented-cultivar',visible:['不能展示的虚构候选'],missing:[]}]};
 const calls=[];
 const f=await fixture({fetchImpl:async(url,options)=>{
  const request=JSON.parse(options.body);
  calls.push(request);
  const refined=request.messages[0].content.includes('本轮为同一照片的复核');
  return Response.json({choices:[{message:{content:JSON.stringify(refined?species:genus)}}]});
 }});
 try{
  const {cookie}=await f.register();
  const send=(precise=false,plantName='')=>{
   const data=new FormData();
   data.set('consent','yes');
   if(plantName)data.set('plantName',plantName);
   if(precise)data.set('refine','yes');
   data.append('images',new Blob([sample],{type:'image/jpeg'}),'photo.jpg');
   return f.request('api/identify',{method:'POST',cookie,body:data});
  };
  const first=await(await send()).json();
  assert.equal(first.answer.resolution.rank,'genus');
  assert.equal(calls.length,1);
  const next=await(await send(true)).json();
  assert.equal(calls.length,3);
  assert.ok(calls[2].messages[0].content.includes('Drosera lanata'));
  assert.ok(calls[2].messages[0].content.includes('倒披针形'));
  assert.deepEqual(calls.slice(1).map(request=>request.messages[1].content[1].image_url.url),
   Array(2).fill('data:image/jpeg;base64,'+sample.toString('base64')));
  assert.equal(next.answer.resolution.rank,'species');
  assert.equal(next.answer.refinement,'checked');
  assert.equal(next.answer.varietyClues.length,1);
  assert.equal(next.answer.varietyClues[0].sources[0][1],'https://doi.org/10.58828/nuy00212');
  const withLabel=await(await send(true,'Drosera ordensis Mirama')).json();
  assert.equal(calls.length,4);
  assert.equal(withLabel.answer.refinement,'no-new-evidence');
  const locality=withLabel.answer.varietyClues.find(clue=>clue.kind==='locality');
  assert.equal(locality.label,'Mirama');
  assert.deepEqual(locality.visible,[]);
 }finally{await f.close()}
});

test('cultivar lookup attaches marketplace clues as labels and never promotes them to image evidence',async()=>{
 const {comparisonEntries,attachComparisons}=await import('../cultivar-comparison.mjs');
 const rows=comparisonEntries({name:'B52 捕蝇草'});
 const b52=rows.find(item=>item.label==='B52');
 assert.ok(b52.labelMatch);
 assert.ok(b52.sources.some(([,url])=>url.startsWith('https://www.jd.com')));
 assert.equal(comparisonEntries({name:'B520'}).some(item=>item.labelMatch),false);
 const unrelated={comparisons:[{id:b52.id,visible:['红色捕虫夹']}]};
 assert.deepEqual(attachComparisons(unrelated,rows,false).varietyClues[0].visible,[]);
 const tropical=comparisonEntries({candidates:[{scientificName:'Monstera deliciosa'}]});
 assert.ok(tropical.some(item=>item.label==='Thai Constellation'&&!item.labelMatch));
});

test('an existing account can be granted library access and its published materials reach identification and questions',async()=>{
 const asked=[];
 const f=await fixture({
  referenceFetch:async()=>Response.json({results:[]}),
  dshAnswer:async input=>{asked.push(input);return {text:'资料已核对。',model:'test',truncated:false}},
 });
 try{
  const admin=await f.register('library_owner'),reader=await f.register('normal_reader');
  assert.equal((await f.request('admin')).status,303);
  assert.equal((await f.request('admin',{cookie:admin.cookie})).status,403);
  const grant=username=>spawnSync(process.execPath,[fileURLToPath(new URL('../deploy/grant-library-admin.mjs',import.meta.url)),username],{
   encoding:'utf8',env:{...process.env,PLANT_ID_DATA_DIR:f.directory},
  });
  assert.equal(grant('missing_account').status,1);
  assert.equal(grant('library_owner').status,0);
  assert.equal(grant('library_owner').status,0);
  assert.equal((await f.request('admin',{cookie:admin.cookie})).status,200);
  assert.equal((await f.request('admin',{cookie:reader.cookie})).status,403);
  assert.equal((await (await f.request('api/session',{cookie:admin.cookie})).json()).isLibraryAdmin,true);
  const endpoint='api/admin/materials';
  const upload=(cookie,fields,file,headers)=>{
   const form=new FormData();
   for(const [key,value] of Object.entries({taxon:'Taraxacum',title:'园艺观察',...fields}))form.set(key,value);
   if(file)form.set('attachment',file);
   return f.request(endpoint,{method:'POST',cookie,body:form,headers});
  };
  assert.equal((await upload(reader.cookie,{note:'无权限'})).status,403);
  assert.equal((await upload(admin.cookie,{note:'跨域'},null,{Origin:'https://other.example'})).status,403);
  assert.equal((await upload(admin.cookie,{link:'javascript:alert(1)'})).status,400);
  assert.equal((await upload(admin.cookie,{},new File(['hello'],'page.html'))).status,400);
  const link=await upload(admin.cookie,{title:'植物来源',link:'https://example.org/plant'});
  assert.equal(link.status,201);
  const text=await upload(admin.cookie,{link:'https://example.org/observations',note:'基生叶倒披针形'},new File(['总苞片对照特征'],'测量.txt'));
  assert.equal(text.status,201);
  const photo=await upload(admin.cookie,{title:'总苞照片'},new File([image],'参考.png',{type:'image/png'}));
  assert.equal(photo.status,201);
  const {id}=await photo.json();
  const pdf=await upload(admin.cookie,{title:'档案文件'},new File(['%PDF-1.7\n'],'档案.pdf'));
  assert.equal(pdf.status,201);
  const {id:pdfId}=await pdf.json();
  const list=await(await f.request('api/materials?name=Taraxacum',{cookie:reader.cookie})).json();
  assert.equal(list.items.length,4);
  assert.equal((await f.request('api/material-file/'+id)).status,401);
  const imageResponse=await f.request('api/material-file/'+id,{cookie:reader.cookie});
  assert.match(imageResponse.headers.get('Content-Disposition'),/^inline/);
  assert.deepEqual(Buffer.from(await imageResponse.arrayBuffer()),image);
  const pdfResponse=await f.request('api/material-file/'+pdfId,{cookie:reader.cookie});
  assert.match(pdfResponse.headers.get('Content-Disposition'),/^attachment/);
  const result=await f.request('api/identify',{method:'POST',cookie:reader.cookie,body:f.form({plantName:'Taraxacum'})});
  assert.equal(result.status,200);
  assert.match(f.calls[0].body.messages[1].content[0].text,/总苞片对照特征/);
  assert.match(f.calls[0].body.messages[1].content[0].text,/基生叶倒披针形/);
  const {threadId,turnId}=await result.json();
  const question=await f.request('api/ask',{method:'POST',cookie:reader.cookie,headers:{'Content-Type':'application/json'},
   body:JSON.stringify({threadId,turnId,apiKey:'test-library-key',question:'具体有哪些结构？'})});
  assert.equal(question.status,200);
  assert.ok(asked[0].evidence.some(item=>item.text.includes('总苞片对照特征')));
  assert.ok((await question.json()).sources.some(source=>source.url==='https://example.org/plant'));
  const gallery=await(await f.request('api/ask/images?'+new URLSearchParams({threadId,turnId}),{cookie:reader.cookie})).json();
  assert.ok(!gallery.images.some(item=>item.id===id));
  assert.equal((await f.request(endpoint+'?id='+id,{method:'DELETE',cookie:reader.cookie})).status,403);
  assert.equal((await f.request(endpoint+'?id='+id,{method:'DELETE',cookie:admin.cookie})).status,200);
  assert.equal((await f.request('api/material-file/'+id,{cookie:reader.cookie})).status,404);
  const uploadNames=names=>upload(admin.cookie,{taxon:'',title:'名称检索测试',note:'名称匹配资料',...names});
  assert.equal((await uploadNames({})).status,400);
  for(const [field,value] of [['chineseName','银杏'],['aliases','公孙树'],['latinName','Ginkgo biloba']]){
   const created=await uploadNames({[field]:value});
   assert.equal(created.status,201);
   const {id}=await created.json();
   const {items}=await(await f.request('api/materials?'+new URLSearchParams({name:value}),{cookie:reader.cookie})).json();
   assert.ok(items.some(item=>item.id===id));
  }
  const multiple=await uploadNames({chineseName:'银杏',aliases:'公孙树、白果，鸭脚子',latinName:'Ginkgo biloba'});
  assert.equal(multiple.status,201);
  const {id:materialId}=await multiple.json();
  const params=new URLSearchParams([['name','白果'],['name','ginkgo biloba']]);
  const found=(await(await f.request('api/materials?'+params,{cookie:reader.cookie})).json()).items.filter(item=>item.id===materialId);
  assert.equal(found.length,1);
  assert.equal(found[0].chineseName,'银杏');
  assert.equal(found[0].latinName,'Ginkgo biloba');
  assert.deepEqual(found[0].aliases,['公孙树','白果','鸭脚子']);
  const lookup=await f.request('api/identify',{method:'POST',cookie:reader.cookie,body:f.form({plantName:'白果'})});
  assert.equal(lookup.status,200);
  assert.match(f.calls.at(-1).body.messages[1].content[0].text,/名称匹配资料/);
  assert.equal((await f.request(endpoint+'?id='+materialId,{method:'DELETE',cookie:admin.cookie})).status,200);
  assert.equal(f.app.sql.prepare('SELECT count(*) AS n FROM library_material_names WHERE material_id=?').get(materialId).n,0);
 }finally{await f.close()}
});

test('library edits preserve existing attachments and support appending without a per-material count limit',async()=>{
 const f=await fixture();
 try{
  const admin=await f.register('attachment_admin'),reader=await f.register('attachment_reader');
  const sql=f.app.sql,id=crypto.randomUUID();
  sql.prepare('INSERT INTO material_admins VALUES (?)').run(admin.user.id);
  sql.prepare('INSERT INTO library_materials VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
   .run(id,'ginkgo','Ginkgo','已有资料','','','旧参考.png','image/png',image.length,image,'',Date.now());
  const endpoint='api/admin/materials?id='+id;
  const post=(path,form,cookie=admin.cookie)=>f.request(path,{method:'POST',cookie,body:form});
  const getFile=(id)=>f.request('api/material-file/'+id,{cookie:reader.cookie});
  const appendForm=label=>{
   const form=new FormData();
   form.append('attachment',new File(['观测资料 '+label],label+'.txt'));
   return form;
  };
  assert.equal((await post(endpoint+'&append=1',appendForm('越权'),reader.cookie)).status,403);
  const ids=[];
  for(let i=0;i<35;i++){
   const response=await post(endpoint+'&append=1',appendForm(String(i)));
   assert.equal(response.status,201);
   ids.push((await response.json()).id);
  }
  const form=new FormData();
  form.set('latinName','Ginkgo biloba');form.set('title','更新标题');
  form.set('link','https://example.org/ginkgo');form.set('note','扇形叶');
  form.append('removeAttachment',ids[0]);
  form.set('attachment',new File([image],'新增参考.png',{type:'image/png'}));
  assert.equal((await post(endpoint,form,reader.cookie)).status,403);
  assert.equal((await post(endpoint,form)).status,200);
  const {items}=await(await f.request('api/materials?name=Ginkgo+biloba',{cookie:reader.cookie})).json();
  assert.equal(items[0].title,'更新标题');
  assert.match(items[0].note,/观测资料 34/);
  assert.equal(items[0].attachments.length,36);
  assert.equal(items[0].attachments[0].id,id);
  assert.equal(items[0].attachments.at(-1).filename,'新增参考.png');
  assert.equal((await getFile(ids[0])).status,404);
  assert.deepEqual(Buffer.from(await(await getFile(id)).arrayBuffer()),image);
  assert.deepEqual((await(await f.request('api/materials?name=Ginkgo',{cookie:reader.cookie})).json()).items,[]);
  assert.equal((await f.request(endpoint,{method:'DELETE',cookie:admin.cookie})).status,200);
  assert.equal((await getFile(id)).status,404);
  assert.equal((await getFile(ids[1])).status,404);
 }finally{await f.close()}
});

test('player corrections need approval and imported media is grounded in administrator sources',async()=>{
 const {publicIPv4}=await import('../material-sources.mjs');
 for(const ip of ['127.0.0.1','10.1.0.1','169.254.169.254','100.100.100.200','172.17.0.1','192.168.1.100','::1'])assert.equal(publicIPv4(ip),false);
 assert.equal(publicIPv4('8.8.8.8'),true);
 const modelInputs=[];
 const f=await fixture({
  materialSourceReader:async url=>{
   if(url.endsWith('/broken'))throw Error('unreachable');
   return {text:'公开形态说明',images:[{mime:'image/png',bytes:image}],video:url.endsWith('.mp4'),warnings:[]};
  },
  fetchImpl:async(_url,options)=>{
   const {messages}=JSON.parse(options.body);
   modelInputs.push(messages);
   const content=messages[0].content.startsWith('把已提供')?'整理资料：总苞片有两层。':JSON.stringify(answer);
   return Response.json({choices:[{message:{content}}]});
  },
 });
 try{
  const admin=await f.register('review_admin'),player=await f.register('review_player');
  f.app.sql.prepare('INSERT INTO material_admins VALUES (?)').run(admin.user.id);
  const adminPage=await f.request('admin/reviews',{cookie:player.cookie});
  assert.equal(adminPage.status,403);
  assert.equal((await f.request('admin/reviews',{cookie:admin.cookie})).status,200);
  const form=new FormData();
  for(const [key,value] of Object.entries({latinName:'Taraxacum',title:'植物资料',note:'原有正文'}))form.set(key,value);
  const created=await f.request('api/admin/materials',{method:'POST',cookie:admin.cookie,body:form});
  const {id}=await created.json();
  assert.equal(created.status,201);
  const lookup=async()=>(await(await f.request('api/materials?name=Taraxacum',{cookie:player.cookie})).json()).items.find(item=>item.id===id);
  const send=(path,cookie,data)=>f.request(path,{method:'POST',cookie,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const propose=async note=>{
   const revision=(await lookup()).revision;
   const result=await send('api/material-edits',player.cookie,{materialId:id,revision,note,reason:'核对了来源'});
   assert.equal(result.status,201);
   return (await result.json()).id;
  };
  const first=await propose('更正后的正文'),stale=await propose('旧版本上的第二个建议');
  assert.equal((await lookup()).note,'原有正文');
  const review=(request,decision,cookie=admin.cookie)=>send('api/admin/material-edits',cookie,{id:request,decision});
  assert.equal((await review(first,'approve',player.cookie)).status,403);
  assert.equal((await review(first,'approve')).status,200);
  assert.equal((await lookup()).note,'更正后的正文');
  assert.equal((await review(stale,'approve')).status,409);
  assert.equal((await review(stale,'reject')).status,200);
  assert.equal((await review(first,'approve')).status,409);
  const finished=(await(await f.request('api/material-edits',{cookie:player.cookie})).json()).items;
  assert.deepEqual(new Set(finished.map(item=>item.status)),new Set(['approved','rejected']));
  const source=(path,cookie=admin.cookie)=>send('api/admin/material-sources',cookie,{materialId:id,url:'https://example.org/'+path});
  assert.equal((await source('photo',player.cookie)).status,403);
  assert.equal((await source('broken')).status,422);
  assert.equal((await source('photo')).status,200);
  assert.equal((await source('video.mp4')).status,200);
  const imported=await send('api/admin/material-sources',admin.cookie,{materialId:id,url:'https://v.douyin.com/example'});
  assert.equal(imported.status,200);
  assert.equal((await f.request('admin/sources',{cookie:player.cookie})).status,403);
  assert.equal((await f.request('admin/sources',{cookie:admin.cookie})).status,200);
  assert.equal((await f.request('api/admin/source-catalog',{cookie:player.cookie})).status,403);
  const book=new FormData();
  for(const [key,value] of Object.entries({latinName:'Taraxacum',title:'植物志摘录',sourceKind:'book',sourceDetail:'植物志 · 第 40 页'}))book.set(key,value);
  assert.equal((await f.request('api/admin/materials',{method:'POST',cookie:admin.cookie,body:book})).status,201);
  const catalog=async category=>(await(await f.request('api/admin/source-catalog?'+new URLSearchParams({category}),{cookie:admin.cookie})).json());
  assert.ok((await catalog('iNaturalist')).items.some(item=>item.mode.includes('实时查询')));
  assert.equal((await catalog('抖音')).items[0].url,'https://v.douyin.com/example');
  assert.equal((await catalog('书籍')).items[0].detail,'植物志 · 第 40 页');
  assert.equal((await lookup()).learned.length,3);
  assert.equal(modelInputs[1][1].content[1].image_url.url,'data:image/png;base64,'+image.toString('base64'));
  assert.match(modelInputs[1][1].content[0].text,/"videoFrames":true/);
  const result=await f.request('api/identify',{method:'POST',cookie:player.cookie,body:f.form({plantName:'Taraxacum'})});
  assert.equal(result.status,200);
  assert.match(modelInputs.at(-1)[1].content[0].text,/总苞片有两层/);
 }finally{await f.close()}
});

test('materials support multiple manual source links with add/remove persistence and catalog indexing',async()=>{
 const capensis={...answer,summary:'可能是好望角茅膏菜',resolution:{rank:'species',reason:'带状叶片。'},
  candidates:[{name:'好望角茅膏菜',scientificName:'Drosera capensis',rank:'种',probability:90,evidence:['带状叶'],distinguish:['核对托叶']}],otherProbability:10};
 const f=await fixture({
  fetchImpl:async()=>Response.json({choices:[{message:{content:JSON.stringify(capensis)}}]}),
  dshAnswer:async()=>({text:'植物学形态说明',model:'test'}),
 });
 try{
  const admin=await f.register('multi_link_admin'),reader=await f.register('multi_link_reader');
  f.app.sql.prepare('INSERT INTO material_admins VALUES (?)').run(admin.user.id);
  const adminHtml=await(await f.request('admin',{cookie:admin.cookie})).text();
  assert.match(adminHtml,/id="add-material-link"/);
  assert.match(adminHtml,/id="material-links"/);
  assert.equal((adminHtml.match(/class="material-link-row"/g)||[]).length,1);
  const bad=new FormData();
  bad.set('latinName','Drosera capensis');bad.set('title','多来源资料');bad.append('link','not-a-url');
  assert.equal((await f.request('api/admin/materials',{method:'POST',cookie:admin.cookie,body:bad})).status,400);
  const form=new FormData();
  form.set('latinName','Drosera capensis');
  form.set('title','多来源参考集合');
  form.set('note','腺毛细长，叶呈带状');
  form.append('link','https://www.iplant.cn/info/Drosera');
  form.append('link','');
  form.append('link','https://bilibili.com/video/BV1xx411c7mD');
  form.append('link','https://www.iplant.cn/info/Drosera');
  form.append('link','https://example.org/capensis-notes');
  const created=await f.request('api/admin/materials',{method:'POST',cookie:admin.cookie,body:form});
  assert.equal(created.status,201);
  const {id}=await created.json();
  const expected=['https://www.iplant.cn/info/Drosera','https://bilibili.com/video/BV1xx411c7mD','https://example.org/capensis-notes'];
  const adminList=await(await f.request('api/admin/materials',{cookie:admin.cookie})).json();
  assert.deepEqual(adminList.items.find(item=>item.id===id).links,expected);
  assert.equal(adminList.items.find(item=>item.id===id).link,expected[0]);
  const playerMats=await(await f.request('api/materials?name=Drosera+capensis',{cookie:reader.cookie})).json();
  assert.deepEqual(playerMats.items[0].links,expected);
  const catalog=async category=>(await(await f.request('api/admin/source-catalog?'+new URLSearchParams({category}),{cookie:admin.cookie})).json());
  assert.ok((await catalog('中国植物志')).items.some(item=>item.materialId===id&&item.url===expected[0]));
  assert.ok((await catalog('哔哩哔哩')).items.some(item=>item.materialId===id&&item.url===expected[1]));
  assert.ok((await catalog('example.org')).items.some(item=>item.materialId===id&&item.url===expected[2]));
  const edit=new FormData();
  edit.set('latinName','Drosera capensis');
  edit.set('title','多来源参考集合');
  edit.set('note','腺毛细长，叶呈带状');
  edit.append('link','https://bilibili.com/video/BV1xx411c7mD');
  edit.append('link','https://powo.science.kew.org/taxon/urn:lsid:ipni.org:names:322002-1');
  assert.equal((await f.request('api/admin/materials?id='+id,{method:'POST',cookie:admin.cookie,body:edit})).status,200);
  const updated=await(await f.request('api/materials?name=Drosera+capensis',{cookie:reader.cookie})).json();
  assert.deepEqual(updated.items[0].links,['https://bilibili.com/video/BV1xx411c7mD','https://powo.science.kew.org/taxon/urn:lsid:ipni.org:names:322002-1']);
  assert.equal(updated.items[0].link,'https://bilibili.com/video/BV1xx411c7mD');
  const chatStarted=await(await f.request('api/chats',{method:'POST',cookie:reader.cookie,headers:{'Content-Type':'application/json'},body:JSON.stringify({plantName:'Drosera capensis'})})).json();
  const askRes=await f.request('api/ask',{method:'POST',cookie:reader.cookie,headers:{'Content-Type':'application/json'},body:JSON.stringify({chatId:chatStarted.chat.id,question:'形态如何？',apiKey:'sk-test-123456'})});
  assert.equal(askRes.status,200);
  const askJson=await askRes.json();
  assert.ok(askJson.sources.some(item=>item.url==='https://bilibili.com/video/BV1xx411c7mD'));
  assert.ok(askJson.sources.some(item=>item.url==='https://powo.science.kew.org/taxon/urn:lsid:ipni.org:names:322002-1'));
 }finally{await f.close()}
});

test('species-first recognition includes a verified comparison photo in one call and filters conflicting genus cards',async()=>{
 const firstName='Drosera ordensis';
 const species={...answer,summary:'优先考虑银匙茅膏菜',
  resolution:{rank:'species',reason:'叶柄轮廓和绒毛支持该种'},
  candidates:[
   {...answer.candidates[0],name:'茅膏菜',scientificName:firstName,rank:'种',probability:85},
   {name:'其他茅膏菜属植物',scientificName:'Sarracenia sp.（待确认）',rank:'属',probability:5,
    description:'茅膏菜属通常形成瓶状陷阱',evidence:['有黏液腺毛'],distinguish:['茅膏菜属是瓶状']},
  ],otherProbability:10};
 const calls=[];
 const f=await fixture({fetchImpl:async(_url,{body})=>{
  calls.push(JSON.parse(body));
  return Response.json({choices:[{message:{content:JSON.stringify(species)}}]});
 }});
 try{
  const {cookie}=await f.register();
  const form=f.form({plantName:'ordensis'});
  form.set('refine','yes');
  const response=await f.request('api/identify',{method:'POST',cookie,body:form});
  assert.equal(response.status,200);
  const {answer:result,threadId}=await response.json();
  assert.equal(calls.length,1);
  assert.match(calls[0].messages[0].content,/首轮直接比较最相似的具体物种/);
  const content=calls[0].messages[1].content;
  assert.equal(content[1].image_url.url,'data:image/png;base64,'+image.toString('base64'));
  assert.match(content[2].text,/Drosera ordensis 的公开参考照片/);
  const photo=await readFile(new URL('../public/photos/drosera-ordensis-rosette.jpg',import.meta.url));
  assert.equal(content[3].image_url.url,'data:image/jpeg;base64,'+photo.toString('base64'));
  assert.equal(result.resolution.rank,'species');
  const verify=candidate=>{
   assert.equal(candidate.scientificName,'Sarracenia');
   assert.equal(candidate.displayName,'瓶子草属');
   assert.equal(candidate.description,'');
   assert.equal(candidate.taxonConflict,true);
   assert.deepEqual(candidate.evidence,[]);
   assert.ok(candidate.knowledge.traits.traits.includes('瓶状'));
  };
  verify(result.candidates[1]);
  const history=await(await f.request('api/threads/'+threadId,{cookie})).json();
  verify(history.turns[0].answer.candidates[1]);
 }finally{await f.close()}
});

test('book sources keep selected plant figures and cited text available to identification and the chat',async()=>{
 const photo=await readFile(new URL('../public/photos/drosera-ordensis-rosette.jpg',import.meta.url));
 const prompts=[];
 const f=await fixture({
  materialSourceReader:async(url,_signal,{book})=>{
   assert.match(url,/#page=12$/);
   assert.equal(book,true);
   return {text:'PDF 页 12：学名和形态',images:[{bytes:image,mime:'image/png',page:12},{bytes:photo,mime:'image/jpeg',page:13}],book:true};
  },
  referenceFetch:async()=>Response.json({results:[]}),
  dshAnswer:async({evidence})=>{
   assert.ok(evidence.some(item=>item.text.includes('书籍记载叶柄密毛')));
   return {text:'**叶柄密毛**\n* 可核对其他特征\n![文字截图](https://example.org/screen.png)',model:'test'};
  },
  fetchImpl:async(_url,{body})=>{
   const {messages}=JSON.parse(body);
   prompts.push(messages);
   return Response.json({choices:[{message:{content:messages[0].content.startsWith('把已提供')?'书籍记载叶柄密毛。\nPLANT_FIGURES=2':JSON.stringify({
    ...answer,candidates:[{...answer.candidates[0],name:'银匙茅膏菜',scientificName:'Drosera ordensis',rank:'种'}],
   })}}]});
  },
 });
 try{
  const admin=await f.register('book_admin'),user=await f.register('book_reader');
  f.app.sql.prepare('INSERT INTO material_admins VALUES (?)').run(admin.user.id);
  const form=new FormData();
  for(const [name,value] of Object.entries({latinName:'Drosera ordensis',title:'植物图鉴',sourceKind:'book',sourceDetail:'第 12 至 19 页'}))form.set(name,value);
  const created=await f.request('api/admin/materials',{method:'POST',cookie:admin.cookie,body:form});
  const {id}=await created.json();
  const source={materialId:id,url:'https://example.org/book.pdf#page=12'};
  const jsonArgs=(data,method='POST')=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  assert.equal((await f.request('api/admin/material-sources',{...jsonArgs(source),cookie:user.cookie})).status,403);
  assert.equal((await f.request('api/admin/material-sources',{...jsonArgs(source),cookie:admin.cookie})).status,200);
  const {threadId,turnId}=await(await f.request('api/identify',{method:'POST',cookie:user.cookie,body:f.form({plantName:'ordensis'})})).json();
  assert.match(prompts[1][1].content[0].text,/书籍记载叶柄密毛/);
  assert.equal(prompts[1][1].content[3].image_url.url,'data:image/jpeg;base64,'+photo.toString('base64'));
  const gallery=await(await f.request('api/ask/images?'+new URLSearchParams({threadId,turnId}),{cookie:user.cookie})).json();
  const figures=gallery.images.filter(item=>item.src.includes('/book-image/'));
  assert.equal(figures.length,1);
  assert.equal(figures[0].source,'https://example.org/book.pdf#page=13');
  const path=figures[0].src.slice('/plant-id/'.length);
  assert.equal((await f.request(path)).status,401);
  const frame=await f.request(path,{cookie:user.cookie});
  assert.deepEqual(Buffer.from(await frame.arrayBuffer()),photo);
  const chat=await f.request('api/ask',{...jsonArgs({threadId,turnId,apiKey:'test-library-key',question:'这种茅膏菜有哪些特征？'}),cookie:user.cookie});
  assert.equal(chat.status,200);
  const {text,sources}=await chat.json();
  assert.doesNotMatch(text,/\*|截图|screen\.png/);
  assert.match(text,/叶柄密毛/);
  assert.ok(sources.some(item=>item.url===source.url));
  assert.equal((await f.request('api/admin/material-sources',{...jsonArgs(source,'DELETE'),cookie:admin.cookie})).status,200);
  assert.equal((await f.request(path,{cookie:user.cookie})).status,404);
 }finally{await f.close()}
});

test('a full PDF import indexes the thousandth page and supplies page citations to identification',async t=>{
 if(spawnSync('/usr/bin/pdftotext',['-v']).error||spawnSync('/usr/bin/pdfinfo',['-v']).error){
  t.skip('This test needs Poppler');return;
 }
 const count=1003,objects=['<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Count '+count+' /Kids ['+Array.from({length:count},(_,i)=>(4+i*2)+' 0 R').join(' ')+'] >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 for(let i=0;i<count;i++){
  const text=i===1000?'Drosera ordensis  recorded in the late chapter':'Botanical catalogue page '+(i+1);
  const stream='BT /F1 12 Tf 30 200 Td ('+text+') Tj ET';
  objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(5+i*2)+' 0 R >>',
   '<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream');
 }
 let contents='%PDF-1.4\n';
 const offsets=['0000000000 65535 f \n'];
 for(const [i,object] of objects.entries()){
  offsets.push(String(contents.length).padStart(10,'0')+' 00000 n \n');
  contents+=(i+1)+' 0 obj\n'+object+'\nendobj\n';
 }
 const xref=contents.length;
 contents+='xref\n0 '+offsets.length+'\n'+offsets.join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 const f=await fixture({bookDownloader:(_url,file)=>writeFile(file,contents,{flag:'wx'}),referenceFetch:async()=>Response.json({results:[]})});
 try{
  const admin=await f.register('long_book_admin'),reader=await f.register('long_book_reader');
  f.app.sql.prepare('INSERT INTO material_admins VALUES (?)').run(admin.user.id);
  const form=new FormData();
  form.set('latinName','Drosera ordensis');form.set('title','长篇图鉴');form.set('sourceKind','book');form.set('sourceDetail','测试');
  const created=await f.request('api/admin/materials',{method:'POST',cookie:admin.cookie,body:form});
  const {id}=await created.json();
  const imports=()=>f.request('api/admin/book-imports',{cookie:admin.cookie});
  assert.equal((await f.request('api/admin/book-imports',{cookie:reader.cookie})).status,403);
  const queued=await f.request('api/admin/material-sources',{method:'POST',cookie:admin.cookie,
   headers:{'Content-Type':'application/json'},body:JSON.stringify({materialId:id,url:'https://example.org/long.pdf'})});
  assert.equal(queued.status,202);
  let job;
  for(let i=0;i<200;i++){
   [job]=(await(await imports()).json()).items;
   if(['ready','failed'].includes(job.status))break;
   await new Promise(resolve=>setTimeout(resolve,25));
  }
  assert.equal(job.status,'ready',job.message);
  assert.equal(job.total,count);assert.equal(job.processed,count);assert.equal(job.readable,count);
  assert.equal(f.app.sql.prepare('SELECT count(*) AS n FROM library_book_pages').get().n,count);
  const response=await f.request('api/identify',{method:'POST',cookie:reader.cookie,body:f.form({plantName:'ordensis'})});
  assert.equal(response.status,200);
  assert.match(f.calls[0].body.messages[1].content[0].text,/PDF 第 1001 页/);
  assert.match(f.calls[0].body.messages[1].content[0].text,/recorded in the late chapter/);
  assert.equal((await f.request('api/admin/material-sources',{method:'DELETE',cookie:admin.cookie,
   headers:{'Content-Type':'application/json'},body:JSON.stringify({materialId:id,url:'https://example.org/long.pdf'})})).status,200);
  assert.equal(f.app.sql.prepare('SELECT count(*) AS n FROM library_book_pages').get().n,0);
 }finally{await f.close()}
});

test('admin book page supports chunked local PDF uploads up to 1 GiB without a plant name',async t=>{
 if(spawnSync('/usr/bin/pdftotext',['-v']).error||spawnSync('/usr/bin/pdfinfo',['-v']).error){
  t.skip('This test needs Poppler');return;
 }
 const count=4,objects=['<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Count '+count+' /Kids ['+Array.from({length:count},(_,i)=>(4+i*2)+' 0 R').join(' ')+'] >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 for(let i=0;i<count;i++){
  const text=i===2?'Drosera ordensis  grows along sandy creeks':'General botanical foreword '+(i+1);
  const stream='BT /F1 12 Tf 30 200 Td ('+text+') Tj ET';
  objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(5+i*2)+' 0 R >>',
   '<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream');
 }
 let pdfText='%PDF-1.4\n';
 const offsets=['0000000000 65535 f \n'];
 for(const [i,object] of objects.entries()){
  offsets.push(String(pdfText.length).padStart(10,'0')+' 00000 n \n');
  pdfText+=(i+1)+' 0 obj\n'+object+'\nendobj\n';
 }
 const xref=pdfText.length;
 pdfText+='xref\n0 '+offsets.length+'\n'+offsets.join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 const pdfBytes=Buffer.from(pdfText,'utf8');
 const f=await fixture({
  referenceFetch:async()=>Response.json({results:[]}),
  dshAnswer:async({evidence})=>{
   assert.ok(evidence.some(item=>item.title.includes('PDF 第 3 页')&&item.text.includes('sandy creeks')));
   return {text:'书籍第3页记载生于沙质溪流边。',model:'test'};
  },
 });
 try{
  const admin=await f.register('book_upload_admin'),reader=await f.register('book_upload_reader');
  f.app.sql.prepare('INSERT INTO material_admins VALUES (?)').run(admin.user.id);
  assert.equal((await f.request('admin/books',{cookie:reader.cookie})).status,403);
  assert.equal((await f.request('admin/books',{cookie:admin.cookie})).status,200);
  const plantForm=new FormData();
  plantForm.set('latinName','Drosera ordensis');plantForm.set('title','普通植物资料');plantForm.set('note','普通正文');
  assert.equal((await f.request('api/admin/materials',{method:'POST',cookie:admin.cookie,body:plantForm})).status,201);
  const bookForm=new FormData();
  bookForm.set('title','食虫植物全书');bookForm.set('sourceKind','book');bookForm.set('pendingBookUpload','1');
  const created=await f.request('api/admin/materials',{method:'POST',cookie:admin.cookie,body:bookForm});
  assert.equal(created.status,201);
  const {id:bookId}=await created.json();
  const plantsList=await(await f.request('api/admin/materials',{cookie:admin.cookie})).json();
  const booksList=await(await f.request('api/admin/materials?kind=book',{cookie:admin.cookie})).json();
  assert.equal(plantsList.items.length,1);
  assert.equal(booksList.items.length,1);
  assert.equal(booksList.items[0].title,'食虫植物全书');
  const init=(body,cookie=admin.cookie,headers={})=>f.request('api/admin/book-uploads',{
   method:'POST',cookie,headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body),
  });
  assert.equal((await init({materialId:bookId,filename:'flora.pdf',size:pdfBytes.length},reader.cookie)).status,403);
  assert.equal((await init({materialId:bookId,filename:'flora.pdf',size:pdfBytes.length},admin.cookie,{Origin:'https://other.example'})).status,403);
  assert.equal((await init({materialId:bookId,filename:'',size:100})).status,400);
  assert.equal((await init({materialId:bookId,filename:'huge.pdf',size:1024*1024*1024+1})).status,413);
  const badInit=await(await init({materialId:bookId,filename:'bad.pdf',size:12})).json();
  assert.equal((await f.request('api/admin/book-uploads/'+badInit.uploadId+'?offset=0',{method:'POST',cookie:admin.cookie,body:Buffer.from('NOT_A_PDF___')})).status,422);
  const cancelInit=await(await init({materialId:bookId,filename:'cancel.pdf',size:20})).json();
  assert.equal((await f.request('api/admin/book-uploads/'+cancelInit.uploadId+'?offset=0',{method:'POST',cookie:admin.cookie,body:Buffer.from('%PDF-1.4\n')})).status,200);
  assert.equal((await f.request('api/admin/book-uploads/'+cancelInit.uploadId,{method:'DELETE',cookie:admin.cookie})).status,200);
  const okInit=await(await init({materialId:bookId,filename:'Drosera Flora',size:pdfBytes.length})).json();
  assert.equal(okInit.chunkSize,4*1024*1024);
  const progressPath='api/admin/book-uploads/'+okInit.uploadId;
  f.app.sql.prepare('INSERT INTO material_admins VALUES (?)').run(reader.user.id);
  assert.equal((await f.request(progressPath,{cookie:reader.cookie})).status,403);
  const split=Math.floor(pdfBytes.length/2);
  assert.equal((await f.request('api/admin/book-uploads/'+okInit.uploadId+'?offset=5',{method:'POST',cookie:admin.cookie,body:pdfBytes.subarray(0,split)})).status,409);
  assert.equal((await f.request('api/admin/book-uploads/'+okInit.uploadId+'?offset=0',{method:'POST',cookie:admin.cookie,body:pdfBytes.subarray(0,split)})).status,200);
  assert.deepEqual(await (await f.request(progressPath,{cookie:admin.cookie})).json(),{received:split,size:pdfBytes.length});
  assert.equal((await f.request('api/admin/book-uploads/'+okInit.uploadId+'?offset='+split,{method:'POST',cookie:admin.cookie,body:pdfBytes.subarray(split)})).status,200);
  const completed=await f.request('api/admin/book-uploads/'+okInit.uploadId+'/complete',{method:'POST',cookie:admin.cookie});
  assert.equal(completed.status,202);
  let job;
  for(let i=0;i<200;i++){
   [job]=(await(await f.request('api/admin/book-imports',{cookie:admin.cookie})).json()).items;
   if(['ready','failed'].includes(job.status))break;
   await new Promise(resolve=>setTimeout(resolve,25));
  }
  assert.equal(job.status,'ready',job.message);
  assert.equal(job.total,count);assert.equal(job.readable,count);
  assert.equal((await readdir(f.directory+'/book-uploads')).length,0);
  const identified=await f.request('api/identify',{method:'POST',cookie:reader.cookie,body:f.form({plantName:'ordensis'})});
  assert.equal(identified.status,200);
  assert.match(f.calls[0].body.messages[1].content[0].text,/PDF 第 3 页/);
  assert.match(f.calls[0].body.messages[1].content[0].text,/sandy creeks/);
  const {threadId,turnId}=await identified.json();
  const asked=await(await f.request('api/ask',{method:'POST',cookie:reader.cookie,headers:{'Content-Type':'application/json'},
   body:JSON.stringify({threadId,turnId,apiKey:'test-library-key',question:'Drosera ordensis 生长在哪里？'})})).json();
  assert.match(asked.text,/沙质溪流/);
  assert.ok(asked.sources.every(item=>/^https?:\/\//i.test(item.url)));
 }finally{await f.close()}
});

test('history limit tracks distinct plant species while preserving multi-thread entries of the same species',async()=>{
 const drosera={...answer,summary:'可能是好望角茅膏菜',resolution:{rank:'species',reason:'长叶柄腺毛特征明显。'},
  candidates:[{name:'好望角茅膏菜',scientificName:'Drosera capensis',rank:'种',probability:80,evidence:['长条形叶片'],distinguish:['核对托叶']}],otherProbability:20};
 let mode='species';
 const f=await fixture({fetchImpl:async()=>Response.json({choices:[{message:{content:JSON.stringify(mode==='species'?drosera:answer)}}]})});
 try{
  const a=await f.register();
  const roseOne=await(await f.request('api/identify',{method:'POST',cookie:a.cookie,body:f.form({text:'第一株好望角茅膏菜'})})).json();
  mode='genus';
  for(let i=0;i<9;i++){
   assert.equal((await f.request('api/identify',{method:'POST',cookie:a.cookie,body:f.form({text:'其他植物'+i})})).status,200);
  }
  mode='species';
  const roseTwo=await(await f.request('api/identify',{method:'POST',cookie:a.cookie,body:f.form({text:'第二株好望角茅膏菜'})})).json();
  const threadsAfterSame=(await(await f.request('api/threads',{cookie:a.cookie})).json()).threads;
  assert.equal(threadsAfterSame.length,11);
  assert.ok(threadsAfterSame.some(item=>item.id===roseOne.threadId));
  assert.ok(threadsAfterSame.some(item=>item.id===roseTwo.threadId));
  mode='genus';
  assert.equal((await f.request('api/identify',{method:'POST',cookie:a.cookie,body:f.form({text:'第11种植物'})})).status,200);
  const threadsAfterNew=(await(await f.request('api/threads',{cookie:a.cookie})).json()).threads;
  assert.equal(threadsAfterNew.length,11);
  assert.equal(threadsAfterNew.filter(item=>item.title==='其他植物0').length,0);
  assert.ok(threadsAfterNew.some(item=>item.id===roseOne.threadId));
 }finally{await f.close()}
});

test('plant chat conversations persist per user & species, support search, and survive identification record deletion or clearing',async()=>{
 const capensis={...answer,summary:'可能是好望角茅膏菜',resolution:{rank:'species',reason:'狭长叶片密被腺毛。'},
  candidates:[{name:'好望角茅膏菜',scientificName:'Drosera capensis',rank:'种',probability:82,evidence:['长条形叶片'],distinguish:['核对花梗']}],otherProbability:18};
 const dshCalls=[];
 const f=await fixture({
  fetchImpl:async()=>Response.json({choices:[{message:{content:JSON.stringify(capensis)}}]}),
  dshAnswer:async req=>{
   dshCalls.push(req);
   return {text:'这是关于好望角茅膏菜的详细解答：喜欢明亮散射光与洁净软水。',model:'deepseek-chat',truncated:false};
  },
 });
 try{
  const a=await f.register(),b=await f.register('other_user');
  const {threadId,turnId}=await(await f.request('api/identify',{method:'POST',cookie:a.cookie,body:f.form({text:'窗台种植的一株捕虫植物'})})).json();
  const resolvedBefore=await(await f.request('api/chats/resolve?'+new URLSearchParams({threadId,turnId}),{cookie:a.cookie})).json();
  assert.equal(resolvedBefore.chat,null);
  assert.equal(resolvedBefore.messages.length,0);
  const ask1=await(await f.request('api/ask',{method:'POST',cookie:a.cookie,headers:{'Content-Type':'application/json'},
   body:JSON.stringify({threadId,turnId,apiKey:'test-key-123456',question:'这种植物适合什么光照和湿度？'})})).json();
  assert.ok(ask1.chatId);
  assert.match(ask1.text,/好望角茅膏菜/);
  const gallery=await(await f.request('api/ask/images?'+new URLSearchParams({threadId,turnId}),{cookie:a.cookie})).json();
  assert.equal(gallery.chatId,ask1.chatId);
  const listAll=await(await f.request('api/chats',{cookie:a.cookie})).json();
  assert.equal(listAll.chats.length,1);
  assert.equal(listAll.chats[0].id,ask1.chatId);
  assert.equal(listAll.chats[0].messageCount,4);
  assert.equal((await(await f.request('api/chats?q=Drosera',{cookie:a.cookie})).json()).chats.length,1);
  assert.equal((await(await f.request('api/chats?q=湿度',{cookie:a.cookie})).json()).chats.length,1);
  assert.equal((await(await f.request('api/chats?q=仙人掌',{cookie:a.cookie})).json()).chats.length,0);
  assert.equal((await(await f.request('api/chats',{cookie:b.cookie})).json()).chats.length,0);
  assert.equal((await f.request('api/chats/'+ask1.chatId,{cookie:b.cookie})).status,404);
  assert.equal((await f.request('api/chats/'+ask1.chatId,{method:'DELETE',cookie:b.cookie})).status,404);
  assert.equal((await f.request('api/ask',{method:'POST',cookie:b.cookie,headers:{'Content-Type':'application/json'},
   body:JSON.stringify({chatId:ask1.chatId,apiKey:'test-key-123456',question:'越权测试'})})).status,404);
  assert.equal((await f.request('api/threads/'+threadId,{method:'DELETE',cookie:a.cookie})).status,200);
  assert.equal((await f.request('api/threads',{method:'DELETE',cookie:a.cookie})).status,200);
  assert.equal(f.app.sql.prepare('SELECT count(*) n FROM threads WHERE owner=?').get(a.user.id).n,0);
  assert.equal(f.app.sql.prepare('SELECT count(*) n FROM turns WHERE owner=?').get(a.user.id).n,0);
  const afterClear=await(await f.request('api/chats/'+ask1.chatId,{cookie:a.cookie})).json();
  assert.equal(afterClear.messages.length,4);
  assert.equal(afterClear.messages[0].role,'user');
  assert.equal(afterClear.messages[0].content,'这种植物适合什么光照和湿度？');
  const followUp=await f.request('api/ask',{method:'POST',cookie:a.cookie,headers:{'Content-Type':'application/json'},
   body:JSON.stringify({chatId:ask1.chatId,apiKey:'test-key-123456',question:'那需要施肥吗？',
    history:[{question:afterClear.messages[0].content,answer:afterClear.messages[1].content}]})});
  assert.equal(followUp.status,200);
  const followUpJson=await followUp.json();
  assert.equal(followUpJson.chatId,ask1.chatId);
  const savedNote=await f.request('api/ask/memory?chatId='+ask1.chatId,{method:'POST',cookie:a.cookie,
   headers:{'Content-Type':'application/json'},body:JSON.stringify({note:'夏末开花前不要移盆',share:false})});
  assert.equal(savedNote.status,200);
  assert.equal((await savedNote.json()).notes.length,1);
  const started=await f.request('api/chats',{method:'POST',cookie:a.cookie,headers:{'Content-Type':'application/json'},
   body:JSON.stringify({plantName:'Drosera ordensis'})});
  assert.equal(started.status,201);
  const startedJson=await started.json();
  assert.equal((await f.request('api/chats/'+ask1.chatId,{method:'DELETE',cookie:a.cookie})).status,200);
  assert.equal((await(await f.request('api/chats',{cookie:a.cookie})).json()).chats.length,1);
  assert.equal(f.app.sql.prepare('SELECT count(*) n FROM plant_observations WHERE owner=?').get(a.user.id).n,1);
 }finally{await f.close()}
});

test('regular users can upload materials, track review status, see admin edits/rejection reasons, and keep old approved material live while resubmission is pending',async()=>{
 const f=await fixture();
 try{
  const admin=await f.register('sub_admin'),user=await f.register('sub_user'),other=await f.register('sub_other');
  f.app.sql.prepare('INSERT INTO material_admins VALUES (?)').run(admin.user.id);
  const indexHtml=await(await f.request('')).text();
  assert.match(indexHtml,/href="\/plant-id\/contribute"/);
  const contributeHtml=await(await f.request('contribute')).text();
  assert.match(contributeHtml,/id="submission-form"/);
  assert.match(contributeHtml,/id="add-material-link"/);
  assert.match(contributeHtml,/id="submissions-list"/);
  assert.equal((await f.request('api/submissions')).status,401);

  const form=new FormData();
  form.set('chineseName','银匙茅膏菜');
  form.set('aliases','匙叶茅膏菜');
  form.set('latinName','Drosera ordensis');
  form.set('title','普通用户投稿资料');
  form.set('sourceDetail','个人栽培记录');
  form.append('link','https://example.org/user-src-1');
  form.append('link','https://example.org/user-src-2');
  form.set('note','初始提交的正文描述');
  form.set('attachment',new File(['初始文本附件'],'note.txt'));
  const created=await f.request('api/submissions',{method:'POST',cookie:user.cookie,body:form});
  assert.equal(created.status,201);
  const {id}=await created.json();
  const extra=new FormData();
  extra.set('attachment',new File([image],'leaf.png',{type:'image/png'}));
  assert.equal((await f.request('api/submissions?'+new URLSearchParams({id,append:'1'}),{method:'POST',cookie:user.cookie,body:extra})).status,201);

  assert.deepEqual((await(await f.request('api/materials?name=Drosera+ordensis',{cookie:user.cookie})).json()).items,[]);
  const myInitial=await(await f.request('api/submissions',{cookie:user.cookie})).json();
  assert.equal(myInitial.items.length,1);
  assert.equal(myInitial.items[0].status,'pending');
  assert.equal(myInitial.items[0].attachments.length,2);
  const subFileUrl=myInitial.items[0].attachments[0].file.replace('/plant-id/','');
  assert.equal((await f.request(subFileUrl,{cookie:other.cookie})).status,403);
  assert.equal((await f.request(subFileUrl,{cookie:user.cookie})).status,200);
  assert.equal((await f.request(subFileUrl,{cookie:admin.cookie})).status,200);
  assert.equal((await f.request('api/admin/submissions',{cookie:user.cookie})).status,403);
  const queue1=await(await f.request('api/admin/submissions',{cookie:admin.cookie})).json();
  assert.equal(queue1.items.length,1);

  const postJson=(path,cookie,body)=>f.request(path,{method:'POST',cookie,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await postJson('api/admin/submissions',admin.cookie,{id,decision:'reject'})).status,400);
  const rej1=await postJson('api/admin/submissions',admin.cookie,{id,decision:'reject',rejectReason:'请补充更明确的产地或文献页码'});
  assert.equal(rej1.status,200);
  const myRejected=await(await f.request('api/submissions?status=rejected',{cookie:user.cookie})).json();
  assert.equal(myRejected.items.length,1);
  assert.equal(myRejected.items[0].rejectReason,'请补充更明确的产地或文献页码');
  assert.deepEqual((await(await f.request('api/materials?name=Drosera+ordensis',{cookie:user.cookie})).json()).items,[]);

  const resubmit=new FormData();
  resubmit.set('chineseName','银匙茅膏菜');
  resubmit.set('aliases','匙叶茅膏菜');
  resubmit.set('latinName','Drosera ordensis');
  resubmit.set('title','普通用户投稿资料');
  resubmit.set('sourceDetail','植物志第 18 页');
  resubmit.append('link','https://example.org/user-src-1');
  resubmit.append('link','https://example.org/user-src-2');
  resubmit.set('note','补充页码后的正文描述');
  assert.equal((await f.request('api/submissions?'+new URLSearchParams({id}),{method:'POST',cookie:user.cookie,body:resubmit})).status,200);
  const afterResubmit=await(await f.request('api/submissions?status=pending',{cookie:user.cookie})).json();
  assert.equal(afterResubmit.items.length,1);
  assert.equal(afterResubmit.items[0].rejectReason,'');

  const reviewForm=new FormData();
  reviewForm.set('id',id);
  reviewForm.set('decision','approve');
  reviewForm.set('chineseName','银匙茅膏菜');
  reviewForm.set('aliases','匙叶茅膏菜');
  reviewForm.set('latinName','Drosera ordensis');
  reviewForm.set('title','普通用户投稿资料（规范标题）');
  reviewForm.set('sourceDetail','植物志第 18 页');
  reviewForm.append('link','https://example.org/user-src-1');
  reviewForm.append('link','https://example.org/admin-verified');
  reviewForm.set('note','管理员修订后的终稿正文');
  reviewForm.set('removeAttachment',myInitial.items[0].attachments[0].id);
  const approvedRes=await f.request('api/admin/submissions',{method:'POST',cookie:admin.cookie,body:reviewForm});
  assert.equal(approvedRes.status,200);
  const approvedJson=await approvedRes.json();
  assert.equal(approvedJson.adminModified,true);
  assert.deepEqual(approvedJson.adminChanges.map(item=>item.field),['title','links','note','attachments']);

  const myApproved=await(await f.request('api/submissions?status=approved',{cookie:user.cookie})).json();
  assert.equal(myApproved.items.length,1);
  assert.equal(myApproved.items[0].adminModified,true);
  assert.equal(myApproved.items[0].adminChanges.find(c=>c.field==='title').before,'普通用户投稿资料');
  assert.equal(myApproved.items[0].adminChanges.find(c=>c.field==='title').after,'普通用户投稿资料（规范标题）');

  const liveBefore=await(await f.request('api/materials?name=Drosera+ordensis',{cookie:other.cookie})).json();
  assert.equal(liveBefore.items.length,1);
  assert.equal(liveBefore.items[0].title,'普通用户投稿资料（规范标题）');
  assert.match(liveBefore.items[0].note,/管理员修订后的终稿正文/);
  assert.equal(liveBefore.items[0].attachments.length,1);
  assert.equal(liveBefore.items[0].attachments[0].filename,'leaf.png');

  const secondEdit=new FormData();
  secondEdit.set('chineseName','银匙茅膏菜');
  secondEdit.set('latinName','Drosera ordensis');
  secondEdit.set('title','用户尝试二改未审标题');
  secondEdit.set('sourceDetail','新增个人观测');
  secondEdit.append('link','https://example.org/user-draft-v2');
  secondEdit.set('note','用户二改等待审核的正文');
  assert.equal((await f.request('api/submissions?'+new URLSearchParams({id}),{method:'POST',cookie:user.cookie,body:secondEdit})).status,200);

  const myPendingV2=await(await f.request('api/submissions?status=pending',{cookie:user.cookie})).json();
  assert.equal(myPendingV2.items.length,1);
  assert.equal(myPendingV2.items[0].hasPublished,true);
  assert.equal(myPendingV2.items[0].adminModified,false);
  const liveDuringPending=await(await f.request('api/materials?name=Drosera+ordensis',{cookie:other.cookie})).json();
  assert.equal(liveDuringPending.items[0].title,'普通用户投稿资料（规范标题）');
  assert.match(liveDuringPending.items[0].note,/管理员修订后的终稿正文/);
  assert.deepEqual(liveDuringPending.items[0].links,['https://example.org/user-src-1','https://example.org/admin-verified']);

  assert.equal((await postJson('api/admin/submissions',admin.cookie,{id,decision:'reject',rejectReason:'二改需附带对比图'})).status,200);
  const liveAfterRejectV2=await(await f.request('api/materials?name=Drosera+ordensis',{cookie:other.cookie})).json();
  assert.equal(liveAfterRejectV2.items[0].title,'普通用户投稿资料（规范标题）');
  assert.match(liveAfterRejectV2.items[0].note,/管理员修订后的终稿正文/);

  const thirdEdit=new FormData();
  thirdEdit.set('chineseName','银匙茅膏菜');
  thirdEdit.set('latinName','Drosera ordensis');
  thirdEdit.set('title','用户完善二改标题');
  thirdEdit.set('sourceDetail','完善观测记录');
  thirdEdit.append('link','https://example.org/user-final-v3');
  thirdEdit.set('note','用户完善后的二改正文');
  assert.equal((await f.request('api/submissions?'+new URLSearchParams({id}),{method:'POST',cookie:user.cookie,body:thirdEdit})).status,200);
  const approveV2=await postJson('api/admin/submissions',admin.cookie,{id,decision:'approve'});
  assert.equal(approveV2.status,200);
  assert.equal((await approveV2.json()).adminModified,false);
  const liveAfterApproveV2=await(await f.request('api/materials?name=Drosera+ordensis',{cookie:other.cookie})).json();
  assert.equal(liveAfterApproveV2.items.length,1);
  assert.equal(liveAfterApproveV2.items[0].title,'用户完善二改标题');
  assert.match(liveAfterApproveV2.items[0].note,/用户完善后的二改正文/);
  assert.deepEqual(liveAfterApproveV2.items[0].links,['https://example.org/user-final-v3']);
 }finally{await f.close()}
});

test('account page and role-differentiated sidebar separate admin and regular user views',async()=>{
 const f=await fixture();
 try{
  const admin=await f.register('role_admin'),user=await f.register('role_user');
  f.app.sql.prepare('INSERT INTO material_admins VALUES (?)').run(admin.user.id);

  assert.equal((await f.request('api/account')).status,401);

  const indexHtml=await(await f.request('')).text();
  assert.match(indexHtml,/href="\/plant-id\/account"/);
  assert.equal([...indexHtml.matchAll(/class="id-nav-item id-nav-contribute" href="\/plant-id\/contribute" hidden/g)].length,2);
  assert.match(indexHtml,/class="id-nav-item id-nav-admin" href="\/plant-id\/admin" hidden/);
  assert.doesNotMatch(indexHtml,/id="account-dialog"|id="library-admin-link"/);

  const accountHtml=await(await f.request('account')).text();
  assert.equal([...accountHtml.matchAll(/class="id-nav-item id-nav-contribute" href="\/plant-id\/contribute" hidden/g)].length,2);
  assert.match(accountHtml,/id="account-profile"/);
  assert.match(accountHtml,/id="user-summary"/);
  assert.match(accountHtml,/id="admin-summary"/);
  assert.match(accountHtml,/id="logout"/);

  const adminContribute=await f.request('contribute',{cookie:admin.cookie});
  assert.equal(adminContribute.status,303);
  assert.equal(adminContribute.headers.get('Location'),'/plant-id/admin');

  const userContribute=await f.request('contribute',{cookie:user.cookie});
  assert.equal(userContribute.status,200);
  assert.equal((await f.request('admin',{cookie:user.cookie})).status,403);

  const adminHtml=await(await f.request('admin',{cookie:admin.cookie})).text();
  assert.match(adminHtml,/class="id-nav-item id-nav-admin" href="\/plant-id\/admin" aria-current="page"/);
  assert.match(adminHtml,/href="\/plant-id\/account"/);
  assert.doesNotMatch(adminHtml,/href="\/plant-id\/contribute"/);

  const accountResponse=await f.request('api/account?owner='+admin.user.id,{cookie:user.cookie});
  assert.equal(accountResponse.headers.get('Cache-Control'),'private, no-store');
  const userAccount=await accountResponse.json();
  assert.equal(userAccount.user.id,user.user.id);
  assert.equal(userAccount.isLibraryAdmin,false);
  assert.deepEqual(userAccount.summary.submissions,{total:0,pending:0,approved:0,rejected:0});

  const adminAccount=await(await f.request('api/account',{cookie:admin.cookie})).json();
  assert.equal(adminAccount.isLibraryAdmin,true);
  assert.equal(typeof adminAccount.summary.materialCount,'number');
  assert.equal(typeof adminAccount.summary.pendingSubmissions,'number');
  assert.equal(typeof adminAccount.summary.pendingEdits,'number');
  assert.equal((await f.request('api/logout',{method:'POST',cookie:user.cookie,headers:{Origin:'https://another.example'}})).status,403);
  assert.equal((await f.request('api/account',{cookie:user.cookie})).status,200);
  assert.equal((await f.request('api/logout',{method:'POST',cookie:user.cookie})).status,200);
  assert.equal((await f.request('api/account',{cookie:user.cookie})).status,401);
  assert.equal((await f.request('api/submissions',{cookie:user.cookie})).status,401);
 }finally{await f.close()}
});

test('submission approval performs the session check before writing review changes',async()=>{
 const f=await fixture();
 try{
  const reviewer=await f.register('library_reviewer'),contributor=await f.register('review_contributor');
  const form=new FormData();
  form.set('latinName','Drosera ordensis');
  form.set('title','植物资料');
  form.set('note','观察记录');
  const submitted=await f.request('api/submissions',{method:'POST',cookie:contributor.cookie,body:form});
  assert.equal(submitted.status,201);
  const {id}=await submitted.json();
  form.set('attachment',new File(['Plant notes'],'notes.txt',{type:'text/plain'}));
  const materials=createMaterials(f.app.sql,Date.now);
  const expired=Object.assign(new Error('登录已失效'),{status:401});
  await assert.rejects(
   materials.reviewSubmission(id,reviewer.user.id,()=>{throw expired},{decision:'approve',form}),
   {status:401},
  );
  const {items}=await (await f.request('api/submissions',{cookie:contributor.cookie})).json();
  assert.equal(items[0].status,'pending');
  assert.equal(items[0].attachments.length,0);
  assert.equal(f.app.sql.prepare('SELECT COUNT(*) AS count FROM library_materials').get().count,0);
 }finally{await f.close()}
});
