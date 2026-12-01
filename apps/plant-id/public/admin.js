const $=selector=>document.querySelector(selector);
const form=$('#material-form'),submit=$('#publish-material'),status=$('#upload-status');
const list=$('#materials-list'),listStatus=$('#list-status');
const previous=$('#previous-page'),next=$('#next-page');
const pageSize=30;
let offset=0,loadId=0,editingId=null,pendingFiles=[];
const cancel=$("#cancel-material-edit"),existing=$("#existing-attachments");

function el(tag,value,className){
 const node=document.createElement(tag);
 if(value!==undefined)node.textContent=value;
 if(className)node.className=className;
 return node;
}
async function api(query='',options){
 const response=await fetch('/plant-id/api/admin/materials'+query,options);
 if(response.status===401){
  location.replace('/plant-id/');
  throw Error('登录已失效');
 }
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'请求未完成，请重试');
 return data;
}
function itemCard(item){
 const row=el('article',undefined,'material-entry');
 row.append(el('h3',item.title));
 const names=[['中文正式名',item.chineseName],['别名',item.aliases?.join('、')],['拉丁／英文名',item.latinName]];
 if(names.some(([,name])=>name)){
  for(const [label,name] of names)if(name)row.append(el('p',label+'：'+name,'muted'));
 }else row.append(el('p',item.taxon,'muted'));
 if(item.note)row.append(el('p',item.note));
 if(item.attachments.length)row.append(el('p','附件 '+item.attachments.length+' 份','muted'));
 const controls=el('div',undefined,'variety-links');
 if(item.link)controls.append(materialLink('来源链接',item.link));
 const edit=el('button','编辑','subtle');
 edit.type='button';edit.setAttribute('aria-label','编辑 '+item.title);
 edit.onclick=()=>{if(!submit.disabled)beginEdit(item)};
 controls.append(edit);
 const remove=el('button','删除','subtle');
 remove.type='button';remove.setAttribute('aria-label','删除 '+item.title);
 remove.onclick=async()=>{
  if(submit.disabled||!confirm('删除这条资料及其附件？'))return;
  remove.disabled=true;
  try{
   await api('?'+new URLSearchParams({id:item.id}),{method:'DELETE'});
   if(editingId===item.id)resetForm();
   await load(offset,'资料已删除。');
  }catch(error){listStatus.textContent=error.message}
  finally{remove.disabled=false}
 };
 controls.append(remove);row.append(controls);
 return row;
}
async function load(target=offset,message=''){
 const id=++loadId;
 previous.disabled=true;next.disabled=true;
 try{
  const {items,more}=await api('?offset='+target);
  if(id!==loadId)return;
  if(!items.length&&target)return load(Math.max(0,target-pageSize),message);
  offset=target;
  list.replaceChildren(...items.map(itemCard));
  listStatus.textContent=message||(!items.length?'还没有发布资料。':'');
  previous.hidden=!offset;next.hidden=!more;
 }catch(error){if(id===loadId)listStatus.textContent=error.message}
 finally{if(id===loadId){previous.disabled=false;next.disabled=false}}
}
previous.onclick=()=>load(offset-pageSize);
next.onclick=()=>load(offset+pageSize);
function materialLink(label,url){
 const link=el('a',label);
 link.href=url;link.target='_blank';link.rel='noopener noreferrer';
 return link;
}
function editMode(id){
 editingId=id;
 $('#material-form-title').textContent=id?'编辑资料':'新增资料';
 submit.textContent=id?'保存修改':'发布资料';
 cancel.hidden=!id;
}
function resetForm(){
 form.reset();
 existing.replaceChildren();
 pendingFiles=[];
 editMode(null);
}
function beginEdit(item){
 resetForm();
 const legacyName=!item.chineseName&&!item.latinName&&!item.aliases.length?item.taxon:'';
 form.elements.chineseName.value=item.chineseName||(/^[\p{Script=Han}]/u.test(legacyName)?legacyName:'');
 form.elements.latinName.value=item.latinName||(form.elements.chineseName.value?'':legacyName);
 form.elements.aliases.value=item.aliases.join('、');
 for(const name of ['title','link','note'])form.elements[name].value=item[name];
 for(const file of item.attachments){
  const row=el('div',undefined,'material-edit-attachment');
  const label=el('label'),remove=el('input');
  remove.type='checkbox';remove.name='removeAttachment';remove.value=file.id;
  label.append(remove,' 移除');
  remove.setAttribute('aria-label','移除 '+file.filename);
  row.append(materialLink(file.filename,file.file),label);
  existing.append(row);
 }
 editMode(item.id);
 status.textContent='';
 form.elements.title.focus();
}
cancel.onclick=()=>{resetForm();status.textContent=''};
form.elements.attachment.onchange=()=>{
 pendingFiles=Array.from(form.elements.attachment.files);
 status.textContent=pendingFiles.length?'已选择 '+pendingFiles.length+' 份附件。':'';
};
form.onsubmit=async event=>{
 event.preventDefault();
 const data=new FormData(form);
 if(!['chineseName','aliases','latinName'].some(name=>data.get(name).trim())){
  status.textContent='请至少填写一种植物名称。';
  form.elements.chineseName.focus();
  return;
 }
 if(pendingFiles.some(file=>file.size>5*1024*1024)){status.textContent='单个附件最多 5 MiB。';return}
 data.delete('attachment');
 if(pendingFiles.length)data.set('attachment',pendingFiles[0]);
 const wasEditing=Boolean(editingId);
 submit.disabled=true;cancel.disabled=true;form.elements.attachment.disabled=true;
 status.textContent=wasEditing?'正在保存…':'正在发布…';
 let saved=false;
 try{
  const {id}=await api(editingId?'?'+new URLSearchParams({id:editingId}):'',{method:'POST',body:data});
  saved=true;
  editMode(id);
  if(pendingFiles.length)pendingFiles.shift();
  for(const checkbox of existing.querySelectorAll('input:checked'))checkbox.closest('.material-edit-attachment').remove();
  while(pendingFiles.length){
   status.textContent='正在上传附件，剩余 '+pendingFiles.length+' 份。';
   const body=new FormData();
   body.set('attachment',pendingFiles[0]);
   await api('?'+new URLSearchParams({id,append:'1'}),{method:'POST',body});
   pendingFiles.shift();
  }
  resetForm();
  status.textContent=wasEditing?'修改已保存。':'资料已发布。';
  await load(wasEditing?offset:0);
 }catch(error){
  status.textContent=saved?'资料已保存，剩余 '+pendingFiles.length+' 份附件。'+error.message:error.message;
  if(saved)await load(offset);
 }finally{submit.disabled=false;cancel.disabled=false;form.elements.attachment.disabled=false}
};
load();
