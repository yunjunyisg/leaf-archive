import test from 'node:test';
import assert from 'node:assert/strict';
import {createMaterials} from '../materials.mjs';
import {answer,image,fixture} from './support/fixture.mjs';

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

test('用户名必填，改名只影响当前账号，旧账号可继续登录',async()=>{
 const f=await fixture();
 const post=(path,data,cookie)=>f.request('api/'+path,{method:'POST',body:JSON.stringify(data),cookie});
 const session=async cookie=>(await (await f.request('api/session',{cookie})).json()).user;
 const login={username:'first_user',password:'test-password-123'};
 try{
  for(const displayName of [undefined,null,'  ','\u200b','a\nb','叶'.repeat(51)]){
   assert.equal((await post('register',{...login,displayName})).status,400);
  }
  const a=await f.register(),b=await f.register('second_user');
  assert.equal(a.user.displayName,'青苔');
  assert.equal((await post('account',{displayName:'新名'})).status,401);
  assert.equal((await post('account',{displayName:'  '},a.cookie)).status,400);
  assert.equal((await post('account',{displayName:'新名',userId:b.user.id},a.cookie)).status,409);
  const update=await post('account',{displayName:'  春叶 🌿  ',owner:b.user.id,username:'other',isLibraryAdmin:true},a.cookie);
  assert.equal(update.status,200);
  assert.deepEqual(await session(a.cookie),{...a.user,displayName:'春叶 🌿'});
  assert.deepEqual(await session(b.cookie),b.user);
  const current=await (await f.request('api/account',{cookie:a.cookie})).json();
  assert.equal(current.isLibraryAdmin,false);
  assert.deepEqual((await (await post('login',login)).json()).user,current.user);
  f.app.sql.prepare('DELETE FROM user_profiles WHERE owner=?').run(a.user.id);
  assert.equal((await session(a.cookie)).displayName,login.username);
  await post('logout',{},a.cookie);
  assert.equal((await post('account',{displayName:'不可保存'},a.cookie)).status,401);
 }finally{await f.close()}
});

test('三个入口共用注册表单逻辑，登录时不提交显示名',async()=>{
 const f=await fixture();
 try{
  for(const page of ['','account','contribute']){
   const html=await (await f.request(page)).text();
   assert.match(html,/id="register-name" hidden/);
   assert.match(html,/id="display-name"[^>]*disabled/);
   if(page==='account')assert.match(html,/id="profile-name"[^>]*required/);
  }
  for(const file of ['auth.js','admin-reviews.js']){
   const response=await f.request(file);
   assert.equal(response.status,200);
   assert.match(response.headers.get('Content-Type'),/javascript/);
  }
  const nodes=new Map();
  globalThis.document={querySelector(key){if(!nodes.has(key))nodes.set(key,{});return nodes.get(key)}};
  const {renderAuth,credentials}=await import('../public/auth.js');
  renderAuth({mode:'register',registration:true});
  const name=nodes.get('#display-name');
  assert.equal(name.required,true);
  assert.equal(name.disabled,false);
  name.value=' 苔藓 ';
  assert.equal(JSON.parse(credentials('register')).displayName,'苔藓');
  renderAuth({mode:'login',registration:true});
  assert.equal(name.required,false);
  assert.equal(name.disabled,true);
  assert.equal(name.value,'');
  assert.ok(!('displayName' in JSON.parse(credentials('login'))));
 }finally{delete globalThis.document;await f.close()}
});
