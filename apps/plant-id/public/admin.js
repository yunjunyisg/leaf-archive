const $=selector=>document.querySelector(selector);
window.addEventListener('pagehide',event=>{if(event.persisted)document.body.hidden=true});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
fetch('/plant-id/api/session',{credentials:'same-origin',cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
 if(!data||!data.user)return;
 const avatar=$('#rail-avatar'),name=$('#rail-account-name'),account=$('#account');
 if(avatar){const ch=Array.from(data.user.username)[0];avatar.textContent=ch?ch.toUpperCase():'植'}
 if(name)name.textContent=data.user.username;
 if(account)account.textContent=data.user.username;
}).catch(()=>{});
const form=$('#material-form'),submit=$('#publish-material'),status=$('#upload-status');
const list=$('#materials-list'),listStatus=$('#list-status');
const previous=$('#previous-page'),next=$('#next-page');
const pageSize=30;
const learned=$('#learned-sources');
const section=location.pathname.split('/').at(-1);
const pageKey=['reviews','sources','books'].includes(section)?section:'materials';
const bookMode=pageKey==='books';
$(pageKey==='materials'||bookMode?'#admin-library':'#admin-'+pageKey).hidden=false;
$('#admin-'+pageKey+'-nav').setAttribute('aria-current','page');
if(bookMode){
 $('#library-heading').textContent='书籍导入';
 $('#library-intro').textContent='上传或登记整本书籍，无需填写植物名称。系统会为全书建立文字索引，识别和问答时按植物名自动检索相关页面。';
 $('#title-label').textContent='书名';
 $('#list-title').textContent='已导入书籍';
 form.elements.sourceKind.value='book';
 form.elements.fullBook.checked=true;
 form.elements.note.placeholder='可选：书籍简介或摘录';
 form.elements.sourceDetail.placeholder='例如作者、出版社、年份';
 form.elements.learnLinks.placeholder='每行一个可直接下载的 PDF 书籍链接';
}
for(const node of document.querySelectorAll('[data-mode]')){
 const mode=node.dataset.mode;
 if(mode==='none'||(mode==='plants'&&bookMode)||(mode==='books'&&!bookMode))node.hidden=true;
}
const jsonOptions=(method,value)=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
const bookUploadLimit=1024*1024*1024;
const attachmentInputs=['attachmentImages','attachmentPdfs','attachmentDocuments'].map(name=>form.elements[name]);
const uploadedAttachments=new WeakSet();
let offset=0,loadId=0,editingId=null,pendingFiles=[],pendingBookFile=null,uploadController=null,activeUploadId=null;
const cancel=$("#cancel-material-edit"),cancelUpload=$("#cancel-book-upload"),existing=$("#existing-attachments");
const linkList=$('#material-links'),addLink=$('#add-material-link'),maxManualLinks=20;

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
function linkInputs(){return [...linkList.querySelectorAll('input[name="link"]')]}
function linkRemovers(){return [...linkList.querySelectorAll('.material-link-remove')]}
function updateLinkControls(){if(addLink)addLink.disabled=linkList.children.length>=maxManualLinks}
function setManualLinks(urls=[]){
 const values=Array.isArray(urls)&&urls.length?urls.slice(0,maxManualLinks):[''];
 linkList.replaceChildren(...values.map(url=>createLinkRow(url||'')));
 updateLinkControls();
}
if(addLink)addLink.onclick=()=>{
 if(linkList.children.length>=maxManualLinks){status.textContent='每条资料最多添加 '+maxManualLinks+' 个来源链接。';return}
 const row=createLinkRow('');
 linkList.append(row);
 updateLinkControls();
 const linkInput=row.querySelector('input');if(linkInput)linkInput.focus();
};

