import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createPlantId} from '../server.mjs';
import {askProviderRegistry,compatibleProviderPatch,routeForQuestion} from '../dsh/providers.mjs';
import {fixCarnivorousGenusTerms} from '../dsh/ask.mjs';

const origin='https://gloriouscarnivorousplants.top';
async function appFixture(dshAnswer,env={},referenceFetch=async()=>Response.json({results:[]})){
 const dir=await mkdtemp(join(tmpdir(),'plant-ask-test-'));
 const options={dataDirectory:dir,origin,env:{PLANT_ID_API_KEY:'server-vision-key',...env},dshAnswer,referenceFetch};
 let app=createPlantId(options);
 const post=(path,value,{cookie='',source=origin}={})=>app.fetch(new Request(origin+'/plant-id/'+path,{
  method:'POST',headers:{Cookie:cookie,Origin:source,'Content-Type':'application/json'},body:JSON.stringify(value),
 }));
 const login=async name=>{
  const response=await post('api/register',{username:name,displayName:'青苔',password:'test-password'});
  assert.equal(response.status,200);
  return response.headers.get('Set-Cookie').split(';')[0];
 };
 function seed(username,scientificName='Rosa chinensis'){
  const owner=app.sql.prepare('SELECT id FROM users WHERE username=?').get(username).id;
  const threadId=randomUUID(),turnId=randomUUID(),created=Date.now();
  app.sql.prepare('INSERT INTO threads VALUES (?,?,?,?,?)').run(threadId,owner,'测试记录',created,created);
  app.sql.prepare('INSERT INTO turns VALUES (?,?,?,?,?,?)').run(turnId,threadId,owner,'私有原描述',
   JSON.stringify({summary:'测试记录摘要',candidates:[{scientificName}]}),created);
  return {threadId,turnId};
 }
 return {get app(){return app},dir,post,login,seed,restart(){app.close();app=createPlantId(options)},close:async()=>{app.close();await rm(dir,{recursive:true,force:true})}};
}

test('web questions require individual credentials and use the same public catalogue as the plugin',async()=>{
 let request;
 const f=await appFixture(async input=>{request=input;return {text:'可对比叶片和捕虫夹。',model:'deepseek-v4-flash',truncated:false}});
 const apiKey='sk-personal-key-in-test-1234';
 const body={apiKey,question:'捕蝇草怎么鉴别？',history:[{question:'第一问',answer:'第一答'}]};
 try{
  assert.equal((await f.post('api/ask',body)).status,401);
  const cookie=await f.login('answer_user');
  const other=await f.login('unrelated_user');
  const missing=await f.post('api/ask',body,{cookie});
  assert.equal(missing.status,400);
  assert.equal((await missing.json()).code,'ask_record_required');
  Object.assign(body,f.seed('answer_user','Dionaea corymbosa'));
  const foreign=await f.post('api/ask',body,{cookie:other});
  assert.equal(foreign.status,404);
  assert.equal((await foreign.json()).code,'ask_record_missing');
  assert.equal(request,undefined);
  assert.equal((await f.post('api/ask',body,{cookie,source:'https://example.com'})).status,403);
  assert.equal((await f.post('api/ask',{...body,apiKey:''},{cookie})).status,400);
  assert.equal((await f.post('api/ask',{...body,question:''},{cookie})).status,400);
  assert.equal((await f.post('api/ask',{...body,history:Array(5).fill({question:'x',answer:'y'})},{cookie})).status,400);
  assert.equal(request,undefined);
  const response=await f.post('api/ask',body,{cookie});
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.text,'可对比叶片和捕虫夹。');
  assert.equal(result.sources[0].url,'https://www.worldfloraonline.org/taxon/wfo-0000943687');
  assert.equal(request.apiKey,apiKey);
  assert.deepEqual(request.record,{summary:'测试记录摘要',candidates:['Dionaea corymbosa']});
  assert.equal((await f.post('api/ask',{...body,candidateIndex:12},{cookie})).status,400);
  assert.equal(request.knowledge[0].name,'Dionaea muscipula');
  assert.deepEqual(request.history,body.history);
  assert.doesNotMatch(JSON.stringify(result),/sk-personal|server-vision-key/);
  assert.equal(f.app.sql.prepare('SELECT count(*) n FROM turns').get().n,1);
  f.app.sql.prepare('DELETE FROM threads WHERE id=?').run(body.threadId);
  assert.equal((await f.post('api/ask',body,{cookie})).status,404);
 }finally{await f.close()}
});

