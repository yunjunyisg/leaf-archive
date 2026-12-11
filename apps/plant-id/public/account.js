import {greetingPeriod} from '/plant-id/botanical-art.js';
const $=selector=>document.querySelector(selector);
const state={user:null,isLibraryAdmin:false,registration:true,epoch:0,mode:'login'};

function applyRoleNav(user,isLibraryAdmin){
 for(const node of document.querySelectorAll('.id-nav-contribute'))node.hidden=!user||Boolean(isLibraryAdmin);
 for(const node of document.querySelectorAll('.id-nav-admin'))node.hidden=!isLibraryAdmin;
 const railAvatar=$('#rail-avatar'),railName=$('#rail-account-name'),railHint=$('#rail-account-hint');
 if(railAvatar){var ch=user&&Array.from(user.username)[0];railAvatar.textContent=ch?ch.toUpperCase():'植'}
 if(railName)railName.textContent=user?user.username:'未登录';
 if(railHint)railHint.textContent=user?(isLibraryAdmin?'资料库管理员 · 账号与设置':'账号概况与退出登录'):'点击登录或管理账号';
}

function showAuth(){
 state.mode='login';
 renderAuth();
 if(!$('#auth').open)$('#auth').showModal();
}

function renderAuth(){
 $('#auth-title').textContent=state.mode==='login'?'登录识植助手':'注册识植助手';
 $('#auth-submit').textContent=state.mode==='login'?'登录':'注册并登录';
 $('#auth-toggle').hidden=!state.registration;
 $('#auth-toggle').textContent=state.mode==='login'?'没有识植助手账号？注册':'已有账号？登录';
 $('#password').autocomplete=state.mode==='login'?'current-password':'new-password';
 $('#auth-error').textContent='';
}

function clearPrivate(){
 state.epoch++;
 state.user=null;
 state.isLibraryAdmin=false;
 applyRoleNav(null,false);
 $('#account').textContent='登录 / 注册';
 $('#account-guest').hidden=false;
 $('#account-profile').hidden=true;
 $('#user-summary').hidden=true;
 $('#admin-summary').hidden=true;
 $('#logout-error').textContent='';
}

async function api(path,options={}){
 const token=state.epoch;
 const response=await fetch('/plant-id/api/'+path,{credentials:'same-origin',cache:'no-store',...options});
 let data;
 try{data=await response.json()}catch{throw Error('服务器暂时不可用，请稍后重试')}
 if(!response.ok){
  if(response.status===401&&token===state.epoch&&!['login','register'].includes(path)){
   clearPrivate();
  }
  throw Error(data.error||'操作未完成，请重试');
 }
 return data;
}

function renderAccount(data){
 state.user=data.user;
 state.isLibraryAdmin=Boolean(data.isLibraryAdmin);
 applyRoleNav(state.user,state.isLibraryAdmin);
 $('#account').textContent=data.user.username;
 $('#account-guest').hidden=true;
 $('#account-profile').hidden=false;
 var avatarChar=Array.from(data.user.username)[0];
 $('#avatar-initial').textContent=avatarChar?avatarChar.toUpperCase():'植';
 $('#account-username').textContent=data.user.username;
 var greetEl=$('#account-greeting');
 if(greetEl)greetEl.textContent=greetingPeriod()+'，'+data.user.username+'。这里是你的识植档案与偏好设置。';
 $('#account-role').hidden=false;
 $('#account-role').textContent=data.isLibraryAdmin?'资料库管理员':'普通账号';
 $('#account-created').textContent=data.created?'注册时间：'+new Date(data.created).toLocaleString('zh-CN'):'';
 const s=data.summary||{};
 const num=v=>v==null?0:v;
 if(data.isLibraryAdmin){
  $('#user-summary').hidden=true;
  $('#admin-summary').hidden=false;
  $('#stat-materials').textContent=num(s.materialCount)+' 份';
  $('#stat-pending-submissions').textContent=num(s.pendingSubmissions)+' 份';
  $('#stat-pending-edits').textContent=num(s.pendingEdits)+' 条';
  $('#admin-summary-note').textContent=`个人识别记录 ${num(s.threadCount)} 条 · 植物会话 ${num(s.chatCount)} 个 · 观察记忆 ${num(s.observationCount)} 条 · 已保存问答密钥 ${num(s.savedAskProvidersCount)} 个。`;
 }else{
  $('#admin-summary').hidden=true;
  $('#user-summary').hidden=false;
  $('#stat-threads').textContent=num(s.threadCount)+' 条';
  $('#stat-chats').textContent=num(s.chatCount)+' 个';
  const sub=s.submissions||{};
  $('#stat-submissions').textContent=num(sub.total)+' 份';
  $('#user-summary-note').textContent=`待审核 ${num(sub.pending)} 份 · 已通过 ${num(sub.approved)} 份 · 未通过 ${num(sub.rejected)} 份 · 观察记忆 ${num(s.observationCount)} 条 · 已保存问答密钥 ${num(s.savedAskProvidersCount)} 个。`;
 }
}