function el(tag,value,className){
 const node=document.createElement(tag);
 if(value!==undefined)node.textContent=value;
 if(className)node.className=className;
 return node;
}
async function api(query='',options,resource='materials'){
 const response=await fetch('/plant-id/api/admin/'+resource+query,options);
 if(response.status===401){
  location.replace('/plant-id/');
  throw Error('登录已失效');
 }
 if(!response.ok){
  const data=await response.json().catch(()=>null);
  throw Object.assign(Error((data&&data.error)||'请求未完成，请重试'),{status:response.status});
 }
 return response.json();
}
function sourceLabel(url){
 if(/^https?:\/\//i.test(url))return new URL(url).hostname;
 if(url.startsWith('upload://')){
  const name=url.split('/').slice(3).join('/');
  try{return '本地上传 · '+decodeURIComponent(name||'书籍.pdf')}catch{return '本地上传 · 书籍.pdf'}
 }
 return '本地来源';
}
function itemCard(item){
 const row=el('article',undefined,'material-entry');
 row.append(el('h3',item.title));
 const names=[['中文正式名',item.chineseName],['别名',item.aliases&&item.aliases.join('、')],['拉丁／英文名',item.latinName]];
 if(names.some(([,name])=>name)){
  for(const [label,name] of names)if(name)row.append(el('p',label+'：'+name,'muted'));
 }else row.append(el('p',item.taxon,'muted'));
 if(item.note)row.append(el('p',item.note));
 if(item.attachments.length)row.append(el('p','附件 '+item.attachments.length+' 份','muted'));
 const controls=el('div',undefined,'variety-links');
 const itemLinks=item.links&&item.links.length?item.links:(item.link?[item.link]:[]);
 itemLinks.forEach((url,index)=>controls.append(materialLink(itemLinks.length>1?'来源链接 '+(index+1):'来源链接',url)));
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
  const {items,more}=await api('?offset='+target+(bookMode?'&kind=book':''));
  if(id!==loadId)return;
  if(!items.length&&target)return load(Math.max(0,target-pageSize),message);
  offset=target;
  list.replaceChildren(...items.map(itemCard));
  listStatus.textContent=message||(!items.length?(bookMode?'还没有导入书籍。':'还没有发布资料。'):'');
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
 $('#material-form-title').textContent=bookMode?(id?'编辑书籍':'新增书籍'):(id?'编辑资料':'新增资料');
 submit.textContent=id?'保存修改':(bookMode?'导入书籍':'发布资料');
 cancel.hidden=!id;
}
function resetForm(){
 form.reset();
 if(bookMode){form.elements.sourceKind.value='book';form.elements.fullBook.checked=true}
 setManualLinks([]);
 existing.replaceChildren();
 learned.replaceChildren();
 pendingFiles=[];
 pendingBookFile=null;
 cancelUpload.hidden=true;
 editMode(null);
}
function beginEdit(item){
 resetForm();
 const legacyName=!item.chineseName&&!item.latinName&&!item.aliases.length?item.taxon:'';
 form.elements.chineseName.value=item.chineseName||(/^[\p{Script=Han}]/u.test(legacyName)?legacyName:'');
 form.elements.latinName.value=item.latinName||(form.elements.chineseName.value?'':legacyName);
 form.elements.aliases.value=item.aliases.join('、');
 for(const name of ['title','note','sourceKind','sourceDetail'])form.elements[name].value=item[name];
 setManualLinks(item.links&&item.links.length?item.links:(item.link?[item.link]:[]));
 for(const file of item.attachments){
  const row=el('div',undefined,'material-edit-attachment');
  const label=el('label'),remove=el('input');
  remove.type='checkbox';remove.name='removeAttachment';remove.value=file.id;
  label.append(remove,' 移除');
  remove.setAttribute('aria-label','移除 '+file.filename);
  row.append(materialLink(file.filename,file.file),label);
  existing.append(row);
 }
 renderSources(item);
 editMode(item.id);
 status.textContent='';
 form.elements.title.focus();
}
function renderSources(item){
 learned.replaceChildren();
 for(const source of item.learned||[]){
  const details=el('details',undefined,'material-entry');
  const httpSource=/^https?:\/\//i.test(source.url);
  details.append(el('summary',sourceLabel(source.url)));
  if(httpSource)details.append(materialLink('打开来源',source.url));
  details.append(el('p',source.note));
  const remove=el('button','移除整理资料','subtle');
  remove.type='button';
  remove.onclick=async()=>{
   if(submit.disabled)return;
   remove.disabled=true;
   try{
    await api('',jsonOptions('DELETE',{materialId:item.id,url:source.url}),'material-sources');
    details.remove();
   }catch(error){status.textContent=error.message}
   finally{remove.disabled=false}
  };
  details.append(remove);learned.append(details);
 }
}
cancel.onclick=()=>{resetForm();status.textContent=''};
cancelUpload.onclick=()=>{if(uploadController){cancelUpload.disabled=true;uploadController.abort()}};
for(const input of attachmentInputs){
 input.onchange=()=>{
  pendingFiles=attachmentInputs.flatMap(field=>[...field.files].filter(file=>!uploadedAttachments.has(file)));
  status.textContent=pendingFiles.length?'已选择 '+pendingFiles.length+' 份附件。':'';
 };
}
if(form.elements.bookFile){
 form.elements.bookFile.onchange=async()=>{
  const input=form.elements.bookFile,file=input.files[0];
  pendingBookFile=null;
  if(!file){status.textContent='';return}
  if(file.size>bookUploadLimit){
   input.value='';status.textContent='书籍 PDF 文件不能超过 1 GiB。';return;
  }
  status.textContent='正在检查 PDF 文件…';
  try{
   const prefix=await file.slice(0,5).text();
   if(input.files[0]!==file)return;
   if(prefix!=='%PDF-')throw Error('请选择可读取的 PDF 文件。');
   pendingBookFile=file;
   status.textContent='已选择书籍 PDF：'+file.name+'（'+(file.size/1048576).toFixed(1)+' MiB）';
  }catch(error){
   if(input.files[0]!==file)return;
   input.value='';
   status.textContent=error.message||'无法读取这个文件，请从本地存储重新选择。';
  }
 };

}
async function uploadBookFile(materialId,file){
 uploadController=new AbortController();
 cancelUpload.hidden=false;cancelUpload.disabled=false;
 const totalMiB=(file.size/1048576).toFixed(1);
 try{
  const init=await api('',{...jsonOptions('POST',{materialId,filename:file.name.slice(0,180)||'book.pdf',size:file.size}),signal:uploadController.signal},'book-uploads');
  activeUploadId=init.uploadId;
  let sent=0;
  while(sent<file.size){
   const chunk=file.slice(sent,sent+init.chunkSize);
   const path='/'+encodeURIComponent(activeUploadId),signal=uploadController.signal;
   const send=()=>api(path+'?offset='+sent,{
    method:'POST',headers:{'Content-Type':'application/octet-stream'},body:chunk,signal,
   },'book-uploads');
   let progress;
   try{progress=await send()}
   catch(error){
    if(signal.aborted||error.status&&error.status<500&&error.status!==409)throw error;
    const confirmed=await api(path,{signal},'book-uploads');
    progress=confirmed.received===sent?await send():confirmed;
   }
   if(progress.received!==sent+chunk.size)throw Error('无法确认上传进度，请重试。');
   sent=progress.received;
   const pct=Math.min(100,Math.round(sent*100/file.size));
   status.textContent='正在上传书籍 PDF：'+pct+'%（'+(sent/1048576).toFixed(1)+' / '+totalMiB+' MiB）';
  }
  status.textContent='正在校验并加入全书索引队列…';
  await api('/'+encodeURIComponent(activeUploadId)+'/complete',{method:'POST',signal:uploadController.signal},'book-uploads');
  activeUploadId=null;
 }catch(error){
  if(activeUploadId){
   const target=activeUploadId;
   activeUploadId=null;
   void api('/'+encodeURIComponent(target),{method:'DELETE'},'book-uploads').catch(()=>{});
  }
  if(error.name==='AbortError')throw Error('已取消书籍上传。');
  throw error;
 }finally{
  uploadController=null;
  cancelUpload.hidden=true;
 }
}
form.onsubmit=async event=>{
 event.preventDefault();
 const data=new FormData(form);
 for(const input of attachmentInputs)data.delete(input.name);
 data.delete('bookFile');
 if(!bookMode&&!['chineseName','aliases','latinName'].some(name=>data.get(name).trim())){
  status.textContent='请至少填写一种植物名称。';
  form.elements.chineseName.focus();
  return;
 }
 if(!bookMode&&pendingFiles.some(file=>file.size>5*1024*1024)){status.textContent='单个附件最多 5 MiB。';return}
 if(bookMode&&form.elements.bookFile.files.length&&!pendingBookFile){status.textContent='请等 PDF 校验完成后再提交。';return}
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
 const links=[...new Set(data.get('learnLinks').split(/\r?\n/).map(link=>link.trim()).filter(Boolean))];
 if(links.length>10){status.textContent='每次最多整理 10 个链接，可随时再添加。';return}
 for(const link of links){
  let url;
  try{url=new URL(link)}catch{}
  if(!url||!['http:','https:'].includes(url.protocol)||url.username||url.password||link.length>2048){
   status.textContent='请检查来源链接，每行填一个完整的网址。';return;
  }
 }
 if(links.length&&!manualLinks.length&&!data.get('note').trim()&&!pendingFiles.length&&!pendingBookFile&&!editingId){
  manualLinks.push(links[0]);setManualLinks([links[0]]);data.set('link',links[0]);
 }
 data.delete('learnLinks');
 if(bookMode&&pendingBookFile)data.set('pendingBookUpload','1');
 const pdfAttachments=new Set(form.elements.attachmentPdfs.files);
 const addAttachment=(body,file)=>{
  const name=pdfAttachments.has(file)&&!/\.pdf$/i.test(file.name)?file.name+'.pdf':file.name;
  body.set('attachment',file,name);
 };
 const wasEditing=Boolean(editingId);
 const bookPlaceholder=bookMode&&!wasEditing&&pendingBookFile&&!links.length&&!data.get('note').trim()&&!manualLinks.length&&!data.get('sourceDetail').trim();
 submit.disabled=true;cancel.disabled=true;
 if(addLink)addLink.disabled=true;
 for(const button of linkRemovers())button.disabled=true;
 for(const input of linkInputs())input.disabled=true;
 for(const input of attachmentInputs)input.disabled=true;
 if(form.elements.bookFile)form.elements.bookFile.disabled=true;
 status.textContent=wasEditing?'正在保存…':'正在发布…';
 let saved=false,createdId=null;
 try{
  for(const file of pendingFiles){
   if(pdfAttachments.has(file)&&await file.slice(0,5).text()!=='%PDF-')throw Error('请选择可读取的 PDF 文件：'+file.name);
  }
  if(!bookMode&&pendingFiles.length)addAttachment(data,pendingFiles[0]);
  const {id}=await api(editingId?'?'+new URLSearchParams({id:editingId}):'',{method:'POST',body:data});
  saved=true;createdId=id;
  editMode(id);
  if(!bookMode&&pendingFiles.length)uploadedAttachments.add(pendingFiles.shift());
  for(const checkbox of existing.querySelectorAll('input:checked'))checkbox.closest('.material-edit-attachment').remove();
  while(!bookMode&&pendingFiles.length){
   status.textContent='正在上传附件，剩余 '+pendingFiles.length+' 份。';
   const body=new FormData();
   addAttachment(body,pendingFiles[0]);
   await api('?'+new URLSearchParams({id,append:'1'}),{method:'POST',body});
   uploadedAttachments.add(pendingFiles.shift());
  }
  let queued=0;
  if(bookMode&&pendingBookFile){
   await uploadBookFile(id,pendingBookFile);
   queued++;
   pendingBookFile=null;
  }
  const remaining=[],reports=[];
  for(const [index,url] of links.entries()){
   status.textContent='正在整理链接 '+(index+1)+' / '+links.length+'…';
   try{
    const result=await api('',jsonOptions('POST',{materialId:id,url,fullBook:data.has('fullBook')}),'material-sources');
    if(result.queued)queued++;
    const warnings=result.warnings||[];
    if(warnings.length)reports.push(new URL(url).hostname+'：'+warnings.join('、'));
   }catch(error){
    remaining.push(url);
    reports.push(new URL(url).hostname+'：'+error.message);
   }
  }
  if(queued)void loadBookJobs();
  if(remaining.length){
   form.elements.learnLinks.value=remaining.join('\n');
   status.textContent='基本资料已保存。'+(links.length-remaining.length)+' 个链接已整理，'+remaining.length+' 个链接待重试。'+reports.join('；');
   await load(offset);
   return;
  }
  resetForm();
  status.textContent=queued?'已保存。'+queued+' 本 PDF 已排队，可在下面查看导入进度。'+reports.join('；'):links.length?'已保存，整理了 '+links.length+' 个来源。'+reports.join('；'):wasEditing?'修改已保存。':'资料已发布。';
  await load(wasEditing?offset:0);
 }catch(error){
  if(bookPlaceholder&&createdId){
   await api('?'+new URLSearchParams({id:createdId}),{method:'DELETE'}).catch(()=>{});
   editMode(null);
   saved=false;
  }
  status.textContent=saved?'资料已保存，'+(bookMode?'请重新上传书籍 PDF。':'剩余 '+pendingFiles.length+' 份附件。')+error.message:error.message;
  if(saved)await load(offset);
 }finally{
  submit.disabled=false;cancel.disabled=false;
  for(const button of linkRemovers())button.disabled=false;
  for(const input of linkInputs())input.disabled=false;
  updateLinkControls();
  for(const input of attachmentInputs)input.disabled=false;
  if(form.elements.bookFile)form.elements.bookFile.disabled=false;
 }
};
const subReviewStatus=$('#submission-review-status'),subReviewQueue=$('#submission-review-queue');
const subReviewPrev=$('#submission-review-prev'),subReviewNext=$('#submission-review-next');
let subReviewOffset=0;
function submissionReviewLinkRow(value='',container){
 const row=el('div',undefined,'material-link-row');
 const input=el('input');
 input.name='link';input.type='url';input.maxLength=2048;input.placeholder='https://';input.value=value;
 input.setAttribute('aria-label','来源链接');
 const remove=el('button','×','subtle material-link-remove');
 remove.type='button';remove.title='删除此链接';remove.setAttribute('aria-label','删除来源链接');
 remove.onclick=()=>{
  if(container.children.length>1)row.remove();
  else{input.value='';input.focus()}
 };
 row.append(input,remove);
 return row;
}
function fieldBlock(labelText,control){
 const label=el('label',labelText,'field');
 label.append(control);
 return label;
}
function submissionReviewCard(item){
 const card=el('form',undefined,'material-entry review-submission-card');
 const head=el('div',undefined,'submission-card-head');
 head.append(el('h3',item.title),el('span',item.hasPublished?'修改重审（资料库保留旧版）':'首次上传','submission-badge pending'));
 card.append(head);
 card.append(el('p','提交者：'+item.username+' · 更新时间：'+new Date(item.updated).toLocaleString('zh-CN'),'muted'));
 const chinese=el('input');chinese.name='chineseName';chinese.maxLength=150;chinese.value=item.chineseName||'';
 const aliases=el('input');aliases.name='aliases';aliases.maxLength=600;aliases.value=(item.aliases||[]).join('、');
 const latin=el('input');latin.name='latinName';latin.maxLength=150;latin.value=item.latinName||'';
 const titleInput=el('input');titleInput.name='title';titleInput.maxLength=150;titleInput.required=true;titleInput.value=item.title||'';
 const detailInput=el('input');detailInput.name='sourceDetail';detailInput.maxLength=300;detailInput.value=item.sourceDetail||'';
 const noteInput=el('textarea');noteInput.name='note';noteInput.rows=4;noteInput.maxLength=6000;noteInput.value=item.note||'';
 const linksBox=el('div',undefined,'field material-links-field');
 const linksHead=el('div',undefined,'material-links-head');
 const addBtn=el('button','+ 新增链接','subtle material-link-add');
 addBtn.type='button';
 const linkRows=el('div',undefined,'material-link-list');
 addBtn.onclick=()=>{
  if(linkRows.children.length>=maxManualLinks)return;
  const row=submissionReviewLinkRow('',linkRows);
  linkRows.append(row);
  const linkInput=row.querySelector('input');if(linkInput)linkInput.focus();
 };
 const initialLinks=item.links&&item.links.length?item.links:(item.link?[item.link]:['']);
 for(const url of initialLinks)linkRows.append(submissionReviewLinkRow(url||'',linkRows));
 linksHead.append(el('span','来源链接'),addBtn);
 linksBox.append(linksHead,linkRows);
 card.append(
  fieldBlock('中文正式名',chinese),
  fieldBlock('别名',aliases),
  fieldBlock('拉丁／英文名',latin),
  fieldBlock('资料标题',titleInput),
  fieldBlock('出处说明',detailInput),
  linksBox,
  fieldBlock('资料正文或摘录',noteInput),
 );
 if(item.attachments&&item.attachments.length){
  const filesWrap=el('div',undefined,'field');
  filesWrap.append(el('span','已有附件（勾选可移除）'));
  for(const file of item.attachments){
   const row=el('div',undefined,'material-edit-attachment');
   const chkLabel=el('label'),chk=el('input');
   chk.type='checkbox';chk.name='removeAttachment';chk.value=file.id;
   chkLabel.append(chk,' 移除');
   row.append(materialLink(file.filename,file.file),chkLabel);
   filesWrap.append(row);
  }
  card.append(filesWrap);
 }
 const extraFile=el('input');extraFile.name='attachment';extraFile.type='file';extraFile.multiple=true;
 card.append(fieldBlock('补充或替换附件（可选）',extraFile));
 const reasonInput=el('textarea');
 reasonInput.name='rejectReason';reasonInput.rows=2;reasonInput.maxLength=1000;
 reasonInput.placeholder='填写审核失败原因（点击「审核失败」时必填，将展示给上传用户）';
 card.append(fieldBlock('审核失败原因（驳回时必填）',reasonInput));
 const actions=el('div',undefined,'variety-links');
 const approve=el('button','审核通过','button');approve.type='button';
 const reject=el('button','审核失败','subtle');reject.type='button';
 const setButtons=disabled=>{approve.disabled=disabled;reject.disabled=disabled};
 approve.onclick=async()=>{
  const data=new FormData(card);
  if(![chinese,aliases,latin].some(input=>input.value.trim())){subReviewStatus.textContent='请至少保留一种植物名称。';chinese.focus();return}
  if(!titleInput.value.trim()){subReviewStatus.textContent='请填写资料标题。';titleInput.focus();return}
  const urls=[],seen=new Set();
  for(const input of linkRows.querySelectorAll('input[name="link"]')){
   const raw=input.value.trim();
   if(!raw)continue;
   let url;
   try{url=new URL(raw)}catch{}
   if(!url||!['http:','https:'].includes(url.protocol)||url.username||url.password||raw.length>2048){
    subReviewStatus.textContent='请检查来源链接格式。';input.focus();return;
   }
   if(!seen.has(url.href)){seen.add(url.href);urls.push(url.href)}
  }
  data.delete('link');
  for(const url of urls)data.append('link',url);
  data.set('id',item.id);
  data.set('decision','approve');
  setButtons(true);
  try{
   const result=await api('',{method:'POST',body:data},'submissions');
   await loadSubmissionReviews(subReviewOffset,result.adminModified?'已修改部分内容并审核通过，已向用户标出修改部分。':'审核通过，资料已写入公开资料库。');
  }catch(error){subReviewStatus.textContent=error.message}
  finally{setButtons(false)}
 };
 reject.onclick=async()=>{
  const reason=reasonInput.value.trim();
  if(!reason){subReviewStatus.textContent='请先填写审核失败原因再驳回。';reasonInput.focus();return}
  setButtons(true);
  try{
   await api('',jsonOptions('POST',{id:item.id,decision:'reject',rejectReason:reason}),'submissions');
   await loadSubmissionReviews(subReviewOffset,'已驳回，失败原因已反馈给上传用户。');
  }catch(error){subReviewStatus.textContent=error.message}
  finally{setButtons(false)}
 };
 actions.append(approve,reject);
 card.append(actions);
 return card;
}
async function loadSubmissionReviews(offset=subReviewOffset,message=''){
 subReviewPrev.disabled=true;subReviewNext.disabled=true;
 try{
  const {items,more}=await api('?offset='+offset,undefined,'submissions');
  if(!items.length&&offset)return await loadSubmissionReviews(Math.max(0,offset-pageSize),message);
  subReviewOffset=offset;
  subReviewPrev.hidden=!offset;subReviewNext.hidden=!more;
  subReviewQueue.replaceChildren(...items.map(submissionReviewCard));
  subReviewStatus.textContent=message||(!items.length?'暂无待审核的用户上传资料。':'');
 }catch(error){subReviewStatus.textContent=error.message}
 finally{subReviewPrev.disabled=false;subReviewNext.disabled=false}
}
subReviewPrev.onclick=()=>loadSubmissionReviews(subReviewOffset-pageSize);
subReviewNext.onclick=()=>loadSubmissionReviews(subReviewOffset+pageSize);

const reviewStatus=$('#review-status'),queue=$('#review-queue');
const reviewPrev=$('#review-prev'),reviewNext=$('#review-next');
let reviewOffset=0;
async function loadReviews(offset=reviewOffset,message=''){
 reviewPrev.disabled=true;reviewNext.disabled=true;
 try{
  const {items,more}=await api('?offset='+offset,undefined,'material-edits');
  if(!items.length&&offset)return await loadReviews(Math.max(0,offset-pageSize),message);
  reviewOffset=offset;
  reviewPrev.hidden=!offset;reviewNext.hidden=!more;
  queue.replaceChildren();
  reviewStatus.textContent=message||(!items.length?'暂无待审核的修改。':'');
  for(const item of items){
   const row=el('article',undefined,'material-entry');
   row.append(el('h2',item.title),el('p','提交者 '+item.username,'muted'),el('p',item.reason));
   for(const [key,title] of [['title','建议标题'],['note','建议正文'],['link','建议来源链接']]){
    if(!Object.hasOwn(item.changes,key))continue;
    const details=el('details');
    details.open=true;
    details.append(el('summary',title),el('p',item.changes[key]||'清空此项'));
    if(item[key])details.append(el('p','当前内容：'+item[key],'muted'));
    row.append(details);
   }
   const actions=el('div',undefined,'variety-links');
   for(const [decision,label] of [['approve','批准修改'],['reject','驳回']]){
    const button=el('button',label);
    button.type='button';
    button.onclick=async()=>{
     for(const action of actions.children)action.disabled=true;
     try{
      await api('',jsonOptions('POST',{id:item.id,decision}),'material-edits');
      await loadReviews(reviewOffset,decision==='approve'?'修改已批准并生效。':'修改已驳回。');
     }catch(error){reviewStatus.textContent=error.message}
     finally{for(const action of actions.children)action.disabled=false}
    };
    actions.append(button);
   }
   row.append(actions);queue.append(row);
  }
 }catch(error){reviewStatus.textContent=error.message}
 finally{reviewPrev.disabled=false;reviewNext.disabled=false}
}
reviewPrev.onclick=()=>loadReviews(reviewOffset-pageSize);
reviewNext.onclick=()=>loadReviews(reviewOffset+pageSize);
const categories=$('#source-category'),sourceList=$('#source-results'),sourceStatus=$('#source-status');
const sourcePrev=$('#source-prev'),sourceNext=$('#source-next');
let sourceOffset=0,sourceRequest=0;
async function loadSources(category=categories.value,offset=0){
 const id=++sourceRequest;
 sourcePrev.disabled=true;sourceNext.disabled=true;
 try{
  const params=new URLSearchParams({category,offset});
  const data=await api('?'+params,undefined,'source-catalog');
  if(id!==sourceRequest)return;
  if(!category&&data.categories.length)category=data.categories[0].name;
  if(!params.get('category')&&category)return await loadSources(category);
  sourceOffset=offset;
  categories.replaceChildren();
  for(const item of data.categories){
   const option=el('option',item.name+'（'+item.count+'）');
   option.value=item.name;
   categories.append(option);
  }
  categories.value=category;
  sourceList.replaceChildren();
  sourceStatus.textContent=data.items.length?'':'此分类暂无资料。';
  sourcePrev.hidden=offset===0;sourceNext.hidden=!data.more;
  for(const item of data.items){
   const row=el('article',undefined,'material-entry');
   row.append(el('h3',item.title),el('p',[item.taxon,item.mode].filter(Boolean).join(' · '),'muted'));
   if(item.detail)row.append(el('p',item.detail));
   if(item.url){
    if(/^https?:\/\//i.test(item.url))row.append(materialLink('查看出处',item.url));
    else row.append(el('p',sourceLabel(item.url),'muted'));
   }
   sourceList.append(row);
  }
 }catch(error){if(id===sourceRequest)sourceStatus.textContent=error.message}
 finally{if(id===sourceRequest){sourcePrev.disabled=false;sourceNext.disabled=false}}
}
categories.onchange=()=>loadSources();
sourcePrev.onclick=()=>loadSources(categories.value,sourceOffset-pageSize);
sourceNext.onclick=()=>loadSources(categories.value,sourceOffset+pageSize);
let bookTimer;
async function loadBookJobs(){
 clearTimeout(bookTimer);
 const panel=$('#book-import-status');
 try{
  const {items}=await api('',undefined,'book-imports');
  panel.replaceChildren();
  if(items.length){
   const section=el('details');
   section.open=items.some(item=>item.status==='queued'||item.status==='reading'||item.status==='failed');
   section.append(el('summary','整本 PDF 导入进度'));
   for(const item of items){
    const info=item.status==='reading'&&item.total?'已读取 '+item.processed+' / '+item.total+' 页':item.message||'排队中';
    section.append(el('p',item.title+' · '+info,'muted'));
   }
   panel.append(section);
  }
  if(items.some(item=>item.status==='queued'||item.status==='reading'))bookTimer=setTimeout(loadBookJobs,3000);
 }catch(error){panel.textContent=error.message}
}
if(pageKey==='reviews'){loadSubmissionReviews();loadReviews()}
else if(pageKey==='sources')loadSources();
else{setManualLinks([]);editMode(null);load();loadBookJobs()}