test('remote plant agent supplies prompts and public read-only candidate lookup without an AI key',async()=>{
 const f=await appFixture();
 const rpc=(method,params,id=1)=>f.post('mcp',{jsonrpc:'2.0',method,params,id});
 try{
  const init=await(await rpc('initialize',{protocolVersion:'2025-06-18'})).json();
  assert.equal(init.result.protocolVersion,'2025-06-18');
  assert.equal(init.result.serverInfo.version,'1.3.0');
  assert.match(init.result.instructions,/识植助手/);
  assert.deepEqual(init.result.capabilities,{tools:{},prompts:{}});
  assert.equal((await f.post('mcp',{jsonrpc:'2.0',method:'notifications/initialized'})).status,202);
  const list=await(await rpc('tools/list')).json();
  assert.deepEqual(list.result.tools.map(t=>t.name),['lookup_plant','plant_agent']);
  assert.ok(list.result.tools.every(t=>t.annotations.readOnlyHint&&!t.annotations.destructiveHint));
  const prompts=await(await rpc('prompts/list')).json();
  assert.deepEqual(prompts.result.prompts.map(p=>p.name),['identify_plant','plant_question']);
  const prompt=await(await rpc('prompts/get',{name:'identify_plant'})).json();
  assert.match(prompt.result.messages[0].content.text,/查看|照片/);
  assert.match(prompt.result.messages[0].content.text,/补拍/);
  assert.match(prompt.result.messages[0].content.text,/观察结果 · 请继续核对/);
  const result=await(await rpc('tools/call',{name:'lookup_plant',arguments:{name:'月季'}})).json();
  assert.equal(result.result.structuredContent.entries[0].name,'Rosa chinensis');
  assert.equal(result.result.structuredContent.entries[0].displayName,'月季');
  const ordensis=await(await rpc('tools/call',{name:'lookup_plant',arguments:{name:'Drosera ordensis'}})).json();
  const ordensisEntry=ordensis.result.structuredContent.entries[0];
  assert.equal(ordensisEntry.displayName,'银匙茅膏菜');
  assert.ok(ordensisEntry.facts.some(item=>item.url==='https://doi.org/10.58828/nuy00212'));
  assert.ok(ordensisEntry.photos.some(photo=>photo.url.startsWith(origin+'/plant-id/photos/')&&/CC BY-SA/.test(photo.license)));
  assert.ok(ordensisEntry.comparisons.some(item=>item.sources.length>0));
  const run=async args=>(await(await rpc('tools/call',{name:'plant_agent',arguments:args})).json());
  const identification=await run({task:'identify',names:['月季','Dionaea corymbosa',' 月季 ']});
  assert.equal(identification.result.structuredContent.mode,'识植助手对话模式');
  assert.match(identification.result.structuredContent.responseFormat,/当前判定层级/);
  assert.deepEqual(identification.result.structuredContent.candidates.map(it=>it.entries[0].name),['Rosa chinensis','Dionaea muscipula']);
  assert.match(identification.result.structuredContent.instructions,/不足/);
  const deduped=await run({task:'identify',names:['捕蝇草','Dionaea corymbosa','Dionaea muscipula']});
  assert.equal(deduped.result.structuredContent.acceptedTaxa.length,1);
  assert.equal(deduped.result.structuredContent.acceptedTaxa[0].name,'Dionaea muscipula');
  assert.deepEqual(deduped.result.structuredContent.acceptedTaxa[0].matchedInputs,['捕蝇草','Dionaea corymbosa','Dionaea muscipula']);
  const question=await run({task:'question'});
  assert.deepEqual(question.result.structuredContent.candidates,[]);
  assert.match(question.result.structuredContent.instructions,/一般园艺经验/);
  assert.match(question.result.structuredContent.responseFormat,/参考资料/);
  const questionWithPlant=await run({task:'question',names:['Drosera ordensis']});
  assert.equal(questionWithPlant.result.structuredContent.acceptedTaxa[0].displayName,'银匙茅膏菜');
  for(const invalid of [{task:'write'},{task:'identify',names:null},{task:'identify',names:Array(5).fill('月季')},
   {task:'identify',names:['月季'],image:'private fixture'}]){
   assert.equal((await run(invalid)).error.code,-32602);
  }
  const rejected=await(await rpc('tools/call',{name:'write',arguments:{name:'任意植物'}})).json();
  assert.equal(rejected.error.code,-32602);
  assert.equal((await f.post('mcp',{jsonrpc:'2.0',id:1,method:'tools/list'},{source:'https://example.com'})).status,403);
 }finally{await f.close()}
});

