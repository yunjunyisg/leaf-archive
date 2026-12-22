import {installTaxonomyReparent} from '/taxonomy-gestures.js';
import {createTaxonomyEditor} from '/taxonomy-editor.js';
import {readPhotoDate} from '/photo-date.js';
import {choicePanelLayout} from '/choice-layout.js';
import {locationLabel,precisionLabels} from '/geography.js';
import {rankInfo,childRanks,referenceRank,plantPath,pathKey,buildTree,taxonomySuggestions,taxonomySystems,taxonomySystem,partLabel,bilingualNames,validPath,syncFlatClassification,sameTaxon} from '/taxonomy.js';
import {plantsForPaper,pickBotanicalArt} from '/welcome-plants.js';
import {createArchiveShell,syncStyleArt} from '/paper-shell.js';
function greetingPeriod(){
 const h=new Date().getHours();
 if(h<6)return '夜深了';
 if(h<11)return '早安';
 if(h<14)return '午好';
 if(h<18)return '午后好';
 return '晚上好';
}
function companionshipLabel(p,date){
 if(p.lastWater===date)return '今天刚浇过水';
 if(isDue(p,date))return '该看看盆土了';
 if(p.date){
  const start=new Date(p.date+'T00:00:00'),end=new Date(date+'T00:00:00');
  const days=Math.round((end-start)/86400000);
  if(Number.isFinite(days)&&days>=0)return days===0?'今天刚来到这里':'相伴 '+days+' 天';
 }
 return p.logs?.length?p.logs.length+' 条生长记录':'静静生长中';
}
(()=>{
 const splash=document.querySelector('#welcomeSplash');
 try{if(sessionStorage.getItem('leaf-welcome-seen')==='1')return;sessionStorage.setItem('leaf-welcome-seen','1')}catch{}
 if(!splash?.showModal||document.body.dataset.page==='origins'||document.body.dataset.page==='classification')return;
 const navigation=window.performance?.getEntriesByType?.('navigation')[0];
 if(new URL(location.href).searchParams.get('from')==='account'||['back_forward','reload'].includes(navigation?.type))return;
 const previous=document.referrer?new URL(document.referrer):null;
 if(previous?.origin===location.origin&&['/account','/classification','/origins','/collection'].includes(previous.pathname))return;
 const button=document.querySelector('#enterGarden'),plant=document.querySelector('#welcomePlant');let closing=false,autoTimer,fallbackTimer;
 const list=plantsForPaper();const chosen=list[Math.floor(Math.random()*list.length)];plant.dataset.artSeed='splash-'+Math.random();plant.alt=chosen.alt;plant.src=chosen.src;
 function dismiss(){if(closing)return;closing=true;clearTimeout(autoTimer);clearTimeout(fallbackTimer);splash.classList.add('welcome-leaving');const finish=()=>{splash.close();document.querySelector('#search')?.focus({preventScroll:true})};if(matchMedia('(prefers-reduced-motion: reduce)').matches)finish();else setTimeout(finish,320)}
 function schedule(){if(autoTimer||closing)return;splash.classList.add('welcome-ready');clearTimeout(fallbackTimer);autoTimer=setTimeout(dismiss,matchMedia('(prefers-reduced-motion: reduce)').matches?600:1200)}
 splash.showModal();button.onclick=dismiss;splash.addEventListener('cancel',event=>{event.preventDefault();dismiss()});plant.addEventListener('load',schedule,{once:true});plant.addEventListener('error',()=>{const fallback=plantsForPaper()[0];if(plant.getAttribute('src')!==fallback.src){plant.src=fallback.src;plant.alt=fallback.alt}else dismiss()},{once:false});fallbackTimer=setTimeout(dismiss,2500);if(plant.complete){if(plant.naturalWidth)schedule();else dismiss()}
})();
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let classificationPage=document.body.dataset.page==='classification';
let originsPage=document.body.dataset.page==='origins';
let originsController=null,originsLoading=false,originPicker=null,originDraft=null;
const originMapModule=()=>import('/origin-map.js');
function renderOriginDraft(){const readout=$('#originLocationReadout');if(!readout)return;readout.textContent=originDraft?locationLabel(originDraft)+'\n'+originDraft.lat.toFixed(5)+', '+originDraft.lon.toFixed(5)+' · '+precisionLabels[originDraft.precision||'point']+(originDraft.featureType?'\n地物类别：'+originDraft.featureType:'')+(originDraft.source==='geonames'?'\n来源：GeoNames 地名参考点，非采集坐标':''):'尚未标注地图位置。原有产地文字会保留。';$('#clearOriginLocation').hidden=!originDraft;}
function renderOriginView(){if(!originsPage)return;if(originsController){originsController.update();return;}if(originsLoading)return;originsLoading=true;originMapModule().then(module=>{originsController=module.createOriginMap({root:$('#originMapPanel'),getPlants:data,canEdit:()=>Boolean(authState?.user),openPlant:openDetail,editPlant:id=>openEditor(records.find(p=>p.id===id)),api,isDemo:()=>$('#demo').checked});const id=new URL(location.href).searchParams.get('plant');if(id)originsController.focusPlant(data().find(p=>p.id===id));}).catch(()=>{$('#originMapPanel').textContent='地图加载失败，请刷新页面重试。';}).finally(()=>{originsLoading=false;});}
const plantStatuses=['生长中','需关注','休眠中','已赠出','已死亡'];
const dateFormat=new Intl.DateTimeFormat('en-CA'),priceFormat=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
const today=()=>dateFormat.format();
const money=v=>priceFormat.format(Number(v||0));
const taxonomyFields=['kingdom','division','className','order','tribe','section','series','species','identification','variety','form','infraspecific'];
const fields=[...taxonomyFields,'name','latin','number','sourceNumber','source','family','genus','description','origin','individualInfo','price','date','location','status','light','water','substrate','notes','lastWater','nextWater'];
const exampleData=[['龟背竹','Monstera deliciosa','天南星科','龟背竹属',128,'南向阳台','青山植物工作室','2026-09-12','生长中','叶片随成熟逐渐开裂，攀援生长，喜欢温暖湿润的环境。'],['水晶花烛','Anthurium crystallinum','天南星科','花烛属',268,'客厅窗边','雨林植物园','2026-09-05','生长中','深绿色心形叶片带有醒目的银白色叶脉。'],['二歧鹿角蕨','Platycerium bifurcatum','水龙骨科','鹿角蕨属',156,'北向窗台','蕨类研究所','2026-08-26','生长中','附生蕨类，具有盾状营养叶与分叉的孢子叶。'],['玉露','Haworthia cooperi','阿福花科','十二卷属',45,'书房窗边','小森多肉','2026-08-18','需关注','小型多肉植物，肉质叶片顶端具有透光的窗。'],['竹节秋海棠','Begonia maculata','秋海棠科','秋海棠属',68,'客厅窗边','青山植物工作室','2026-08-09','生长中','叶面点缀银白色斑点，叶背呈红色。'],['光辉蔓绿绒','Philodendron gloriosum','天南星科','喜林芋属',198,'南向阳台','雨林植物园','2026-07-22','生长中','匍匐型喜林芋，绒面心形叶片具有清晰的白色叶脉。']];
const examples=exampleData.map((a,i)=>({id:'demo-'+i,name:a[0],latin:a[1],family:a[2],genus:a[3],price:a[4],location:a[5],source:a[6],date:a[7],status:a[8],description:a[9],number:'PL-'+String(i+1).padStart(3,'0'),sourceNumber:'SRC-'+String(i+1).padStart(3,'0'),light:'明亮散射光',water:'根据介质干湿情况浇水',substrate:'根据品种选择透气介质',notes:'示例记录：来源、价格及养护信息仅用于展示。',lastWater:'',nextWater:'',photos:['/assets/'+a[1].replaceAll(' ','_')+'.jpg'],logs:[],demo:true}));
const demoOrigins=[{lat:19.4,lon:-96.8,countryCode:'MX',country:'墨西哥',state:'韦拉克鲁斯州',city:'',county:'',district:''},{lat:9.9,lon:-84.2,countryCode:'CR',country:'哥斯达黎加',state:'',city:'',county:'',district:''},{lat:-27.3,lon:153,countryCode:'AU',country:'澳大利亚',state:'昆士兰州',city:'',county:'',district:''},{lat:-33,lon:26.3,countryCode:'ZA',country:'南非',state:'东开普省',city:'',county:'',district:''},{lat:-22,lon:-42,countryCode:'BR',country:'巴西',state:'里约热内卢州',city:'',county:'',district:''},{lat:4.3,lon:-74.2,countryCode:'CO',country:'哥伦比亚',state:'',city:'',county:'',district:''}];
examples.forEach((p,i)=>{p.originLocation={...demoOrigins[i],precision:'region',source:'demo',label:'示例代表位置 · '+demoOrigins[i].country};p.origin='示例分布地区：'+demoOrigins[i].country;p.notes+='地图为示例代表位置，不是精确采集点。';});
let records=[],loading=true,section='all',tab='all',classification=null,view='grid',editing=null,photoDraft=[],logDraft=[],photoDateDraft={},photoCaptureDraft={},uploading=false,selected=null,deleteId=null,editingRevision=null,deleteRevision=null;
const collectionParams=new URL(location.href).searchParams;
if(!classificationPage){const requestedSection=collectionParams.get('section');if(['all','care','sources'].includes(requestedSection))section=requestedSection;}
let careDueOnly=collectionParams.get('due')==='1';
let taxonOpenEpoch=0,taxonomyDeleteEpoch=0,taxonomyDeleteDialog=null,taxonomyDeleteContext=null,taxonomyDeleting=false,taxonomyAssignDialog=null,taxonomyAssignContext=null,taxonomyAssignEpoch=0,taxonomyAssigning=false,taxonomyReparent=null,taxonomyMoveEpoch=0,taxonomyMoving=false,taxonomyRenderDeferred=false;
let selectedTaxonomySystem=new URL(location.href).searchParams.get('taxonomy')==='itis'?'itis':'apg4',taxonomyEditor=null;
let authState=null,taxa=[],taxonomyNodes=new Map(),taxonEditing=null,taxonReferences=[],referenceCaptureDates={},taxonUploading=false;

let syncEpoch=0,syncWrites=0,syncRunning=false,autoDemo=false,archiveVersion=null,loadRequest=0;
const syncChannel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('leaf-archive-cloud'):null;
const data=()=>$('#demo').checked?examples:records;
const isDue=(p,date=today())=>p.nextWater&&p.nextWater<=date&&!['已赠出','已死亡'].includes(p.status);
const needsCare=(p,date)=>Boolean(isDue(p,date)||p.status==='需关注');
const toast=t=>{const e=$('#toast');e.textContent=t;e.style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>e.style.display='none',3000)};
function syncStatus(text){$('#cloudSync').textContent=text;}
async function api(url,options={}){
 const write=(url.startsWith('/api/plants')||url.startsWith('/api/taxa')||url.startsWith('/api/taxonomy/'))&&options.method&&options.method!=='GET';
 if(write){syncWrites++;syncEpoch++;archiveVersion=null;syncStatus('正在保存到云端…');}
 const epoch=syncEpoch;
 try{
  const r=await fetch(url,{cache:'no-store',...(!options.method||options.method==='GET'?{signal:AbortSignal.timeout(20000)}:{}),...options});let d;try{d=await r.json()}catch{throw new Error('服务暂时不可用，请稍后重试。')}
  if(!r.ok){if(r.status===401&&epoch===syncEpoch){syncEpoch++;clearPrivateView();}throw new Error(d.error||'操作未完成');}
  if(write){syncChannel?.postMessage({type:'changed'});syncStatus('已保存到云端');}
  return d;
 }catch(error){if(write)syncStatus('保存未完成，请重试');throw error;}
 finally{if(write){syncWrites--;syncEpoch++;}}
}
function modal(id){$('#'+id).showModal()}
function close(id){$('#'+id).close()}

let uploadPhotoViewer=null;
function uploadPhotoMarkup(url,alt){return '<img class="upload-preview-image" role="button" tabindex="0" src="'+escape(url)+'" alt="'+escape(alt)+'" aria-label="放大预览：'+escape(alt)+'" loading="lazy" decoding="async">'}
function previewUploadedPhoto(thumbnail){
 if(!uploadPhotoViewer){
  uploadPhotoViewer=document.createElement('dialog');uploadPhotoViewer.id='uploadPhotoViewer';uploadPhotoViewer.className='upload-photo-viewer';uploadPhotoViewer.setAttribute('aria-labelledby','uploadPhotoViewerTitle');
  uploadPhotoViewer.innerHTML='<div class="upload-photo-heading"><h2 id="uploadPhotoViewerTitle">照片预览</h2><button type="button" class="secondary" autofocus data-close-upload-preview>关闭预览</button></div><div class="upload-photo-stage"><img alt="放大的照片预览" decoding="async"></div><p class="upload-photo-caption"></p><p class="upload-photo-status" role="status"></p>';
  document.body.append(uploadPhotoViewer);
  uploadPhotoViewer.querySelector('[data-close-upload-preview]').onclick=()=>uploadPhotoViewer.close();
  uploadPhotoViewer.addEventListener('click',event=>{if(event.target===uploadPhotoViewer)uploadPhotoViewer.close()});
  uploadPhotoViewer.addEventListener('close',()=>{uploadPhotoViewer.querySelector('img').removeAttribute('src');uploadPhotoViewer.querySelector('.upload-photo-caption').textContent='';uploadPhotoViewer.querySelector('.upload-photo-status').textContent=''});
 }
 const image=uploadPhotoViewer.querySelector('img'),status=uploadPhotoViewer.querySelector('.upload-photo-status');
 status.textContent='正在加载原图…';image.onload=()=>{status.textContent=''};image.onerror=()=>{status.textContent='图片暂时无法加载，请关闭后重试。'};
 image.alt=thumbnail.alt;image.src=thumbnail.getAttribute('src');
 uploadPhotoViewer.querySelector('.upload-photo-caption').textContent=thumbnail.parentElement.querySelector('.photo-capture-date')?.textContent||'';
 if(!uploadPhotoViewer.open)uploadPhotoViewer.showModal();
}
document.addEventListener('click',event=>{const image=event.target instanceof Element?event.target.closest('.upload-preview-image'):null;if(image){event.preventDefault();previewUploadedPhoto(image)}});
document.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&event.target instanceof Element&&event.target.matches('.upload-preview-image')){event.preventDefault();previewUploadedPhoto(event.target)}});

