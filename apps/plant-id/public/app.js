import {createPlantQuestion} from '/plant-id/ask.js';
import {greetingPeriod,createEmptyCard} from '/plant-id/botanical-art.js';
const $=selector=>document.querySelector(selector),state={user:null,configured:false,registration:true,photos:[],threadId:'',busy:false,preparing:0,epoch:0,photoEpoch:0,mode:'login',controller:null};
const api=async(path,options={})=>{const token=state.epoch,response=await fetch('/plant-id/api/'+path,{credentials:'same-origin',...options});let data;try{data=await response.json()}catch{throw Error('服务器暂时不可用，请稍后重试')}if(!response.ok){if(response.status===401&&token===state.epoch&&!['login','register'].includes(path)){clearPrivate();showAuth()}throw Object.assign(Error(data.error||'操作未完成，请重试'),{code:data.code})}return data};
let historyRequest=0,chatsRequest=0;
const notice=text=>{$('#notice').textContent=text};
function el(tag,text,className){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node}
function clearPhotos(){state.photoEpoch++;for(const photo of state.photos)URL.revokeObjectURL(photo.url);state.photos=[];$('#photos').value='';$('#previews').replaceChildren();$('#photo-note').hidden=true;$('#large-photo').removeAttribute('src');$('#photo-dialog').close()}
const viewingHistory=document.body.dataset.view==='history';
const viewingChats=document.body.dataset.view==='chats';
const plantQuestion=createPlantQuestion({api,isLoggedIn:()=>Boolean(state.user),showAuth,onChatUpdated:()=>{if(viewingChats&&state.user)void chats()}});
$('#history-memory').onclick=()=>plantQuestion.openLibrary();
$('#chats-memory').onclick=()=>plantQuestion.openLibrary();
const resumeLink=$('#resume-identification');
const pageUrl=new URL(location.href);
if(!viewingHistory&&pageUrl.hash==='#history-list')location.replace('/plant-id/history');
function applyRoleNav(user,isLibraryAdmin){for(const node of document.querySelectorAll('.id-nav-contribute'))node.hidden=!user||Boolean(isLibraryAdmin);for(const node of document.querySelectorAll('.id-nav-admin'))node.hidden=!isLibraryAdmin;const railAvatar=$('#rail-avatar'),railName=$('#rail-account-name'),railHint=$('#rail-account-hint');if(railAvatar){const ch=user&&Array.from(user.username)[0];railAvatar.textContent=ch?ch.toUpperCase():'植'}if(railName)railName.textContent=user?user.username:'未登录';if(railHint)railHint.textContent=user?(isLibraryAdmin?'资料库管理员 · 账号与设置':'账号概况与退出登录'):'点击登录或管理账号'}
function makeLoginAction(){
 const button=el('button','登录 / 注册识植账号','button pick');
 button.type='button';
 button.onclick=showAuth;
 return button;
}
function clearPrivate(){suggestionDialog.close();plantQuestion.close();plantQuestion.configure([],[]);state.epoch++;historyRequest++;chatsRequest++;if(state.controller)state.controller.abort();state.controller=null;state.user=null;applyRoleNav(null,false);state.threadId='';state.openingRecord=null;resumeLink.hidden=true;state.busy=false;clearPhotos();$('#results').replaceChildren();$('#description').value='';$('#plantName').value='';$('#consent').checked=false;$('#refine-cultivar').checked=false;$('#history-clear').hidden=true;$('#history-list').replaceChildren(createEmptyCard('notebook','登录后查看你的识别记录','每次拍下的植物与辨别依据都会留在这里，方便以后翻看或继续追问。',makeLoginAction()));$('#chat-search').value='';$('#chat-start-plant').value='';$('#chats-list').replaceChildren(createEmptyCard('chat','登录后开启你的植物会话','把每种植物的对话与观察记忆分门别类收好，随时接着聊。',makeLoginAction()));$('#account').textContent='登录 / 注册';$('#quota').textContent='识别结果是参考线索，不能替代实物核对。';setBusy(false)}
async function session(){const token=state.epoch,data=await api('session');if(token!==state.epoch)return data;if(state.user&&(!data.user||data.user.id!==state.user.id))clearPrivate();state.user=data.user;applyRoleNav(data.user,data.isLibraryAdmin);plantQuestion.configure(data.askProviders||[],data.savedAskProviders||[]);state.configured=data.configured;state.registration=data.registration;$('#consent-label').textContent='同意将本轮照片、名称、描述及当前记录的上一轮结果发送至'+data.provider+'中国内地视觉服务。填写的中文名称可能用于查询 iNaturalist 俗名。';$('#account').textContent=data.user?data.user.username:'登录 / 注册';const modelEl=$('#model-status');if(modelEl){modelEl.dataset.ready=String(Boolean(data.configured));modelEl.textContent=data.configured?'识别服务就绪 · '+data.model:'视觉服务暂未开通，配置后可用';}const greetEl=$('#identify-greeting');if(greetEl)greetEl.textContent=greetingPeriod()+'，'+(data.user?data.user.username+'，':'')+'拍一张植物照片或说说它的样子，一起看看它是谁。';$('#quota').textContent=data.user?'站内不限每日识别次数，仍受模型服务额度和并发限制。':'登录后可保存自己的识别文字记录。';return data}
if($('#try-sample')){$('#try-sample').onclick=()=>{if(state.busy)return;$('#description').value='叶缘有红色腺毛，呈莲座状贴地生长，花梗细长且顶端略微卷曲';$('#description').focus();notice('已填入一条描述示例，可补充照片或直接修改后开始识别。');};}
function setBusy(busy){state.busy=busy;$('#submit').disabled=busy||state.preparing>0;$('#submit').textContent=busy?'正在观察与比较…':state.threadId?'更新识别':'开始识别';$('#cancel').hidden=!busy;$('#photos').disabled=busy;for(const button of document.querySelectorAll('#previews .remove'))button.disabled=busy;for(const button of document.querySelectorAll('#history-list button,#chats-list button'))button.disabled=busy;$('#results').setAttribute('aria-busy',String(busy))}
function showAuth(){state.mode='login';renderAuth();if(!$('#auth').open)$('#auth').showModal()}
function renderAuth(){$('#auth-title').textContent=state.mode==='login'?'登录识植助手':'注册识植助手';$('#auth-submit').textContent=state.mode==='login'?'登录':'注册并登录';$('#auth-toggle').hidden=!state.registration;$('#auth-toggle').textContent=state.mode==='login'?'没有识植助手账号？注册':'已有账号？登录';$('#password').autocomplete=state.mode==='login'?'current-password':'new-password';$('#auth-error').textContent=''}
const waitingIcons=[0,5,14,18,21,31,42,54,63,72,77,84].map(n=>'/plant-id/waiting-icons/plant-'+n+'.webp');
const waitingSlots=[[16,36],[33,68],[50,30],[67,66],[84,38],[24,72],[44,62],[60,28],[76,70]];
const waitingStageTexts=['正在细看叶片脉络与整体株型…','正在比对相近种属与易混特征…','正在整理区分要点与补拍建议…'];
function createWaitingStage(){
 const box=el('section',undefined,'twinkle-stage');
 box.setAttribute('aria-live','polite');
 const field=el('div',undefined,'twinkle-field');
 const caption=el('div',undefined,'twinkle-caption');
 const stageText=el('strong',waitingStageTexts[0]);
 const sub=el('small','识别通常需要十几秒，小植物们先出来陪你等一会儿');
 caption.append(stageText,sub);
 box.append(field,caption);
 let slotIdx=Math.floor(Math.random()*waitingSlots.length),iconIdx=Math.floor(Math.random()*waitingIcons.length),stageIdx=0,stopped=false;
 const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 const spawn=(initialDelay)=>{
  if(stopped||!field.isConnected)return;
  const slot=waitingSlots[slotIdx%waitingSlots.length];
  slotIdx+=1+Math.floor(Math.random()*2);
  const src=waitingIcons[iconIdx%waitingIcons.length];
  iconIdx+=1+Math.floor(Math.random()*3);
  const img=document.createElement('img');
  img.className='twinkle-icon';
  img.src=src;
  img.alt='';
  const jx=(Math.random()-.5)*8,jy=(Math.random()-.5)*10;
  img.style.left=Math.max(10,Math.min(90,slot[0]+jx))+'%';
  img.style.top=Math.max(22,Math.min(80,slot[1]+jy))+'%';
  img.style.setProperty('--rot',((Math.random()-.5)*14).toFixed(1)+'deg');
  if(initialDelay)img.style.animationDelay=initialDelay;
  field.append(img);
  if(!reduced)setTimeout(()=>{if(img.parentNode)img.remove()},4700);
 };
 spawn('-2.4s');spawn('-1.1s');spawn('-0.3s');
 const iconTimer=reduced?null:setInterval(()=>spawn(''),1550);
 const textTimer=setInterval(()=>{
  if(stopped||!box.isConnected)return;
  stageIdx=(stageIdx+1)%waitingStageTexts.length;
  stageText.textContent=waitingStageTexts[stageIdx];
 },4500);
 return {
  node:box,
  stop(){stopped=true;if(iconTimer)clearInterval(iconTimer);clearInterval(textTimer);box.remove();}
 };
}
$('#account').onclick=()=>{if(!state.user)return showAuth();location.href='/plant-id/account'};const railBottom=$('.id-side-bottom');if(railBottom)railBottom.onclick=event=>{if(!state.user){event.preventDefault();showAuth()}};$('#auth-close').onclick=()=>$('#auth').close();$('#auth').addEventListener('close',()=>{$('#password').value=''});$('#auth-toggle').onclick=()=>{state.mode=state.mode==='login'?'register':'login';renderAuth()};
$('#auth-form').onsubmit=async event=>{event.preventDefault();const token=state.epoch;$('#auth-submit').disabled=true;$('#auth-toggle').disabled=true;try{const data=await api(state.mode,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:$('#username').value,password:$('#password').value})});if(token!==state.epoch)return;state.epoch++;state.user=data.user;$('#auth').close();await loadPage()}catch(error){$('#auth-error').textContent=error.message}finally{$('#auth-submit').disabled=false;$('#auth-toggle').disabled=false}};
function renderPhotos(){const box=$('#previews');box.replaceChildren();for(const [index,photo]of state.photos.entries()){const wrap=el('div',undefined,'preview'),button=el('button'),img=el('img');button.type='button';button.setAttribute('aria-label','预览第 '+(index+1)+' 张照片');img.loading='lazy';img.src=photo.url;img.alt='待识别植物照片 '+(index+1);button.append(img);button.onclick=()=>{$('#large-photo').src=photo.url;$('#photo-dialog').showModal()};const remove=el('button','移除照片 '+(index+1),'remove');remove.type='button';remove.disabled=state.busy;remove.onclick=()=>{if(state.busy)return;URL.revokeObjectURL(photo.url);state.photos.splice(index,1);renderPhotos()};wrap.append(button,remove);box.append(wrap)}$('#photo-note').hidden=!state.photos.length}
async function preparePhotos(files){const token=state.photoEpoch;if(state.busy)return;if(state.preparing)return notice('照片正在处理，请稍等。');const incoming=[...files];if(!incoming.length)return;if(incoming.some(f=>!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size>20*1024*1024))return notice('请选择 JPG、PNG 或 WebP，原图单张不超过 20 MiB。');state.preparing++;setBusy(state.busy);notice('正在本机准备识别副本…');try{const prepared=[];try{for(const file of incoming){const bitmap=await createImageBitmap(file);try{const scale=Math.min(1,2048/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));if(!blob||blob.size>5*1024*1024)throw Error('识别副本仍然过大，请换一张照片。');prepared.push({blob,url:URL.createObjectURL(blob)})}finally{bitmap.close()}}}catch(error){for(const photo of prepared)URL.revokeObjectURL(photo.url);throw error}if(token!==state.photoEpoch){for(const photo of prepared)URL.revokeObjectURL(photo.url);return}state.photos.push(...prepared);renderPhotos();notice('已选 '+state.photos.length+' 张照片。'+(state.photos.length>3?'提交后会自动分批识别。':'可以补充描述后开始识别。'))}catch(error){if(token===state.photoEpoch)notice(error.message||'无法读取照片，请换成 JPG 或 PNG。')}finally{state.preparing--;$('#photos').value='';setBusy(state.busy)}}
$('#photos').onchange=()=>preparePhotos($('#photos').files);const drop=$('#dropzone');for(const name of ['dragenter','dragover'])drop.addEventListener(name,event=>{event.preventDefault();drop.classList.add('dragover')});for(const name of ['dragleave','drop'])drop.addEventListener(name,event=>{event.preventDefault();drop.classList.remove('dragover')});drop.addEventListener('drop',event=>preparePhotos(event.dataTransfer.files));$('#photo-close').onclick=()=>$('#photo-dialog').close();$('#photo-dialog').addEventListener('close',()=>$('#large-photo').removeAttribute('src'));
function appendList(parent,items){if(!items.length)return parent.append(el('p','待确认'));const list=el('ul');for(const text of items)list.append(el('li',text));parent.append(list)}
const referenceQueue=[];
let activeReferences=0;
function loadReferences(){
 while(activeReferences<3&&referenceQueue.length){
  const {figure,name,rank}=referenceQueue.shift();
  if(!figure.isConnected)continue;
  activeReferences++;
  const showStatus=text=>figure.replaceChildren(el('p',text,'muted'));
  api('reference?'+new URLSearchParams({name,rank})).then(({photo,reading})=>{
   if(!figure.isConnected)return;
   if(reading){
    const details=el('details',undefined,'candidate-knowledge');
    const source=el('a','维基百科作者及原文'),license=el('a','CC BY-SA 4.0');
    source.href=reading.url;source.target='_blank';source.rel='noopener noreferrer';
    license.href=reading.licenseUrl;license.target='_blank';license.rel='noopener noreferrer';
    const credits=el('p');credits.append(source,' · ',license);
    details.append(el('summary','公开植物描述（原文节选）'),el('p',reading.text),credits);
    figure.after(details);
   }
   if(!photo)return showStatus('暂无可核对的参考图。');
   const link=el('a'),image=el('img'),caption=el('figcaption');
   link.href=photo.source;
   link.target='_blank';
   link.rel='noopener noreferrer';
   image.alt=photo.scientificName+' 参考图';
   image.loading='lazy';
   image.addEventListener('error',()=>{image.remove();caption.prepend('图片暂时无法加载。 ')},{once:true});
   image.src=photo.src||'/plant-id/api/reference-image/'+encodeURIComponent(photo.id);
   link.append(image);
   const source=el('a',photo.src?'查看书籍出处':'查看图片出处');
   source.href=photo.source;source.target='_blank';source.rel='noopener noreferrer';
   caption.append('参考图 · '+photo.scientificName+' · '+photo.attribution+' · ',source);
   if(photo.license&&photo.licenseUrl){
    const license=el('a',photo.license);
    license.href=photo.licenseUrl;license.target='_blank';license.rel='noopener noreferrer';
    caption.append(' · ',license);
   }
   figure.replaceChildren(link,caption);
  }).catch(()=>{if(figure.isConnected)showStatus('参考图暂时无法加载。')})
    .finally(()=>{activeReferences--;loadReferences()});
 }
}