test('different user keys route only to selected trusted providers and models',async()=>{
 const calls=[];
 const f=await appFixture(async input=>{
  calls.push(input);
  return {text:'植物问答的测试答复。',model:input.route.model,truncated:false};
 },{PLANT_ID_ASK_GATEWAYS:JSON.stringify([{id:'custom-example',label:'示例网关',baseURL:'https://models.example.com/v1',model:'vendor/plant-chat'}])});
 try{
  const cookie=await f.login('gateway_user');
  const session=await(await f.app.fetch(new Request(origin+'/plant-id/api/session'))).json();
  assert.ok(session.askProviders.some(row=>row.id==='bigmodel'));
  assert.ok(session.askProviders.some(row=>row.id==='custom-example'));
  assert.ok(session.askProviders.every(row=>!Object.hasOwn(row,'baseURL')));
  const question={...f.seed('gateway_user'),apiKey:'opaque123.example_Token',question:'怎么和相似的植物区分？'};
  for(const invalid of [
   {provider:'unknown'},
   {provider:'deepseek',model:'arbitrary'},
   {provider:'bigmodel',model:'not a model'},
   {provider:'bigmodel',baseURL:'https://example.com/v1'},
   {provider:'bigmodel',apiKey:'Bearer token123'},
  ])assert.equal((await f.post('api/ask',{...question,...invalid},{cookie})).status,400);
  assert.equal(calls.length,0);
  const first=await f.post('api/ask',{...question,provider:'bigmodel',model:'glm-4.6v-flashx'},{cookie});
  assert.equal(first.status,200);
  const payload=await first.json();
  assert.equal(payload.provider,'智谱开放平台');
  assert.equal(payload.model,'glm-4.6v-flashx');
  assert.equal(calls[0].apiKey,question.apiKey);
  assert.equal(calls[0].route.baseURL,'https://open.bigmodel.cn/api/paas/v4');
  assert.equal(calls[0].knowledge[0].name,'Rosa chinensis');
  assert.doesNotMatch(JSON.stringify(payload),/opaque123|open\.bigmodel\.cn/);
  const second=await f.post('api/ask',{...question,provider:'custom-example',apiKey:'another_provider-token'},{cookie});
  assert.equal(second.status,200);
  assert.equal(calls[1].route.baseURL,'https://models.example.com/v1');
  assert.equal(calls[1].route.model,'vendor/plant-chat');
  assert.equal(calls[1].apiKey,'another_provider-token');
 }finally{await f.close()}
});


test('a saved question key survives reloads, is scoped to account and provider, and is replaced only on success',async()=>{
 const calls=[];
 const f=await appFixture(async input=>{
  calls.push(input);
  if(input.apiKey==='rejected-token'||input.question==='拒绝已保存的密钥')
   throw Object.assign(Error('服务商拒绝了该密钥'),{status:422,code:'ask_key_invalid'});
  if(input.question==='服务商暂时不可用')throw Object.assign(Error('暂时不可用'),{status:502});
  return {text:'结果',model:input.route.model};
 });
 const first='personal-original-key',second='personal-replacement-key';
 const body={provider:'bigmodel',question:'如何养护？'};
 try{
  const cookie=await f.login('credential_owner'),other=await f.login('another_owner');
  Object.assign(body,f.seed('credential_owner'));
  const otherRecord=f.seed('another_owner');
  const session=async cookie=>await(await f.app.fetch(new Request(origin+'/plant-id/api/session',{headers:{Cookie:cookie}}))).json();
  const ask=(overrides={},c=cookie)=>f.post('api/ask',{...body,...overrides},{cookie:c});
  for(const response of [await ask(),await ask(otherRecord,other)]){
   assert.equal(response.status,400);
   assert.equal((await response.json()).code,'ask_key_required');
  }
  assert.equal((await ask({apiKey:'rejected-token',rememberKey:true})).status,422);
  assert.deepEqual((await session(cookie)).savedAskProviders,[]);
  assert.equal((await(await ask({apiKey:first,rememberKey:true})).json()).savedKey,true);
  const {sealed}=f.app.sql.prepare('SELECT sealed FROM ask_credentials').get();
  assert.ok(!Buffer.from(sealed).includes(Buffer.from(first)));
  const keyFile=await stat(join(f.dir,'ask-credentials.key'));
  assert.ok(keyFile.isFile());
  if(process.platform!=='win32')assert.equal(keyFile.mode&0o777,0o600);

  f.restart();
  const metadata=await session(cookie);
  assert.deepEqual(metadata.savedAskProviders,['bigmodel']);
  assert.deepEqual((await session(other)).savedAskProviders,[]);
  assert.doesNotMatch(JSON.stringify(metadata),/personal-original-key/);
  assert.equal((await ask()).status,200);
  assert.equal(calls.at(-1).apiKey,first);
  assert.equal(calls.at(-1).route.model,'glm-4.7-flash');
  assert.equal((await ask({provider:'dashscope'})).status,400);
  assert.equal((await ask(otherRecord,other)).status,400);

  assert.equal((await ask({apiKey:'rejected-token',rememberKey:true})).status,422);
  assert.equal((await ask()).status,200);
  assert.equal(calls.at(-1).apiKey,first);
  assert.equal((await ask({apiKey:second,rememberKey:true})).status,200);
  assert.equal((await ask({question:'服务商暂时不可用'})).status,502);
  assert.equal((await ask()).status,200);
  assert.equal(calls.at(-1).apiKey,second);
  const revoked=await ask({question:'拒绝已保存的密钥'});
  assert.equal(revoked.status,422);
  assert.equal((await revoked.json()).code,'ask_key_invalid');
  assert.deepEqual((await session(cookie)).savedAskProviders,[]);
  assert.equal((await ask()).status,400);
 }finally{await f.close()}
});

