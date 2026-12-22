import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {createPublicPages} from '../public-pages.mjs';

const pages = createPublicPages({hash: () => 'test'});
const get = path => pages.publicResponse(new Request('https://example.org/plant-id/' + path), path);
const script = await get('opening.js').text();

test('开屏仅在识别首页首次进入时播放，跳过直接关闭', async () => {
 const seen = new Map();
 for (const style of ['pencil', 'watercolor']) {
  seen.clear();
  let shows = 0, removed = 0, finish;
  const image = {}, button = {};
  const dialog = {
   setAttribute(){}, querySelector:s=>s==='img'?image:button,
   showModal(){shows++;this.open=true}, close(){this.open=false}, remove(){removed++},
  };
  const context = {
   sessionStorage:{getItem:k=>seen.get(k),setItem:(k,v)=>seen.set(k,v)},
   performance:{getEntriesByType:()=>[{type:'navigate'}]},
   location:new URL('https://example.org/plant-id/'),matchMedia:()=>({matches:false}),
   window:{addEventListener(){},removeEventListener(){}},
   document:{createElement:()=>dialog,documentElement:{dataset:{paper:style}},body:{dataset:{view:'identify'},append(){}}},
   setTimeout(fn,ms){assert.equal(ms,2850);finish=fn},clearTimeout(){},
  };
  vm.runInNewContext(script,context);
  assert.equal(shows,1);
  assert.equal(image.src,style==='pencil'?'/plant-id/opening-pencil.webp':'/plant-id/waiting-icons/plant-88.webp');
  assert.equal(get(image.src.slice('/plant-id/'.length)).headers.get('content-type'),'image/webp');
  if(style==='pencil')button.onclick();else finish();
  assert.equal(removed,1);
  vm.runInNewContext(script,context);
  assert.equal(shows,1);
 }
});

test('历史页、会话页、返回导航和减少动态效果均不启动开屏', async () => {
 for (const page of ['','history','chats']) {
  const html=await get(page).text();
  assert.match(html,/src="\/plant-id\/opening.js"/);
  const view=html.match(/data-view="([^"]+)"/)[1];
  for (const type of ['navigate','back_forward','reload']) {
   vm.runInNewContext(script,{
    document:{body:{dataset:{view}}},location:new URL('https://example.org/plant-id/'+page),
    performance:{getEntriesByType:()=>[{type}]},matchMedia:()=>({matches:page===''&&type==='navigate'}),
   });
  }
 }
});
