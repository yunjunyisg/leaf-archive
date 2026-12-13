import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {answer,image,fixture} from './support/fixture.mjs';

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