test('Zhipu uses its thinking controls and only the default model can select a fallback',()=>{
 const providers=askProviderRegistry({});
 const route=routeForQuestion(providers,'bigmodel','');
 assert.equal(route.fallbackModel,'glm-4.5-flash');
 const [{insert:[plugin]}]=compatibleProviderPatch(route);
 const profile=plugin.config.providers['plant-id-compatible'];
 assert.equal(profile.compat.thinkingFormat,'zai');
 assert.equal(profile.compat.maxTokensField,'max_tokens');
 assert.equal(profile.compat.supportsUsageInStreaming,false);
 assert.equal(profile.models[0].reasoningEfforts.off,null);
 assert.equal(routeForQuestion(providers,'bigmodel','glm-4.6v-flashx').fallbackModel,undefined);
 assert.equal(routeForQuestion(providers,'dashscope','').fallbackModel,undefined);
});

test('the filing footer is added once for web pages and omitted by installed clients',async()=>{
 const f=await appFixture();
 try{
  for(const route of ['', 'history','apps']){
   const get=agent=>f.app.fetch(new Request(origin+'/plant-id/'+route,{headers:{'User-Agent':agent}}));
   const response=await get('Mozilla/5.0 Chrome/130');
   assert.equal(response.headers.get('Vary'),'User-Agent');
   const html=await response.text();
   assert.equal(html.split('蜀ICP备2026066760号').length,2);
   assert.match(html,/<footer class="site-filing">/);
   assert.doesNotMatch(html,/<\/body>/i);
   for(const agent of ['PlantIdClient/1','Electron/45.1.0','Mozilla/5.0 (Linux; Android 15; wv)']){
    const app=await(await get(agent)).text();
    assert.doesNotMatch(app,/蜀ICP备|<\/body>/i);
   }
  }
 }finally{await f.close()}
});

