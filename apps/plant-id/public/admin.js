const $=selector=>document.querySelector(selector);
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
let offset=0,loadId=0,editingId=null,pendingFiles=[];
const cancel=$("#cancel-material-edit"),existing=$("#existing-attachments");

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
 existing.replaceChildren();
 learned.replaceChildren();
 pendingFiles=[];
 editMode(null);
}
function beginEdit(item){
 resetForm();
 const legacyName=!item.chineseName&&!item.latinName&&!item.aliases.length?item.taxon:'';
 form.elements.chineseName.value=item.chineseName||(/^[\p{Script=Han}]/u.test(legacyName)?legacyName:'');
 form.elements.latinName.value=item.latinName||(form.elements.chineseName.value?'':legacyName);
 form.elements.aliases.value=item.aliases.join('、');
 for(const name of ['title','link','note','sourceKind','sourceDetail'])form.elements[name].value=item[name];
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
  details.append(el('summary',new URL(source.url).hostname),materialLink('打开来源',source.url),el('p',source.note));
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
form.elements.attachment.onchange=()=>{
 pendingFiles=Array.from(form.elements.attachment.files);
 status.textContent=pendingFiles.length?'已选择 '+pendingFiles.length+' 份附件。':'';
};
form.onsubmit=async event=>{
 event.preventDefault();
 const data=new FormData(form);
 if(!bookMode&&!['chineseName','aliases','latinName'].some(name=>data.get(name).trim())){
  status.textContent='请至少填写一种植物名称。';
  form.elements.chineseName.focus();
  return;
 }
 if(pendingFiles.some(file=>file.size>5*1024*1024)){status.textContent='单个附件最多 5 MiB。';return}
 const links=[...new Set(data.get('learnLinks').split(/\r?\n/).map(link=>link.trim()).filter(Boolean))];
 if(links.length>10){status.textContent='每次最多整理 10 个链接，可随时再添加。';return}
 for(const link of links){
  let url;
  try{url=new URL(link)}catch{}
  if(!url||!['http:','https:'].includes(url.protocol)||url.username||url.password||link.length>2048){
   status.textContent='请检查来源链接，每行填一个完整的网址。';return;
  }
 }
 if(links.length&&!data.get('link').trim()&&!data.get('note').trim()&&!pendingFiles.length&&!editingId){
  data.set('link',links[0]);form.elements.link.value=links[0];
 }
 data.delete('learnLinks');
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
  const remaining=[],reports=[];
  let queued=0;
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
  status.textContent=saved?'资料已保存，剩余 '+pendingFiles.length+' 份附件。'+error.message:error.message;
  if(saved)await load(offset);
 }finally{submit.disabled=false;cancel.disabled=false;form.elements.attachment.disabled=false}
};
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
   if(item.url)row.append(materialLink('查看出处',item.url));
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
if(pageKey==='reviews')loadReviews();
else if(pageKey==='sources')loadSources();
else{load();loadBookJobs()}
