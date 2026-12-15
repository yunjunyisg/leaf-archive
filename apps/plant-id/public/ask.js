import {waitingIconsForPaper} from '/plant-id/botanical-art.js';
export function createPlantQuestion({api,isLoggedIn,showAuth,onChatUpdated}={}){
 const dialog=document.querySelector('#ask-dialog');
 const $=id=>dialog.querySelector('#ask-'+id);
 const form=dialog.querySelector('form'),key=$('key'),provider=$('provider');
 const question=$('question'),status=$('status'),messages=$('messages'),quick=$('quick');
 const note=$('note'),saveNote=$('save-note'),memoryStatus=$('memory-status'),notes=$('notes');
 const scroller=dialog.querySelector('.ask-scroll'),share=$('share');
 let record=null,history=[],pending=null,memoryPending=null,chatPending=null,editing=false,panel=null,greeting=null;
 let choices=new Map(),savedProviders=new Set();
 const viewport=window.visualViewport;
 const wantsImages=text=>/^(我想要更多图片|(?:请)?(?:给我|看看|我想看)(?:更多|几张|参考)?(?:这株植物的)?(?:图片|照片)|更多(?:参考)?(?:图片|照片))[？?。！!]?$/u.test(text.trim());

 function setPanel(next){
  panel=next;
  for(const [name,control] of [['provider','settings'],['memory','memory']]){
   $(name+'-panel').hidden=panel!==name;
   $(control).setAttribute('aria-expanded',String(panel===name));
  }
  if(next)scroller.scrollTop=0;
 }
 function resizeChat(){
  if(!viewport||viewport.scale!==1)return;
  dialog.style.setProperty('--ask-viewport',viewport.height+'px');
  dialog.style.setProperty('--ask-offset',viewport.offsetTop+'px');
 }
 function notify(text,waiting=false){
  status.textContent=text;
  status.toggleAttribute('data-waiting',waiting);
 }
 function updateProvider(){
  const available=choices.has(provider.value),saved=savedProviders.has(provider.value);
  const showKey=available&&(!saved||editing);
  $('saved-key').hidden=!saved||editing;
  $('key-entry').hidden=!showKey;
  key.disabled=!showKey||Boolean(pending);
  $('change-key').disabled=$('cancel-key').disabled=provider.disabled=Boolean(pending);
  $('cancel-key').hidden=!saved;
  question.disabled=Boolean(pending);
  $('send').disabled=(!available&&!wantsImages(question.value))||Boolean(pending)||Boolean(record&&!record.turnId&&!record.chatId&&memoryPending);
  for(const button of quick.querySelectorAll('button'))button.disabled=Boolean(pending);
 }
 function configure(options,saved){
  const selected=provider.value;
  choices=new Map(options.map(item=>[item.id,item]));
  savedProviders=new Set(saved.filter(id=>choices.has(id)));
  provider.replaceChildren(...options.map(item=>new Option(item.label,item.id)));
  if(choices.has(selected)&&(dialog.open||savedProviders.has(selected)))provider.value=selected;
  else if(savedProviders.size)provider.value=savedProviders.values().next().value;
  updateProvider();
 }
 provider.onchange=()=>{
  key.value='';
  editing=false;
  notify('');
  updateProvider();
 };
 $('settings').onclick=()=>setPanel(panel==='provider'?null:'provider');
 $('memory').onclick=()=>{
  if(panel==='memory')return setPanel(null);
  setPanel('memory');
  if(!memoryPending)void manageMemory();
 };
 $('change-key').onclick=()=>{
  editing=true;
  notify('');
  updateProvider();
  key.focus();
 };
 $('cancel-key').onclick=()=>{
  editing=false;
  key.value='';
  notify('');
  updateProvider();
  $('change-key').focus();
 };

 function renderNotes(items){
  notes.replaceChildren();
  for(const item of items){
   const row=document.createElement('li'),text=document.createElement('span'),remove=document.createElement('button');
   const details=[item.label,item.shared?'已贡献到共享总资料库':''].filter(Boolean);
   if(details.length){
    const label=document.createElement('small');
    label.textContent=details.join(' · ');
    text.append(label);
   }
   text.append(document.createTextNode(item.note));
   remove.type='button';
   remove.textContent='删除';
   remove.setAttribute('aria-label','删除观察记忆 '+item.note);
   remove.onclick=()=>manageMemory('DELETE',item.id);
   row.append(text,remove);
   notes.append(row);
  }
 }
 function updateMemory(){
  share.disabled=Boolean(memoryPending);
  saveNote.disabled=Boolean(memoryPending)||!note.value.trim();
  for(const button of notes.querySelectorAll('button'))button.disabled=Boolean(memoryPending);
 }
 async function manageMemory(method='GET',id){
  if(!record||memoryPending)return;
  const selection=record,controller=new AbortController(),draft=note.value.trim(),publish=share.checked;
  const params=new URLSearchParams(Object.entries(selection).filter(([,value])=>value!==undefined));
  if(id)params.set('id',id);
  memoryPending=controller;
  const timeout=setTimeout(()=>controller.abort(),15000);
  updateMemory();
  updateProvider();
  memoryStatus.textContent=method==='GET'?'正在读取记忆…':'正在更新记忆…';
  try{
   const endpoint=(selection.threadId||selection.chatId)?'ask/memory':'observation-library';
   const data=await api(endpoint+'?'+params,{method,signal:controller.signal,...(method==='POST'?{
    headers:{'Content-Type':'application/json'},body:JSON.stringify({note:draft,share:publish}),
   }:{})});
   if(record!==selection)return;
   if(selection.threadId||selection.chatId){
    if(data.turnId)record.turnId=data.turnId;
    if(data.chatId)record.chatId=data.chatId;
    $('share-option').hidden=!data.canShare;
    if(!data.canShare)share.checked=false;
    if(data.label)showPlant(data.label);
   }
   renderNotes(data.notes);
   if(method==='POST'&&note.value.trim()===draft){note.value='';share.checked=false}
   memoryStatus.textContent=method==='POST'?(publish?'观察已保存并贡献到共享总资料库。':'观察已保存到云端。'):method==='DELETE'?'观察记忆已删除。':data.notes.length?'':'还没有保存观察记忆。';
  }catch(error){
   if(record===selection)memoryStatus.textContent=controller.signal.aborted?'云端响应超时，请重新打开记忆面板确认状态。':error.message;
  }finally{
   clearTimeout(timeout);
   if(memoryPending===controller){memoryPending=null;updateMemory();updateProvider()}
  }
 }
 note.oninput=updateMemory;
 saveNote.onclick=()=>{if(note.value.trim())void manageMemory('POST')};

 function appendSources(entry,sources){
  if(!sources||!sources.length)return;
  const details=document.createElement('details'),summary=document.createElement('summary'),list=document.createElement('ul');
  summary.textContent='参考资料';
  for(const source of sources){
   const item=document.createElement('li'),link=document.createElement('a');
   link.textContent=source.title;link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';
   item.append(link);list.append(item);
  }
  details.append(summary,list);entry.append(details);
 }
 async function renderSavedMessages(items,selection){
  if(!items||!items.length)return;
  const pairs=[];
  let pendingQuestion='';
  for(const item of items){
   if(item.role==='user'){
    pendingQuestion=item.content;
    message('你',item.content,true);
    continue;
   }
   const entry=message('植物知识拓展助手',item.content);
   if(item.meta&&item.meta.images&&item.meta.images.length){
    const gallery=await loadImages(item.meta.images);
    if(record!==selection)return;
    if(gallery.children.length)entry.append(gallery);
   }
   appendSources(entry,item.meta&&item.meta.sources);
   if(pendingQuestion){
    pairs.push({question:pendingQuestion,answer:String(item.content||'').slice(0,3000)});
    pendingQuestion='';
   }
  }
  if(record!==selection)return;
  history=pairs.slice(-4);
  quick.hidden=history.length>0;
  scrollToReply();
 }
 async function loadResolvedChat(selection,url){
  const controller=new AbortController();
  chatPending=controller;
  try{
   const data=await api(url,{signal:controller.signal});
   if(record!==selection||!dialog.open)return;
   if(data.chat){
    record.chatId=data.chat.id;
    if(data.chat.label)showPlant(data.chat.label);
   }else if(data.label){
    showPlant(data.label);
   }
   if(data.turnId)record.turnId=data.turnId;
   await renderSavedMessages(data.messages,selection);
  }catch{}
  finally{if(chatPending===controller)chatPending=null;updateProvider()}
 }
 function close(){
  if(pending)pending.abort();
  if(memoryPending)memoryPending.abort();
  if(chatPending)chatPending.abort();
  pending=memoryPending=chatPending=null;
  if(viewport){
   viewport.removeEventListener('resize',resizeChat);
   viewport.removeEventListener('scroll',resizeChat);
  }
  if(dialog.open)dialog.close();
  key.value=question.value=note.value='';
  share.checked=false;
  greeting=null;
  editing=false;
  history=[];
  record=null;
  notify('');
  memoryStatus.textContent='';
  messages.replaceChildren();
  notes.replaceChildren();
  setPanel(null);
  updateMemory();
  updateProvider();
 }
 function showPlant(name){
  $('target').textContent=name;
  const welcome='关于【'+name+'】，你还有哪些方面想要了解/补充？';
  if(greeting)greeting.querySelector('p').textContent=welcome;
  else greeting=message('植物知识拓展助手',welcome);
 }
 function present(library){
  $('title').textContent=library?'观察记忆':'植物知识拓展助手';
  $('target').textContent=library?'我的云端观察':'';
  $('settings').hidden=library;
  dialog.querySelector('.ask-toolbar').hidden=library;
  dialog.querySelector('.ask-compose').hidden=library;
  $('note-editor').hidden=library;
  $('share-option').hidden=true;
  messages.hidden=quick.hidden=library;
  dialog.showModal();
  resizeChat();
  if(viewport){
   viewport.addEventListener('resize',resizeChat);
   viewport.addEventListener('scroll',resizeChat);
  }
  scroller.scrollTop=0;
 }
 function open({threadId,turnId,candidateIndex,label}){
  if(!isLoggedIn())return showAuth();
  if(!threadId)return;
  close();
  record={threadId,turnId,candidateIndex};
  present(false);
  if(label)showPlant(label);
  if(!choices.size)notify('问答服务商尚未加载，请刷新后再试。');
  const params=new URLSearchParams(Object.entries(record).filter(([,value])=>value!==undefined));
  void manageMemory();
  void loadResolvedChat(record,'chats/resolve?'+params);
 }
 function openChat(chatId,label){
  if(!isLoggedIn())return showAuth();
  if(!chatId)return;
  close();
  record={chatId};
  present(false);
  if(label)showPlant(label);
  if(!choices.size)notify('问答服务商尚未加载，请刷新后再试。');
  void manageMemory();
  void loadResolvedChat(record,'chats/'+encodeURIComponent(chatId));
 }
 function openLibrary(){
  if(!isLoggedIn())return showAuth();
  close();
  record={};
  present(true);
  setPanel('memory');
  void manageMemory();
 }
 function message(title,text,isUser=false){
  const entry=document.createElement('section');
  entry.className=isUser?'ask-message user':'ask-message';
  const heading=document.createElement('strong'),description=document.createElement('p');
  heading.textContent=title;
  description.textContent=text;
  entry.append(heading,description);
  messages.append(entry);
  return entry;
 }
 function scrollToReply(){scroller.scrollTop=scroller.scrollHeight}
 for(const button of quick.querySelectorAll('button'))button.onclick=()=>{
  question.value=button.textContent;
  updateProvider();
  question.focus();
 };
 question.addEventListener('input',updateProvider);
 async function loadImages(images){
  const gallery=document.createElement('div');
  gallery.className='ask-gallery';
  const figures=await Promise.all(images.slice(0,4).map(async photo=>{
   if(!/^\/plant-id\/(?:photos\/[a-z0-9-]+\.jpg|api\/book-image\/[a-f0-9-]{36})$/.test(photo.src))return null;
   const image=new Image();
   image.alt=photo.scientificName+' 参考图';
   const ready=new Promise(resolve=>{
    const timeout=setTimeout(()=>resolve(false),4500);
    image.addEventListener('load',()=>{clearTimeout(timeout);resolve(image.naturalWidth>0)},{once:true});
    image.addEventListener('error',()=>{clearTimeout(timeout);resolve(false)},{once:true});
   });
   image.src=photo.src;
   if(!await ready)return null;
   const figure=document.createElement('figure'),caption=document.createElement('figcaption');
   caption.append(photo.scientificName+' · ');
   if(photo.source){
    const source=document.createElement('a');
    source.href=photo.source;source.textContent=photo.attribution;
    source.target='_blank';source.rel='noopener noreferrer';
    caption.append(source);
   }else caption.append(photo.attribution);
   if(photo.license&&photo.licenseUrl){
    const license=document.createElement('a');
    license.href=photo.licenseUrl;license.textContent=photo.license;license.target='_blank';license.rel='noopener noreferrer';
    caption.append(' · ',license);
   }
   if(photo.changes)caption.append(' · '+photo.changes);
   figure.append(image,caption);
   return figure;
  }));
  for(const figure of figures)if(figure)gallery.append(figure);
  return gallery;
 }
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  const choice=choices.get(provider.value),input=question.value.trim(),imagesOnly=wantsImages(input);
  if((!record||(!record.threadId&&!record.chatId))||(!choice&&!imagesOnly)||pending||(!record.turnId&&!record.chatId&&memoryPending))return;
  if(!input)return question.focus();
  const submitted=!imagesOnly&&(!savedProviders.has(choice.id)||editing);
  if(submitted&&!/^[!-~]{8,512}$/.test(key.value.trim())){
   setPanel('provider');
   notify('请填写所选服务商的 API Key。');
   key.focus();
   return;
  }
  const credential=submitted?{apiKey:key.value.trim(),rememberKey:true}:{};
  const current=new AbortController();
  pending=current;
  const userMessage=message('你',input,true);
  let typingIcons=waitingIconsForPaper();
  const typingBubble=document.createElement('article');
  typingBubble.className='ask-message ask-typing';
  const typingTitle=document.createElement('strong');
  typingTitle.textContent='植物知识拓展助手';
  const typingBody=document.createElement('p');
  typingBody.textContent=imagesOnly?'正在挑选可供对比的参考图片':'正在翻阅植物资料并整理思路';
  const plantSlot=document.createElement('span');
  plantSlot.className='ask-typing-plant';
  plantSlot.setAttribute('aria-hidden','true');
  let typingIdx=Math.floor(Math.random()*typingIcons.length);
  const typingImage=document.createElement('img');
  typingImage.className='ask-typing-icon';
  typingImage.alt='';
  typingImage.src=typingIcons[typingIdx];
  typingImage.addEventListener('animationiteration',()=>{
   typingIcons=waitingIconsForPaper();
   typingIdx=(typingIdx+1+Math.floor(Math.random()*(typingIcons.length-1)))%typingIcons.length;
   typingImage.src=typingIcons[typingIdx];
  });
  const onPaperChange=()=>{
   typingIcons=waitingIconsForPaper();
   typingIdx=typingIdx%typingIcons.length;
   typingImage.src=typingIcons[typingIdx];
  };
  window.addEventListener('leaf-paper-change',onPaperChange);
  plantSlot.append(typingImage);
  typingBody.append(plantSlot);
  typingBubble.append(typingTitle,typingBody);
  messages.append(typingBubble);
  function stopTyping(){
   window.removeEventListener('leaf-paper-change',onPaperChange);
   current.signal.removeEventListener('abort',stopTyping);
   typingBubble.remove();
  }
  current.signal.addEventListener('abort',stopTyping,{once:true});
  quick.hidden=true;
  question.value='';
  setPanel(null);
  updateProvider();
  notify(imagesOnly?'正在查找参考图片…':'正在生成回答…',true);
  scrollToReply();
  try{
   const params=new URLSearchParams(Object.entries(record).filter(([,value])=>value!==undefined));
   const reply=imagesOnly?await api('ask/images?'+params,{signal:current.signal}):await api('ask',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({provider:choice.id,...credential,question:input,...record,history}),
    signal:current.signal,
   });
   if(pending!==current)return;
   if(reply.chatId)record.chatId=reply.chatId;
   if(!imagesOnly){
    if(reply.savedKey)savedProviders.add(choice.id);
    key.value='';
    editing=false;
   }
   const gallery=reply.images&&reply.images.length?await loadImages(reply.images):null;
   if(pending!==current)return;
   stopTyping();
   const count=gallery?gallery.children.length:0;
   const text=imagesOnly?(count?'找到 '+count+' 张可查看的植物参考图。':'暂时没有可在对话中展示的植物参考图。'):reply.text;
   const entry=message('植物知识拓展助手',text);
   if(count)entry.append(gallery);
   appendSources(entry,reply.sources);
   history=[...history,{question:input,answer:text.slice(0,3000)}].slice(-4);
   while(messages.children.length>41)messages.children[1].remove();
   notify(reply.truncated?'回答达到长度上限，可以继续追问。':'');
   scrollToReply();
   if(onChatUpdated)onChatUpdated();
  }catch(error){
   stopTyping();
   if(pending!==current)return;
   userMessage.remove();
   question.value=input;
   quick.hidden=history.length>0;
   if(!imagesOnly&&['ask_key_invalid','ask_key_required'].includes(error.code)){
    if(!submitted)savedProviders.delete(choice.id);
    key.value='';
    setPanel('provider');
   }
   notify(error.message);
  }finally{
   stopTyping();
   if(pending===current){pending=null;updateProvider()}
  }
 });
 $('close').onclick=close;
 dialog.addEventListener('cancel',event=>{event.preventDefault();close()});
 window.addEventListener('pagehide',close);
 return {open,openChat,openLibrary,close,configure};
}