test('observations outlive recognition records and share only explicitly contributed material with the same species',async()=>{
 const calls=[];
 const f=await appFixture(async data=>{calls.push(data);return {text:'回答',model:'test',truncated:false}});
 try{
  const cookie=await f.login('care_owner'),other=await f.login('care_other');
  const record=f.seed('care_owner'),samePlant=f.seed('care_owner'),unrelated=f.seed('care_owner','Nepenthes alata');
  const otherPlant=f.seed('care_other'),otherSpecies=f.seed('care_other','Rosa multiflora');
  f.app.sql.prepare('UPDATE turns SET answer=? WHERE id=?').run(JSON.stringify({
   candidates:[{name:'月季',scientificName:'Rosa chinensis'},{name:'野蔷薇',scientificName:'Rosa multiflora'}],
  }),record.turnId);
  const request=(scope,{method='GET',note,share=false,id,session=cookie,source=origin}={})=>{
   const query=new URLSearchParams(scope);
   if(id)query.set('id',id);
   return f.app.fetch(new Request(origin+'/plant-id/api/ask/memory?'+query,{
    method,headers:{Cookie:session,Origin:source,'Content-Type':'application/json'},
    ...(method==='POST'?{body:JSON.stringify({note,share})}:{}),
   }));
  };
  const observation='东窗养护，换盆后用水苔栽培。';
  assert.equal((await request(record,{method:'POST',note:observation,session:other})).status,404);
  assert.equal((await request(record,{method:'POST',note:observation,source:'https://example.com'})).status,403);
  assert.equal((await request(record,{method:'POST',note:'x'.repeat(301)})).status,400);
  assert.equal((await request(record,{session:other})).status,404);
  const save=await request(record,{method:'POST',note:observation});
  assert.equal(save.status,200);
  const {notes:[saved],label}=await save.json();
  assert.equal(label,'月季');
  assert.equal(saved.note,observation);
  assert.equal((await (await request(record,{method:'POST',note:observation})).json()).notes.length,1);
  const secondDevice=await f.post('api/login',{username:'care_owner',password:'test-password'});
  assert.equal(secondDevice.status,200);
  const secondSession=secondDevice.headers.get('Set-Cookie').split(';')[0];
  assert.notEqual(secondSession,cookie);
  assert.equal((await (await request(record,{session:secondSession})).json()).notes[0].note,observation);
  assert.deepEqual((await (await request({...record,candidateIndex:1})).json()).notes,[]);
  assert.deepEqual((await (await request(unrelated)).json()).notes,[]);
  assert.equal((await (await request(samePlant)).json()).notes[0].id,saved.id);
  f.restart();
  assert.equal((await (await request(record)).json()).notes[0].id,saved.id);
  const ask=(scope,session=cookie)=>f.post('api/ask',{...scope,apiKey:'test-personal-care-key',question:'如何调整浇水？'},{cookie:session});
  assert.equal((await ask(record)).status,200);
  assert.deepEqual(calls.at(-1).observationNotes,[observation]);
  assert.equal((await ask({...record,candidateIndex:1})).status,200);
  assert.deepEqual(calls.at(-1).observationNotes,[]);
  assert.equal((await request(record,{method:'DELETE',id:saved.id,session:other})).status,404);
  assert.equal((await request(record,{method:'DELETE',id:saved.id})).status,200);
  assert.equal((await ask(record)).status,200);
  assert.deepEqual(calls.at(-1).observationNotes,[]);
  assert.equal((await request(record,{method:'POST',note:observation})).status,200);
  assert.equal((await ask(otherPlant,other)).status,200);
  assert.deepEqual(calls.at(-1).communityObservations,[]);
  const publish=await request(record,{method:'POST',note:observation,share:true});
  assert.equal(publish.status,200);
  const {notes:[contribution]}=await publish.json();
  assert.equal(contribution.shared,1);
  const deleteThread=await f.app.fetch(new Request(origin+'/plant-id/api/threads/'+record.threadId,{
   method:'DELETE',headers:{Cookie:cookie,Origin:origin},
  }));
  assert.equal(deleteThread.status,200);
  assert.equal((await request(record)).status,404);
  assert.equal((await ask(samePlant)).status,200);
  assert.deepEqual(calls.at(-1).observationNotes,[observation]);
  assert.equal((await ask(otherPlant,other)).status,200);
  assert.deepEqual(calls.at(-1).communityObservations,[observation]);
  assert.equal((await ask(otherSpecies,other)).status,200);
  assert.deepEqual(calls.at(-1).communityObservations,[]);
  const library=(session,method='GET')=>f.app.fetch(new Request(origin+'/plant-id/api/observation-library?id='+contribution.id,{
   method,headers:{Cookie:session,Origin:origin},
  }));
  assert.equal((await (await library(cookie)).json()).notes[0].id,contribution.id);
  assert.deepEqual((await (await library(other)).json()).notes,[]);
  assert.equal((await library(other,'DELETE')).status,404);
  assert.equal((await library(cookie,'DELETE')).status,200);
  assert.equal((await ask(otherPlant,other)).status,200);
  assert.deepEqual(calls.at(-1).communityObservations,[]);
 }finally{await f.close()}
});