function formatHeaderDate(){
 const now=new Date(),weeks=['日','一','二','三','四','五','六'];
 return (now.getMonth()+1)+' 月 '+now.getDate()+' 日 · 星期'+weeks[now.getDay()]+' · '+greetingPeriod();
}
function recentCareCounts(plants){
 const counts=[0,0,0,0,0,0,0],now=new Date();now.setHours(0,0,0,0);
 const keys=[];
 for(let i=6;i>=0;i--){const d=new Date(now);d.setDate(now.getDate()-i);keys.push(dateFormat.format(d))}
 for(const p of plants){
  let lastWaterLogged=false;
  for(const log of (p.logs||[])){
   if(!log)continue;
   if(log.type==='浇水'&&log.date===p.lastWater)lastWaterLogged=true;
   const index=keys.indexOf(log.date);
   if(index>=0)counts[index]++;
  }
  const lastWaterIndex=keys.indexOf(p.lastWater);
  if(!lastWaterLogged&&lastWaterIndex>=0)counts[lastWaterIndex]++;
 }
 return counts;
}
function openCollectionSection(nextSection,onlyDue=false){
 if(classificationPage||originsPage||onlyDue){
  const url=new URL('/collection',location.href);
  url.searchParams.set('section',nextSection);
  if(onlyDue)url.searchParams.set('due','1');
  if(classificationPage||originsPage){
   void archiveShell.navigate(url.href);
   return;
  }
  history.replaceState(null,'',url);
 }
 section=nextSection;
 careDueOnly=Boolean(onlyDue);
 if(!onlyDue&&collectionParams.has('due')){
  const url=new URL(location.href);
  url.searchParams.delete('due');
  url.searchParams.set('section',nextSection);
  history.replaceState(null,'',url);
  collectionParams.delete('due');
 }
 render();
}
function renderStats(){
 const d=data(),date=today(),careCount=d.filter(p=>needsCare(p,date)).length;
 $('#statTotal').innerHTML=d.length+'<small>株</small>';
 $('#statFamilies').innerHTML=new Set(d.map(x=>x.family).filter(Boolean)).size+'<small>科</small>';
 $('#statPrice').innerHTML='¥ '+money(d.reduce((s,p)=>s+Number(p.price||0),0))+'<small>CNY</small>';
 $('#statCare').innerHTML=careCount+'<small>株</small>';
 const careBox=$('#statCare').parentElement;if(careBox){careBox.dataset.due=String(careCount>0);careBox.classList.add('stat-action');careBox.title='点击查看待养护植物';careBox.onclick=()=>openCollectionSection('care',true)}
 const totalBox=$('#statTotal').parentElement;if(totalBox){totalBox.classList.add('stat-action');totalBox.title='点击查看全部植物';totalBox.onclick=()=>openCollectionSection('all')}
 const famBox=$('#statFamilies').parentElement;if(famBox){famBox.classList.add('stat-action');famBox.title='前往分类树查看';famBox.onclick=()=>{if(!classificationPage)void archiveShell.navigate('/classification')}}
 const statsBar=$('.stats');
 if(statsBar&&!classificationPage&&!originsPage){
  let rhythm=statsBar.querySelector('.garden-rhythm');
  if(!rhythm){rhythm=document.createElement('aside');rhythm.className='garden-rhythm';statsBar.append(rhythm)}
  const counts=recentCareCounts(d);
  rhythm.innerHTML='<span>本周照料节律</span><span class="rhythm-dots" aria-hidden="true">'+counts.map(n=>'<i class="'+(n>=3?'l3':n===2?'l2':n===1?'l1':'')+'"></i>').join('')+'</span>';
 }
 $('#navcount').textContent=records.length;$('#allCount').textContent=d.length;$('#demoLabel').hidden=!$('#demo').checked;
}
function renderTree(){
 if(taxonomyReparent?.dragging){taxonomyRenderDeferred=true;return}taxonomyRenderDeferred=false;
 const q=$('#search').value.trim().toLowerCase();
 const tree=buildTree(data(),$('#demo').checked?[]:taxa,selectedTaxonomySystem);taxonomyNodes=tree.nodes;
 $('#resultCount').textContent=loading?'正在读取分类…':'共 '+tree.nodes.size+' 个分类 · '+data().length+' 株植物';
 if(loading){$('#tree').innerHTML='<p class="classification-empty">正在读取植物分类…</p>';return;}
 const matches=n=>[...n.path.map(partLabel),rankInfo(n.rank).label,rankInfo(n.rank).latin,...n.plants.flatMap(p=>[p.name,p.latin,p.number])].join(' ').toLowerCase().includes(q);
 const visibility=new Map();
 function visible(n){
  if(!q)return true;
  if(!visibility.has(n))visibility.set(n,matches(n)||n.children.some(visible));
  return visibility.get(n);
 }
 const markup=n=>{
  const rank=rankInfo(n.rank),key=escape(n.key),editable=authState?.user&&!$('#demo').checked,children=n.children.filter(visible);
  return '<li class="taxonomy-branch"><details class="taxon-node" data-has-branches="'+String(children.length>0)+'" data-key="'+key+'" open><summary><span class="rank-badge">'+rank.label+'</span>'+(editable?'<button type="button" class="taxonomy-node-drag" data-tax-drag="'+key+'" aria-label="拖动整理'+escape(partLabel(n))+'" title="拖到其他节点下；键盘可打开分类编辑">↔ 拖动</button>':'')+'<strong>'+escape(partLabel(n))+'</strong><small>'+rank.latin+'</small></summary><div class="taxon-body">'+
   (editable?'<div class="taxon-actions"><button type="button" data-tax-edit="'+key+'">编辑分类</button><button type="button" data-tax-join="'+key+'">加入植物</button><button type="button" class="danger-text" data-tax-delete="'+key+'">删除分类</button>'+(childRanks(n.path,selectedTaxonomySystem).length?'<button type="button" data-child="'+key+'">＋ 添加下级</button>':'')+(referenceRank(n.rank)?'<button type="button" data-reference="'+key+'">参考图 · '+n.references.length+'</button>':'')+'</div>':'')+
   (n.references.length?'<div class="taxon-gallery">'+n.references.map(url=>'<a href="'+escape(url)+'" target="_blank" rel="noopener">'+uploadPhotoMarkup(url,partLabel(n)+'参考图')+'</a>').join('')+'</div>':'')+
   n.plants.map(p=>'<button class="taxonomy-plant" data-id="'+escape(p.id)+'"><span><strong>'+escape(p.name)+'</strong><i>'+escape(p.latin)+'</i></span><small>'+escape(p.number)+'</small></button>').join('')+
   '</div></details>'+(children.length?'<ul class="taxonomy-children">'+children.map(markup).join('')+'</ul>':'')+'</li>';
 };
 const openKeys=new Map($$('#tree details').map(d=>[d.dataset.key,d.open]));
 const roots=tree.roots.filter(visible);
 $('#tree').innerHTML=(roots.length?'<ul class="taxonomy-roots">'+roots.map(markup).join('')+'</ul>':'')||'<p class="classification-empty">'+(q?'没有找到匹配的分类或植物。':'还没有分类。点击“添加分类”建立分类树，或新增植物填写分类信息。')+'</p>';
 applyTaxonomyZoom();
 if(!q)$$('#tree details').forEach(d=>{if(openKeys.has(d.dataset.key))d.open=openKeys.get(d.dataset.key)});
 const unclassified=data().filter(p=>!plantPath(p,selectedTaxonomySystem).length&&(!q||[p.name,p.latin,p.number].join(' ').toLowerCase().includes(q)));
 if(unclassified.length)$('#tree').insertAdjacentHTML('beforeend','<section class="unclassified-plants"><h3>未分类植物 · '+unclassified.length+' 株</h3><p>档案与照片仍保留。编辑植物的分类字段后，可重新归类。</p>'+unclassified.map(p=>'<button class="taxonomy-plant" data-id="'+escape(p.id)+'"><span><strong>'+escape(p.name)+'</strong><i>'+escape(p.latin)+'</i></span><small>'+escape(p.number)+'</small></button><button type="button" data-reclassify="'+escape(p.id)+'">重新归类</button>').join('')+'</section>');
 bindCards();
 $$('[data-tax-edit]').forEach(b=>b.onclick=()=>openTaxon([],taxonomyNodes.get(b.dataset.taxEdit)));
 $$('[data-tax-drag]').forEach(b=>b.onclick=event=>{event.preventDefault();event.stopPropagation();if(event.detail===0&&!taxonUploading)openTaxon([],taxonomyNodes.get(b.dataset.taxDrag))});
 $$('[data-tax-join]').forEach(b=>b.onclick=()=>openTaxonomyAssignment(null,taxonomyNodes.get(b.dataset.taxJoin)));
 $$('[data-tax-delete]').forEach(b=>b.onclick=()=>deleteTaxonomyNode(taxonomyNodes.get(b.dataset.taxDelete)));
 $$('[data-reclassify]').forEach(b=>b.onclick=()=>openTaxonomyAssignment(records.find(p=>p.id===b.dataset.reclassify)));
 $$('[data-child]').forEach(b=>b.onclick=()=>openTaxon(taxonomyNodes.get(b.dataset.child).path));
 $$('[data-reference]').forEach(b=>b.onclick=()=>openTaxon([],taxonomyNodes.get(b.dataset.reference)));
}