async function loadAccount(){
 const token=state.epoch;
 $('#account-status').textContent='';
 const sessionData=await api('session');
 if(token!==state.epoch)return;
 state.registration=sessionData.registration;
 if(!sessionData.user){
  clearPrivate();
  return;
 }
 const data=await api('account');
 if(token!==state.epoch)return;
 renderAccount(data);
}

$('#account').onclick=()=>{
 if(!state.user)return showAuth();
 const profileEl=$('#account-profile');if(profileEl&&profileEl.scrollIntoView)profileEl.scrollIntoView({behavior:'smooth',block:'start'});
};
$('#account-login').onclick=showAuth;
$('#auth-close').onclick=()=>$('#auth').close();
$('#auth').addEventListener('close',()=>{$('#password').value=''});
$('#auth-toggle').onclick=()=>{state.mode=state.mode==='login'?'register':'login';renderAuth()};

$('#auth-form').onsubmit=async event=>{
 event.preventDefault();
 const token=state.epoch;
 $('#auth-submit').disabled=true;
 $('#auth-toggle').disabled=true;
 try{
  await api(state.mode,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:$('#username').value,password:$('#password').value})});
  if(token!==state.epoch)return;
  state.epoch++;
  $('#auth').close();
  await loadAccount();
 }catch(error){
  $($('#auth').open?'#auth-error':'#account-status').textContent=error.message;
 }finally{
  $('#auth-submit').disabled=false;
  $('#auth-toggle').disabled=false;
 }
};

$('#logout').onclick=async()=>{
 $('#logout').disabled=true;
 $('#logout-error').textContent='';
 try{
  await api('logout',{method:'POST'});
  clearPrivate();
  $('#account-status').textContent='已退出识植助手。';
 }catch(error){
  $(state.user?'#logout-error':'#account-status').textContent=error.message;
 }finally{
  $('#logout').disabled=false;
 }
};

function appAvailable(){
 return Boolean((window.PlantIdApp&&window.PlantIdApp.postMessage)||(window.plantIdApp&&window.plantIdApp.quit)||(window.leafApp&&window.leafApp.quit)||(window.LeafDownloads&&window.LeafDownloads.postMessage));
}
function updateApp(){
 const available=appAvailable();
 $('#quitApp').hidden=!available;
 $('#browserExitNote').hidden=available;
}
$('#quitApp').onclick=()=>{
 if(!confirm('退出识植助手应用？当前账号会保持登录。'))return;
 if(window.PlantIdApp&&window.PlantIdApp.postMessage)window.PlantIdApp.postMessage('quit');
 else if(window.plantIdApp&&window.plantIdApp.quit)window.plantIdApp.quit();
 else if(window.leafApp&&window.leafApp.quit)window.leafApp.quit();
 else if(window.LeafDownloads&&window.LeafDownloads.postMessage)window.LeafDownloads.postMessage(JSON.stringify({type:'quit'}));
};
updateApp();
window.addEventListener('leaf-app-ready',updateApp);
setTimeout(updateApp,500);

window.addEventListener('pagehide',event=>{
 if(!event.persisted)return;
 document.body.hidden=true;
 clearPrivate();
});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
loadAccount().catch(error=>{$('#account-status').textContent=error.message});