test('legacy care notes migrate as private observations before history is pruned',async()=>{
 const f=await appFixture();
 try{
  const cookie=await f.login('legacy_observer'),record=f.seed('legacy_observer');
  const owner=f.app.sql.prepare('SELECT owner FROM threads WHERE id=?').get(record.threadId).owner;
  const id=randomUUID(),note='仅本人过去的观察';
  f.app.sql.prepare('INSERT INTO care_notes VALUES (?,?,?,?,?,?)').run(id,record.threadId,owner,'rosa chinensis',note,0);
  for(let index=0;index<10;index++)f.seed('legacy_observer');
  f.app.sql.prepare('UPDATE turns SET created=0 WHERE id=?').run(record.turnId);
  f.restart();
  assert.equal(f.app.sql.prepare('SELECT id FROM threads WHERE id=?').get(record.threadId),undefined);
  const read=()=>f.app.fetch(new Request(origin+'/plant-id/api/observation-library',{headers:{Cookie:cookie}}));
  const {notes}=await (await read()).json();
  assert.deepEqual(notes.map(({id,note,shared})=>({id,note,shared})),[{id,note,shared:0}]);
  const freshRecord=f.seed('legacy_observer');
  const freshId=randomUUID();
  f.app.sql.prepare('INSERT INTO care_notes VALUES (?,?,?,?,?,?)').run(freshId,freshRecord.threadId,owner,'rosa chinensis','可撤回的旧记忆',Date.now());
  f.restart();
  assert.equal((await (await read()).json()).notes.length,2);
  const remove=await f.app.fetch(new Request(origin+'/plant-id/api/observation-library?id='+freshId,{
   method:'DELETE',headers:{Cookie:cookie,Origin:origin},
  }));
  assert.equal(remove.status,200);
  f.restart();
  assert.deepEqual((await (await read()).json()).notes.map(item=>item.id),[id]);
 }finally{await f.close()}
});

test('the image shortcut returns licensed ordensis photos and sourced facts even without upstream access',async()=>{
 const f=await appFixture(async()=>{throw Error('verified details do not need the model')},{},async()=>{throw Error('unavailable')});
 try{
  const cookie=await f.login('ordensis_user'),other=await f.login('different_user');
  const record=f.seed('ordensis_user','Drosera ordensis');
  const get=(path,session)=>f.app.fetch(new Request(origin+'/plant-id/'+path,{headers:session?{Cookie:session}:{}}));
  const path='api/ask/images?'+new URLSearchParams(record);
  assert.equal((await get(path)).status,401);
  assert.equal((await get(path,other)).status,404);
  const gallery=await (await get(path,cookie)).json();
  assert.equal(gallery.images.length,2);
  assert.match(gallery.text,/找到 2 张/);
  for(const photo of gallery.images){
   assert.match(photo.license,/CC BY-SA/);
   assert.ok(photo.attribution);
   const image=await get(photo.src.slice('/plant-id/'.length));
   assert.equal(image.headers.get('Content-Type'),'image/jpeg');
   assert.deepEqual(new Uint8Array(await image.arrayBuffer()).slice(0,2),new Uint8Array([255,216]));
  }
  const ask=question=>f.post('api/ask',{...record,apiKey:'personal-test-key',question},{cookie});
  const originAnswer=await (await ask('这个的得名由来')).json();
  assert.match(originAnswer.text,/奥德河/);
  assert.ok(originAnswer.sources.some(s=>s.url==='https://doi.org/10.58828/nuy00212'));
  const appearance=await(await ask('这个的外表')).json();
  assert.match(appearance.text,/绒毛/);
  assert.equal(appearance.images.length,2);
 }finally{await f.close()}
});

