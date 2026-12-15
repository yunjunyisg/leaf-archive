import {renderAuth,credentials} from '/plant-id/auth.js';
import {greetingPeriod,syncIdStyleArt} from '/plant-id/botanical-art.js';
import {registerPlantIdPage} from '/plant-id/nav-shell.js';
const $=selector=>document.querySelector(selector);
const state={user:null,isLibraryAdmin:false,registration:true,epoch:0,mode:'login'};

function applyRoleNav(user,isLibraryAdmin){
 for(const node of document.querySelectorAll('.id-nav-contribute'))node.hidden=!user||Boolean(isLibraryAdmin);
 for(const node of document.querySelectorAll('.id-nav-admin'))node.hidden=!isLibraryAdmin;
 const railAvatar=$('#rail-avatar'),railName=$('#rail-account-name'),railHint=$('#rail-account-hint');
 if(railAvatar){var ch=user&&Array.from((user.displayName||user.username))[0];railAvatar.textContent=ch?ch.toUpperCase():'植'}
 if(railName)railName.textContent=user?(user.displayName||user.username):'未登录';
 if(railHint)railHint.textContent=user?(isLibraryAdmin?'资料库管理员 · 账号与设置':'账号概况与退出登录'):'点击登录或管理账号';
}

function showAuth(){
 state.mode='login';
 renderAuth(state);
 if(!$('#auth').open)$('#auth').showModal();
}


function clearPrivate(){
 state.epoch++;
 state.user=null;
 $('#profile-name').value='';
 $('#profile-name').readOnly=false;
 $('#save-name').disabled=false;
 for(const id of ['login-name','account-username','account-greeting','avatar-initial','name-status'])$('#'+id).textContent='';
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

function renderIdentity(user){
 state.user=user;
 const name=user.displayName||user.username;
 applyRoleNav(user,state.isLibraryAdmin);
 $('#account').textContent=name;
 $('#avatar-initial').textContent=Array.from(name)[0].toUpperCase();
 $('#account-username').textContent=name;
 $('#account-greeting').textContent=greetingPeriod()+'，'+name+'。这里是你的识植档案与偏好设置。';
 $('#profile-name').value=name;
 $('#login-name').textContent=user.username;
}

function renderAccount(data){
 state.isLibraryAdmin=Boolean(data.isLibraryAdmin);
 renderIdentity(data.user);
 $('#account-guest').hidden=true;
 $('#account-profile').hidden=false;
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

function bindAccountPage(){
 const accountBtn=$('#account');
 if(accountBtn)accountBtn.onclick=()=>{
  if(!state.user)return showAuth();
  const profileEl=$('#account-profile');if(profileEl&&profileEl.scrollIntoView)profileEl.scrollIntoView({behavior:'smooth',block:'start'});
 };
 if($('#account-login'))$('#account-login').onclick=showAuth;
 if($('#auth-close'))$('#auth-close').onclick=()=>$('#auth').close();
 if($('#auth'))$('#auth').addEventListener('close',()=>{$('#password').value=''});
 if($('#auth-toggle'))$('#auth-toggle').onclick=()=>{state.mode=state.mode==='login'?'register':'login';renderAuth(state)};

 if($('#auth-form'))$('#auth-form').onsubmit=async event=>{
  event.preventDefault();
  const token=state.epoch;
  $('#auth-submit').disabled=true;
  $('#auth-toggle').disabled=true;
  try{
   await api(state.mode,{method:'POST',headers:{'Content-Type':'application/json'},body:credentials(state.mode)});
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

 if($('#name-form'))$('#name-form').onsubmit=async event=>{
  event.preventDefault();
  if(!state.user)return;
  const token=state.epoch;
  $('#name-status').textContent='';
  $('#save-name').disabled=true;
  $('#profile-name').readOnly=true;
  try{
   const data=await api('account',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({displayName:$('#profile-name').value,userId:state.user.id})});
   if(token!==state.epoch)return;
   renderIdentity(data.user);
   $('#name-status').textContent='用户名已保存';
  }catch(error){
   if(token===state.epoch)$('#name-status').textContent=error.message;
  }finally{
   if(token===state.epoch){$('#save-name').disabled=false;$('#profile-name').readOnly=false}
  }
 };

 if($('#logout'))$('#logout').onclick=async()=>{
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

 if($('#quitApp'))$('#quitApp').onclick=()=>{
  if(!confirm('退出识植助手应用？当前账号会保持登录。'))return;
  if(window.PlantIdApp&&window.PlantIdApp.postMessage)window.PlantIdApp.postMessage('quit');
  else if(window.plantIdApp&&window.plantIdApp.quit)window.plantIdApp.quit();
  else if(window.leafApp&&window.leafApp.quit)window.leafApp.quit();
  else if(window.LeafDownloads&&window.LeafDownloads.postMessage)window.LeafDownloads.postMessage(JSON.stringify({type:'quit'}));
 };
 updateApp();
}
function appAvailable(){
 return Boolean((window.PlantIdApp&&window.PlantIdApp.postMessage)||(window.plantIdApp&&window.plantIdApp.quit)||(window.leafApp&&window.leafApp.quit)||(window.LeafDownloads&&window.LeafDownloads.postMessage));
}
function updateApp(){
 const available=appAvailable();
 if($('#quitApp'))$('#quitApp').hidden=!available;
 if($('#browserExitNote'))$('#browserExitNote').hidden=available;
}
window.addEventListener('leaf-app-ready',updateApp);

window.addEventListener('pagehide',event=>{
 if(!event.persisted)return;
 document.body.hidden=true;
 clearPrivate();
});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
registerPlantIdPage('account',{
 async mount(){
  state.epoch++;
  bindAccountPage();
  setTimeout(updateApp,500);
  const currentStyle=document.documentElement.getAttribute('data-paper')==='watercolor'?'watercolor':'pencil';
  for(const btn of document.querySelectorAll('[data-paper-option]'))btn.setAttribute('aria-pressed',String(btn.getAttribute('data-paper-option')===currentStyle));
  syncIdStyleArt();
  await loadAccount().catch(error=>{if($('#account-status'))$('#account-status').textContent=error.message});
 },
 unmount(){
  state.epoch++;
  if($('#auth')&&$('#auth').open)$('#auth').close();
 }
});
