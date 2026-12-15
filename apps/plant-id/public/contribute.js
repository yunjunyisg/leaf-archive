import {renderAuth,credentials} from '/plant-id/auth.js';
import {registerPlantIdPage} from '/plant-id/nav-shell.js';
let activeContribute=null;
function createContributeInstance(){
const $=selector=>document.querySelector(selector);
const state={user:null,registration:true,epoch:0,mode:'login'};
const form=$('#submission-form'),submit=$('#submit-submission'),cancel=$('#cancel-submission-edit');
const status=$('#upload-status'),list=$('#submissions-list'),listStatus=$('#list-status');
const previous=$('#previous-page'),next=$('#next-page'),existing=$('#existing-attachments');
const linkList=$('#material-links'),addLink=$('#add-material-link'),maxManualLinks=20,pageSize=30;
const attachmentInputs=['attachmentImages','attachmentPdfs','attachmentDocuments'].map(name=>form.elements[name]);
const uploadedAttachments=new WeakSet();
let offset=0,loadId=0,statusFilter='',editingItem=null,pendingFiles=[];

function el(tag,value,className){
 const node=document.createElement(tag);
 if(value!==undefined)node.textContent=value;
 if(className)node.className=className;
 return node;
}

function externalLink(label,url){
 const link=el('a',label);
 link.href=url;link.target='_blank';link.rel='noopener noreferrer';
 return link;
}

function showAuth(){
 state.mode='login';
 renderAuth(state);
 if(!$('#auth').open)$('#auth').showModal();
}


function applyRoleNav(user,isLibraryAdmin){
 for(const node of document.querySelectorAll('.id-nav-contribute'))node.hidden=!user||Boolean(isLibraryAdmin);
 for(const node of document.querySelectorAll('.id-nav-admin'))node.hidden=!isLibraryAdmin;
 const railAvatar=$('#rail-avatar'),railName=$('#rail-account-name'),railHint=$('#rail-account-hint');
 if(railAvatar){const ch=user&&Array.from((user.displayName||user.username))[0];railAvatar.textContent=ch?ch.toUpperCase():'植'}
 if(railName)railName.textContent=user?(user.displayName||user.username):'未登录';
 if(railHint)railHint.textContent=user?(isLibraryAdmin?'资料库管理员 · 账号与设置':'账号概况与退出登录'):'点击登录或管理账号';
}

function clearPrivate(){
 state.epoch++;
 loadId++;
 state.user=null;
 applyRoleNav(null,false);
 $('#account').textContent='登录 / 注册';
 resetForm();
 submit.disabled=false;cancel.disabled=false;
 for(const input of attachmentInputs)input.disabled=false;
 status.textContent='';
 list.replaceChildren();
 previous.hidden=true;next.hidden=true;
 listStatus.textContent='登录后查看你上传的植物资料与审核状态。';
}

async function api(path,options={}){
 const token=state.epoch;
 const response=await fetch('/plant-id/api/'+path,{credentials:'same-origin',...options});
 let data;
 try{data=await response.json()}catch{throw Error('服务器暂时不可用，请稍后重试')}
 if(!response.ok){
  if(response.status===401&&token===state.epoch&&!['login','register'].includes(path)){
   clearPrivate();
   showAuth();
  }
  throw Error(data.error||'操作未完成，请重试');
 }
 return data;
}

async function session(){
 const token=state.epoch,data=await api('session');
 if(token!==state.epoch)return data;
 if(state.user&&(!data.user||data.user.id!==state.user.id))clearPrivate();
 state.user=data.user;
 state.registration=data.registration;
 if(data.isLibraryAdmin){
  clearPrivate();
  location.replace('/plant-id/admin');
  return data;
 }
 applyRoleNav(data.user,data.isLibraryAdmin);
 $('#account').textContent=data.user?(data.user.displayName||data.user.username):'登录 / 注册';
 return data;
}

$('#account').onclick=()=>{
 if(!state.user)return showAuth();
 location.href='/plant-id/account';
};
$('#auth-close').onclick=()=>$('#auth').close();
$('#auth').addEventListener('close',()=>{$('#password').value=''});
$('#auth-toggle').onclick=()=>{state.mode=state.mode==='login'?'register':'login';renderAuth(state)};

$('#auth-form').onsubmit=async event=>{
 event.preventDefault();
 const token=state.epoch;
 $('#auth-submit').disabled=true;$('#auth-toggle').disabled=true;
 try{
  const data=await api(state.mode,{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:credentials(state.mode),
  });
  if(token!==state.epoch)return;
  state.epoch++;
  state.user=data.user;
  $('#auth').close();
  await initPage();
 }catch(error){$('#auth-error').textContent=error.message}
 finally{$('#auth-submit').disabled=false;$('#auth-toggle').disabled=false}
};

function createLinkRow(value=''){
 const row=el('div',undefined,'material-link-row');
 const input=el('input');
 input.name='link';input.type='url';input.maxLength=2048;input.placeholder='https://';input.value=value;
 input.setAttribute('aria-label','来源链接');
 const remove=el('button','×','subtle material-link-remove');
 remove.type='button';remove.title='删除此链接';remove.setAttribute('aria-label','删除来源链接');
 remove.onclick=()=>{
  if(linkList.children.length>1){row.remove();updateLinkControls()}
  else{input.value='';input.focus()}
 };
 row.append(input,remove);
 return row;
}

const linkInputs=()=>[...linkList.querySelectorAll('input[name="link"]')];
const linkRemovers=()=>[...linkList.querySelectorAll('.material-link-remove')];
function updateLinkControls(){if(addLink)addLink.disabled=linkList.children.length>=maxManualLinks}
function setManualLinks(urls=[]){
 const values=Array.isArray(urls)&&urls.length?urls.slice(0,maxManualLinks):[''];
 linkList.replaceChildren(...values.map(url=>createLinkRow(url||'')));
 updateLinkControls();
}

addLink.onclick=()=>{
 if(linkList.children.length>=maxManualLinks){status.textContent='每条资料最多添加 '+maxManualLinks+' 个来源链接。';return}
 const row=createLinkRow('');
 linkList.append(row);
 updateLinkControls();
 const linkInput=row.querySelector('input');if(linkInput)linkInput.focus();
};

function editMode(item=null){
 editingItem=item;
 $('#submission-form-title').textContent=item?'修改并重新提交资料':'新增资料';
 submit.textContent=item?(item.hasPublished?'保存修改并重新提交审核':'保存修改并提交审核'):'提交审核';
 cancel.hidden=!item;
}

function resetForm(){
 form.reset();
 setManualLinks([]);
 existing.replaceChildren();
 pendingFiles=[];
 editMode(null);
}

function beginEdit(item){
 resetForm();
 form.elements.chineseName.value=item.chineseName||'';
 form.elements.aliases.value=(item.aliases||[]).join('、');
 form.elements.latinName.value=item.latinName||'';
 form.elements.title.value=item.title||'';
 form.elements.sourceDetail.value=item.sourceDetail||'';
 form.elements.note.value=item.note||'';
 setManualLinks(item.links&&item.links.length?item.links:(item.link?[item.link]:[]));
 for(const file of item.attachments||[]){
  const row=el('div',undefined,'material-edit-attachment');
  const label=el('label'),remove=el('input');
  remove.type='checkbox';remove.name='removeAttachment';remove.value=file.id;
  remove.setAttribute('aria-label','移除 '+file.filename);
  label.append(remove,' 移除');
  row.append(externalLink(file.filename,file.file),label);
  existing.append(row);
 }
 editMode(item);
 status.textContent=item.hasPublished?'正在修改「'+item.title+'」：提交后将重新进入待审核状态，审核通过前资料库仍沿用之前未修改的资料。':'正在修改「'+item.title+'」，提交后将进入待审核状态。';
 form.elements.title.focus();
 form.scrollIntoView({behavior:'smooth',block:'start'});
}

cancel.onclick=()=>{resetForm();status.textContent=''};

for(const input of attachmentInputs){
 input.onchange=()=>{
  pendingFiles=attachmentInputs.flatMap(field=>[...field.files].filter(file=>!uploadedAttachments.has(file)));
  status.textContent=pendingFiles.length?'已选择 '+pendingFiles.length+' 份附件。':'';
 };
}

function statusBadge(item){
 if(item.status==='approved')return el('span',item.adminModified?'审核通过（管理员修改后通过）':'审核通过','submission-badge approved');
 if(item.status==='rejected')return el('span','审核失败','submission-badge rejected');
 return el('span','待审核','submission-badge pending');
}

function submissionCard(item){
 const row=el('article',undefined,'material-entry');
 const head=el('div',undefined,'submission-card-head');
 head.append(el('h3',item.title),statusBadge(item));
 row.append(head);
 const names=[['中文正式名',item.chineseName],['别名',item.aliases&&item.aliases.join('、')],['拉丁／英文名',item.latinName]];
 if(names.some(([,value])=>value)){
  for(const [label,value] of names)if(value)row.append(el('p',label+'：'+value,'muted'));
 }else if(item.taxon)row.append(el('p',item.taxon,'muted'));
 if(item.sourceDetail)row.append(el('p','出处说明：'+item.sourceDetail,'muted'));
 if(item.note)row.append(el('p',item.note));
 if(item.attachments&&item.attachments.length){
  const filesRow=el('div',undefined,'variety-links');
  filesRow.append(el('span','附件：','muted'));
  for(const file of item.attachments)filesRow.append(externalLink(file.filename,file.file));
  row.append(filesRow);
 }
 const itemLinks=item.links&&item.links.length?item.links:(item.link?[item.link]:[]);
 if(itemLinks.length){
  const linksRow=el('div',undefined,'variety-links');
  itemLinks.forEach((url,index)=>linksRow.append(externalLink(itemLinks.length>1?'来源链接 '+(index+1):'来源链接',url)));
  row.append(linksRow);
 }
 if(item.status==='pending'&&item.hasPublished){
  const tip=el('div','当前修改已进入待审核状态；管理员审核通过前，识植助手资料库依然沿用你之前已通过的那份未修改资料。','review-callout pending');
  row.append(tip);
 }
 if(item.status==='rejected'){
  const box=el('div',undefined,'review-callout rejected');
  box.append(el('strong','审核失败原因：'),el('p',item.rejectReason||'管理员未通过此次审核。'));
  if(item.hasPublished)box.append(el('p','当前资料库依然沿用你之前已通过的资料，可修改后重新提交审核。','muted'));
  row.append(box);
 }
 if(item.status==='approved'&&item.adminModified&&item.adminChanges&&item.adminChanges.length){
  const box=el('div',undefined,'review-callout modified');
  box.append(el('strong','管理员在审核时修改了以下部分后通过：'));
  const listEl=el('ul','');
  listEl.className='review-diff-list';
  for(const diff of item.adminChanges){
   const li=el('li');
   li.append(el('strong',diff.label+'：'));
   li.append(el('div','你提交的：'+(diff.before||'（空）'),'muted'));
   li.append(el('div','修改后：'+(diff.after||'（空）')));
   listEl.append(li);
  }
  box.append(listEl);
  row.append(box);
 }
 const meta=el('p','最近更新：'+new Date(item.updated).toLocaleString('zh-CN')+(item.reviewed?' · 审核时间：'+new Date(item.reviewed).toLocaleString('zh-CN'):''),'muted');
 row.append(meta);
 const actions=el('div',undefined,'variety-links');
 const edit=el('button',item.status==='pending'?'修改内容':'修改并重新提交','subtle');
 edit.type='button';
 edit.onclick=()=>{if(!submit.disabled)beginEdit(item)};
 actions.append(edit);
 if(!item.hasPublished){
  const remove=el('button','删除草稿','subtle');
  remove.type='button';
  remove.onclick=async()=>{
   if(submit.disabled||!confirm('删除这条尚未进入资料库的上传记录？'))return;
   const token=state.epoch;
   remove.disabled=true;
   try{
    await api('submissions?'+new URLSearchParams({id:item.id}),{method:'DELETE'});
    if(token!==state.epoch)return;
    if(editingItem&&editingItem.id===item.id)resetForm();
    await load(offset,'上传草稿已删除。');
   }catch(error){if(token===state.epoch)listStatus.textContent=error.message}
   finally{remove.disabled=false}
  };
  actions.append(remove);
 }
 row.append(actions);
 return row;
}

async function load(target=offset,message=''){
 if(!state.user)return clearPrivate();
 const id=++loadId;
 previous.disabled=true;next.disabled=true;
 try{
  const params=new URLSearchParams({offset:String(target)});
  if(statusFilter)params.set('status',statusFilter);
  const {items,more}=await api('submissions?'+params);
  if(id!==loadId)return;
  if(!items.length&&target)return load(Math.max(0,target-pageSize),message);
  offset=target;
  list.replaceChildren(...items.map(submissionCard));
  listStatus.textContent=message||(!items.length?(statusFilter?'当前筛选状态下暂无资料。':'你还没有上传过植物资料。'):'');
  previous.hidden=!offset;next.hidden=!more;
 }catch(error){if(id===loadId)listStatus.textContent=error.message}
 finally{if(id===loadId){previous.disabled=false;next.disabled=false}}
}

for(const button of document.querySelectorAll('.submission-filters button')){
 button.onclick=()=>{
  for(const item of document.querySelectorAll('.submission-filters button'))item.classList.remove('is-active');
  button.classList.add('is-active');
  statusFilter=button.dataset.status||'';
  offset=0;
  void load(0);
 };
}
previous.onclick=()=>load(offset-pageSize);
next.onclick=()=>load(offset+pageSize);

form.onsubmit=async event=>{
 event.preventDefault();
 if(!state.user)return showAuth();
 const token=state.epoch;
 const data=new FormData(form);
 for(const input of attachmentInputs)data.delete(input.name);
 if(!['chineseName','aliases','latinName'].some(name=>data.get(name).trim())){
  status.textContent='请至少填写一种植物名称。';
  form.elements.chineseName.focus();
  return;
 }
 if(pendingFiles.some(file=>file.size>5*1024*1024)){status.textContent='单个附件最多 5 MiB。';return}
 const manualLinks=[],manualSeen=new Set();
 for(const input of linkInputs()){
  const raw=input.value.trim();
  if(!raw)continue;
  let url;
  try{url=new URL(raw)}catch{}
  if(!url||!['http:','https:'].includes(url.protocol)||url.username||url.password||raw.length>2048){
   status.textContent='请检查来源链接，填写完整的 HTTP 或 HTTPS 网址。';
   input.focus();
   return;
  }
  if(!manualSeen.has(url.href)){manualSeen.add(url.href);manualLinks.push(url.href)}
 }
 data.delete('link');
 for(const url of manualLinks)data.append('link',url);
 const pdfAttachments=new Set(form.elements.attachmentPdfs.files);
 const addAttachment=(body,file)=>{
  const name=pdfAttachments.has(file)&&!/\.pdf$/i.test(file.name)?file.name+'.pdf':file.name;
  body.set('attachment',file,name);
 };
 const wasEditing=editingItem;
 submit.disabled=true;cancel.disabled=true;addLink.disabled=true;
 for(const button of linkRemovers())button.disabled=true;
 for(const input of linkInputs())input.disabled=true;
 for(const input of attachmentInputs)input.disabled=true;
 status.textContent=wasEditing?'正在保存并重新提交审核…':'正在提交审核…';
 let saved=false;
 try{
  for(const file of pendingFiles){
   if(pdfAttachments.has(file)&&await file.slice(0,5).text()!=='%PDF-')throw Error('请选择可读取的 PDF 文件：'+file.name);
   if(token!==state.epoch)return;
  }
  if(pendingFiles.length)addAttachment(data,pendingFiles[0]);
  const query=wasEditing?'?'+new URLSearchParams({id:wasEditing.id}):'';
  const {id}=await api('submissions'+query,{method:'POST',body:data});
  if(token!==state.epoch)return;
  saved=true;
  if(pendingFiles.length)uploadedAttachments.add(pendingFiles.shift());
  while(pendingFiles.length){
   status.textContent='正在上传附件，剩余 '+pendingFiles.length+' 份。';
   const body=new FormData();
   addAttachment(body,pendingFiles[0]);
   await api('submissions?'+new URLSearchParams({id,append:'1'}),{method:'POST',body});
   if(token!==state.epoch)return;
   uploadedAttachments.add(pendingFiles.shift());
  }
  resetForm();
  status.textContent=wasEditing&&wasEditing.hasPublished?'修改已提交，已重新进入待审核状态；审核通过前资料库仍沿用之前未修改的资料。':'资料已提交，正在等待管理员审核。';
  await load(0);
 }catch(error){
  if(token===state.epoch){
   status.textContent=saved?'基本资料已保存为待审核，剩余 '+pendingFiles.length+' 份附件上传失败：'+error.message:error.message;
   if(saved)await load(0);
  }
 }finally{
  if(token===state.epoch){
   submit.disabled=false;cancel.disabled=false;
   for(const button of linkRemovers())button.disabled=false;
   for(const input of linkInputs())input.disabled=false;
   updateLinkControls();
   for(const input of attachmentInputs)input.disabled=false;
  }
 }
};

async function initPage(){
 await session();
 if(state.user)await load(0);
 else clearPrivate();
}

resetForm();
const onPageHide=event=>{
 if(!event.persisted)return;
 document.body.hidden=true;
 clearPrivate();
};
const onPageShow=event=>{if(event.persisted)location.reload()};
window.addEventListener('pagehide',onPageHide);
window.addEventListener('pageshow',onPageShow);
void initPage().catch(error=>{status.textContent=error.message});
return {
 unmount(){
  window.removeEventListener('pagehide',onPageHide);
  window.removeEventListener('pageshow',onPageShow);
  state.epoch++;loadId++;
  if($('#auth')?.open)$('#auth').close();
 }
};
}
registerPlantIdPage('contribute',{
 mount(){activeContribute=createContributeInstance()},
 unmount(){activeContribute?.unmount();activeContribute=null}
});