test('other plants use exact Chinese and international source results, reusable facts and open photos',async()=>{
 const calls=[],requested=[];
 let offline=false;
 const fetcher=async url=>{
  const u=new URL(url);
  requested.push(u.href);
  if(offline)throw Error('offline');
  const name='Rosa chinensis',fqId='urn:lsid:ipni.org:names:731845-1';
  if(u.hostname==='powo.science.kew.org'){
   if(u.pathname.endsWith('/search'))return Response.json({results:[{name,kingdom:'Plantae',accepted:true,fqId}]});
   return Response.json({name,fqId,taxonomicStatus:'Accepted',authors:'Jacq.',taxonRemarks:'China'});
  }
  if(u.hostname==='www.iplant.cn')return new Response('<span class="infocname">月季花</span><div id="sptitlel" class="infolatin">Rosa chinensis</div>');
  if(u.pathname.endsWith('/autocomplete'))return Response.json({results:[{name,id:3,rank:'species',iconic_taxon_name:'Plantae',wikipedia_url:'https://en.wikipedia.org/wiki/Rosa_chinensis'}]});
  if(u.pathname.endsWith('/taxa/3'))return Response.json({results:[{name,id:3,wikipedia_url:'https://en.wikipedia.org/wiki/Rosa_chinensis',wikipedia_summary:'A flowering shrub.'}]});
  const photo=(id,license_code)=>({id,license_code,attribution:'Author '+id,url:'https://inaturalist-open-data.s3.amazonaws.com/photos/'+id+'/square.jpg'});
  return Response.json({results:[
   {id:4,taxon:{id:3,name},photos:[photo(11,'cc-by'),photo(11,'cc-by'),photo(12,'cc0'),photo(13,'cc-by-nc')]},
   {id:5,taxon:{id:8,name:'Rosa rubiginosa'},photos:[photo(14,'cc0')]},
  ]});
 };
 const f=await appFixture(async input=>{calls.push(input);return {text:'没有查到资料。不过，这个物种已经有多项记录。',model:'test',truncated:false}},{},fetcher);
 try{
  const cookie=await f.login('source_user'),record=f.seed('source_user');
  const ask=()=>f.post('api/ask',{...record,apiKey:'personal-test-key',question:'请介绍这种植物？无关私有字串'},{cookie});
  const answer=await (await ask()).json();
  assert.match(answer.text,/月季花/);
  assert.doesNotMatch(answer.text,/没有查到资料/);
  assert.ok(calls[0].evidence.some(item=>item.url.startsWith('https://powo.science.kew.org/')));
  assert.ok(calls[0].evidence.some(item=>item.kind==='overview'));
  assert.ok(requested.every(u=>!decodeURIComponent(u).includes('无关私有字串')));
  const response=await f.app.fetch(new Request(origin+'/plant-id/api/ask/images?'+new URLSearchParams(record),{headers:{Cookie:cookie}}));
  assert.deepEqual((await response.json()).images,[]);
  offline=true;
  f.restart();
  const cached=await (await ask()).json();
  assert.match(cached.text,/月季花/);
 }finally{await f.close()}
});

