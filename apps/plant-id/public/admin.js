const $=selector=>document.querySelector(selector);
const form=$('#material-form'),submit=$('#publish-material'),status=$('#upload-status');
const list=$('#materials-list'),listStatus=$('#list-status');
const previous=$('#previous-page'),next=$('#next-page');
const pageSize=30;
let offset=0,loadId=0;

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
 if(item.image){const image=el('img');image.src=item.file;image.alt=item.title;image.loading='lazy';row.append(image)}
 const controls=el('div',undefined,'variety-links');
 for(const [label,url] of [['来源链接',item.link],[item.filename,item.file]]){
  if(!url)continue;
  const link=el('a',label);
  link.href=url;link.target='_blank';link.rel='noopener noreferrer';
  controls.append(link);
 }
 const remove=el('button','删除','subtle');
 remove.type='button';remove.setAttribute('aria-label','删除 '+item.title);
 remove.onclick=async()=>{
  if(!confirm('删除这条资料及其附件？'))return;
  remove.disabled=true;
  try{
   await api('?'+new URLSearchParams({id:item.id}),{method:'DELETE'});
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
form.onsubmit=async event=>{
 event.preventDefault();
 const data=new FormData(form);
 if(!['chineseName','aliases','latinName'].some(name=>data.get(name).trim())){
  status.textContent='请至少填写一种植物名称。';
  form.elements.chineseName.focus();
  return;
 }
 const file=data.get('attachment');
 if(file?.size>5*1024*1024){status.textContent='单个附件最多 5 MiB。';return}
 if(!file?.size&&!file?.name)data.delete('attachment');
 submit.disabled=true;status.textContent='正在发布…';
 try{
  await api('',{method:'POST',body:data});
  form.reset();status.textContent='资料已发布。';
  await load(0);
 }catch(error){status.textContent=error.message}
 finally{submit.disabled=false}
};
load();