function candidateReference(candidate){
 const figure=el('figure',undefined,'candidate-reference');
 if(!candidate.scientificName){
  figure.append(el('p','暂无可用于匹配参考图的学名。','muted'));
  return figure;
 }
 figure.append(el('p','正在查找参考图…','muted'));
 referenceQueue.push({figure,name:(candidate.knowledge&&candidate.knowledge.name)||candidate.scientificName,rank:candidate.rank});
 queueMicrotask(loadReferences);
 return figure;
}

const suggestionDialog=$('#material-suggestion'),suggestionForm=$('#material-suggestion-form');
const suggestionStatus=$('#material-suggestion-status');
let materialToEdit;
$('#material-suggestion-close').onclick=()=>suggestionDialog.close();
suggestionDialog.addEventListener('close',()=>{materialToEdit=null;suggestionForm.reset()});
function suggestMaterial(item){
 materialToEdit=item;
 suggestionForm.reset();
 $('#material-suggestion-title').textContent=item.title;
 suggestionStatus.textContent='';
 suggestionDialog.showModal();
}
suggestionForm.onsubmit=async event=>{
 event.preventDefault();
 const item=materialToEdit;
 if(!item)return;
 const values=new FormData(suggestionForm),data={materialId:item.id,revision:item.revision,reason:values.get('reason')};
 for(const field of ['title','note','link'])if(values.get(field).trim())data[field]=values.get(field);
 if(Object.keys(data).length===3){suggestionStatus.textContent='请填写至少一项修改内容。';return}
 const submit=suggestionForm.querySelector('[type=submit]');
 submit.disabled=true;
 try{
  await api('material-edits',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  if(materialToEdit!==item)return;
  suggestionForm.reset();
  suggestionStatus.textContent='已提交，管理员批准后生效。';
 }catch(error){if(materialToEdit===item)suggestionStatus.textContent=error.message}
 finally{submit.disabled=false}
};

function candidateMaterials(candidate,card){
 const names=[(candidate.knowledge&&candidate.knowledge.name)||candidate.scientificName,candidate.displayName||candidate.name].filter(Boolean);
 if(!names.length)return;
 const params=new URLSearchParams();
 for(const name of new Set(names))params.append('name',name);
 api('materials?'+params).then(({items})=>{
  if(!card.isConnected||!items.length)return;
  const panel=el('details',undefined,'candidate-knowledge');
  panel.append(el('summary','站内植物资料'));
  for(const item of items){
   const entry=el('div',undefined,'material-entry');
   entry.append(el('strong',item.title));
   if(item.note)entry.append(el('p',item.note));
   if(item.sourceDetail)entry.append(el('p',item.sourceDetail,'muted'));
   const links=el('div',undefined,'variety-links');
   const attachments=el('details');
   const documents=item.attachments.filter(file=>!file.image);
   attachments.append(el('summary','附件（'+documents.length+'）'));
   const addLink=(parent,label,url)=>{
    const link=el('a',label);
    link.href=url;link.target='_blank';link.rel='noopener noreferrer';
    parent.append(link);
   };
   const itemLinks=item.links&&item.links.length?item.links:(item.link?[item.link]:[]);
   itemLinks.forEach((url,index)=>addLink(links,itemLinks.length>1?'查看来源 '+(index+1):'查看来源',url));
   for(const file of documents){
    const row=el('div',undefined,'material-entry');
    addLink(row,file.filename,file.file);
    attachments.append(row);
   }
   if(documents.length)entry.append(attachments);
   for(const source of item.learned||[]){
    const details=el('details',undefined,'material-entry');
    const http=/^https?:\/\//i.test(source.url);
    const label=http?new URL(source.url).hostname:'本地上传书籍';
    details.append(el('summary','模型整理 · '+label),el('p',source.note));
    if(http)addLink(details,'查看来源',source.url);
    entry.append(details);
   }
   const edit=el('button','建议修改','subtle');
   edit.type='button';edit.onclick=()=>suggestMaterial(item);
   links.append(edit);
   entry.append(links);panel.append(entry);
  }
  card.append(panel);
 }).catch(()=>{});
}

function candidateKnowledge(entry){
 const details=el('details',undefined,'candidate-knowledge');
 details.append(el('summary','查阅植物资料'));
 const externalLink=(label,href)=>{
  const link=el('a',label);
  link.href=href;link.target='_blank';link.rel='noopener noreferrer';
  return link;
 };
 const taxonomy=el('p',entry.synonym?'名录接受学名 '+entry.name+'。':entry.name);
 if(entry.family)taxonomy.append(' · '+entry.family);
 taxonomy.append(' · ',externalLink((entry.sourceName||'GBIF')+' 分类记录',entry.source));
 if(entry.gbifSource)taxonomy.append(' · ',externalLink('GBIF 分类记录',entry.gbifSource));
 details.append(taxonomy);
 if(entry.traits){
  const traits=el('p',entry.traits.zh+'属级核对特征：'+entry.traits.traits);
  traits.append(' ',externalLink(entry.traits.sourceName,entry.traits.source));
  details.append(traits);
 }
 if(entry.observations.length){
  const items=el('ul');
  for(const observation of entry.observations){
   const item=el('li');
   item.append(externalLink(observation.platform+' 公开观察',observation.url));
   items.append(item);
  }
  details.append(items);
 }
 return details;
}
const nameReviewLabels={
 exact:'名录接受名',synonym:'异名对应的接受名',expanded:'按上下文展开缩写',
 epithet:'种加词对应的学名',spelling:'可能的拼写更正',common:'俗名线索',unmatched:'这个输入名称暂未核对到明确学名',
};
const identificationRanks={species:'种',genus:'属',family:'科',undetermined:'待定'};
function appendNameReview(section,reviews){
 if(!reviews||!reviews.length)return;
 const block=el('section',undefined,'candidate-knowledge');
 block.append(el('h3','名称核对'));
 const list=el('ul');
 for(const review of reviews){
  const item=el('li');
  item.append(review.input+' · '+nameReviewLabels[review.kind]);
  if(review.name){
   const link=el('a',review.name);
   link.href=review.source;link.target='_blank';link.rel='noopener noreferrer';
   item.append(' · ',link,'（'+identificationRanks[review.rank]+'）');
  }
  list.append(item);
 }
 block.append(list,el('p','名称是线索，实际个体的判定还要看照片和特征。','muted'));
 section.append(block);
}
function recordQuestionButton(title,record,className='subtle'){
 const button=el('button',title,className);
 button.type='button';
 button.onclick=()=>plantQuestion.open(record);
 return button;
}
function appendVarietyClues(section,clues){
 if(!clues||!clues.length)return;
 const panel=el('section',undefined,'variety-clues');
 panel.append(el('h3','品种与产地线索'));
 const types={cultivar:'栽培品种',species:'物种对比',locality:'产地标签'};
 for(const clue of clues){
  const block=el('article');
  block.append(el('strong',clue.label+' · '+(types[clue.kind]||'待核对')));
  if(clue.visible&&clue.visible.length)block.append(el('p','图中可核对：'+clue.visible.join('、')));
  else if(clue.labelMatch)block.append(el('p','与填写的名称相符，植株身份仍需核对。'));
  if(clue.traits)block.append(el('p',clue.traits));
  if(clue.limits)block.append(el('p',clue.limits,'muted'));
  if(clue.missing&&clue.missing.length)block.append(el('p','还需核对：'+clue.missing.join('、'),'muted'));
  const links=el('div',undefined,'variety-links');
  for(const [label,url] of clue.sources||[]){
   const a=el('a',label);a.href=url;a.rel='noopener noreferrer';a.target='_blank';links.append(a);
  }
  block.append(links);panel.append(block);
 }
 section.append(panel);
}
function renderAnswer(answer,description,options){
 const {turnId}=options;
 const item=el('details',undefined,'result-fold saved-result');
 item.dataset.turnId=turnId;
 item.append(el('summary','第'+answer.round+'次识别结果'));
 function show(){
  if(!item.open)return;
  item.removeEventListener('toggle',show);
  item.append(answerDetails(answer,description,options));
 }
 item.addEventListener('toggle',show);
 const results=$('#results');
 results.append(item);
 return item;
}
function answerDetails(answer,description,{threadId,turnId}){const section=el('article',undefined,'result');if(description)section.append(el('p',description,'user-description'));section.append(el('span','观察结果 · 请继续核对','eyebrow'));const first=answer.candidates[0],uncertain=answer.otherProbability>((first&&first.probability)||0);if(!uncertain&&answer.resolution&&answer.resolution.rank==='species'&&first&&first.knowledge&&first.knowledge.rank==='species'){
 section.append(el('h2','最可能是'+first.displayName),el('p',answer.summary,'muted'));
 }else section.append(el('h2',uncertain?'目前无法确定。'+answer.summary:answer.summary));if(answer.resolution){const rank=identificationRanks[answer.resolution.rank];if(rank)section.append(el('p','当前判定层级：'+rank+'。'+answer.resolution.reason,'muted'))}appendNameReview(section,answer.nameReview);appendVarietyClues(section,answer.varietyClues);
 if(answer.archiveClues&&answer.archiveClues.length){
  const panel=el('details',undefined,'observations');
  panel.append(el('summary','植藏分类线索'),el('p','以下学名来自植藏分类索引，并已在公开名录核对。请结合本轮照片判断。','muted'));
  const list=el('ul');
  for(const taxon of answer.archiveClues){
   const item=el('li');
   const link=el('a',taxon.name+' · '+taxon.sourceName);
   link.href=taxon.source;link.target='_blank';link.rel='noopener noreferrer';
   item.append(link);list.append(item);
  }
  panel.append(list);section.append(panel);
 }
 const checkStatus={'checked':'已用新增资料复核本轮照片。','first-result':'复核暂未完成，已保留首次识别结果。','no-new-evidence':'本轮使用基础识别，当前候选暂无新增比对资料。'}[answer.refinement];
 if(checkStatus)section.append(el('p',checkStatus,'muted'));
 if(threadId&&turnId){
  const actions=el('div',undefined,'result-ask-row');
  actions.append(recordQuestionButton('植物知识拓展助手',{threadId,turnId,label:first&&(first.displayName||first.name)}));
  section.append(actions);
 }
 for(const [candidateIndex,candidate] of answer.candidates.entries()){const card=el('div',undefined,'candidate'),head=el('div',undefined,'candidate-head'),name=el('div');const label=candidate.displayName||candidate.name,latin=(candidate.knowledge&&candidate.knowledge.name)||candidate.scientificName;const tier=candidate.probability>=60?'high':candidate.probability>=25?'mid':'low';const tierLabel=tier==='high'?'最有可能':tier==='mid'?'可供对比':'可能性较低';card.dataset.tier=tier;name.append(el('h3',label),el('span',[latin===label?'':latin,candidate.rank].filter(Boolean).join(' · '),'scientific'));const scoreBox=el('div',undefined,'candidate-score');scoreBox.append(el('span',tierLabel,'score-tag'),el('span',candidate.probability+'%','probability'));head.append(name,scoreBox);const progress=el('progress');progress.max=100;progress.value=candidate.probability;progress.setAttribute('aria-label',label+'估计概率');const evidence=el('div',undefined,'evidence');for(const [title,items,colClass]of [['为什么可能',candidate.evidence,'evidence-col evidence-pro'],['怎么区分',candidate.distinguish,'evidence-col evidence-diff']]){const column=el('div',undefined,colClass);column.append(el('h4',title));appendList(column,items);evidence.append(column)}card.append(head,progress);
 if(threadId&&turnId)card.append(recordQuestionButton('询问这株植物',{threadId,turnId,candidateIndex,label:label||candidate.scientificName}));if(candidate.description){const profile=el('div',undefined,'candidate-description');profile.append(el('h4','植物描述'),el('p',candidate.description),el('small','模型整理的典型特征'));card.append(profile)}card.append(candidateReference(candidate));if(candidate.taxonConflict)card.append(el('p','候选名称已按学名校正。原形态说明与名称冲突，请参考下方的名录资料。','muted'));else card.append(evidence);if(candidate.knowledge)card.append(candidateKnowledge(candidate.knowledge));section.append(card);candidateMaterials(candidate,card)}const other=el('div',undefined,'other');other.append(el('span','其他可能 / 证据不足'),el('strong',answer.otherProbability+'%'));section.append(other);const details=el('details',undefined,'observations');details.append(el('summary','查看本轮观察与待确认特征'));for(const [title,items]of [['照片中可见',answer.observations.visible],['用户描述',answer.observations.described],['待确认',answer.observations.uncertain]]){details.append(el('strong',title));appendList(details,items)}section.append(details);if(answer.followUp.length){const follow=el('div',undefined,'follow-up');follow.append(el('h3','下一步，拍清这些特征'));appendList(follow,answer.followUp);section.append(follow)}section.append(el('p','百分比是当前证据下的粗略估计，会随补充信息变化。','muted'));return section}
async function openRecord(id){
 if(state.busy||!state.user)return;
 const token=++state.epoch;
 state.openingRecord=id;
 try{
  const data=await api('threads/'+id);
  if(token!==state.epoch)return;
  clearPhotos();
  $('#description').value='';
  $('#plantName').value='';
  $('#results').replaceChildren();
  state.threadId=id;
  for(const turn of data.turns)renderAnswer(turn.answer,turn.description,{threadId:id,turnId:turn.id});
  resumeLink.hidden=!viewingHistory;
  if(viewingHistory)resumeLink.href='/plant-id/?record='+encodeURIComponent(id);
  setBusy(false);
  notice(viewingHistory?'已打开历史文字记录。':'已打开记录，可添加照片或特征继续识别。');
  if(viewingHistory)$('#notice').scrollIntoView({behavior:'instant',block:'start'});
 }catch(error){if(token===state.epoch)notice(error.message)}
 finally{if(token===state.epoch)state.openingRecord=null}
}
async function history(){
 if(!viewingHistory||!state.user)return;
 const token=++historyRequest,owner=state.user;
 const data=await api('threads');
 if(token!==historyRequest||!state.user||state.user.id!==owner.id)return;
 $('#history-clear').hidden=!data.threads.length;
 const list=$('#history-list');
 list.replaceChildren();
 if(!data.threads.length){
  const goLink=el('a','去拍一张植物认认看','button');
  goLink.href='/plant-id/';
  list.append(createEmptyCard('notebook','还没有植物识别记录','上传一张照片或描述叶花特征，识别结果和区分要点会留在这里。',goLink));
 }
 for(const thread of data.threads){
  const row=el('div',undefined,'history-item');
  const open=el('button',undefined,'history-open');
  if(thread.plantLabel&&thread.plantLabel!==thread.title)open.append(el('span',thread.plantLabel,'history-plant-tag'));
  open.append(el('span',thread.title),el('small',new Date(thread.updated).toLocaleDateString('zh-CN')));
  open.onclick=()=>openRecord(thread.id);
  const remove=el('button','删除','subtle');
  remove.setAttribute('aria-label','删除记录 '+thread.title);
  remove.onclick=async()=>{
   if(!confirm('删除这条识别文字记录？（该植物的独立会话与观察记忆会保留）'))return;
   const owner=state.user;if(!owner)return;remove.disabled=true;
   try{
    await api('threads/'+thread.id,{method:'DELETE'});
    if(!state.user||state.user.id!==owner.id)return;
    if(state.openingRecord===thread.id){state.epoch++;state.openingRecord=null}
    if(state.threadId===thread.id){
     state.threadId='';
     resumeLink.hidden=true;
     $('#results').replaceChildren();
     notice('识别记录已删除。');
    }
    await history();
   }catch(error){if(state.user&&state.user.id===owner.id)notice(error.message)}
   finally{remove.disabled=state.busy}
  };
  row.append(open,recordQuestionButton('提问',{threadId:thread.id},'subtle record-ask'),remove);
  list.append(row);
 }
}
$('#history-clear').onclick=async()=>{
 if(!state.user||!confirm('清空全部识别记录？（已保存的「植物会话」和「观察记忆」会继续保留）'))return;
 const owner=state.user,button=$('#history-clear');
 button.disabled=true;
 try{
  await api('threads',{method:'DELETE'});
  if(!state.user||state.user.id!==owner.id)return;
  state.threadId='';
  state.openingRecord=null;
  resumeLink.hidden=true;
  $('#results').replaceChildren();
  notice('已清空识别记录。');
  await history();
 }catch(error){if(state.user&&state.user.id===owner.id)notice(error.message)}
 finally{button.disabled=false}
};
async function chats(){
 if(!viewingChats||!state.user)return;
 const token=++chatsRequest,owner=state.user,query=$('#chat-search').value.trim();
 const params=new URLSearchParams();
 if(query)params.set('q',query);
 const queryString=params.toString();
 const data=await api('chats'+(queryString?'?'+queryString:''));
 if(token!==chatsRequest||!state.user||state.user.id!==owner.id)return;
 const list=$('#chats-list');
 list.replaceChildren();
 if(!data.chats.length){
  const goLink=query?null:el('a','先去识别一株植物','button pick');
  if(goLink)goLink.href='/plant-id/';
  list.append(createEmptyCard('chat',query?'没有找到匹配的植物会话':'还没有植物对话',query?'换个关键词试试，或在上方输入植物名直接发起新会话。':'在识别结果页点击追问，或在上方输入植物名称就能随时聊起来。',goLink));
  return;
 }
 for(const chat of data.chats){
  const row=el('div',undefined,'history-item');
  const open=el('button',undefined,'history-open');
  open.append(el('span',chat.label));
  if(chat.plant&&chat.plant!==chat.label)open.append(' ',el('small',chat.plant));
  open.append(el('span',(chat.messageCount?chat.messageCount+' 条消息':'暂无消息')+' · '+new Date(chat.updated).toLocaleDateString('zh-CN'),'chat-meta'));
  if(chat.lastPreview)open.append(el('span',chat.lastPreview,'chat-preview'));
  open.onclick=()=>plantQuestion.openChat(chat.id,chat.label);
  const ask=el('button','继续会话','subtle record-ask');
  ask.type='button';
  ask.onclick=()=>plantQuestion.openChat(chat.id,chat.label);
  const remove=el('button','删除','subtle');
  remove.setAttribute('aria-label','删除会话 '+chat.label);
  remove.onclick=async()=>{
   if(!confirm('删除「'+chat.label+'」的独立会话记录？'))return;
   const owner=state.user;if(!owner)return;remove.disabled=true;
   try{
    await api('chats/'+chat.id,{method:'DELETE'});
    if(!state.user||state.user.id!==owner.id)return;
    notice('植物会话已删除。');
    await chats();
   }catch(error){if(state.user&&state.user.id===owner.id)notice(error.message)}
   finally{remove.disabled=state.busy}
  };
  row.append(open,ask,remove);
  list.append(row);
 }
}
let chatSearchTimer=null;
$('#chat-search').oninput=()=>{
 if(!viewingChats||!state.user)return;
 clearTimeout(chatSearchTimer);
 chatSearchTimer=setTimeout(()=>{void chats().catch(error=>notice(error.message))},160);
};
$('#chat-start-form').onsubmit=async event=>{
 event.preventDefault();
 if(!state.user)return showAuth();
 const plantName=$('#chat-start-plant').value.trim();
 if(!plantName)return $('#chat-start-plant').focus();
 const submit=$('#chat-start-form [type=submit]');
 submit.disabled=true;
 try{
  const data=await api('chats',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({plantName})});
  $('#chat-start-plant').value='';
  await chats();
  plantQuestion.openChat(data.chat.id,data.chat.label);
 }catch(error){notice(error.message)}
 finally{submit.disabled=false}
};
async function loadPage(){
 await session();
 if(viewingHistory)return history();
 if(viewingChats)return chats();
 const id=pageUrl.searchParams.get('record')||'';
 if(/^[a-f0-9-]{36}$/.test(id)&&state.user&&!state.threadId)await openRecord(id);
}
$('#cancel').onclick=()=>{state.epoch++;if(state.controller)state.controller.abort();state.controller=null;setBusy(false);notice('已停止等待。已提交的请求仍可能产生模型用量。');session().catch(()=>{})};
function showPreviousResult(data){
 const existing=Array.from($('#results').querySelectorAll('.saved-result')).find(item=>item.dataset.turnId===data.turnId);
 const result=existing||renderAnswer(data.answer,data.description,{threadId:data.threadId,turnId:data.turnId});
 result.open=true;
 result.scrollIntoView({block:'start'});
}
function photoBatches(photos){
 const batches=[[]];
 let bytes=0;
 for(const photo of photos){
  let batch=batches.at(-1);
  if(batch.length===3||bytes+photo.blob.size>10*1024*1024){
   batch=[];batches.push(batch);bytes=0;
  }
  batch.push(photo);bytes+=photo.blob.size;
 }
 return batches;
}
$('#identify-form').onsubmit=async event=>{
 event.preventDefault();
 if(state.busy||state.preparing)return;
 if(!state.user)return showAuth();
 if(!state.configured)return notice('识别服务尚未开通，请联系管理员配置视觉模型。');
 const description=$('#description').value,plantName=$('#plantName').value;
 if(!state.photos.length&&!description.trim()&&!plantName.trim())return notice('请先选择照片，或填写植物的名称或特征。');
 if(!$('#consent').checked)return notice('请先勾选同意发送本轮照片和描述。');
 const token=++state.epoch,batches=photoBatches(state.photos),multiple=batches.length>1;
 const refine=$('#refine-cultivar').checked;
 const controller=new AbortController();
 state.controller=controller;
 setBusy(true);
 const waitingStage=createWaitingStage();
 $('#results').prepend(waitingStage.node);
 let result=null,processed=0;
 try{
  for(const [index,batch] of batches.entries()){
   if(token!==state.epoch||controller.signal.aborted)return;
   notice(multiple?'正在识别第 '+(index+1)+' / '+batches.length+' 批照片…':'正在查看照片并比较候选，请稍等片刻。');
   const form=new FormData();
   form.set('text',description);form.set('plantName',plantName);form.set('consent','yes');
   if(refine)form.set('refine','yes');
   if(state.threadId)form.set('threadId',state.threadId);
   for(const [i,photo] of batch.entries())form.append('images',photo.blob,'plant-'+i+'.jpg');
   const data=await api('identify',{method:'POST',body:form,signal:controller.signal});
   if(token!==state.epoch)return;
   if(data.reused){
    showPreviousResult(data);
    notice(multiple?'第 '+(index+1)+' 批未生成可用结果，已保留未处理的照片。':'本次识别未生成可用结果，已显示上一轮结果。');
    return;
   }
   state.threadId=data.threadId;
   result=renderAnswer(data.answer,description,{threadId:data.threadId,turnId:data.turnId});
   processed+=batch.length;
   if(multiple){
    for(const photo of batch)URL.revokeObjectURL(photo.url);
    state.photos.splice(0,batch.length);
    renderPhotos();
   }
  }
  if($('#description').value===description)$('#description').value='';
  if($('#plantName').value===plantName)$('#plantName').value='';
  notice(multiple?'已识别 '+processed+' 张照片，结果已按批次保存。':'识别已更新。可补拍照片或填写新的特征继续核对。');
  if(result&&result.scrollIntoView)result.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
 }catch(error){
  if(token===state.epoch){
   const message=error.name==='AbortError'?'已停止等待。':error.message;
   notice(multiple?'已识别 '+processed+' 张，未完成的照片可重试。'+message:message);
  }
 }finally{
  waitingStage.stop();
  if(token===state.epoch){state.controller=null;setBusy(false)}
 }
};
function resumePage(){loadPage().catch(error=>notice(error.message))}
window.addEventListener('pagehide',event=>{
 if(event.persisted)document.body.hidden=true;
 state.epoch++;historyRequest++;chatsRequest++;if(state.controller)state.controller.abort();state.controller=null;state.openingRecord=null;
});
window.addEventListener('pageshow',async event=>{
 if(!event.persisted)return;
 setBusy(false);
 try{await loadPage()}
 catch(error){clearPrivate();notice(error.message)}
 finally{document.body.hidden=false}
});
resumePage();