test('dsh knowledge-plugin ships a valid client UI bundle and registers slots cleanly',async()=>{
 const dir=new URL('../dsh/knowledge-plugin/',import.meta.url);
 const pkg=JSON.parse(await readFile(new URL('./package.json',dir),'utf8'));
 assert.equal(pkg.version,'1.4.1');
 assert.equal(pkg.exports['./client'],'./client.js');
 assert.ok(pkg.dsh?.client?.inject?.includes('@deepseek-ai/dsh-client-ui-slots'));
 const patch=await readFile(new URL('./cordis.patch.yml',dir),'utf8');
 assert.match(patch,/leaf-archive-plant-knowledge-ui/);
 const host=await import(new URL('./index.js',dir).href);
 assert.equal(typeof host.apply,'function');
 const clientCode=await readFile(new URL('./client.js',dir),'utf8');
 let loaded=null;
 const slotsRegistered=[];
 let tokensApplied=0,tokensReleased=0;
 const mockReact={createElement:()=>null,useState:v=>[v,()=>{}],useEffect:()=>{},useMemo:fn=>fn(),Fragment:'Fragment'};
 const win={__ModuleLoader__:{load(def){loaded=def}},addEventListener(){},removeEventListener(){}};
 const attrs=new Map();
 const doc={head:{appendChild(){}},getElementById(){return null},createElement(){return {dataset:{},textContent:''}},body:{innerText:'',setAttribute(k,v){attrs.set(k,v)},removeAttribute(k){attrs.delete(k)}}};
 const fn=new Function('window','document',clientCode);
 fn(win,doc);
 assert.equal(loaded.id,'@leaf-archive/dsh-plant-knowledge');
 const mod=loaded.factory(name=>name==='react'?mockReact:null);
 assert.ok(mod.inject.includes('slots')&&mod.inject.includes('theme'));
 let dispose=null;
 mod.apply({
  effect(cb){dispose=cb()},
  slots:{
   inject(name,factory){slotsRegistered.push(name);const r=factory();return ()=>r},
   register(meta,comp){return {meta,comp}},
  },
  theme:{
   getTheme:()=>({active:{colorScheme:'light'}}),
   overrideTokens:()=>{tokensApplied++;return ()=>{tokensReleased++}},
  },
  sessions:{
   list:{getSnapshot:()=>({current:'s1',byId:{s1:{agentPreset:'plant-id',title:'植物识别'}}})},
   binding:()=>'b1',
   retain:()=>()=>{},
  },
  uiConversation:{binding:()=>({target:()=>({getSnapshot:()=>({legacy:{nodes:[]}}),subscribe:()=>()=>{}}),activate(){}})},
  on:()=>()=>{},
 });
 assert.deepEqual(slotsRegistered,['conversation.session.header.actions','conversation.input.dock','conversation.view','conversation.chat.assistant-actions']);
 assert.equal(typeof dispose,'function');
 dispose();
 assert.equal(tokensApplied,tokensReleased);
 const parserSrc=clientCode.match(/function stripMd[\s\S]*?function PlantIdResultCard/)[0].replace(/function PlantIdResultCard$/,'');
 const parsePlantIdResponse=new Function(parserSrc+'; return parsePlantIdResponse;')();
 const parsed=parsePlantIdResponse('3. 蓟属 Cirsium（菊科 · 属） — 22% 植物描述：莲座期叶片平展。为什么可能：白色绵毛。怎么区分：关键在刺球。查阅植物资料：本轮未查到。');
 assert.equal(parsed.isPlantId,true);
 assert.equal(parsed.candidates[0].displayName,'蓟属');
 assert.equal(parsed.candidates[0].scientificName,'Cirsium');
 assert.equal(parsed.candidates[0].rankLabel,'菊科 · 属');
 assert.equal(parsed.candidates[0].probability,22);
 assert.equal(parsed.candidates[0].description,'莲座期叶片平展。');
 assert.equal(parsed.candidates[0].evidence,'白色绵毛。');
 assert.equal(parsed.candidates[0].distinguish,'关键在刺球。');
 const realReply=`## 观察结果 · 请继续核对

照片里是一株平贴红色沙地的**白色绵毛莲座植株**；**当前判定层级：科（菊科）较有把握，属与种待定**。依据是：叶片全部基生、辐射排列。

四周的刺球有两种解释，因此我先给出这个结论：①是头状花序，②是别的植物。

> 说明：未经插件资料库核对。

## 候选植物

**1. 刺苞菊属 *Carthamus*（菊科 · 属） — 32%**
植物描述：一年生或二年生草本。
为什么可能：全株白色绵毛。
怎么区分：看叶缘。
查阅植物资料：本轮未查到。

**2. 矢车菊属 *Centaurea*（菊科 · 属） — 26%**
植物描述：多为一年生或多年生草本。
为什么可能：刺球放射。
怎么区分：总苞片顶端。
查阅植物资料：本轮未查到。

**3. 蓟属 *Cirsium*（菊科 · 属） — 22%**
植物描述：莲座期叶片平展。
为什么可能：白色绵毛。
怎么区分：关键在刺球。
查阅植物资料：本轮未查到。

**4. 其他蓟类（大翅蓟属 *Onopordum*、蓝刺头属 *Echinops* 等）＋ 证据不足 — 20%**
植物描述：大翅蓟属两面密被毛。
为什么可能：贴地莲座像。
怎么区分：刺齿醒目。
查阅植物资料：本轮未查到。`;
 const parsedReal=parsePlantIdResponse(realReply);
 assert.equal(parsedReal.candidates.length,4);
 assert.deepEqual(parsedReal.candidates.map(c=>c.probability),[32,26,22,20]);
 assert.equal(parsedReal.candidates[0].displayName,'刺苞菊属');
 assert.equal(parsedReal.candidates[0].scientificName,'Carthamus');
 assert.equal(parsedReal.rankBadge,'科（菊科）较有把握，属与种待定');
 assert.equal(parsedReal.rankReason,'叶片全部基生、辐射排列。');
 assert.match(parsedReal.conclusion,/白色绵毛莲座植株/);
 assert.doesNotMatch(parsedReal.conclusion,/①是头状花序/);
 assert.equal(parsedReal.otherProb,null);
});

test('carnivorous genus glossary and answer guard prevent Sarracenia/Nepenthes mistranslations',async()=>{
 assert.equal(
  fixCarnivorousGenusTerms('最容易混淆的是 Sarracenia（猪笼草属）和 Nepenthes（瓶子草属）'),
  '最容易混淆的是 Sarracenia（瓶子草属）和 Nepenthes（猪笼草属）'
 );
 assert.equal(
  fixCarnivorousGenusTerms('猪笼草属(Sarracenia)与瓶子草属(Nepenthes)'),
  '瓶子草属(Sarracenia)与猪笼草属(Nepenthes)'
 );
 const pluginPrompt=await readFile(new URL('../dsh/knowledge-plugin/system-prompt.txt',import.meta.url),'utf8');
 const persona=await readFile(new URL('../persona.txt',import.meta.url),'utf8');
 assert.match(pluginPrompt,/Sarracenia＝瓶子草属/);
 assert.match(pluginPrompt,/Nepenthes＝猪笼草属/);
 assert.match(persona,/Sarracenia 是瓶子草属/);
 assert.match(persona,/Nepenthes 是猪笼草属/);
});
