import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as taxonomy from '../shared/taxonomy.js';

const read=file=>readFileSync(file,'utf8');
const app=read('public/app.js');

test('档案默认简洁，详细视图按体系列出已录入层级及共享译名',()=>{
 const genus={rank:'genus',name:'Drosera',nameEn:'Drosera'};
 const plant={taxonomyPaths:{apg4:[genus],itis:[{rank:'superfamily',name:'Example'}]}};
 const taxa=[{system:'apg4',path:[{...genus,nameZh:'茅膏菜属'}]}];
 const context={...taxonomy,taxa,escape:String,selectedTaxonomySystem:'apg4'};
 vm.runInNewContext(app.slice(app.indexOf('function detailFields('),app.indexOf('function openDetail(')),context);
 const [brief,full]=context.detailInformation(plant,[['收藏编号','PL-013'],['来源编号','A-123'],['购入日期','']]).split('<section id="detailFull" hidden>');
 assert.match(brief,/PL-013/);
 assert.doesNotMatch(brief,/A-123|总科/);
 assert.match(full,/A-123.*APG IV.*茅膏菜属 \/ Drosera.*ITIS.*总科.*Example/);
 assert.doesNotMatch(full,/购入日期|未填写/);
 const panels={detailBrief:{hidden:false},detailFull:{hidden:true}};
 const buttons=Object.keys(panels).map(id=>({getAttribute:()=>id,setAttribute(){}}));
 context.$=selector=>panels[selector.slice(1)];
 context.$$=()=>buttons;
 context.bindDetailInformation();
 for(const i of [1,0]){
  buttons[i].onclick();
  assert.equal(panels.detailBrief.hidden,i===1);
  assert.equal(panels.detailFull.hidden,i===0);
 }
});

test('从我的返回或历史导航时，即使会话存储不可用也不播放开屏',()=>{
 const splash='(()=>{'+app.split('(()=>{')[1].split('})();')[0]+'})();';
 for(const [query,type] of [['?from=account','navigate'],['','back_forward'],['','reload']]){
  const location=new URL('https://example.org/collection'+query);
  const document={body:{dataset:{}},querySelector(selector){
   assert.equal(selector,'#welcomeSplash');
   return {showModal:()=>assert.fail('重复开屏')};
  }};
  vm.runInNewContext(splash,{document,URL,location,window:{performance:{getEntriesByType:()=>[{type}]}}});
 }
 assert.match(read('standalone/profile-client.js'),/collection\?from=account/);
});

test('植藏标识仅作展示',()=>{
 for(const page of ['public/index.html','public/classification.html','public/origins.html','standalone/profile-page.html']){
  assert.match(read(page),/<div class="brand">/);
  assert.doesNotMatch(read(page),/data-leaf-refresh|<a class="brand"/);
 }
 assert.doesNotMatch(read('standalone/account-ui.js'),/data-leaf-refresh|location\.reload/);
});