let taxonomyZoom=1;
function applyTaxonomyZoom(){const roots=$('#tree')?.querySelector('.taxonomy-roots');if(roots)roots.style.zoom=String(taxonomyZoom);if($('#taxonomyZoomLabel'))$('#taxonomyZoomLabel').textContent=Math.round(taxonomyZoom*100)+'%'}
function changeTaxonomyZoom(value){const canvas=$('#tree'),old=taxonomyZoom,x=(canvas.scrollLeft+canvas.clientWidth/2)/old,y=(canvas.scrollTop+canvas.clientHeight/2)/old;taxonomyZoom=Math.min(1.6,Math.max(.2,value));applyTaxonomyZoom();canvas.scrollLeft=x*taxonomyZoom-canvas.clientWidth/2;canvas.scrollTop=y*taxonomyZoom-canvas.clientHeight/2}
function installTaxonomyCanvas(){
 const canvas=$('#tree');canvas.classList.add('taxonomy-canvas');canvas.tabIndex=0;canvas.setAttribute('role','region');canvas.setAttribute('aria-label','分类分支画布，可横向和纵向滑动');
 const tools=document.createElement('div');tools.className='taxonomy-canvas-tools';tools.innerHTML='<button type="button" id="taxonomyZoomOut" aria-label="缩小分类树">−</button><span id="taxonomyZoomLabel" aria-live="polite">100%</span><button type="button" id="taxonomyZoomIn" aria-label="放大分类树">＋</button><button type="button" id="taxonomyFitView">适应画布</button><button type="button" id="taxonomyResetView">重置视图</button><small>拖动画布或滑动查看分支；点击节点标题折叠。</small>';canvas.before(tools);
 $('#taxonomyFitView').onclick=()=>{const roots=canvas.querySelector('.taxonomy-roots');if(!roots)return;const box=roots.getBoundingClientRect(),padding=innerWidth<=620?40:64;const factor=Math.min((canvas.clientWidth-padding)/(box.width/taxonomyZoom),(canvas.clientHeight-padding)/(box.height/taxonomyZoom),1);changeTaxonomyZoom(factor);canvas.scrollTo({left:0,top:0})};
 $('#taxonomyZoomOut').onclick=()=>changeTaxonomyZoom(taxonomyZoom-.1);$('#taxonomyZoomIn').onclick=()=>changeTaxonomyZoom(taxonomyZoom+.1);$('#taxonomyResetView').onclick=()=>{taxonomyZoom=1;applyTaxonomyZoom();canvas.scrollTo({left:0,top:0})};
 let drag=null;canvas.addEventListener('pointerdown',event=>{if(event.pointerType!=='mouse'||event.button!==0||event.target.closest('details,button,a,input,select,label'))return;drag={x:event.clientX,y:event.clientY,left:canvas.scrollLeft,top:canvas.scrollTop,id:event.pointerId};canvas.setPointerCapture(event.pointerId);canvas.dataset.dragging='true'});
 canvas.addEventListener('pointermove',event=>{if(!drag)return;canvas.scrollLeft=drag.left-(event.clientX-drag.x);canvas.scrollTop=drag.top-(event.clientY-drag.y);event.preventDefault()});
 const stop=()=>{drag=null;delete canvas.dataset.dragging};canvas.addEventListener('pointerup',stop);canvas.addEventListener('pointercancel',stop);canvas.addEventListener('lostpointercapture',stop);
}
function renderOptions(){const values=f=>[...new Set(records.map(p=>p[f]).filter(Boolean))];for(const [f,id]of[['family','families'],['genus','genera'],['source','sources'],['location','locations']])$('#'+id).innerHTML=values(f).map(x=>'<option value="'+escape(x)+'">').join('');const old=$('#locationFilter').value;const locations=[...new Set(data().map(x=>x.location).filter(Boolean))];$('#locationFilter').innerHTML='<option value="">所有位置</option>'+locations.map(x=>'<option>'+escape(x)+'</option>').join('');if(locations.includes(old))$('#locationFilter').value=old}
function filtered(date){const q=$('#search').value.trim().toLowerCase(),loc=$('#locationFilter').value;let d=data().filter(p=>(!q||[p.name,p.latin,p.number,p.source,p.sourceNumber,p.description,p.origin,p.individualInfo,p.family,p.genus].join(' ').toLowerCase().includes(q))&&(!loc||p.location===loc)&&(!classification||(p.family||'未分类')===classification.family&&(!classification.genus||(p.genus||'未填写属')===classification.genus))&&(tab!=='healthy'||p.status==='生长中')&&(tab!=='attention'||p.status==='需关注'||isDue(p,date)));const sort=$('#sort').value;return d.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'zh'):sort==='price'?Number(b.price||0)-Number(a.price||0):(b.date||'').localeCompare(a.date||''))}
function photo(p,cls=''){if(p.photos?.[0])return '<img class="'+cls+'" src="'+escape(p.photos[0])+'" alt="'+escape(p.name)+'" loading="lazy" decoding="async">';const seed=p.id||p.name;const art=pickBotanicalArt(seed);return '<div class="photo-empty"><img class="photo-empty-art" data-art-seed="'+escape(seed)+'" data-art-alt="none" src="'+art.src+'" alt="" loading="lazy" decoding="async"><div>等它抽出新叶时，拍一张留档吧</div></div>'}
function empty(title,text,seed='garden'){const art=pickBotanicalArt(seed);return '<div class="empty"><img class="empty-art" data-art-seed="'+escape(seed)+'" src="'+art.src+'" alt="'+escape(art.alt)+'" loading="lazy" decoding="async"><h2>'+title+'</h2><p>'+text+'</p>'+(!records.length&&!$('#demo').checked?'<button class="primary" id="firstPlant">＋ 新增第一株植物</button>':'')+'</div>'}
function renderContent(){if(originsPage){renderOriginView();return}if(classificationPage){renderTree();return}const date=today(),d=filtered(date);$('#resultCount').textContent=loading?'正在读取档案…':'共 '+d.length+' 株植物';if(loading){$('#content').innerHTML=empty('正在打开你的花园','读取植物档案中…','loading');return}if(section==='sources'){const map=Object.create(null);for(const p of d){const s=p.source||'未填写来源';(map[s]??=[]).push(p)}$('#resultCount').textContent='共 '+Object.keys(map).length+' 个来源';$('#content').innerHTML=Object.entries(map).map(([s,plants])=>'<article class="source-row"><div><h3>'+escape(s)+'</h3><p>'+plants.length+' 株植物 · 购入总额 ¥ '+money(plants.reduce((sum,p)=>sum+Number(p.price||0),0))+'</p></div><button class="secondary" data-source="'+escape(s)+'">查看植物</button></article>').join('')||empty('还没有购入来源','新增植物时，记录它来自哪里。','sources');for(const b of $$('[data-source]'))b.onclick=()=>{section='all';classification=null;$('#search').value=b.dataset.source==='未填写来源'?'':b.dataset.source;render()};return}
if(section==='care'){const care=d.filter(p=>!['已赠出','已死亡'].includes(p.status)&&(!careDueOnly||needsCare(p,date))).sort((a,b)=>Number(needsCare(b,date))-Number(needsCare(a,date))||(a.nextWater||'9999').localeCompare(b.nextWater||'9999'));$('#resultCount').textContent='共 '+care.length+(careDueOnly?' 株待养护植物':' 株植物');const canQuickWater=Boolean(authState?.user&&!$('#demo').checked);$('#content').innerHTML=care.map(p=>'<article class="care-row"><div><h3>'+escape(p.name)+' <span class="pill">'+escape(p.number)+'</span></h3><p class="'+(isDue(p,date)?'due':'')+'">'+(p.nextWater?'下次养护：'+escape(p.nextWater)+(isDue(p,date)?' · 已到期':''):'尚未设置养护日期')+' · '+escape(p.location||'未设置位置')+(p.lastWater===date?' · 今天已浇水':'')+'</p></div><div class="care-actions">'+(canQuickWater&&p.lastWater!==date?'<button type="button" class="primary care-water-quick" data-water-id="'+escape(p.id)+'">今日已浇水</button>':'')+'<button type="button" class="secondary" data-id="'+escape(p.id)+'">记录养护</button></div></article>').join('')||(careDueOnly?empty('暂无待养护植物','可在养护记录中查看所有植物。','care'):empty('暂无养护记录','在植物档案中添加养护日期与生长记录。','care'));for(const b of $$('[data-water-id]'))b.onclick=async()=>{const target=records.find(x=>x.id===b.dataset.waterId);if(!target||growthBusy)return;b.disabled=true;await waterPlantToday(target,{reopenDetail:false});};bindCards();return}
if(!d.length){$('#content').innerHTML=empty(data().length?'没有找到匹配的植物':'你的花园，从第一株开始',data().length?'试试其他关键词，或清除分类与位置筛选。':'点击“新增植物”，导入照片并建立第一份档案。',data().length?'no-match':'first-plant');$('#firstPlant')?.addEventListener('click',()=>openEditor());return}
if(view==='grid'){$('#content').innerHTML='<div class="cards">'+d.map(p=>'<article class="plant-card" tabindex="0" role="button" aria-label="查看'+escape(p.name)+'档案" data-id="'+escape(p.id)+'"><div class="card-photo">'+photo(p)+'<span class="badge '+((p.status==='需关注'||isDue(p,date))?'attention':'')+'">'+escape(p.status||'生长中')+'</span><span class="photo-number">'+escape(p.number)+'</span></div><div class="card-body"><div class="card-top"><h2>'+escape(p.name)+'</h2><span class="card-family">'+escape(p.family||'未分类')+'</span></div><div class="latin">'+escape(p.latin||'尚未填写学名')+'</div><div class="card-meta"><span>⌖ '+escape(p.location||'未设置位置')+'</span><strong>'+(p.price===''?'未记录价格':'¥ '+money(p.price))+'</strong></div><div class="card-bottom"><span>'+escape(p.source||'未填写来源')+'</span><span>'+escape(companionshipLabel(p,date))+'</span></div></div></article>').join('')+'</div>'}else{$('#content').innerHTML='<div class="table-wrap"><table><thead><tr><th>植物</th><th>收藏编号</th><th>科 / 属</th><th>来源 / 来源编号</th><th>产地</th><th>位置</th><th>价格</th><th>状态</th></tr></thead><tbody>'+d.map(p=>'<tr tabindex="0" data-id="'+escape(p.id)+'"><td>'+escape(p.name)+'<small><i>'+escape(p.latin)+'</i></small></td><td>'+escape(p.number)+'</td><td>'+escape(p.family||'未分类')+'<small>'+escape(p.genus)+'</small></td><td>'+escape(p.source||'未填写')+'<small>'+escape(p.sourceNumber)+'</small></td><td>'+escape(p.origin||'未填写')+'</td><td>'+escape(p.location)+'</td><td>¥ '+money(p.price)+'</td><td>'+escape(p.status)+'</td></tr>').join('')+'</tbody></table></div>'}bindCards()}
function bindCards(){for(const el of $$('[data-id]')){el.onclick=()=>openDetail(el.dataset.id);el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openDetail(el.dataset.id)}}}}
function render(){renderStats();$('#filterLabel').textContent=section==='care'&&careDueOnly?'只看待养护':'';renderOptions();for(const n of $$('.nav'))n.classList.toggle('active',!classificationPage&&!originsPage&&n.dataset.section===section);$('[data-page-link=classification]').classList.toggle('active',classificationPage);$('[data-page-link=origins]').classList.toggle('active',originsPage);const title=originsPage?'产地地图':classificationPage?'分类树':{all:'植物收藏',care:'养护记录',sources:'购入来源'}[section];$('#pageTitle').textContent=title;$('#crumb').textContent=title;const banner=$('.collection-banner');if(banner){let dateEl=banner.querySelector('.banner-date');if(!dateEl){dateEl=document.createElement('div');dateEl.className='banner-date';banner.firstElementChild?.prepend(dateEl)}dateEl.textContent=formatHeaderDate();if(!banner.querySelector('.banner-art')&&$('#newPlant')){const right=document.createElement('div');right.className='banner-right';const seed=today();const art=pickBotanicalArt(seed);const img=document.createElement('img');img.className='banner-art';img.dataset.artSeed=seed;img.dataset.artAlt='none';img.src=art.src;img.alt='';img.loading='lazy';$('#newPlant').before(right);right.append(img,$('#newPlant'))}}const date=today(),dueCount=data().filter(p=>isDue(p,date)||p.status==='需关注').length;const greeting=greetingPeriod();const collectionSub=loading?'正在推开你的花园门…':!data().length?greeting+'，种下并记录你的第一株植物吧。':dueCount?greeting+'，今天有 '+dueCount+' 株植物该看看盆土与叶片了。':greeting+'，花园状态不错，'+data().length+' 株植物都在安稳生长。';$('#pageSubtitle').textContent=originsPage?'从世界到城市与区县，查看植物的原生地。':classificationPage?'从界到种及种下分类，整理参考图与植物档案。':{all:collectionSub,care:'记下浇水、换盆与新叶，照顾每一个生长阶段。',sources:'把植物的来处，留在它的档案里。'}[section];renderContent()}
function clearPrivateView(){
 archiveVersion=null;
 closeTaxonomyChoices();taxonomyReparent?.cancel();resetTaxonomyMove();resetTaxonomyDelete();resetTaxonomyAssignment();taxonomyEditor?.open(null);records=[];taxa=[];selected=null;editing=null;photoDraft=[];logDraft=[];photoDateDraft={};photoCaptureDraft={};originDraft=null;originsController?.reset();
 for(const id of ['uploadPhotoViewer','collectionPhotoDialog','editor','detail','confirm','taxonEditor','originPicker'])if($('#'+id)?.open)close(id);
 $('#demo').checked=true;render();
}
function showAccount(state){
 authState=state;const user=state.user;
 $('#accountName').textContent=user?user.nickname:'未登录';
 let downloads=$('#migrationDownloadLink');if(state.migrationDownloads){if(!downloads){downloads=document.createElement('a');downloads.id='migrationDownloadLink';downloads.className='export';downloads.href='/migration-downloads';downloads.textContent='迁移文件下载';$('#export').before(downloads)}}else downloads?.remove();
 $('#wechatLogin').hidden=true;$('#logout').hidden=!user;if($('#deleteAccount'))$('#deleteAccount').hidden=!user;
 $('#newPlant').disabled=!user;if($('#newTaxon'))$('#newTaxon').disabled=!user;
 const notice=$('#authNotice');notice.hidden=Boolean(user);
 if(!user){
  notice.textContent='登录后查看自己的植物档案。你也可以先浏览示例。';
  if(state.legacyLogin)notice.innerHTML+=' <a href="/auth/sites">原网站账号登录</a>';
  if(state.passwordLogin)notice.innerHTML+=' <a href="/auth/local">账号密码登录</a>';
  $('#wechatLogin').disabled=true;
 }
}
async function load(){
 const request=++loadRequest,epoch=syncEpoch;
 try{
  const state=await api('/api/auth');if(epoch!==syncEpoch||request!==loadRequest)return;$('#error').hidden=true;
  if(state.user){const loaded=await Promise.all([api('/api/plants'),classificationPage?api('/api/taxa'):api('/api/taxa').catch(()=>null)]);if(epoch!==syncEpoch||request!==loadRequest)return;showAccount(state);records=loaded[0];if(loaded[1]){taxa=loaded[1];archiveVersion=state.archiveVersion??null;}autoDemo=false;$('#demo').checked=false;syncStatus('云端已同步');}
  else{showAccount(state);clearPrivateView();autoDemo=false;syncStatus('登录后同步个人档案');}
 }catch(e){if(request!==loadRequest)return;syncStatus('未连接云端');$('#error').hidden=false;$('#error').textContent=e.message;$('#demo').checked=true;}
 if(originsPage&&new URL(location.href).searchParams.get('demo')==='1')$('#demo').checked=true;loading=false;render();
 const login=new URL(location.href).searchParams.get('login');
 if(login){toast(login==='not-configured'?'微信登录暂未开放':'微信授权未完成，请重新登录');const url=new URL(location.href);url.searchParams.delete('login');history.replaceState(null,'',url);}
}
$('#wechatLogin').onclick=()=>{
 const modes=authState?.wechat;if(!modes)return;
 const insideWechat=/MicroMessenger/i.test(navigator.userAgent);
 const mode=insideWechat&&modes.mp?'mp':modes.web?'web':'mp';
 if(mode==='mp'&&!insideWechat){toast('请在微信中打开本网站，再点击微信登录');return;}
 location.href='/auth/wechat?mode='+mode;
};
$('#logout').onclick=async()=>{
 if(uploading||taxonUploading||growthBusy||$('#editor').open||$('#taxonEditor')?.open){toast('请先保存或关闭编辑，再退出登录');return;}
 try{await api('/api/auth/logout',{method:'POST'});syncEpoch++;clearPrivateView();syncChannel?.postMessage({type:'auth-changed'});await load();}catch(error){toast(error.message);}
};
function renderPhotos(){
 $('#photoPreview').innerHTML=photoDraft.map((url,i)=>'<div>'+uploadPhotoMarkup(url,'已导入的植物照片')+'<button type="button" data-remove-photo="'+i+'" aria-label="移除第'+(i+1)+'张照片">×</button><small class="photo-capture-date">'+escape(photoCaptureDraft[url]|| (photoDateDraft[url]?'已保存照片日期：'+photoDateDraft[url]:'未读取到拍摄日期，可手动填写'))+'</small><label>照片日期<input type="date" data-photo-date="'+i+'" value="'+escape(photoDateDraft[url]||'')+'" aria-label="第'+(i+1)+'张照片的拍摄日期"></label></div>').join('');
 for(const b of $$('[data-remove-photo]'))b.onclick=()=>{if(uploading)return;delete photoCaptureDraft[photoDraft[Number(b.dataset.removePhoto)]];delete photoDateDraft[photoDraft[Number(b.dataset.removePhoto)]];photoDraft.splice(Number(b.dataset.removePhoto),1);renderPhotos()};
 for(const input of $$('[data-photo-date]'))input.onchange=()=>{photoDateDraft[photoDraft[Number(input.dataset.photoDate)]]=input.value};
}
function openEditor(p=null,taxonomySystemKey=selectedTaxonomySystem){if(!authState?.user){toast('请先登录，再建立自己的植物档案');return;}editingRevision=p?._revision||'legacy';editing=p?.demo?null:p?.id||null;$('#plantForm').reset();$('#formError').textContent='';$('#uploadStatus').textContent='';$('#editorTitle').textContent=editing?'编辑植物档案':p?.demo?'用此示例新建档案':'新增植物';for(const f of fields)$('#plantForm').elements[f].value=(f==='identification'?(p?.[f]||'species'):p?.[f])??(f==='identification'?'species':f==='status'?'生长中':f==='date'?today():'');if(!p){let n=records.length+1;while(records.some(x=>x.number==='PL-'+String(n).padStart(3,'0')))n++;$('#plantForm').elements.number.value='PL-'+String(n).padStart(3,'0')}updateIdentification();photoDraft=[...(p?.photos||[])];logDraft=[...(p?.logs||[])];photoDateDraft={...(p?.photoDates||{})};photoCaptureDraft={};originDraft=p?.originLocation?structuredClone(p.originLocation):null;renderOriginDraft();renderPhotos();ensureTaxonomyEditor().open(p,taxonomySystemKey);modal('editor')}
$('#photos').onchange=async e=>{const files=[...e.target.files];e.target.value='';if(photoDraft.length+files.length>12){$('#uploadStatus').textContent='每份档案最多添加 12 张照片。';return}uploading=true;$('#savePlant').disabled=true;$('#photos').disabled=true;for(let i=0;i<files.length;i++){const file=files[i];$('#uploadStatus').textContent='正在导入 '+(i+1)+' / '+files.length+' 张照片…';try{if(file.size>20*1024*1024)throw new Error('图片超过 20 MB：'+file.name);const captureDate=await readPhotoDate(file);const f=new FormData();f.append('file',file);const d=await api('/api/images',{method:'POST',body:f});photoDraft.push(d.url);photoCaptureDraft[d.url]=captureDate?'拍摄日期：'+captureDate:'未读取到拍摄日期，可手动填写';if(captureDate)photoDateDraft[d.url]=captureDate;renderPhotos()}catch(err){$('#uploadStatus').textContent=err.message;break}}uploading=false;$('#savePlant').disabled=false;$('#photos').disabled=false;if(photoDraft.length&&$('#uploadStatus').textContent.startsWith('正在'))$('#uploadStatus').textContent='照片已导入，保存档案后完成。'};
$('#plantForm').onsubmit=async e=>{e.preventDefault();if(uploading)return;const form=$('#plantForm');const p=Object.fromEntries(fields.map(f=>[f,form.elements[f].value]));p.taxonomyDetached=Boolean(records.find(r=>r.id===editing)?.taxonomyDetached)&&![...taxonomyFields.filter(f=>f!=='identification'),'family','genus'].some(f=>p[f]?.trim());if(['unresolved','hybrid'].includes(p.identification)){p.variety='';p.form='';p.infraspecific=''}else if(['aff','cf'].includes(p.identification)){p.variety='';p.form=''}else p.infraspecific='';try{p.taxonomyPaths=taxonomyEditor.getPaths();Object.assign(p,syncFlatClassification(p));p.taxonomyDetached=false}catch(error){$('#formError').textContent=error.message;return}p.photos=photoDraft;p.logs=logDraft;p.photoDates=photoDateDraft;p.originLocation=originDraft;$('#savePlant').disabled=true;$('#savePlant').textContent='正在保存…';try{const saved=await api('/api/plants'+(editing?'/'+editing:''),{method:editing?'PUT':'POST',headers:{'Content-Type':'application/json',...(editing?{'If-Match':'"'+editingRevision+'"'}:{})},body:JSON.stringify(p)});if(editing)records=records.map(x=>x.id===editing?saved:x);else records.unshift(saved);$('#demo').checked=false;autoDemo=false;classification=null;$('#search').value='';$('#locationFilter').value='';tab='all';$$('[data-tab]').forEach(b=>b.classList.toggle('selected',b.dataset.tab==='all'));render();close('editor');if($('#detail').open){close('detail');openDetail(saved.id)}toast('植物档案已保存')}catch(err){$('#formError').textContent=err.message}finally{$('#savePlant').disabled=false;$('#savePlant').textContent='保存档案'}};

