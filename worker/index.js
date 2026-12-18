import taxonomyGesturesJs from '../public/taxonomy-gestures.js?raw';
import paperShellJs from '../public/paper-shell.js?raw';
import taxonomyEditorJs from '../public/taxonomy-editor.js?raw';
import photoDateJs from '../shared/photo-date.js?raw';
import choiceLayoutJs from '../shared/choice-layout.js?raw';
import meadowPaperWide from '../public/meadow-paper-wide.webp';
import meadowPaperTall from '../public/meadow-paper-tall.webp';
import meadowPaper from '../public/meadow-paper.png';
import orchidPaper from '../public/orchid-paper.webp';
import mapRelief from '../public/map-relief.webp';
import {migrationDownloads} from './migration-downloads.js';
import {migrationPhoto} from './migration-photos.js';
import admin1Countries from 'leaf:admin1-countries';
import {publicAsset,publicBinary} from './public-assets.js';
import admin1Json from '../data/boundaries/admin1.json.gz';
import usCountiesJson from '../data/boundaries/US-counties.json.gz';
import auCountiesJson from '../data/boundaries/AU-admin2.json.gz';
import mapLicenses from '../public/map-licenses.txt';
import {validOriginLocation} from '../shared/geography.js';
import geographyJs from '../shared/geography.js?raw';
import {geocodingRoute} from './geocoding.js';
import originMapHtml from '../public/origins.html';
import originMapJs from '../public/origin-map.js';
import originMapCss from '../public/origin-map.css';
import leafletCss from '../node_modules/leaflet/dist/leaflet.css';
import {plantPath,buildTree,detachClassification,applyClassificationPath,validPath,referenceRank,pathKey,taxonomySystem,taxonomySystems,storagePathKey,validTaxonomyPaths,syncFlatClassification,canonicalPath,sameTaxon} from '../shared/taxonomy.js';
export * from '../shared/taxonomy.js';
import taxonomyJs from '../shared/taxonomy.js?raw';
import {authRoutes, identity} from './auth.js';
import html from '../public/index.html';
import classificationHtml from '../public/classification.html';
import welcomePlant0 from '../public/welcome/plant-0.webp';
import welcomePlant1 from '../public/welcome/plant-1.webp';
import welcomePlant2 from '../public/welcome/plant-2.webp';
import welcomePlant3 from '../public/welcome/plant-3.webp';
import welcomePlant4 from '../public/welcome/plant-4.webp';
import welcomePlant5 from '../public/welcome/plant-5.webp';
import welcomePlant6 from '../public/welcome/plant-6.webp';
import welcomePlant8 from '../public/welcome/plant-8.webp';
import welcomePlant9 from '../public/welcome/plant-9.webp';
import welcomePlant11 from '../public/welcome/plant-11.webp';
import welcomePlant13 from '../public/welcome/plant-13.webp';
import welcomePlant14 from '../public/welcome/plant-14.webp';
import welcomePlant15 from '../public/welcome/plant-15.webp';
import welcomePlant16 from '../public/welcome/plant-16.webp';
import welcomePlant17 from '../public/welcome/plant-17.webp';
import welcomePlant18 from '../public/welcome/plant-18.webp';
import welcomePlant19 from '../public/welcome/plant-19.webp';
import welcomePlant20 from '../public/welcome/plant-20.webp';
import welcomePlant21 from '../public/welcome/plant-21.webp';
import welcomePlant22 from '../public/welcome/plant-22.webp';
import welcomePlant23 from '../public/welcome/plant-23.webp';
import welcomePlant24 from '../public/welcome/plant-24.webp';
import welcomePlant25 from '../public/welcome/plant-25.webp';
import welcomePlant26 from '../public/welcome/plant-26.webp';
import welcomePlant27 from '../public/welcome/plant-27.webp';
import welcomePlant28 from '../public/welcome/plant-28.webp';
import welcomePlant29 from '../public/welcome/plant-29.webp';
import welcomePlant30 from '../public/welcome/plant-30.webp';
import welcomePlant31 from '../public/welcome/plant-31.webp';
import welcomePlant32 from '../public/welcome/plant-32.webp';
import welcomePlant33 from '../public/welcome/plant-33.webp';
import welcomePlant34 from '../public/welcome/plant-34.webp';
import welcomePlant35 from '../public/welcome/plant-35.webp';
import welcomePlant36 from '../public/welcome/plant-36.webp';
import welcomePlant37 from '../public/welcome/plant-37.webp';
import welcomePlant38 from '../public/welcome/plant-38.webp';
import welcomePlant39 from '../public/welcome/plant-39.webp';
import welcomePlant40 from '../public/welcome/plant-40.webp';
import welcomePlant41 from '../public/welcome/plant-41.webp';
import welcomePlant42 from '../public/welcome/plant-42.webp';
import welcomePlant43 from '../public/welcome/plant-43.webp';
import welcomePlant44 from '../public/welcome/plant-44.webp';
import welcomePlant45 from '../public/welcome/plant-45.webp';
import welcomePlant46 from '../public/welcome/plant-46.webp';
import welcomePlant47 from '../public/welcome/plant-47.webp';
import welcomePlant48 from '../public/welcome/plant-48.webp';
import welcomePlant49 from '../public/welcome/plant-49.webp';
import welcomePlant50 from '../public/welcome/plant-50.webp';
import welcomePlant51 from '../public/welcome/plant-51.webp';
import welcomePlant52 from '../public/welcome/plant-52.webp';
import welcomePlant53 from '../public/welcome/plant-53.webp';
import welcomePlant54 from '../public/welcome/plant-54.webp';
import welcomePlant55 from '../public/welcome/plant-55.webp';
import welcomePlant56 from '../public/welcome/plant-56.webp';
import welcomePlant57 from '../public/welcome/plant-57.webp';
import welcomePlant58 from '../public/welcome/plant-58.webp';
import welcomePlant59 from '../public/welcome/plant-59.webp';
import welcomePlant60 from '../public/welcome/plant-60.webp';
import welcomePlant61 from '../public/welcome/plant-61.webp';
import welcomePlant62 from '../public/welcome/plant-62.webp';
import welcomePlant63 from '../public/welcome/plant-63.webp';
import welcomePlant64 from '../public/welcome/plant-64.webp';
import welcomePlant65 from '../public/welcome/plant-65.webp';
import welcomePlant66 from '../public/welcome/plant-66.webp';
import welcomePlant67 from '../public/welcome/plant-67.webp';
import welcomePlant68 from '../public/welcome/plant-68.webp';
// plant-69: dry cobra lily surfaces; revised from reference 15089.
import welcomePlant69 from '../public/welcome/plant-69.webp';
import welcomePlant70 from '../public/welcome/plant-70.webp';
import welcomePlant71 from '../public/welcome/plant-71.webp';
import welcomePlant72 from '../public/welcome/plant-72.webp';
import welcomePlant73 from '../public/welcome/plant-73.webp';
import welcomePlant74 from '../public/welcome/plant-74.webp';
import welcomePlant75 from '../public/welcome/plant-75.webp';
import welcomePlant76 from '../public/welcome/plant-76.webp';
import welcomePlant77 from '../public/welcome/plant-77.webp';
import welcomePlant78 from '../public/welcome/plant-78.webp';
import welcomePlant79 from '../public/welcome/plant-79.webp';
import welcomePlant80 from '../public/welcome/plant-80.webp';
import welcomePlant81 from '../public/welcome/plant-81.webp';
import welcomePlant82 from '../public/welcome/plant-82.webp';
import welcomePlant83 from '../public/welcome/plant-83.webp';
import welcomePlant84 from '../public/welcome/plant-84.webp';
import welcomePlant85 from '../public/welcome/plant-85.webp';
import welcomePlant86 from '../public/welcome/plant-86.webp';
import welcomePlant87 from '../public/welcome/plant-87.webp';
import welcomePlant88 from '../public/welcome/plant-88.webp';
import welcomePlant89 from '../public/welcome/plant-89.webp';
import welcomePlant90 from '../public/welcome/plant-90.webp';
import welcomePlant91 from '../public/welcome/plant-91.webp';
import welcomePlant92 from '../public/welcome/plant-92.webp';
import welcomePlant93 from '../public/welcome/plant-93.webp';
import welcomePlant94 from '../public/welcome/plant-94.webp';
import welcomePlant95 from '../public/welcome/plant-95.webp';
import welcomePlant96 from '../public/welcome/plant-96.webp';
import welcomePlant97 from '../public/welcome/plant-97.webp';
import welcomePlant98 from '../public/welcome/plant-98.webp';
import welcomePlant99 from '../public/welcome/plant-99.webp';
import welcomePlant100 from '../public/welcome/plant-100.webp';
import welcomePlant101 from '../public/welcome/plant-101.webp';
import welcomePlant102 from '../public/welcome/plant-102.webp';
import welcomePlant103 from '../public/welcome/plant-103.webp';
import welcomePlant104 from '../public/welcome/plant-104.webp';
import welcomePlant105 from '../public/welcome/plant-105.webp';
import welcomePlant106 from '../public/welcome/plant-106.webp';
import welcomePlant107 from '../public/welcome/plant-107.webp';
import welcomePlant108 from '../public/welcome/plant-108.webp';
import welcomePlant109 from '../public/welcome/plant-109.webp';
import welcomePlant110 from '../public/welcome/plant-110.webp';
import welcomePlant111 from '../public/welcome/plant-111.webp';
import welcomePlant112 from '../public/welcome/plant-112.webp';
import welcomePlant113 from '../public/welcome/plant-113.webp';
import welcomePlant114 from '../public/welcome/plant-114.webp';
import welcomePlant115 from '../public/welcome/plant-115.webp';
import welcomePlant116 from '../public/welcome/plant-116.webp';
import welcomePlant117 from '../public/welcome/plant-117.webp';
import welcomePlant118 from '../public/welcome/plant-118.webp';
import welcomePlant119 from '../public/welcome/plant-119.webp';
import welcomePlant120 from '../public/welcome/plant-120.webp';
import welcomePlant121 from '../public/welcome/plant-121.webp';
import welcomePlant122 from '../public/welcome/plant-122.webp';
import welcomePlant123 from '../public/welcome/plant-123.webp';
import welcomePlant124 from '../public/welcome/plant-124.webp';
import welcomePlant125 from '../public/welcome/plant-125.webp';
import welcomePlant126 from '../public/welcome/plant-126.webp';
import welcomePlant127 from '../public/welcome/plant-127.webp';
import welcomePlant128 from '../public/welcome/plant-128.webp';
import welcomePlant129 from '../public/welcome/plant-129.webp';
import welcomePlant130 from '../public/welcome/plant-130.webp';
import welcomePlant131 from '../public/welcome/plant-131.webp';
import welcomePlant132 from '../public/welcome/plant-132.webp';
import welcomePlant133 from '../public/welcome/plant-133.webp';
import welcomePlant134 from '../public/welcome/plant-134.webp';
import welcomePlant135 from '../public/welcome/plant-135.webp';
import welcomePlant136 from '../public/welcome/plant-136.webp';
import welcomePlant137 from '../public/welcome/plant-137.webp';
import welcomePlant138 from '../public/welcome/plant-138.webp';
import welcomePlant139 from '../public/welcome/plant-139.webp';
import welcomePlant140 from '../public/welcome/plant-140.webp';
import welcomePlant141 from '../public/welcome/plant-141.webp';
import welcomePlantsJs from '../public/welcome-plants.js?raw';
import css from '../public/style.css';
import js from '../public/app.js';
import assets from '../public/assets.json';
const welcomeIcons={'/welcome/plant-0.webp':welcomePlant0,'/welcome/plant-1.webp':welcomePlant1,'/welcome/plant-2.webp':welcomePlant2,'/welcome/plant-3.webp':welcomePlant3,'/welcome/plant-4.webp':welcomePlant4,'/welcome/plant-5.webp':welcomePlant5,'/welcome/plant-6.webp':welcomePlant6,'/welcome/plant-8.webp':welcomePlant8,'/welcome/plant-9.webp':welcomePlant9,'/welcome/plant-11.webp':welcomePlant11,'/welcome/plant-13.webp':welcomePlant13,'/welcome/plant-14.webp':welcomePlant14,'/welcome/plant-15.webp':welcomePlant15,'/welcome/plant-16.webp':welcomePlant16,'/welcome/plant-17.webp':welcomePlant17,'/welcome/plant-18.webp':welcomePlant18,'/welcome/plant-19.webp':welcomePlant19,'/welcome/plant-20.webp':welcomePlant20,'/welcome/plant-21.webp':welcomePlant21,'/welcome/plant-22.webp':welcomePlant22,'/welcome/plant-23.webp':welcomePlant23,'/welcome/plant-24.webp':welcomePlant24,'/welcome/plant-25.webp':welcomePlant25,'/welcome/plant-26.webp':welcomePlant26,'/welcome/plant-27.webp':welcomePlant27,'/welcome/plant-28.webp':welcomePlant28,'/welcome/plant-29.webp':welcomePlant29,'/welcome/plant-30.webp':welcomePlant30,'/welcome/plant-31.webp':welcomePlant31,'/welcome/plant-32.webp':welcomePlant32,'/welcome/plant-33.webp':welcomePlant33,'/welcome/plant-34.webp':welcomePlant34,'/welcome/plant-35.webp':welcomePlant35,'/welcome/plant-36.webp':welcomePlant36,'/welcome/plant-37.webp':welcomePlant37,'/welcome/plant-38.webp':welcomePlant38,'/welcome/plant-39.webp':welcomePlant39,'/welcome/plant-40.webp':welcomePlant40,'/welcome/plant-41.webp':welcomePlant41,'/welcome/plant-42.webp':welcomePlant42,'/welcome/plant-43.webp':welcomePlant43,'/welcome/plant-44.webp':welcomePlant44,'/welcome/plant-45.webp':welcomePlant45,'/welcome/plant-46.webp':welcomePlant46,'/welcome/plant-47.webp':welcomePlant47,'/welcome/plant-48.webp':welcomePlant48,'/welcome/plant-49.webp':welcomePlant49,'/welcome/plant-50.webp':welcomePlant50,'/welcome/plant-51.webp':welcomePlant51,'/welcome/plant-52.webp':welcomePlant52,'/welcome/plant-53.webp':welcomePlant53,'/welcome/plant-54.webp':welcomePlant54,'/welcome/plant-55.webp':welcomePlant55,'/welcome/plant-56.webp':welcomePlant56,'/welcome/plant-57.webp':welcomePlant57,'/welcome/plant-58.webp':welcomePlant58,'/welcome/plant-59.webp':welcomePlant59,'/welcome/plant-60.webp':welcomePlant60,'/welcome/plant-61.webp':welcomePlant61,'/welcome/plant-62.webp':welcomePlant62,'/welcome/plant-63.webp':welcomePlant63,'/welcome/plant-64.webp':welcomePlant64,'/welcome/plant-65.webp':welcomePlant65,'/welcome/plant-66.webp':welcomePlant66,'/welcome/plant-67.webp':welcomePlant67,'/welcome/plant-68.webp':welcomePlant68,'/welcome/plant-69.webp':welcomePlant69,'/welcome/plant-70.webp':welcomePlant70,'/welcome/plant-71.webp':welcomePlant71,'/welcome/plant-72.webp':welcomePlant72,'/welcome/plant-73.webp':welcomePlant73,'/welcome/plant-74.webp':welcomePlant74,'/welcome/plant-75.webp':welcomePlant75,'/welcome/plant-76.webp':welcomePlant76,'/welcome/plant-77.webp':welcomePlant77,'/welcome/plant-78.webp':welcomePlant78,'/welcome/plant-79.webp':welcomePlant79,'/welcome/plant-80.webp':welcomePlant80,'/welcome/plant-81.webp':welcomePlant81,'/welcome/plant-82.webp':welcomePlant82,'/welcome/plant-83.webp':welcomePlant83,'/welcome/plant-84.webp':welcomePlant84,'/welcome/plant-85.webp':welcomePlant85,'/welcome/plant-86.webp':welcomePlant86,'/welcome/plant-87.webp':welcomePlant87,'/welcome/plant-88.webp':welcomePlant88,'/welcome/plant-89.webp':welcomePlant89,'/welcome/plant-90.webp':welcomePlant90,'/welcome/plant-91.webp':welcomePlant91,'/welcome/plant-92.webp':welcomePlant92,'/welcome/plant-93.webp':welcomePlant93,'/welcome/plant-94.webp':welcomePlant94,'/welcome/plant-95.webp':welcomePlant95,'/welcome/plant-96.webp':welcomePlant96,'/welcome/plant-97.webp':welcomePlant97,'/welcome/plant-98.webp':welcomePlant98,'/welcome/plant-99.webp':welcomePlant99,'/welcome/plant-100.webp':welcomePlant100,'/welcome/plant-101.webp':welcomePlant101,'/welcome/plant-102.webp':welcomePlant102,'/welcome/plant-103.webp':welcomePlant103,'/welcome/plant-104.webp':welcomePlant104,'/welcome/plant-105.webp':welcomePlant105,'/welcome/plant-106.webp':welcomePlant106,'/welcome/plant-107.webp':welcomePlant107,'/welcome/plant-108.webp':welcomePlant108,'/welcome/plant-109.webp':welcomePlant109,'/welcome/plant-110.webp':welcomePlant110,'/welcome/plant-111.webp':welcomePlant111,'/welcome/plant-112.webp':welcomePlant112,'/welcome/plant-113.webp':welcomePlant113,'/welcome/plant-114.webp':welcomePlant114,'/welcome/plant-115.webp':welcomePlant115,'/welcome/plant-116.webp':welcomePlant116,'/welcome/plant-117.webp':welcomePlant117,'/welcome/plant-118.webp':welcomePlant118,'/welcome/plant-119.webp':welcomePlant119,'/welcome/plant-120.webp':welcomePlant120,'/welcome/plant-121.webp':welcomePlant121,'/welcome/plant-122.webp':welcomePlant122,'/welcome/plant-123.webp':welcomePlant123,'/welcome/plant-124.webp':welcomePlant124,'/welcome/plant-125.webp':welcomePlant125,'/welcome/plant-126.webp':welcomePlant126,'/welcome/plant-127.webp':welcomePlant127,'/welcome/plant-128.webp':welcomePlant128,'/welcome/plant-129.webp':welcomePlant129,'/welcome/plant-130.webp':welcomePlant130,'/welcome/plant-131.webp':welcomePlant131,'/welcome/plant-132.webp':welcomePlant132,'/welcome/plant-133.webp':welcomePlant133,'/welcome/plant-134.webp':welcomePlant134,'/welcome/plant-135.webp':welcomePlant135,'/welcome/plant-136.webp':welcomePlant136,'/welcome/plant-137.webp':welcomePlant137,'/welcome/plant-138.webp':welcomePlant138,'/welcome/plant-139.webp':welcomePlant139,'/welcome/plant-140.webp':welcomePlant140,'/welcome/plant-141.webp':welcomePlant141};
import manifest from '../public/manifest.json';
import serviceWorker from '../public/sw.js';
import offline from '../public/offline.html';
import appIcon192 from '../public/icons/icon-192.png';
import appIcon512 from '../public/icons/icon-512.png';
import appIconMaskable from '../public/icons/icon-maskable-512.png';
import appIconApple from '../public/icons/apple-touch-icon.png';
import appIconIco from '../public/icons/plant.ico';
import shortcuts from '../public/downloads/leaf-archive-shortcuts.zip';
const desktopAssets={'/icons/icon-192.png':[appIcon192,'image/png'],'/icons/icon-512.png':[appIcon512,'image/png'],'/icons/icon-maskable-512.png':[appIconMaskable,'image/png'],'/icons/apple-touch-icon.png':[appIconApple,'image/png'],'/icons/plant.ico':[appIconIco,'image/x-icon'],'/downloads/leaf-archive-shortcuts.zip':[shortcuts,'application/zip']};
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const db=env=>{if(!env.DB)throw new Error('档案存储暂时不可用');return env.DB};
const photoPath=x=>typeof x==='string'&&/^\/(images\/[a-f0-9-]+|assets\/[A-Za-z0-9_]+\.jpg)$/.test(x);
const plantStatuses=['生长中','需关注','休眠中','已赠出','已死亡'];
const validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
function valid(p){
 if(!p||typeof p!=='object')throw new Error('无效的档案');const out={};
 const fields=['name','latin','number','sourceNumber','source','family','genus','kingdom','division','className','order','tribe','section','series','species','identification','variety','form','infraspecific','description','origin','individualInfo','price','date','location','status','light','water','substrate','notes','lastWater','nextWater'];
 for(const f of fields){out[f]=String(p[f]??'').trim();if(out[f].length>10000)throw new Error('内容过长')}
 if(Object.hasOwn(p,'taxonomyPaths')){out.taxonomyPaths=validTaxonomyPaths(p.taxonomyPaths);Object.assign(out,syncFlatClassification(out))}
 if(Object.hasOwn(p,'originLocation'))out.originLocation=validOriginLocation(p.originLocation);
 if(out.status&&!plantStatuses.includes(out.status))throw new Error('植物状态无效');
 if(!out.name||!out.number)throw new Error('请填写中文名和收藏编号');
 if(out.price!==''&&(!Number.isFinite(Number(out.price))||Number(out.price)<0))throw new Error('价格应为非负数字');
 if(!['','species','unresolved','hybrid','aff','cf'].includes(out.identification))throw new Error('鉴定类别无效');
 if(p.taxonomyDetached===true)Object.assign(out,detachClassification(out));
 if(out.identification==='hybrid'&&!out.species)throw new Error('杂交种请填写名称或亲本组合');
 if(out.identification==='hybrid'&&(out.variety||out.form||out.infraspecific))throw new Error('杂交种暂不支持种下分类');
 if(out.identification==='unresolved'&&(out.variety||out.form||out.infraspecific))throw new Error('未定种不能添加种下分类');
 if(['aff','cf'].includes(out.identification)&&(out.variety||out.form))throw new Error('aff. 和 cf. 不能同时填写变种或变型');
 if(['aff','cf'].includes(out.identification)&&!out.species)throw new Error('aff. 和 cf. 请填写基础种名');
 if(plantPath(out).some(p=>p.name.length>200))throw new Error('分类名称最多 200 字');
 out.photos=Array.isArray(p.photos)?p.photos.filter(photoPath).slice(0,12):[];
 out.photoDates={};for(const url of out.photos){const date=p.photoDates?.[url];if(date){if(!validDate(date))throw new Error('照片日期无效');out.photoDates[url]=date}}
 const logs=Array.isArray(p.logs)?p.logs:[];if(logs.length>300)throw new Error('每株植物最多保存 300 条生长记录');
 out.logs=logs.filter(x=>typeof x?.text==='string'&&typeof x?.date==='string').map(x=>{
  if(x.date&&!validDate(x.date))throw new Error('生长记录日期无效');
  const photos=Array.isArray(x.photos)?x.photos.filter(photoPath).slice(0,6):[];
  return {id:typeof x.id==='string'?x.id.slice(0,80):crypto.randomUUID(),date:x.date,type:String(x.type||'观察').slice(0,20),text:x.text.slice(0,3000),photos};
 });return out;
}
async function reconcilePlantTaxonomy(p,env,who,exceptId){
 if(!p.taxonomyPaths)return p;
 const plants=(await db(env).prepare('SELECT id,data FROM plants WHERE owner=?').bind(who).all()).results.map(r=>JSON.parse(r.data));
 const taxa=(await db(env).prepare('SELECT data FROM taxa WHERE owner=?').bind(who).all()).results.map(r=>JSON.parse(r.data));
 for(const {key} of taxonomySystems)p.taxonomyPaths[key]=canonicalPath(p.taxonomyPaths[key],buildTree(plants,taxa,key));
 return syncFlatClassification(p);
}
// Generate status history atomically with the archive write, including editor saves.
function recordStatusChange(p,current,change={}){
 const history=new Map((current.logs||[]).filter(l=>l.type==='状态变更').map(l=>[l.id,l]));
 p.logs=p.logs.flatMap(l=>l.type==='状态变更'?(history.has(l.id)?[history.get(l.id)]:[]):[l]);
 for(const [id,entry] of history)if(!p.logs.some(l=>l.id===id))p.logs.push(entry);
 if(p.status!==(current.status||'')){
  const date=change?.date||new Date().toISOString().slice(0,10);
  if(!validDate(date))throw new Error('状态变更日期无效');
  const note=typeof change?.note==='string'?change.note.trim():'';
  if(note.length>3000)throw new Error('状态变更备注最多 3000 字');
  const fromStatus=current.status||'',toStatus=p.status;
  p.logs.push({id:crypto.randomUUID(),date,type:'状态变更',fromStatus,toStatus,text:(fromStatus||'未填写')+' → '+(toStatus||'未填写')+(note?'\n'+note:''),photos:[]});
 }
 if(p.logs.length>300)throw new Error('每株植物最多保存 300 条生长记录');
}
export default {async fetch(request,env){const u=new URL(request.url);try{
const authResponse=await authRoutes(request,env);if(authResponse)return authResponse;
const migrationResponse=await migrationPhoto(request,env);if(migrationResponse)return migrationResponse;
const downloadsResponse=await migrationDownloads(request,env);if(downloadsResponse)return downloadsResponse;
if(u.pathname==='/manifest.webmanifest')return new Response(JSON.stringify(manifest),{headers:{'Content-Type':'application/manifest+json; charset=utf-8','Cache-Control':'no-cache'}});
if(u.pathname==='/sw.js')return new Response(serviceWorker,{headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache','Service-Worker-Allowed':'/'}});
if(u.pathname==='/offline.html')return new Response(offline,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});
if(desktopAssets[u.pathname]){const [data,mime]=desktopAssets[u.pathname];const headers={'Content-Type':mime,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'};if(mime==='application/zip')headers['Content-Disposition']='attachment; filename="leaf-archive-shortcuts.zip"';return publicBinary(request,data,mime,headers)}
if(u.pathname==='/origins'||u.pathname==='/origins/')return new Response(originMapHtml,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
if(u.pathname.startsWith('/map-boundaries/')){const countryMatch=/^\/map-boundaries\/admin1\/([A-Z]{2})\.json$/.exec(u.pathname);const data=(countryMatch?admin1Countries[countryMatch[1]]:null)||{'/map-boundaries/admin1.json':admin1Json,'/map-boundaries/US-counties.json':usCountiesJson,'/map-boundaries/AU-admin2.json':auCountiesJson}[u.pathname];if(data)return publicBinary(request,data,'application/json; charset=utf-8',{'Content-Encoding':'gzip','Cache-Control':'public, max-age=3600, no-transform'});}
if(u.pathname==='/origin-map.js')return publicAsset(request,originMapJs,'text/javascript; charset=utf-8');
if(u.pathname==='/origin-map.css')return publicAsset(request,originMapCss,'text/css; charset=utf-8');
if(u.pathname==='/meadow-paper-wide.webp')return publicAsset(request,meadowPaperWide,'image/webp',true);
if(u.pathname==='/meadow-paper-tall.webp')return publicAsset(request,meadowPaperTall,'image/webp',true);
if(u.pathname==='/meadow-paper.png')return publicAsset(request,meadowPaper,'image/png',true);
if(u.pathname==='/orchid-paper.webp')return publicAsset(request,orchidPaper,'image/webp',true);
if(u.pathname==='/map-relief.webp')return publicAsset(request,mapRelief,'image/webp',true);
if(u.pathname==='/map-licenses.txt')return new Response(mapLicenses,{headers:{'Content-Type':'text/plain; charset=utf-8'}});
if(u.pathname==='/leaflet.css')return publicAsset(request,leafletCss,'text/css; charset=utf-8');
if(u.pathname==='/geography.js')return publicAsset(request,geographyJs,'text/javascript; charset=utf-8');
if(u.pathname==='/classification'||u.pathname==='/classification/')return new Response(classificationHtml,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
if(['/', '/collection','/collection/'].includes(u.pathname))return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
if(welcomeIcons[u.pathname])return publicAsset(request,welcomeIcons[u.pathname],'image/webp',true);
if(u.pathname==='/style.css')return publicAsset(request,css,'text/css; charset=utf-8');
if(u.pathname==='/photo-date.js')return publicAsset(request,photoDateJs,'text/javascript; charset=utf-8');
if(u.pathname==='/choice-layout.js')return publicAsset(request,choiceLayoutJs,'text/javascript; charset=utf-8');
if(u.pathname==='/taxonomy-gestures.js')return publicAsset(request,taxonomyGesturesJs,'text/javascript; charset=utf-8');
if(u.pathname==='/taxonomy-editor.js')return publicAsset(request,taxonomyEditorJs,'text/javascript; charset=utf-8');
if(u.pathname==='/taxonomy.js')return publicAsset(request,taxonomyJs,'text/javascript; charset=utf-8');
if(u.pathname==='/welcome-plants.js')return publicAsset(request,welcomePlantsJs,'text/javascript; charset=utf-8');
if(u.pathname==='/paper-shell.js')return publicAsset(request,paperShellJs,'text/javascript; charset=utf-8');
if(u.pathname==='/app.js')return publicAsset(request,js,'text/javascript; charset=utf-8');
if(assets[u.pathname])return publicAsset(request,assets[u.pathname],'image/jpeg',true);
if(!u.pathname.startsWith('/api/')&&!u.pathname.startsWith('/images/'))return new Response('Not found',{status:404});
const who=(await identity(request,env))?.owner;if(!who)return json({error:'请先登录，再访问你的植物档案。'},401);
if(request.method!=='GET'){const origin=request.headers.get('Origin');if(origin&&origin!==u.origin)return json({error:'请求来源无效'},403)}
if(u.pathname==='/api/map/geocode')return geocodingRoute(request,env);
if(u.pathname==='/api/taxa'&&request.method==='GET'){
 const r=await db(env).prepare('SELECT id, data FROM taxa WHERE owner = ? ORDER BY created').bind(who).all();return json(r.results.map(x=>({id:x.id,...JSON.parse(x.data)})));
}
if((u.pathname==='/api/taxa'&&request.method==='POST')||(u.pathname.startsWith('/api/taxa/')&&request.method==='PUT')){
 const input=await request.json();const system=taxonomySystem(input.system),path=validPath(input.path,input.system);
 if(!Array.isArray(input.references)||!input.references.every(photoPath))return json({error:'参考图无效'},400);
 if(input.references.length&&!referenceRank(path.at(-1).rank))return json({error:'仅种级及以下分类可导入参考图'},400);
 for(const url of input.references.filter(x=>x.startsWith('/images/'))){
  if(!await db(env).prepare('SELECT id FROM images WHERE id = ? AND owner = ?').bind(url.split('/').pop(),who).first())return json({error:'参考图不存在或不属于当前账号'},400);
 }
 const p={path,system,references:[...new Set(input.references)],_revision:crypto.randomUUID()};
 if(request.method==='POST'){
  const savedTaxa=(await db(env).prepare('SELECT data FROM taxa WHERE owner=?').bind(who).all()).results.map(r=>JSON.parse(r.data)),savedPlants=(await db(env).prepare('SELECT data FROM plants WHERE owner=?').bind(who).all()).results.map(r=>JSON.parse(r.data)),tree=buildTree(savedPlants,savedTaxa,system);
  path.splice(0,path.length-1,...canonicalPath(path.slice(0,-1),tree));if([...tree.nodes.values()].some(n=>sameTaxon(n,path.at(-1))))return json({error:'相同层级和名称已存在，请编辑或复用已有分类'},409);
  const id=crypto.randomUUID();await db(env).prepare('INSERT INTO taxa (id,owner,path_key,data,created) VALUES (?,?,?,?,?)').bind(id,who,storagePathKey(path,system),JSON.stringify(p),new Date().toISOString()).run();return json({id,...p},201);
 }
 const id=u.pathname.split('/').pop();const row=await db(env).prepare('SELECT id, data FROM taxa WHERE id = ? AND owner = ?').bind(id,who).first();
 if(!row)return json({error:'分类不存在'},404);
 const current=JSON.parse(row.data);
 if(!request.headers.get('If-Match'))return json({error:'请重新打开分类后保存'},428);
 if(request.headers.get('If-Match')!=='"'+current._revision+'"')return json({error:'分类已在其他设备修改，请关闭后重新打开'},409);
 if(taxonomySystem(current.system)!==system||pathKey(current.path)!==pathKey(path))return json({error:'参考图管理不能修改分类路径'},400);
 const r=await db(env).prepare('UPDATE taxa SET data = ? WHERE id = ? AND owner = ? AND data = ?').bind(JSON.stringify(p),id,who,row.data).run();
 if(!r.meta?.changes)return json({error:'分类刚刚在其他设备更新，请重新打开'},409);
 return json({id,...p});
}
if(u.pathname==='/api/plants'&&request.method==='GET'){const r=await db(env).prepare('SELECT id, data FROM plants WHERE owner = ? ORDER BY created DESC').bind(who).all();return json(r.results.map(x=>{const p=JSON.parse(x.data);return {id:x.id,...p,_revision:p._revision||'legacy'}}))}
if(u.pathname==='/api/plants'&&request.method==='POST'){const p={...await reconcilePlantTaxonomy(valid(await request.json()),env,who),_revision:crypto.randomUUID()};p.logs=p.logs.filter(l=>l.type!=='状态变更');const id=crypto.randomUUID();await db(env).prepare('INSERT INTO plants (id,owner,number,data,created) VALUES (?,?,?,?,?)').bind(id,who,p.number,JSON.stringify(p),new Date().toISOString()).run();return json({id,...p},201)}
if(u.pathname.startsWith('/api/plants/')&&['PUT','DELETE'].includes(request.method)){
 const id=u.pathname.split('/').pop();const row=await db(env).prepare('SELECT id, data FROM plants WHERE id = ? AND owner = ?').bind(id,who).first();
 if(!row)return json({error:'档案不存在，可能已在其他窗口删除。'},404);
 const current=JSON.parse(row.data),revision=current._revision||'legacy';
 const expected=request.headers.get('If-Match');
 if(!expected)return json({error:'请刷新页面后重试，以读取最新的云端档案。'},428);
 if(expected!=='"'+revision+'"')return json({error:'档案已在其他窗口或设备修改。当前输入已保留，请复制需要的内容，再关闭并重新打开档案。'},409);
 if(request.method==='DELETE'){
  const result=await db(env).prepare('DELETE FROM plants WHERE id = ? AND owner = ? AND data = ?').bind(id,who,row.data).run();
  if(!result.meta?.changes)return json({error:'档案刚刚在其他窗口更新，请重新打开后再操作。'},409);
  return json({ok:true});
 }
 const input=await request.json();if(!Object.hasOwn(input,'taxonomyPaths')&&current.taxonomyPaths)input.taxonomyPaths=current.taxonomyPaths;const p={...await reconcilePlantTaxonomy(valid(input),env,who,id),_revision:crypto.randomUUID()};
 if(!Object.hasOwn(input,'originLocation')&&current.originLocation)p.originLocation=current.originLocation;
 recordStatusChange(p,current,input.statusChange);
 const result=await db(env).prepare('UPDATE plants SET number = ?, data = ? WHERE id = ? AND owner = ? AND data = ?').bind(p.number,JSON.stringify(p),id,who,row.data).run();
 if(!result.meta?.changes)return json({error:'档案刚刚在其他窗口更新。当前输入已保留，请复制需要的内容，再重新打开档案。'},409);
 return json({id,...p});
}
if(u.pathname==='/api/images'&&request.method==='POST'){const f=await request.formData();const file=f.get('file');if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type))return json({error:'请选择 JPG、PNG 或 WebP 图片'},400);if(file.size>20*1024*1024)return json({error:'每张图片不得超过 20 MB'},400);if(!env.BUCKET)throw new Error('图片存储暂时不可用');const bytes=await file.arrayBuffer();const b=new Uint8Array(bytes);const magic=(file.type==='image/jpeg'&&b[0]===255&&b[1]===216)||(file.type==='image/png'&&b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71)||(file.type==='image/webp'&&new TextDecoder().decode(b.slice(0,4))==='RIFF'&&new TextDecoder().decode(b.slice(8,12))==='WEBP');if(!magic)return json({error:'图片格式不匹配'},400);const id=crypto.randomUUID();await env.BUCKET.put(who+'/'+id,bytes,{httpMetadata:{contentType:file.type}});await db(env).prepare('INSERT INTO images (id,owner,mime) VALUES (?,?,?)').bind(id,who,file.type).run();return json({url:'/images/'+id})}
if(u.pathname.startsWith('/images/')&&request.method==='GET'){const id=u.pathname.split('/').pop();const row=await db(env).prepare('SELECT mime FROM images WHERE id = ? AND owner = ?').bind(id,who).first();if(!row)return new Response('Not found',{status:404});const object=await env.BUCKET.get(who+'/'+id);if(!object)return new Response('Not found',{status:404});return new Response(object.body,{headers:{'Content-Type':row.mime,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})}
return json({error:'未找到此操作'},404);
}catch(e){console.error(e);if(e.status===409)return json({error:e.message},409);if(['分类体系无效','分类路径数据无效','分类层级无效，且每层中文或英文至少填写一项（最多 200 字）','产地来源链接无效','产地位置无效','产地经纬度无效','产地位置内容过长','产地国家代码无效','产地位置精度无效','植物状态无效','状态变更日期无效','状态变更备注最多 3000 字','aff. 和 cf. 请填写基础种名','分类路径无效','分类层级或名称无效','鉴定类别无效','杂交种请填写名称或亲本组合','杂交种暂不支持种下分类','未定种不能添加种下分类','aff. 和 cf. 不能同时填写变种或变型','分类名称最多 200 字','照片日期无效','生长记录日期无效','每株植物最多保存 300 条生长记录'].includes(e.message))return json({error:e.message},400);const duplicate=String(e).includes('UNIQUE');return json({error:duplicate?(u.pathname.startsWith('/api/taxa')?'该分类已存在，请在分类树中管理参考图。':'收藏编号已存在，请使用其他编号。'):e.message==='档案存储暂时不可用'||e.message==='图片存储暂时不可用'?e.message:'操作未完成，请检查填写内容后重试。'},duplicate?409:500)}}};