function detailFields(pairs){
 const rows=pairs.filter(([,v])=>v!=null&&String(v).trim());
 return rows.length?'<dl class="detail-fields">'+rows.map(([k,v])=>'<div><dt>'+escape(k)+'</dt><dd>'+escape(String(v))+'</dd></div>').join('')+'</dl>':'';
}
function detailPath(p,key){
 const path=plantPath(p,key);
 if(!path.length||p.demo)return path;
 // 仅沿同一体系的完整上级路径取回分类树补录的译名。
 const prefixes=new Map(path.map((_,i)=>[pathKey(path.slice(0,i+1)),i]));
 const result=path.slice();
 for(const taxon of taxa){
  if(taxonomySystem(taxon.system)!==key)continue;
  const index=prefixes.get(pathKey(taxon.path));
  if(index===undefined)continue;
  const node=taxon.path.at(-1),part=path[index];
  result[index]={...part,nameZh:node.nameZh||part.nameZh,nameEn:node.nameEn||part.nameEn};
 }
 return result;
}
function detailInformation(p,pairs){
 const paths=taxonomySystems.map(({key,label})=>({key,label,path:detailPath(p,key)}));
 const current=paths.find(s=>s.key===selectedTaxonomySystem&&s.path.length)||paths.find(s=>s.path.length);
 const core=pairs.filter(([key])=>['收藏编号','购入价格','产地','生长状态','摆放位置','下次养护'].includes(key));
 for(const node of current?.path||[])if(['family','genus'].includes(node.rank))core.push([rankInfo(node.rank).label,partLabel(node)]);
 const classification=paths.map(({key,label,path})=>{
  const title=label+(key==='apg4'&&!p.taxonomyPaths?'（历史录入，未经校对）':'');
  return '<h3>'+title+'</h3>'+(detailFields(path.map(node=>[rankInfo(node.rank).label,partLabel(node)]))||'<p>暂未归类</p>');
 }).join('');
 return '<div class="detail-switch" role="group" aria-label="档案信息">'+
  '<button type="button" aria-pressed="true" aria-controls="detailBrief">简洁信息</button>'+
  '<button type="button" aria-pressed="false" aria-controls="detailFull">详细信息</button></div>'+
  '<section id="detailBrief">'+(detailFields(core)||'<p>暂无基本信息</p>')+'</section>'+
  '<section id="detailFull" hidden>'+detailFields(pairs)+classification+'</section>';
}
function bindDetailInformation(){
 const buttons=$$('.detail-switch button');
 for(const button of buttons)button.onclick=()=>{
  for(const item of buttons){
   item.setAttribute('aria-pressed',String(item===button));
   $('#'+item.getAttribute('aria-controls')).hidden=item!==button;
  }
 };
}
function openDetail(id){
 const p=[...records,...examples].find(x=>x.id===id);if(!p)return;
 const updating=$('#detail').open&&selected?.id===id;
 const showFull=updating&&!$('#detailFull')?.hidden;
 selected=p;
 const pairs=[['收藏编号',p.number],['来源编号',p.sourceNumber],['购入价格',p.price===''||p.price==null?'':'¥ '+money(p.price)],['购入日期',p.date],['购入来源',p.source],['产地',p.origin],...(p.originLocation?[['地图位置',locationLabel(p.originLocation)],...(p.originLocation.locality?[['小地名',p.originLocation.locality]]:[]),...(p.originLocation.featureType?[['地物类别',p.originLocation.featureType]]:[]),['位置精度',precisionLabels[p.originLocation.precision||'point']]]:[]),['摆放位置',p.location],['生长状态',p.status],['光照需求',p.light],['浇水建议',p.water],['栽培介质',p.substrate],['上次浇水',p.lastWater],['下次养护',p.nextWater]];
 const hasCompare=new Set(growthPhotos(p).map(x=>x.url)).size>=2;
 $('#detailContent').innerHTML='<div class="detail-top">'+(p.photos?.length?'<img class="detail-image upload-preview-image" role="button" tabindex="0" aria-label="放大预览植物照片" id="bigPhoto" src="'+escape(p.photos[0])+'" alt="'+escape(p.name)+'">':'')+'<button class="icon-button detail-close" id="closeDetail" aria-label="关闭">×</button></div><div class="detail-body"><div class="detail-heading"><div><div class="eyebrow">'+(p.demo?'EXAMPLE PROFILE':'PLANT PROFILE')+'</div><h2>'+escape(p.name)+'</h2><div class="latin">'+escape(p.latin)+'</div></div><div class="detail-heading-actions">'+(hasCompare?'<button type="button" class="secondary detail-jump-compare" id="jumpCompare">看看生长对比 ↓</button>':'')+'<button class="primary" id="editDetail">'+(p.demo?'用此示例新建':'编辑档案')+'</button></div></div>'+(p.photos?.length>1?'<div class="gallery">'+p.photos.map(url=>'<button data-photo="'+escape(url)+'" aria-label="查看植物照片"><img src="'+escape(url)+'" alt="'+escape(p.name)+'" loading="lazy" decoding="async"></button>').join('')+'</div>':'')+(p.description?'<p class="detail-description">'+escape(p.description)+'</p>':'')+detailInformation(p,pairs)+(p.originLocation?'<a class="origin-detail-link" href="/origins?plant='+encodeURIComponent(p.id)+(p.demo?'&demo=1':'')+'">在产地地图中查看</a>':'')+(p.individualInfo?'<h3>个体信息</h3><p class="detail-description individual-info">'+escape(p.individualInfo)+'</p>':'')+(p.notes?'<h3>备注</h3><p class="detail-description">'+escape(p.notes)+'</p>':'')+statusMarkup(p)+growthMarkup(p)+(!p.demo?'<div class="detail-actions"><button class="secondary" id="waterToday">记录今天浇水</button><button class="danger-text" id="deletePlant">删除档案</button></div>':'<p class="detail-description">这是示例档案。点击“用此示例新建”可保存到自己的收藏中。</p>')+'</div>';
 bindDetailInformation();
 if(!$('#detail').open)modal('detail');
 if(showFull)$('#detail .detail-switch [aria-controls="detailFull"]').click();
 if(!updating){$('#detail').scrollTop=0;$('#detailContent').scrollTop=0;}
 $('#closeDetail').onclick=()=>{if(growthBusy){toast('请等待生长记录保存完成');return}close('detail')};$('#editDetail').onclick=()=>openEditor(records.find(x=>x.id===p.id)||p);$('#jumpCompare')?.addEventListener('click',()=>$('#generateComparison')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'}));$$('[data-photo]').forEach(b=>b.onclick=()=>$('#bigPhoto').src=b.dataset.photo);
 bindGrowth(p);bindStatus(p);if(p.demo)return;
 $('#waterToday').onclick=()=>waterPlantToday(p,{reopenDetail:true});
 $('#deletePlant').onclick=()=>{deleteId=p.id;deleteRevision=p._revision||'legacy';modal('confirm')};
}
async function waterPlantToday(p,{reopenDetail=true}={}){
 if(reopenDetail&&hasStatusDraft(p)){toast('请先保存正在填写的状态变更');return;}
 setGrowthBusy(true);
 try{
  const next={...p,lastWater:today(),nextWater:p.nextWater&&p.nextWater<=today()?'':p.nextWater,logs:[...(p.logs||[]),{id:crypto.randomUUID(),date:today(),type:'浇水',text:'完成浇水。',photos:[]}]};
  if(reopenDetail)await saveDetail(next);
  else{const saved=await api('/api/plants/'+p.id,{method:'PUT',headers:{'Content-Type':'application/json','If-Match':'"'+(p._revision||'legacy')+'"'},body:JSON.stringify(next)});records=records.map(x=>x.id===p.id?saved:x);render();}
  toast('已记下今天浇水，照顾得真好');
 }catch(err){toast(err.message);if(!reopenDetail)renderContent();}finally{setGrowthBusy(false);}
}
async function saveDetail(p){const statusDraft=!p.statusChange&&hasStatusDraft(p)?{value:$('#statusValue').value,date:$('#statusDate').value,note:$('#statusNote').value}:null;const saved=await api('/api/plants/'+p.id,{method:'PUT',headers:{'Content-Type':'application/json','If-Match':'"'+(p._revision||'legacy')+'"'},body:JSON.stringify(p)});records=records.map(x=>x.id===p.id?saved:x);render();openDetail(p.id);if(statusDraft){$('#statusValue').value=statusDraft.value;$('#statusDate').value=statusDraft.date;$('#statusNote').value=statusDraft.note}}
$('#confirmDelete').onclick=async()=>{$('#confirmDelete').disabled=true;try{await api('/api/plants/'+deleteId,{method:'DELETE',headers:{'If-Match':'"'+deleteRevision+'"'}});records=records.filter(p=>p.id!==deleteId);close('confirm');close('detail');render();toast('档案已删除')}catch(err){toast(err.message)}finally{$('#confirmDelete').disabled=false}};
function bindCloseButtons(){$$('[data-close]').forEach(b=>b.onclick=()=>{if((b.dataset.close==='editor'&&uploading)||(b.dataset.close==='taxonEditor'&&taxonUploading)){toast('请等待照片导入完成');return}close(b.dataset.close)})}
bindCloseButtons();$('#editor').addEventListener('cancel',e=>{if(uploading)e.preventDefault()});$$('.nav[data-section]').forEach(n=>n.onclick=()=>{openCollectionSection(n.dataset.section)});document.addEventListener('keydown',e=>{if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName)&&!$$('dialog').some(d=>d.open)){e.preventDefault();$('#search')?.focus()}});
const imageCredits=[{"name": "1 Haworthia cooperi - Kirstenbosch.jpg", "source": "https://commons.wikimedia.org/wiki/File:1_Haworthia_cooperi_-_Kirstenbosch.jpg", "author": "Abu Shawka", "license": "CC0", "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en"}, {"name": "Alismatales - Anthurium crystallinum 2.jpg", "source": "https://commons.wikimedia.org/wiki/File:Alismatales_-_Anthurium_crystallinum_2.jpg", "author": "Emőke Dénes", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0"}, {"name": "Begonia maculata3073316230.jpg", "source": "https://commons.wikimedia.org/wiki/File:Begonia_maculata3073316230.jpg", "author": "Cliff from I now live in Arlington, VA (Outside Washington DC), USA", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"}, {"name": "Monstera deliciosa2.jpg", "source": "https://commons.wikimedia.org/wiki/File:Monstera_deliciosa2.jpg", "author": "原文件页署名", "license": "CC BY-SA 3.0", "licenseUrl": "http://creativecommons.org/licenses/by-sa/3.0/"}, {"name": "Philodendron gloriosum (29587099650).jpg", "source": "https://commons.wikimedia.org/wiki/File:Philodendron_gloriosum_(29587099650).jpg", "author": "Dick Culbert from Gibsons, B.C., Canada", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0"}, {"name": "Platycerium bifurcatum 612351086.jpg", "source": "https://commons.wikimedia.org/wiki/File:Platycerium_bifurcatum_612351086.jpg", "author": "themaskedlapwing", "license": "CC0", "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en"}];
let searchTimer;
function bindMainControls(){
 if($('#newPlant'))$('#newPlant').onclick=()=>openEditor();
 $$('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;$$('[data-tab]').forEach(x=>x.classList.toggle('selected',x===b));renderContent()});
 if($('#search'))$('#search').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(renderContent,120)};
 if($('#locationFilter'))$('#locationFilter').onchange=renderContent;
 if($('#sort'))$('#sort').onchange=renderContent;
 if($('#demo'))$('#demo').onchange=()=>{originsController?.reset();autoDemo=false;classification=null;$('#search').value='';render()};
 $('#expandTree')?.addEventListener('click',()=>$$('#tree details').forEach(d=>d.open=true));
 $('#collapseTree')?.addEventListener('click',()=>$$('#tree details').forEach(d=>d.open=false));
 if($('#gridView'))$('#gridView').onclick=()=>{view='grid';$('#gridView').classList.add('on');$('#listView').classList.remove('on');renderContent()};
 if($('#listView'))$('#listView').onclick=()=>{view='list';$('#listView').classList.add('on');$('#gridView').classList.remove('on');renderContent()};
 if($('#export'))$('#export').onclick=()=>{const d=$('#demo').checked?examples:records;if(!d.length){toast('没有可导出的档案');return}const blob=new Blob([JSON.stringify({title:'植藏植物档案',exportedAt:new Date().toISOString(),isExample:$('#demo').checked,plants:d},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='植藏档案-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('档案已导出（含照片链接）')};
 if($('#credits'))$('#credits').onclick=()=>{modal('creditDialog');$('#creditContent').innerHTML=imageCredits.map(p=>'<div class="credit-row"><a href="'+escape(p.source)+'" target="_blank" rel="noopener">'+escape(p.name)+'</a><br>摄影：'+escape(p.author)+' · <a href="'+escape(p.licenseUrl)+'" target="_blank" rel="noopener">'+escape(p.license)+'</a> · 使用缩略图，未修改原照片</div>').join('')};
 if($('#newTaxon'))$('#newTaxon').onclick=()=>openTaxon();
 if(document.querySelector('script[src="/account-ui.js"]')){
  for(const id of ['statPrice','statFamilies']){const node=document.getElementById(id);if(node&&node.parentElement)node.parentElement.hidden=true}
  const stats=document.querySelector('.stats');if(stats)stats.style.gridTemplateColumns='repeat(2,minmax(0,1fr))';
 }
}
bindMainControls();
if(document.modelContext?.registerTool){const lifecycle=new AbortController();window.addEventListener('pagehide',()=>lifecycle.abort(),{once:true});try{Promise.resolve(document.modelContext.registerTool({name:'search_plants',description:'Search the currently displayed plant collection and update the visible search results.',inputSchema:{type:'object',properties:{query:{type:'string'}},required:['query'],additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:true},execute(input){if(typeof input?.query!=='string')throw new Error('query must be a string');section='all';$('#search').value=input.query;render();return {count:filtered().length,plants:filtered().map(p=>({id:p.id,name:p.name,number:p.number}))}}},{signal:lifecycle.signal})).catch(()=>{});Promise.resolve(document.modelContext.registerTool({name:'start_plant_creation',description:'Open the new plant form; this does not save a record.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute(input){if(input&&Object.keys(input).length)throw new Error('No parameters accepted');openEditor();return {formOpened:true}}},{signal:lifecycle.signal})).catch(()=>{})}catch{}}
let growthBusy=false;
const growthPhotos=p=>{
 const all=(p.photos||[]).map((url,i)=>({url,date:p.photoDates?.[url]||'',label:'档案照片 '+(i+1)}));
 for(const [index,l] of (p.logs||[]).entries())for(const [i,url] of (l.photos||[]).entries())all.push({url,date:l.date||'',label:(l.type||'观察')+' · 照片 '+(i+1),key:l.id||'log-'+index});
 return all.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
};
function statusMarkup(p){
 if(p.demo)return '';
 return '<form id="statusForm" class="growth-form status-form"><h4>变更植物状态 <span class="pill">当前：'+escape(p.status||'未填写')+'</span></h4><div class="growth-inputs"><label>新状态<select id="statusValue">'+plantStatuses.map(status=>'<option'+(status===p.status?' selected':'')+'>'+status+'</option>').join('')+'</select></label><label>变更日期<input id="statusDate" type="date" required value="'+today()+'"></label></div><label class="growth-text-label">变更备注（选填）<textarea id="statusNote" maxlength="3000" rows="2" placeholder="如：进入休眠期，减少浇水。"></textarea></label><div class="growth-form-bottom"><button id="saveStatus" class="primary" type="submit">保存状态变更</button><span id="statusError" role="alert"></span></div><p class="growth-hint">保存后会自动记录在下方的生长时间线中。</p></form>';
}
function hasStatusDraft(p){return Boolean($('#statusNote')?.value.trim()||$('#statusValue')&&$('#statusValue').value!==(p.status||'生长中')||$('#statusDate')&&$('#statusDate').value!==today())}
function bindStatus(p){
 if(p.demo)return;
 $('#statusForm').onsubmit=async e=>{
  e.preventDefault();if(growthBusy)return;
  const status=$('#statusValue').value;
  if(status===(p.status||'')){$('#statusError').textContent='请选择与当前不同的状态。';return;}
  const date=$('#statusDate').value,note=$('#statusNote').value.trim();
  if(!date){$('#statusError').textContent='请选择变更日期。';return;}
  if($('#logText')?.value.trim()||$('#growthPhotoPreview')?.children.length){$('#statusError').textContent='请先保存下方正在填写的生长记录。';return;}
  $('#statusError').textContent='';setGrowthBusy(true);
  try{await saveDetail({...p,status,statusChange:{date,note}});toast('状态已更新，并记录在生长时间线中');}
  catch(error){$('#statusError').textContent=error.message;}
  finally{setGrowthBusy(false);}
 };
}
function growthMarkup(p){
 const entries=growthPhotos(p),enough=new Set(entries.map(x=>x.url)).size>=2;
 return '<div class="growth-heading"><div><h3>生长时间线</h3><p>按日期留住每一次变化</p></div><label>排序<select id="timelineSort" aria-label="生长时间线排序"><option value="asc">从早到晚</option><option value="desc">从晚到早</option></select></label></div><div id="logs" class="growth-timeline"></div>'+(!p.demo?'<form class="growth-form" id="logForm"><h4>添加生长记录</h4><div class="growth-inputs"><label>记录日期<input id="logDate" type="date" required value="'+today()+'"></label><label>记录类型<select id="logType"><option>观察</option><option>浇水</option><option>施肥</option><option>换盆</option><option>病虫害</option><option>繁殖</option></select></label></div><label class="growth-text-label">记录内容<textarea id="logText" maxlength="3000" placeholder="如：新叶展开，株高增加到 15 cm。可只上传照片。"></textarea></label><label class="growth-photo-label" for="growthPhotoFiles">＋ 添加当天照片 <small>最多 6 张 · 每张不超过 20 MB</small></label><input id="growthPhotoFiles" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden><div id="growthPhotoPreview" class="growth-photo-preview"></div><p id="growthUploadStatus" class="growth-hint" role="status"></p><div class="growth-form-bottom"><button class="primary" type="submit" id="saveLog">保存生长记录</button><span id="logError" role="alert"></span></div></form>':'')+'<h3>生长对比图</h3>'+(enough?'<p class="detail-description">选择两张照片，生成带日期的对比图。照片将完整显示。</p><div class="compare-pickers"><label>照片 A<select id="compareA"></select></label><label>照片 B<select id="compareB"></select></label></div><div id="comparePreview" class="compare-preview"></div><button class="primary" id="generateComparison">生成对比图</button><span id="compareError" role="alert"></span><div id="comparisonResult" hidden><img id="comparisonImage" alt="植物生长对比图"><a class="secondary" id="downloadComparison" download>下载 PNG 对比图</a></div>':'<p class="comparison-empty">需要至少两张照片才能生成对比图。添加不同日期的生长照片，或在“编辑档案”中为已有照片补填日期。</p>');
}
function renderTimeline(p){
 const items=[];
 if(p.date)items.push({date:p.date,type:'购入收藏',text:p.source?'购入来源：'+p.source:'加入植物收藏',photos:[]});
 for(const l of p.logs||[])items.push({...l,photos:l.photos||[]});
 const grouped={};for(const photo of (p.photos||[])){const date=p.photoDates?.[photo]||'';(grouped[date]??=[]).push(photo)}
 for(const [date,photos]of Object.entries(grouped))items.push({date,type:'档案照片',text:date?'':'尚未标注拍摄日期，可在编辑档案中补填。',photos});
 const direction=$('#timelineSort').value==='desc'?-1:1;
 items.sort((a,b)=>!a.date?(!b.date?0:1):!b.date?-1:direction*a.date.localeCompare(b.date));
 $('#logs').innerHTML=items.length?items.map(l=>'<article class="growth-event'+(l.type==='状态变更'?' status-event':'')+'"><div class="growth-event-date">'+(l.date?'<time datetime="'+escape(l.date)+'">'+escape(l.date)+'</time>':'未标注日期')+'<span>'+escape(l.type||'观察')+'</span></div>'+(l.text?'<p>'+escape(l.text)+'</p>':'')+(l.photos?.length?'<div class="growth-event-photos">'+l.photos.map(url=>'<a href="'+escape(url)+'" target="_blank" rel="noopener" aria-label="查看'+escape(l.date||'未标日期')+'的植物照片"><img src="'+escape(url)+'" alt="'+escape(p.name)+' · '+escape(l.date||'未标日期')+'" loading="lazy" decoding="async"></a>').join('')+'</div>':'')+'</article>').join(''):'<p class="detail-description">还没有生长记录，添加第一张照片或一次观察吧。</p>';
}
function setGrowthBusy(value){growthBusy=value;for(const selector of ['#growthPhotoFiles','#saveLog','#editDetail','#waterToday','#deletePlant','#saveStatus','#statusValue','#statusDate','#statusNote']){const el=$(selector);if(el)el.disabled=value}}
function bindGrowth(p){
 renderTimeline(p);$('#timelineSort').onchange=()=>renderTimeline(p);bindComparison(p);
 if(p.demo)return;let draft=[],captureDates={};
 function preview(){$('#growthPhotoPreview').innerHTML=draft.map((url,i)=>'<div>'+uploadPhotoMarkup(url,'待保存的生长照片')+'<small class="photo-capture-date">'+escape(captureDates[url]?'拍摄日期：'+captureDates[url]:'未读取到拍摄日期')+'</small><button type="button" data-growth-remove="'+i+'" aria-label="移除第'+(i+1)+'张生长照片">×</button></div>').join('');$$('[data-growth-remove]').forEach(b=>b.onclick=()=>{if(growthBusy)return;draft.splice(Number(b.dataset.growthRemove),1);preview()})}
 $('#growthPhotoFiles').onchange=async e=>{
  const files=[...e.target.files];e.target.value='';if(draft.length+files.length>6){$('#growthUploadStatus').textContent='每条记录最多 6 张照片。';return}setGrowthBusy(true);let failed=false;
  try{for(let i=0;i<files.length;i++){const file=files[i];if(file.size>20*1024*1024)throw new Error('图片超过 20 MB：'+file.name);$('#growthUploadStatus').textContent='正在导入 '+(i+1)+' / '+files.length+' 张照片…';const captureDate=await readPhotoDate(file);const form=new FormData();form.append('file',file);const result=await api('/api/images',{method:'POST',body:form});draft.push(result.url);captureDates[result.url]=captureDate;preview()}}
  catch(err){failed=true;$('#growthUploadStatus').textContent=err.message}
  finally{setGrowthBusy(false);if(!failed)$('#growthUploadStatus').textContent='照片已导入，点击“保存生长记录”完成。'}
 };
 $('#logForm').onsubmit=async e=>{
  e.preventDefault();if(growthBusy)return;const text=$('#logText').value.trim();if(!text&&!draft.length){$('#logError').textContent='请填写记录内容或添加照片。';return}
  const date=$('#logDate').value;if(!date){$('#logError').textContent='请选择记录日期。';return}
  const next={...p,logs:[...(p.logs||[]),{id:crypto.randomUUID(),date,type:$('#logType').value,text,photos:[...draft]}]};
  if($('#logType').value==='浇水')next.lastWater=date;$('#logError').textContent='';setGrowthBusy(true);
  try{await saveDetail(next);toast('生长记录已保存')}catch(err){$('#logError').textContent=err.message}finally{setGrowthBusy(false)}
 };
}
let comparisonObjectUrl=null;
function bindComparison(p){
 if(comparisonObjectUrl){URL.revokeObjectURL(comparisonObjectUrl);comparisonObjectUrl=null}
 if(!$('#compareA'))return;const photos=growthPhotos(p);
 const options=photos.map((item,i)=>'<option value="'+i+'">'+escape(item.date||'未标注日期')+' · '+escape(item.label)+'</option>').join('');$('#compareA').innerHTML=options;$('#compareB').innerHTML=options;
 $('#compareB').value=String(photos.findLastIndex(x=>x.url!==photos[0].url));
 function update(){const a=photos[Number($('#compareA').value)],b=photos[Number($('#compareB').value)];$('#comparePreview').innerHTML=[a,b].map(x=>'<figure><img src="'+escape(x.url)+'" alt="'+escape(p.name)+' '+escape(x.date||'未标日期')+'"><figcaption>'+escape(x.date||'未标注日期')+'</figcaption></figure>').join('');$('#comparisonResult').hidden=true;$('#compareError').textContent='';$('#generateComparison').disabled=a.url===b.url;if(a.url===b.url)$('#compareError').textContent='请选择两张不同的照片。'}
 $('#compareA').onchange=update;$('#compareB').onchange=update;update();
 $('#generateComparison').onclick=async()=>{
  const button=$('#generateComparison'),result=$('#comparisonResult');button.disabled=true;button.textContent='正在生成…';$('#compareA').disabled=true;$('#compareB').disabled=true;$('#compareError').textContent='';
  let pair=[photos[Number($('#compareA').value)],photos[Number($('#compareB').value)]];if(pair.every(x=>x.date))pair.sort((a,b)=>a.date.localeCompare(b.date));
  try{
   const images=await Promise.all(pair.map(x=>new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('照片读取失败，请刷新页面后重试。'));image.src=x.url})));
   const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1180;const ctx=canvas.getContext('2d');if(!ctx)throw new Error('浏览器暂不支持生成对比图。');
   ctx.fillStyle='#f8f9f5';ctx.fillRect(0,0,1600,1180);ctx.fillStyle='#244b39';ctx.fillRect(0,0,1600,220);
   ctx.fillStyle='#dce8b9';ctx.font='22px "Noto Sans SC", sans-serif';ctx.fillText('植藏 / 生长对比',54,48);
   ctx.fillStyle='#ffffff';ctx.font='bold 42px "Noto Sans SC", sans-serif';drawWrappedText(ctx,p.name,54,110,1492,52,2);
   ctx.fillStyle='#dce8b9';ctx.font='23px "Noto Sans SC", sans-serif';ctx.fillText('收藏编号：'+p.number,54,194);
   for(let i=0;i<2;i++){const image=images[i],x=54+i*774,y=250,w=718,h=740;ctx.fillStyle='#e8ede1';ctx.fillRect(x,y,w,h);const scale=Math.min(w/image.naturalWidth,h/image.naturalHeight);const iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;ctx.drawImage(image,x+(w-iw)/2,y+(h-ih)/2,iw,ih);ctx.fillStyle='#244b39';ctx.font='bold 30px "Noto Sans SC", sans-serif';ctx.fillText(pair[i].date||'未标注日期',x,1045);ctx.font='21px "Noto Sans SC", sans-serif';drawWrappedText(ctx,pair[i].label,x,1081,w,28,1)}
   ctx.fillStyle='#6d8062';ctx.font='22px "Noto Sans SC", sans-serif';const days=pair.every(x=>x.date)?Math.abs(Math.round((Date.parse(pair[1].date)-Date.parse(pair[0].date))/86400000)):null;ctx.fillText(days===null?'请为照片补填日期以计算生长间隔':'生长间隔 '+days+' 天',54,1140);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('对比图生成失败，请重试。');if(!button.isConnected||!$('#detail').open||selected?.id!==p.id)return;
   if(comparisonObjectUrl)URL.revokeObjectURL(comparisonObjectUrl);comparisonObjectUrl=URL.createObjectURL(blob);$('#comparisonImage').src=comparisonObjectUrl;$('#downloadComparison').href=comparisonObjectUrl;$('#downloadComparison').download=(p.name+'-'+p.number+'-'+(pair[0].date||'未标日期')+'_'+(pair[1].date||'未标日期')+'.png').replace(/[\\/:*?"<>|]/g,'_');result.hidden=false;toast('对比图已生成，可下载保存');
  }catch(err){if($('#compareError'))$('#compareError').textContent=err.message}finally{if(button.isConnected){button.textContent='生成对比图';button.disabled=false;$('#compareA').disabled=false;$('#compareB').disabled=false}}
 };
}
function drawWrappedText(ctx,text,x,y,width,lineHeight,maxLines){let line='',lines=0;for(const char of String(text)){if(ctx.measureText(line+char).width>width&&line){ctx.fillText(line,x,y+lines*lineHeight);lines++;line='';if(lines>=maxLines)return}line+=char}if(line&&lines<maxLines)ctx.fillText(line,x,y+lines*lineHeight)}
$('#detail').addEventListener('cancel',e=>{if(growthBusy)e.preventDefault()});

function updateIdentification(){
 closeTaxonomyChoices();
 const kind=$('#plantForm').elements.identification.value;
 $('#plantForm').elements.species.required=['aff','cf','hybrid'].includes(kind);
 $('#speciesLabel').textContent=kind==='hybrid'?'杂交种名 / 亲本组合':'种（基础种名）';
 $('#plantForm').elements.species.placeholder=kind==='hybrid'?'如：Nepenthes lowii × veitchii':'';
 $$('[data-infra]').forEach(label=>{const enabled=label.dataset.infra==='infraspecific'?['aff','cf'].includes(kind):kind==='species';label.hidden=!enabled;label.querySelector('input').disabled=!enabled;});
}
$('#plantForm').elements.identification.onchange=updateIdentification;
function renderReferences(){
 $('#referencePreview').innerHTML=taxonReferences.map((url,i)=>'<div>'+uploadPhotoMarkup(url,'参考图 '+(i+1))+(Object.hasOwn(referenceCaptureDates,url)?'<small class="photo-capture-date">'+escape(referenceCaptureDates[url]?'拍摄日期：'+referenceCaptureDates[url]:'未读取到拍摄日期')+'</small>':'')+'<button type="button" data-remove-reference="'+i+'" aria-label="移除参考图 '+(i+1)+'">×</button></div>').join('');
 $$('[data-remove-reference]').forEach(b=>{b.disabled=taxonUploading;b.onclick=()=>{taxonReferences.splice(Number(b.dataset.removeReference),1);renderReferences()}});
}
function selectedParentPath(){const key=$('#taxonParent').value;return taxonomyNodes.get(key)?.path||JSON.parse(key||'[]')}
function updateTaxonRanks(){
 const parent=selectedParentPath();
 $('#taxonRank').innerHTML=childRanks(parent,selectedTaxonomySystem).map(r=>'<option value="'+r.key+'">'+r.label+' ('+r.latin+')</option>').join('');
 updateReferenceBox();
}
function updateReferenceBox(){
 closeTaxonomyChoices();
 const rank=$('#taxonRank').value;
 $('#taxonReferenceBox').hidden=!referenceRank(rank);
 $('#taxonPath').textContent=taxonEditing?taxonEditing.path.map(p=>rankInfo(p.rank).label+'：'+p.name).join(' / ')+'；关联 '+taxonEditing.plantCount+' 份植物档案，改名或移动时一并更新分类。':'';
}
async function openTaxon(parent=[],node=null){
 if(!authState?.user||$('#demo').checked){toast('请登录并切换到个人档案后添加分类');return;}
 if(taxonUploading)return;const epoch=++taxonOpenEpoch;
 let snapshot=null;try{if(node)snapshot=await api('/api/taxonomy/branch?system='+selectedTaxonomySystem+'&path='+encodeURIComponent(node.key))}catch(error){toast(error.message);return}if(epoch!==taxonOpenEpoch)return;
 if(node&&snapshot?.path)node={...node,...snapshot.path.at(-1),path:snapshot.path,key:pathKey(snapshot.path)};
 taxonEditing=node?{...node,...snapshot}:null;taxonReferences=[...(snapshot?.references||[])];referenceCaptureDates={};taxonUploading=false;
 $('#taxonError').textContent='';$('#referenceStatus').textContent='';$('#referenceFiles').value='';
 $('#taxonIdentity').hidden=false;$('#taxonName').required=false;$('#taxonTitle').textContent=node?'编辑分类 · '+node.name:'添加分类';
 $('#taxonParent').innerHTML='<option value="[]">无上级（根分类）</option>'+[...taxonomyNodes.values()].filter(n=>childRanks(n.path,selectedTaxonomySystem).length&&(!node||pathKey(n.path.slice(0,node.path.length))!==node.key)).map(n=>'<option value="'+escape(n.key)+'">'+escape(n.path.map(partLabel).join(' / '))+'</option>').join('');
 $('#taxonParent').value=pathKey(node?node.path.slice(0,-1):parent);$('#taxonName').value=node?bilingualNames(node).nameZh||'':'';$('#taxonNameEn').value=node?bilingualNames(node).nameEn||'':'';updateTaxonRanks();if(node)$('#taxonRank').value=node.rank;updateReferenceBox();renderReferences();modal('taxonEditor');
}
function fitTaxonomyActionDialog(dialog){
 if(!dialog?.open)return;const viewport=window.visualViewport,height=viewport?.height||innerHeight,available=Math.max(160,height-24);dialog.style.maxHeight=available+'px';dialog.querySelector('form').style.maxHeight=available+'px';dialog.style.position='fixed';dialog.style.bottom='auto';dialog.style.margin='0 auto';dialog.style.left='0';dialog.style.right='0';dialog.style.top=(viewport?.offsetTop||0)+Math.max(12,(height-dialog.getBoundingClientRect().height)/2)+'px';
}
function fitTaxonomyActionDialogs(){fitTaxonomyActionDialog(taxonomyDeleteDialog);fitTaxonomyActionDialog(taxonomyAssignDialog)}
window.addEventListener('resize',fitTaxonomyActionDialogs);window.visualViewport?.addEventListener('resize',fitTaxonomyActionDialogs);window.visualViewport?.addEventListener('scroll',fitTaxonomyActionDialogs);
function resetTaxonomyMove(){taxonomyMoveEpoch++;if(taxonomyMoving){taxonomyMoving=false;taxonUploading=false;if($('#taxonomyDragStatus'))$('#taxonomyDragStatus').textContent='';if($('#treeTaxonomySystem'))$('#treeTaxonomySystem').disabled=false}}
async function moveTaxonomyNode(source,parent){
 if(taxonUploading||!authState?.user)return;
 const token=++taxonomyMoveEpoch,owner=authState.user.id,system=selectedTaxonomySystem;taxonomyMoving=true;taxonUploading=true;$('#treeTaxonomySystem').disabled=true;$('#taxonomyDragStatus').textContent='正在调整分支并同步关联植物…';
 try{const snapshot=await api('/api/taxonomy/branch?system='+system+'&path='+encodeURIComponent(source.key));if(token!==taxonomyMoveEpoch||authState?.user?.id!==owner)return;
  const path=snapshot.path||source.path,newPath=validPath([...(parent?.path||[]),path.at(-1)],system);const saved=await api('/api/taxonomy/branch',{method:'PUT',headers:{'Content-Type':'application/json','If-Match':'"'+snapshot.revision+'"'},body:JSON.stringify({system,path,newPath,references:snapshot.references,requireExistingParent:true})});if(token!==taxonomyMoveEpoch||authState?.user?.id!==owner)return;
  records=saved.plants;taxa=saved.taxa;render();toast('分支已'+(parent?'移到“'+partLabel(parent)+'”下':'设为根节点')+'，关联植物同步归类');
 }catch(error){if(token===taxonomyMoveEpoch&&authState?.user?.id===owner)toast(error.message)}
 finally{if(token===taxonomyMoveEpoch){taxonomyMoving=false;taxonUploading=false;$('#taxonomyDragStatus').textContent='';$('#treeTaxonomySystem').disabled=false;if(taxonomyRenderDeferred)render()}}
}
function resetTaxonomyAssignment(){const active=Boolean(taxonomyAssignContext);taxonomyAssignEpoch++;taxonomyAssignContext=null;taxonomyAssigning=false;if(active)taxonUploading=false;if(taxonomyAssignDialog?.open)taxonomyAssignDialog.close();if(taxonomyAssignDialog){$('#taxonomyAssignChoices').replaceChildren();$('#taxonomyAssignPlant').replaceChildren();$('#taxonomyAssignSearch').value='';$('#taxonomyAssignSelected').textContent='';$('#taxonomyAssignCount').textContent='';$('#taxonomyAssignError').textContent=''}}
function renderAssignmentChoices(){
 const context=taxonomyAssignContext;if(!context)return;const system=$('#taxonomyAssignSystem').value,tree=buildTree(records,taxa,system);context.system=system;context.nodes=tree.nodes;
 const fold=value=>String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase(),q=fold($('#taxonomyAssignSearch').value.trim()),items=[...tree.nodes.values()].filter(node=>fold(node.path.map(partLabel).join(' / ')+' '+rankInfo(node.rank).label).includes(q));
 $('#taxonomyAssignCount').textContent='共 '+items.length+' 个已有分支；会替换当前体系的原路径，不自动新增下级。另一套分类与照片保留。';$('#taxonomyAssignChoices').innerHTML=items.slice(0,context.limit).map(node=>'<label class="taxonomy-assign-choice"><input type="radio" name="targetBranch" value="'+escape(node.key)+'" '+(context.selected===node.key?'checked':'')+'><span><strong>'+escape(rankInfo(node.rank).label+' · '+partLabel(node))+'</strong><small>'+escape(node.path.map(partLabel).join(' → '))+'</small></span></label>').join('');
 $('#taxonomyAssignMore').hidden=items.length<=context.limit;for(const radio of $$('[name="targetBranch"]'))radio.onchange=()=>{context.selected=radio.value;updateAssignmentSelection()};updateAssignmentSelection();
}
function updateAssignmentSelection(){const context=taxonomyAssignContext;if(!context)return;const target=context.nodes?.get(context.selected);$('#taxonomyAssignSelected').textContent=target?'已选分支：'+target.path.map(partLabel).join(' → '):'请选择要加入的分支。';$('#confirmTaxonomyAssign').disabled=!target||!$('#taxonomyAssignPlant').value||taxonomyAssigning}
function prepareTaxonomyAssignment(){
 if(taxonomyAssignDialog)return;
 taxonomyAssignDialog=document.createElement('dialog');taxonomyAssignDialog.id='taxonomyAssignDialog';taxonomyAssignDialog.className='editor taxonomy-assign-dialog';taxonomyAssignDialog.setAttribute('aria-labelledby','taxonomyAssignTitle');taxonomyAssignDialog.innerHTML='<form id="taxonomyAssignForm"><div class="dialog-header"><h2 id="taxonomyAssignTitle">加入已有分支</h2></div><div class="form-body"><div class="form-grid"><label>植物<select id="taxonomyAssignPlant"><option value="">请选择植物</option></select></label><label>分类体系<select id="taxonomyAssignSystem"><option value="apg4">APG IV</option><option value="itis">ITIS</option></select></label></div><label class="taxonomy-assign-search">搜索分支<input id="taxonomyAssignSearch" type="search" maxlength="200" placeholder="输入中文、英文或上级名称"></label><p id="taxonomyAssignCount" class="taxonomy-help"></p><div id="taxonomyAssignChoices"></div><button type="button" class="secondary" id="taxonomyAssignMore">显示更多分支</button><p id="taxonomyAssignSelected" class="taxonomy-help"></p><p id="taxonomyAssignError" role="alert"></p></div><div class="dialog-footer"><button type="button" class="secondary" id="cancelTaxonomyAssign" autofocus>取消</button><button type="button" class="secondary" id="manualTaxonomyAssign">手动填写</button><button type="submit" class="primary" id="confirmTaxonomyAssign">确认加入</button></div></form>';
 document.body.append(taxonomyAssignDialog);$('#cancelTaxonomyAssign').onclick=()=>{if(!taxonomyAssigning)resetTaxonomyAssignment()};taxonomyAssignDialog.addEventListener('cancel',event=>{if(taxonomyAssigning)event.preventDefault()});taxonomyAssignDialog.addEventListener('close',()=>{if(!taxonomyAssignDialog.open&&taxonomyAssignContext&&taxonomyAssignDialog.dataset.operationToken===String(taxonomyAssignContext.token))resetTaxonomyAssignment()});
 $('#taxonomyAssignSearch').oninput=()=>{if(taxonomyAssignContext){taxonomyAssignContext.limit=80;renderAssignmentChoices()}};$('#taxonomyAssignSystem').onchange=()=>{if(taxonomyAssignContext){taxonomyAssignContext.selected='';taxonomyAssignContext.limit=80;$('#taxonomyAssignSearch').value='';renderAssignmentChoices()}};$('#taxonomyAssignPlant').onchange=updateAssignmentSelection;$('#taxonomyAssignMore').onclick=()=>{taxonomyAssignContext.limit+=80;renderAssignmentChoices()};
 $('#manualTaxonomyAssign').onclick=()=>{if(taxonomyAssigning)return;const plant=records.find(p=>p.id===$('#taxonomyAssignPlant').value),system=$('#taxonomyAssignSystem').value;if(!plant){$('#taxonomyAssignError').textContent='请先选择植物。';return}resetTaxonomyAssignment();openEditor(plant,system)};
 $('#taxonomyAssignForm').onsubmit=async event=>{
  event.preventDefault();const context=taxonomyAssignContext,plant=records.find(p=>p.id===$('#taxonomyAssignPlant').value),target=context?.nodes?.get(context.selected);if(taxonomyAssigning||!context||!plant||!target)return;
  taxonomyAssigning=true;for(const control of $('#taxonomyAssignForm').elements)control.disabled=true;$('#confirmTaxonomyAssign').textContent='正在归类…';$('#taxonomyAssignError').textContent='';
  try{const snapshot=await api('/api/taxonomy/branch?system='+context.system+'&path='+encodeURIComponent(target.key));if(taxonomyAssignContext!==context||authState?.user?.id!==context.owner)return;
   const saved=await api('/api/taxonomy/assign',{method:'POST',headers:{'Content-Type':'application/json','If-Match':'"'+snapshot.revision+'"'},body:JSON.stringify({system:context.system,plantId:plant.id,plantRevision:plant._revision||'legacy',path:snapshot.path||target.path})});if(taxonomyAssignContext!==context||authState?.user?.id!==context.owner)return;
   records=saved.plants;taxa=saved.taxa;selectedTaxonomySystem=context.system;if($('#treeTaxonomySystem'))$('#treeTaxonomySystem').value=context.system;const url=new URL(location.href);url.searchParams.set('taxonomy',context.system);history.replaceState(null,'',url);resetTaxonomyAssignment();render();toast('植物已加入所选分支');
  }catch(error){if(taxonomyAssignContext===context)$('#taxonomyAssignError').textContent=error.message}
  finally{if(taxonomyAssignContext===context){taxonomyAssigning=false;for(const control of $('#taxonomyAssignForm').elements)control.disabled=false;$('#confirmTaxonomyAssign').textContent='确认加入';updateAssignmentSelection()}}
 };
}
function openTaxonomyAssignment(plant=null,node=null){
 if(taxonUploading||!authState?.user||$('#demo').checked)return;prepareTaxonomyAssignment();taxonomyAssignContext={token:++taxonomyAssignEpoch,owner:authState.user.id,system:selectedTaxonomySystem,selected:node?.key||'',limit:80,nodes:null};taxonUploading=true;taxonomyAssignDialog.dataset.operationToken=String(taxonomyAssignContext.token);
 for(const control of $('#taxonomyAssignForm').elements)control.disabled=false;$('#taxonomyAssignPlant').innerHTML='<option value="">请选择植物</option>'+records.filter(p=>!p.demo).map(p=>'<option value="'+escape(p.id)+'">'+escape(p.name+' · '+p.number)+'</option>').join('');$('#taxonomyAssignPlant').value=plant?.id||'';$('#taxonomyAssignSystem').value=selectedTaxonomySystem;$('#taxonomyAssignSearch').value='';$('#taxonomyAssignError').textContent='';$('#confirmTaxonomyAssign').textContent='确认加入';renderAssignmentChoices();taxonomyAssignDialog.showModal();fitTaxonomyActionDialog(taxonomyAssignDialog);
}

function resetTaxonomyDelete(){
 const active=Boolean(taxonomyDeleteContext);taxonomyDeleteEpoch++;taxonomyDeleteContext=null;taxonomyDeleting=false;if(active)taxonUploading=false;if(taxonomyDeleteDialog?.open)taxonomyDeleteDialog.close();if(taxonomyDeleteDialog)for(const id of ['taxonomyDeleteName','taxonomyDeleteNodeHint','taxonomyDeleteBranchHint','taxonomyDeleteScope','taxonomyDeleteError'])$('#'+id).textContent='';
}
function prepareTaxonomyDeleteDialog(){
 if(taxonomyDeleteDialog)return;
 taxonomyDeleteDialog=document.createElement('dialog');taxonomyDeleteDialog.id='taxonomyDeleteDialog';taxonomyDeleteDialog.className='editor taxonomy-delete-dialog';taxonomyDeleteDialog.setAttribute('aria-labelledby','taxonomyDeleteTitle');
 taxonomyDeleteDialog.innerHTML='<form id="taxonomyDeleteForm"><div class="dialog-header"><h2 id="taxonomyDeleteTitle">删除分类</h2></div><div class="form-body"><p id="taxonomyDeleteName"></p><label class="taxonomy-delete-choice"><input type="radio" name="deleteMode" value="node" checked><span><strong>只删除当前节点</strong><small id="taxonomyDeleteNodeHint"></small></span></label><label class="taxonomy-delete-choice"><input type="radio" name="deleteMode" value="branch"><span><strong>同时删除所有子节点</strong><small id="taxonomyDeleteBranchHint"></small></span></label><p id="taxonomyDeleteScope" class="taxonomy-help"></p><p id="taxonomyDeleteError" role="alert"></p></div><div class="dialog-footer"><button type="button" class="secondary" id="cancelTaxonomyDelete" autofocus>取消</button><button type="submit" class="primary taxonomy-delete-confirm" id="confirmTaxonomyDelete">确认删除</button></div></form>';
 document.body.append(taxonomyDeleteDialog);$('#cancelTaxonomyDelete').onclick=()=>{if(!taxonomyDeleting)resetTaxonomyDelete()};
 taxonomyDeleteDialog.addEventListener('cancel',event=>{if(taxonomyDeleting)event.preventDefault()});
 taxonomyDeleteDialog.addEventListener('close',()=>{if(!taxonomyDeleteDialog.open&&taxonomyDeleteContext&&taxonomyDeleteDialog.dataset.operationToken===String(taxonomyDeleteContext.token))resetTaxonomyDelete()});
 $('#taxonomyDeleteForm').onsubmit=async event=>{
  event.preventDefault();const context=taxonomyDeleteContext;if(taxonomyDeleting||!context?.snapshot)return;
  const deleteMode=$('#taxonomyDeleteForm').elements.deleteMode.value;taxonomyDeleting=true;$('#confirmTaxonomyDelete').disabled=true;$('#cancelTaxonomyDelete').disabled=true;$('#confirmTaxonomyDelete').textContent='正在删除…';$('#taxonomyDeleteError').textContent='';
  try{
   const saved=await api('/api/taxonomy/branch',{method:'DELETE',headers:{'Content-Type':'application/json','If-Match':'"'+context.snapshot.revision+'"'},body:JSON.stringify({system:context.system,path:context.path,deleteMode,confirmation:'删除分类'})});
   if(taxonomyDeleteContext!==context||authState?.user?.id!==context.owner)return;
   records=saved.plants;taxa=saved.taxa;resetTaxonomyDelete();render();toast(deleteMode==='node'?'当前节点已删除，下级与植物档案保留':'该分支已删除，植物档案保留');
  }catch(error){if(taxonomyDeleteContext===context)$('#taxonomyDeleteError').textContent=error.message}
  finally{if(taxonomyDeleteContext===context){taxonomyDeleting=false;$('#confirmTaxonomyDelete').disabled=false;$('#cancelTaxonomyDelete').disabled=false;$('#confirmTaxonomyDelete').textContent='确认删除'}}
 };
}
async function deleteTaxonomyNode(node){
 if(taxonUploading||!node)return;
 const context={token:++taxonomyDeleteEpoch,owner:authState?.user?.id,system:selectedTaxonomySystem,path:structuredClone(node.path),label:partLabel(node),snapshot:null};taxonomyDeleteContext=context;taxonUploading=true;
 try{
  const snapshot=await api('/api/taxonomy/branch?system='+context.system+'&path='+encodeURIComponent(node.key));
  if(taxonomyDeleteContext!==context||context.token!==taxonomyDeleteEpoch||authState?.user?.id!==context.owner)return;
  context.snapshot=snapshot;prepareTaxonomyDeleteDialog();taxonomyDeleteDialog.dataset.operationToken=String(context.token);
  const childCount=Math.max(0,snapshot.nodeCount-1),parent=context.path.at(-2),destination=parent?'接到“'+partLabel(parent)+'”下':'提升为根节点';
  $('#taxonomyDeleteName').textContent='删除“'+context.label+'”时，选择处理范围：';$('#taxonomyDeleteNodeHint').textContent='保留 '+childCount+' 个子节点并'+destination+'。直接属于当前节点的 '+(snapshot.directPlantCount||0)+' 份植物'+(parent?'归到上级。':'放入当前体系的未分类列表。');
  $('#taxonomyDeleteBranchHint').textContent='删除当前节点及全部 '+childCount+' 个子节点，'+snapshot.plantCount+' 份关联植物在当前体系中解除分类。';$('#taxonomyDeleteScope').textContent='仅影响 '+taxonomySystems.find(s=>s.key===context.system).label+' 路径；另一套分类、植物档案和照片保留。被删节点的参考图关联会解除，图片文件不会删除。';
  $('#taxonomyDeleteForm').elements.deleteMode.value='node';$('#taxonomyDeleteError').textContent='';$('#confirmTaxonomyDelete').disabled=false;$('#cancelTaxonomyDelete').disabled=false;$('#confirmTaxonomyDelete').textContent='确认删除';taxonomyDeleteDialog.showModal();fitTaxonomyActionDialog(taxonomyDeleteDialog);
 }catch(error){if(taxonomyDeleteContext===context){resetTaxonomyDelete();toast(error.message)}}
}

let collectionPhotoDialog=null;
function chooseCollectionPhotos(){
 if(taxonUploading)return;
 let part=null;try{part=validPath([{rank:$('#taxonRank').value,nameZh:$('#taxonName').value,nameEn:$('#taxonNameEn').value}],selectedTaxonomySystem)[0]}catch{}
 // A species qualifier may require its parent, so obtain the leaf from a full path as fallback.
 if(!part)try{part=validPath([...selectedParentPath(),{rank:$('#taxonRank').value,nameZh:$('#taxonName').value,nameEn:$('#taxonNameEn').value}],selectedTaxonomySystem).at(-1)}catch{}
 const photos=new Map();for(const plant of records){if(plant.demo)continue;const matched=part&&plantPath(plant,selectedTaxonomySystem).some(node=>sameTaxon(node,part));
  for(const item of [...(plant.photos||[]).map(url=>({url,date:plant.photoDates?.[url]||''})),...(plant.logs||[]).flatMap(log=>(log.photos||[]).map(url=>({url,date:log.date||''})))]){
   if(!/^\/(images\/[a-f0-9-]+|assets\/[A-Za-z0-9_]+\.jpg)$/.test(item.url))continue;
   const existing=photos.get(item.url);if(existing){existing.matched=existing.matched||matched;continue}photos.set(item.url,{...item,name:plant.name,number:plant.number,matched:Boolean(matched)});
  }
 }
 if(!collectionPhotoDialog){collectionPhotoDialog=document.createElement('dialog');collectionPhotoDialog.id='collectionPhotoDialog';collectionPhotoDialog.className='editor collection-photo-dialog';collectionPhotoDialog.setAttribute('aria-labelledby','collectionPhotoTitle');collectionPhotoDialog.innerHTML='<div class="dialog-header"><h2 id="collectionPhotoTitle">从我的收藏选图</h2><button type="button" id="closeCollectionPhotos">关闭</button></div><div class="form-body"><label><input type="checkbox" id="collectionOnlyMatched"> 仅显示当前分类对应的植物照片</label><p id="collectionPhotoHint" role="status"></p><div id="collectionPhotoChoices"></div></div><div class="dialog-footer"><button type="button" class="primary" id="useCollectionPhotos">使用所选照片</button></div>';document.body.append(collectionPhotoDialog);$('#closeCollectionPhotos').onclick=()=>collectionPhotoDialog.close();collectionPhotoDialog.addEventListener('close',()=>{if(collectionPhotoDialog.open)return;$('#collectionPhotoChoices').replaceChildren();$('#useCollectionPhotos').onclick=null;$('#collectionOnlyMatched').onchange=null})}
 const selectedPhotos=new Set(taxonReferences),items=[...photos.values()].sort((a,b)=>Number(b.matched)-Number(a.matched)),matchedCount=items.filter(i=>i.matched).length;
 $('#collectionOnlyMatched').checked=matchedCount>0;
 function draw(){const shown=items.filter(item=>!$('#collectionOnlyMatched').checked||item.matched);$('#collectionPhotoHint').textContent=shown.length?'共 '+shown.length+' 张个人收藏照片，已有参考图已勾选。可取消分类筛选查看全部收藏。':'暂无对应照片，可取消分类筛选查看全部个人收藏。';$('#collectionPhotoChoices').innerHTML=shown.map((item,i)=>'<figure>'+uploadPhotoMarkup(item.url,item.name+'照片')+'<figcaption>'+escape(item.name)+' · '+escape(item.number)+'<br>'+escape(item.date||'未标注日期')+'</figcaption><label><input type="checkbox" data-collection-photo="'+i+'" '+(selectedPhotos.has(item.url)?'checked':'')+'> 选用</label></figure>').join('');for(const input of $$('[data-collection-photo]'))input.onchange=()=>{const item=shown[Number(input.dataset.collectionPhoto)];if(input.checked)selectedPhotos.add(item.url);else selectedPhotos.delete(item.url)}}
 $('#collectionOnlyMatched').onchange=draw;$('#useCollectionPhotos').onclick=()=>{taxonReferences=[...selectedPhotos];renderReferences();collectionPhotoDialog.close();$('#referenceStatus').textContent='已选用收藏照片，点击“保存分类”完成；无需重新上传。'};draw();collectionPhotoDialog.showModal();
}

let taxonEditorBound=false;
function ensureTaxonEditorBound(){
 if(taxonEditorBound||!$('#taxonEditor'))return;
 taxonEditorBound=true;
 bindCloseButtons();
 $('#taxonEditor').addEventListener('close',refreshCloud);
 const choosePhotos=document.createElement('button');choosePhotos.type='button';choosePhotos.id='chooseCollectionPhotos';choosePhotos.className='secondary';choosePhotos.textContent='从我的收藏选图';choosePhotos.onclick=chooseCollectionPhotos;$('#taxonReferenceBox').append(choosePhotos);$('#taxonParent').onchange=updateTaxonRanks;$('#taxonRank').onchange=updateReferenceBox;
 const busy=value=>{taxonUploading=value;$('#saveTaxon').disabled=value;$('#referenceFiles').disabled=value;$('#taxonParent').disabled=value;$('#taxonRank').disabled=value;$('#taxonName').disabled=value;$('#taxonNameEn').disabled=value;renderReferences()};
 $('#referenceFiles').onchange=async e=>{
  const files=[...e.target.files];e.target.value='';
  busy(true);
  try{for(const [i,file] of files.entries()){
   if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)throw new Error('请选择不超过 20 MB 的 JPG、PNG 或 WebP：'+file.name);
   $('#referenceStatus').textContent='正在导入 '+(i+1)+' / '+files.length+' 张参考图…';
   const captureDate=await readPhotoDate(file);const body=new FormData();body.append('file',file);const result=await api('/api/images',{method:'POST',body});
   taxonReferences.push(result.url);referenceCaptureDates[result.url]=captureDate;renderReferences();
  }$('#referenceStatus').textContent='已导入，点击“保存分类”完成。';}catch(error){$('#referenceStatus').textContent=error.message}finally{busy(false)}
 };
 $('#taxonForm').onsubmit=async e=>{
  e.preventDefault();if(taxonUploading)return;
  let path;try{path=validPath([...selectedParentPath(),{rank:$('#taxonRank').value,name:taxonEditing?.path.at(-1)?.name,nameZh:$('#taxonName').value.trim(),nameEn:$('#taxonNameEn').value.trim()}],selectedTaxonomySystem)}catch(error){$('#taxonError').textContent=error.message;return}
  const references=referenceRank(path.at(-1).rank)?taxonReferences:[];
  const existing=taxonEditing;
  if(existing&&JSON.stringify(path)!==JSON.stringify(existing.path)&&!confirm('将修改此分类及其下级，并更新 '+existing.plantCount+' 份植物档案的分类。是否继续？'))return;
  busy(true);$('#taxonError').textContent='';
  try{
   const saved=existing?await api('/api/taxonomy/branch',{method:'PUT',headers:{'Content-Type':'application/json','If-Match':'"'+existing.revision+'"'},body:JSON.stringify({system:selectedTaxonomySystem,path:existing.path,newPath:path,references})}):await api('/api/taxa',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({system:selectedTaxonomySystem,path,references})});
   if(existing){records=saved.plants;taxa=saved.taxa}else taxa=[...taxa,saved];render();close('taxonEditor');toast('分类与参考图已保存到云端');
  }catch(error){$('#taxonError').textContent=error.message}finally{busy(false)}
 };
 $('#taxonEditor').addEventListener('cancel',e=>{if(taxonUploading)e.preventDefault()});
 attachTaxonomyChoices($('#taxonName'),()=>$('#taxonRank')?.value,{system:()=>selectedTaxonomySystem,language:'nameZh'});
 attachTaxonomyChoices($('#taxonNameEn'),()=>$('#taxonRank')?.value,{system:()=>selectedTaxonomySystem,language:'nameEn'});
}

// Custom choice panels work in browsers and WebViews that do not expose native datalist menus.
const taxonomyChoiceControls=[];
function closeTaxonomyChoices(){for(const control of taxonomyChoiceControls)control.close()}
function attachTaxonomyChoices(input,getRank,choice={}){
 if(!input)return;const label=input.closest('label');if(!label)return;
 input.removeAttribute('list');label.classList.add('taxonomy-choice-field');
 const toggle=document.createElement('button'),panel=document.createElement('div'),head=document.createElement('div'),dismiss=document.createElement('button'),list=document.createElement('div'),note=document.createElement('p'),more=document.createElement('button');
 toggle.type='button';toggle.className='taxonomy-choice-toggle';toggle.textContent='已用选项';panel.className='taxonomy-choice-panel';panel.id='taxonomy-choices-'+taxonomyChoiceControls.length;panel.hidden=true;head.className='taxonomy-choice-head';dismiss.type='button';dismiss.className='taxonomy-choice-dismiss';dismiss.textContent='×';dismiss.setAttribute('aria-label','关闭分类选项');list.className='taxonomy-choice-list';list.setAttribute('role','listbox');list.id=panel.id+'-list';note.className='taxonomy-choice-note';more.type='button';more.className='taxonomy-choice-more';more.textContent='显示更多';head.append(note,dismiss);panel.append(head,list,more);label.append(toggle);input.closest('dialog').append(panel);
 input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',list.id);toggle.setAttribute('aria-expanded','false');
 let items=[],active=-1,limit=40;
 function close(){panel.hidden=true;panel.dataset.open='false';input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');toggle.setAttribute('aria-expanded','false');items=[];active=-1;list.replaceChildren();list.scrollTop=0;note.textContent='';more.hidden=true}
 function choose(index){if(input.disabled){close();return}const value=items[index];if(value===undefined)return;input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));close()}
 function highlight(){const nodes=[...list.children];nodes.forEach((node,index)=>node.dataset.active=String(index===active));if(nodes[active]){input.setAttribute('aria-activedescendant',nodes[active].id);const option=nodes[active].getBoundingClientRect(),view=list.getBoundingClientRect();if(option.top<view.top)list.scrollTop-=view.top-option.top;else if(option.bottom>view.bottom)list.scrollTop+=option.bottom-view.bottom}else input.removeAttribute('aria-activedescendant')}
 function positionPanel(){
  const dialog=input.closest('dialog'),container=input.closest('.form-body')||dialog;if(!container||panel.hidden)return;
  const visible=window.visualViewport,viewport={left:visible?.offsetLeft||0,top:visible?.offsetTop||0,right:(visible?.offsetLeft||0)+(visible?.width||innerWidth),bottom:(visible?.offsetTop||0)+(visible?.height||innerHeight)},box=dialog.getBoundingClientRect(),body=container.getBoundingClientRect(),anchor=input.getBoundingClientRect(),button=toggle.getBoundingClientRect();
  if(Math.max(anchor.bottom,button.bottom)<Math.max(body.top,viewport.top)||Math.min(anchor.top,button.top)>Math.min(body.bottom,viewport.bottom)){close();return}
  const header=dialog.querySelector('.dialog-header')?.getBoundingClientRect(),footer=dialog.querySelector('.dialog-footer')?.getBoundingClientRect();
  const frame={left:Math.max(box.left+8,viewport.left+8),right:Math.min(box.right-8,viewport.right-8),top:Math.max(box.top+8,header?.bottom||0,viewport.top+8),bottom:Math.min(box.bottom-8,footer?.top||viewport.bottom,viewport.bottom-8)};
  if(frame.bottom-frame.top<160){frame.top=Math.max(box.top+6,viewport.top+6);frame.bottom=Math.min(box.bottom-6,viewport.bottom-6)}
  const preferred=innerWidth<=600?240:280,layout=choicePanelLayout(anchor,frame,preferred,innerWidth<=600?260:300);
  panel.dataset.placement=layout.placement;panel.style.width=layout.width+'px';panel.style.maxHeight=layout.maxHeight+'px';panel.style.left=layout.left+'px';panel.style.top=layout.top+'px';
  const actual=panel.getBoundingClientRect().height;if(layout.placement==='above')panel.style.top=Math.max(frame.top,anchor.top-6-actual)+'px';
 }
 function draw(){
  const previousScroll=list.scrollTop;list.replaceChildren();for(const [index,name] of items.slice(0,limit).entries()){const option=document.createElement('button');option.type='button';option.className='taxonomy-choice-option';option.id=panel.id+'-option-'+index;option.setAttribute('role','option');option.tabIndex=-1;option.setAttribute('aria-selected',String(input.value.trim()===name));option.textContent=(input.value.trim()===name?'✓ ':'')+name;option.onclick=()=>choose(index);list.append(option)}
  more.hidden=items.length<=limit;more.textContent='显示更多（还有 '+Math.max(0,items.length-limit)+' 项）';positionPanel();list.scrollTop=previousScroll;highlight();
 }
 function show(all=false){
  if(input.disabled||!authState?.user){close();return}for(const control of taxonomyChoiceControls)if(control.input!==input)control.close();
  const rank=getRank(),name=rankInfo(rank)?.label||'分类';toggle.setAttribute('aria-label','选择已用'+name);input.setAttribute('aria-label',name+(choice.language==='nameZh'?' 中文名称':choice.language==='nameEn'?' 英文 / 拉丁名称':''));list.setAttribute('aria-label',name+'已用名称');
  items=taxonomySuggestions(records,taxa,rank,all?'':input.value,choice.system?.(),choice.language);active=-1;limit=40;list.scrollTop=0;note.textContent=items.length?name+'已用名称 · '+items.length+' 项':input.value&&!all?'没有匹配项，可以直接输入新名称。':'本层级暂无已保存选项，可以直接输入新名称。';panel.hidden=false;panel.dataset.open='true';input.setAttribute('aria-expanded','true');toggle.setAttribute('aria-expanded','true');draw();
 }
 toggle.setAttribute('aria-label','选择已用'+(rankInfo(getRank())?.label||'分类'));toggle.onclick=event=>{event.preventDefault();if(panel.hidden)show(true);else close()};
 dismiss.onclick=close;more.onclick=()=>{active=-1;limit+=40;draw()};input.addEventListener('focus',()=>show());input.addEventListener('input',()=>show());
 input.addEventListener('keydown',event=>{
  if(event.isComposing)return;
  if(event.key==='Escape'&&!panel.hidden){event.preventDefault();event.stopPropagation();close();return}
  if(event.key==='Tab'){close();return}
  if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();if(panel.hidden)show(true);if(!items.length)return;const visible=Math.min(limit,items.length);active=event.key==='ArrowDown'?(active+1)%visible:(active<=0?visible-1:active-1);highlight()}
  if(event.key==='Enter'&&!panel.hidden&&items.length){event.preventDefault();choose(active<0?0:active)}
 });
 input.form?.addEventListener('submit',close);input.closest('dialog')?.addEventListener('close',close);taxonomyChoiceControls.push({input,panel,list,toggle,close,reposition:positionPanel});
}
for(const field of ['kingdom','division','className','order','family','tribe','genus','section','series','species','variety','form','infraspecific'])attachTaxonomyChoices($('#plantForm').elements[field],()=>field==='species'?(['hybrid','unresolved'].includes($('#plantForm').elements.identification.value)?$('#plantForm').elements.identification.value:'species'):field==='infraspecific'?$('#plantForm').elements.identification.value:field);
ensureTaxonEditorBound();
let taxonomyChoiceFrame=0;
function repositionTaxonomyChoices(event){if(event&&event.target instanceof Node&&taxonomyChoiceControls.some(control=>control.panel.contains(event.target)))return;if(taxonomyChoiceFrame)return;taxonomyChoiceFrame=requestAnimationFrame(()=>{taxonomyChoiceFrame=0;for(const control of taxonomyChoiceControls)if(!control.panel.hidden)control.reposition()})}
document.addEventListener('scroll',repositionTaxonomyChoices,true);window.addEventListener('resize',repositionTaxonomyChoices);window.visualViewport?.addEventListener('resize',repositionTaxonomyChoices);window.visualViewport?.addEventListener('scroll',repositionTaxonomyChoices);
document.addEventListener('pointerdown',event=>{for(const control of taxonomyChoiceControls)if(event.target!==control.input&&!control.panel.contains(event.target)&&!control.toggle.contains(event.target))control.close()});
document.addEventListener('focusin',event=>{for(const control of taxonomyChoiceControls)if(event.target!==control.input&&!control.panel.contains(event.target)&&event.target!==control.toggle)control.close()});

function ensureTaxonomyEditor(){if(!taxonomyEditor)taxonomyEditor=createTaxonomyEditor({form:$('#plantForm'),getPlants:()=>records,getTaxa:()=>taxa,bindChoices:attachTaxonomyChoices});return taxonomyEditor}
$('#plantForm').addEventListener('taxonomy-system-change',closeTaxonomyChoices);
function initClassificationCanvas(){
 if(!classificationPage||!$('#tree'))return;
 taxonomyZoom=1;
 const chooser=document.createElement('label');chooser.className='taxonomy-system-picker';chooser.innerHTML='分类体系 <select id="treeTaxonomySystem"><option value="apg4">APG IV</option><option value="itis">ITIS</option></select><small>两套路径独立保存；旧分类保留在 APG IV 视图，未经自动校对。</small>';$('#tree').before(chooser);installTaxonomyCanvas();taxonomyReparent=installTaxonomyReparent({root:$('#tree'),getNodes:()=>taxonomyNodes,getSystem:()=>selectedTaxonomySystem,canStart:()=>Boolean(authState?.user)&&!$('#demo').checked&&!taxonUploading,onBusy:busy=>{taxonUploading=busy;$('#treeTaxonomySystem').disabled=busy;if(!busy&&taxonomyRenderDeferred)queueMicrotask(()=>{if(taxonomyRenderDeferred&&!taxonomyReparent?.dragging&&!taxonomyMoving&&!taxonUploading)render()})},onDrop:moveTaxonomyNode,onError:toast});$('#treeTaxonomySystem').value=selectedTaxonomySystem;$('#treeTaxonomySystem').onchange=()=>{closeTaxonomyChoices();selectedTaxonomySystem=$('#treeTaxonomySystem').value;const url=new URL(location.href);url.searchParams.set('taxonomy',selectedTaxonomySystem);history.replaceState(null,'',url);render()};
}
initClassificationCanvas();
let prevDemoChecked=false;
const archiveShell=createArchiveShell({
 canNavigate(){if(uploading||taxonUploading||growthBusy||$('#editor')?.open||$('#taxonEditor')?.open){toast('请先保存或关闭编辑弹窗');return false}return true},
 beforeSwap(){
  prevDemoChecked=Boolean($('#demo')?.checked);
  for(const id of ['detail','confirm','creditDialog','uploadPhotoViewer'])if($('#'+id)?.open)close(id);
  closeTaxonomyChoices();taxonomyReparent?.cancel?.();taxonomyReparent=null;originsController?.reset?.();originsController=null;originsLoading=false;
 },
 async onSwap(targetUrl,page){
  classificationPage=page==='classification';
  originsPage=page==='origins';
  const params=targetUrl.searchParams;
  if(!classificationPage&&!originsPage){
   const req=params.get('section');
   section=['all','care','sources'].includes(req)?req:'all';
   careDueOnly=params.get('due')==='1';
  }
  if(classificationPage){
   selectedTaxonomySystem=params.get('taxonomy')==='itis'?'itis':'apg4';
  }
  tab='all';classification=null;
  bindMainControls();
  if($('#demo'))$('#demo').checked=originsPage&&params.get('demo')==='1'?true:prevDemoChecked;
  if(classificationPage){
   ensureTaxonEditorBound();
   initClassificationCanvas();
   if(authState?.user&&!taxa.length){try{taxa=await api('/api/taxa')}catch{}}
  }
  if(authState)showAccount(authState);
  render();
  syncStyleArt();
 }
});
load();

// Desktop installation uses the existing signed-in website and cloud records.
(()=>{
 let prompt=null;
 const button=$('#installApp'),install=$('#installNow');
 const standalone=()=>Boolean(window.leafApp||window.LeafDownloads||/\bElectron\/|; wv\)/.test(navigator.userAgent||'')||matchMedia('(display-mode: standalone)').matches||navigator.standalone===true);
 const refresh=()=>{button.hidden=standalone();install.hidden=!prompt;};
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;refresh();});
 window.addEventListener('appinstalled',()=>{prompt=null;refresh();close('installDialog');toast('植藏已添加到桌面');});
 button.onclick=()=>{
  if(standalone())return;
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const android=/Android/.test(navigator.userAgent);
  $('#installGuide').textContent=prompt?'点击“安装植藏”，即可使用植物图标从桌面打开。':ios?'请用 Safari 打开本站，点击“分享”，选择“添加到主屏幕”。':android?'请用 Chrome 打开本站，在右上角菜单选择“安装应用”或“添加到主屏幕”。':'请用 Chrome 或 Edge 打开本站，在地址栏或浏览器菜单选择“安装植藏”或“将此站点安装为应用”。';
  refresh();modal('installDialog');
 };
 install.onclick=async()=>{if(!prompt)return;const pending=prompt;prompt=null;refresh();try{await pending.prompt();await pending.userChoice;}catch{toast('请通过浏览器菜单添加到桌面');}};
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(()=>{});
 refresh();
})();

async function refreshCloud(){
 if(loading||syncRunning||syncWrites||document.hidden||!navigator.onLine)return;
 syncRunning=true;const epoch=syncEpoch;
 try{
  const state=await api('/api/auth');
  if(epoch!==syncEpoch)return;
  if(state.user?.id!==authState?.user?.id){syncEpoch++;clearPrivateView();await load();return;}
  if(!state.user){showAccount(state);return;}
  if(state.user.nickname!==authState?.user?.nickname)showAccount(state);
  if(state.archiveVersion&&state.archiveVersion===archiveVersion){
   $('#error').hidden=true;
   if(!$('#editor').open&&!$('#detail').open)syncStatus('云端已同步');
   return;
  }
  const [latest,latestTaxa]=await Promise.all([api('/api/plants'),classificationPage?api('/api/taxa'):api('/api/taxa').catch(()=>null)]);
  if(epoch!==syncEpoch)return;
  const changed=state.archiveVersion&&archiveVersion?true:JSON.stringify(latest)!==JSON.stringify(records)||(latestTaxa&&JSON.stringify(latestTaxa)!==JSON.stringify(taxa));
  if(latestTaxa){taxa=latestTaxa;archiveVersion=state.archiveVersion??null;}
  records=latest;$('#error').hidden=true;
  if(autoDemo&&records.length){$('#demo').checked=false;autoDemo=false;}
  if(changed){
   render();
   if($('#detail').open&&!selected?.demo){
    if(!$('#editor').open&&!$('#confirm').open&&!growthBusy&&!$('#logText')?.value&&!$('#growthPhotoPreview')?.children.length&&!$('#statusNote')?.value&&!($('#statusValue')&&$('#statusValue').value!==(selected?.status||'生长中'))&&!($('#statusDate')&&$('#statusDate').value!==today())){
     const p=records.find(x=>x.id===selected.id);if(p)openDetail(p.id);else{close('detail');toast('该档案已在其他窗口删除');}
    }else syncStatus('云端有更新，关闭档案后可读取');
   }
  }
  if(!changed||!$('#editor').open&&!$('#detail').open)syncStatus('云端已同步');
 }catch(error){if(epoch===syncEpoch)syncStatus(navigator.onLine?'同步暂未完成，将自动重试':'离线，连接网络后自动同步');}
 finally{syncRunning=false;}
}
setInterval(refreshCloud,15000);
window.addEventListener('pagehide',event=>{
 if(!event.persisted)return;
 syncEpoch++;
 document.body.hidden=true;
});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
window.addEventListener('focus',refreshCloud);
window.addEventListener('online',refreshCloud);
window.addEventListener('offline',()=>syncStatus('离线，连接网络后自动同步'));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshCloud();});
for(const dialog of $$('dialog'))dialog.addEventListener('close',refreshCloud);
if(syncChannel)syncChannel.onmessage=event=>{if(event.data?.type==='changed')refreshCloud();if(event.data?.type==='auth-changed'){syncEpoch++;clearPrivateView();load();}};

$('#chooseOriginLocation').onclick=async()=>{const button=$('#chooseOriginLocation');button.disabled=true;try{const module=await originMapModule();if(!originPicker)originPicker=module.createOriginPicker({dialog:$('#originPicker'),api,canEdit:()=>Boolean(authState?.user),onConfirm(location){originDraft=location;if(!$('#plantForm').elements.origin.value.trim())$('#plantForm').elements.origin.value=locationLabel(location);renderOriginDraft();}});originPicker.open(originDraft,$('#plantForm').elements.origin.value);}catch{toast('地图加载失败，请稍后重试。')}finally{button.disabled=false}};
$('#clearOriginLocation').onclick=()=>{originDraft=null;renderOriginDraft()};
