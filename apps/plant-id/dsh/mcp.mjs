import {readFileSync} from 'node:fs';
import {findKnowledge,reviewPlantNames} from '../knowledge.mjs';
import {localFacts,localPhotos} from '../plant-sources.mjs';
import {comparisonEntries} from '../cultivar-comparison.mjs';

const versions=new Set(['2025-03-26','2025-06-18','2025-11-25']);
const normalize=value=>String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const chineseNames=Object.entries(JSON.parse(readFileSync(new URL('../knowledge/chinese-names.json',import.meta.url),'utf8')));
const displayNames=new Map(chineseNames.map(([label,latin])=>[normalize(latin),label]));
const readOnly={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
const lookup={
 name:'lookup_plant',
 description:'按学名、异名或常见中文名查阅识植助手公开植物资料。返回接受名、中文正式名、科属、专题事实、公开参考图、品种线索及原始出处。',
 annotations:readOnly,
 inputSchema:{type:'object',properties:{name:{type:'string',minLength:1,maxLength:120}},required:['name'],additionalProperties:false},
};
const agent={
 name:'plant_agent',
 title:'识植助手',
 description:'进入「识植助手」对话模式：识别植物照片、按线索辨认植物或回答植物养护鉴别问题时调用。你负责读取对话中的图像，工具返回与识植助手对话页一致的排版规范及候选学名公开资料。只传候选名称，不传照片、聊天记录或密钥。',
 annotations:readOnly,
 inputSchema:{type:'object',properties:{
  task:{type:'string',enum:['identify','question']},
  names:{type:'array',maxItems:4,items:{type:'string',minLength:1,maxLength:120}},
 },required:['task'],additionalProperties:false},
};
const workflowStart='在当前 AI 对话中用用户上传的照片和描述完成任务。照片由当前客户端读取；如果你看不到图像，请请求直接上传到对话或补充描述。只向植物资料工具发送候选名称。';
const identifyFormat=`请按「识植助手」网页对话页的卡片版式回复（使用简体中文，层次清晰，各字段独立成行，不要挤在同一段落，不要使用多余装饰符号或虚构链接）：

### 观察结果 · 请继续核对
- **一句话结论**：证据足够且定到种时写「最可能是 <中文名>（<学名>）」；证据不足时直说「目前无法确定，……」
- **当前判定层级**：<种 / 属 / 科 / 待定> · <判断依据或缺少的特征；仅凭名称未见实物图时保持待定>
- **名称核对**（仅当用户提供了名称线索时）：<输入名> → <名录接受名 / 异名对应的接受名 / 可能的拼写更正 / 俗名线索>（附出处；说明名称是线索，实际个体仍需看照片和特征）

### 候选植物
（最多 4 个，按概率从高到低；同种中文名、学名与异名合并为一个候选；全部候选 +「其他可能 / 证据不足」合计 100%）

#### 1. <中文名>（<拉丁学名> · <种/属/科>） — <概率>%
- **植物描述**：<1–2 句典型形态和有把握的生境，区分典型特征与本轮照片观察>
- **为什么可能**：<仅限照片确实可见或用户明确描述的支持依据>
- **怎么区分**：<容易核对的关键特征，未拍到的写为待核对项>
- **查阅植物资料**：<接受名 · 科属 · WFO / GBIF / POWO / 植物智 / 专题或品种线索出处链接；若有公开参考图可附作者与许可>

- **其他可能 / 证据不足**：<概率>%

### 本轮观察与待确认特征
- **照片中可见**：<列表；无图时写「未提供本轮照片」>
- **用户描述**：<列表>
- **待确认**：<列表>

### 下一步，拍清这些特征
- <最能区分前两名的 1–2 个补拍部位、角度或核对问题>

提示：百分比是基于现有证据的主观估计，未经统计校准。照片识别不能确认食用、药用或宠物接触的安全性。`;

const questionFormat=`请按「识植助手 · 植物养护助手」的对话页面风格回复（使用简体中文、清晰自然的纯文本分段，不要输出多余 Markdown 星号或虚构图片占位）：
1. 先直接回答查到的内容，严格区分「名录与文献事实」「一般园艺经验」「个案仍需核对之处」。
2. 若当前层级不足（仅到属/科）或名称有歧义，先指出差异并说明还需要核对哪个特征。
3. 仅引用工具实际返回的资料链接与出处，在回复末尾附「参考资料」；查不到的部分只具体说明缺失方面，有学名或分布资料时不笼统说没有资料。
4. 若工具返回了公开参考图（photos），可按「物种名 · 作者 · 许可 · 原图链接」列出，不编造图库外照片。
5. 严格对应常见食虫植物属名与捕虫结构：Sarracenia＝瓶子草属（瓶状叶）、Nepenthes＝猪笼草属（垂吊捕虫笼）、Dionaea＝捕蝇草属（夹状叶）、Drosera＝茅膏菜属（黏液腺毛）、Drosophyllum＝露叶毛毡苔属（黏液腺毛）、Byblis＝彩虹草属（黏液腺毛）、Pinguicula＝捕虫堇属（黏液叶面）、Utricularia＝狸藻属（吸囊）。严禁混译属名或把瓶状／夹状陷阱植物说成最易与 Drosera 混淆。
6. 不把无法确认的食用或药用安全性当作事实。`;

const workflows={
 identify:{
  name:'identify_plant',title:'识别植物',
  description:'按识植助手对话页版式根据照片或描述识别植物，查询接受名、专题事实与品种线索，并给出候选、区分方法和补拍建议。',
  guide:workflowStart+'\n首轮直接比较最相似的具体物种，优先提炼照片中有区分力的结构排除近缘种；严禁混用不同属的捕虫结构（如 Sarracenia 瓶状叶与 Drosera 黏液腺毛）。同一种植物（中文名、学名与异名）只列为一个候选。\n推测出候选后，用 lookup_plant 或 plant_agent 逐个核对。名录结果只用来核对分类、典型特征和出处。\n\n'+
   identifyFormat+'\n\n'+readFileSync(new URL('../persona.txt',import.meta.url),'utf8'),
 },
 question:{
  name:'plant_question',title:'植物问答',
  description:'按识植助手植物养护助手对话风格核对植物名称，并基于公开资料回答鉴别、形态、生境或养护问题。',
  guide:workflowStart+'\n如果有明确植物名称，用 lookup_plant 或 plant_agent 核对接受名、异名、学名拼写、科属与公开专题资料。\n\n'+questionFormat,
 },
};
const publicPrompts=Object.values(workflows).map(({guide,...prompt})=>prompt);
const validName=value=>typeof value==='string'&&value.trim()&&value.length<=120;
const response=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});

async function enrichEntry(match,query,{origin='https://gloriouscarnivorousplants.top',lookupSources}={}){
 const displayName=displayNames.get(normalize(match.name))||'';
 const facts=localFacts(match.name);
 const photos=localPhotos(match.name).map(photo=>({...photo,url:origin+photo.src}));
 const comparisons=comparisonEntries({name:query,candidates:[{scientificName:match.name}]}).slice(0,5)
  .map(({label,kind,taxon,traits,limits,sources,labelMatch,registrationOnly})=>({
   label,kind,...(taxon?{taxon}:{}),...(traits?{traits}:{}),...(limits?{limits}:{}),sources,labelMatch,registrationOnly,
  }));
 const onlineFacts=lookupSources?await lookupSources(match.name).catch(()=>[]):[];
 const seenUrls=new Set(facts.map(item=>item.url));
 const mergedFacts=[...facts,...onlineFacts.filter(item=>!seenUrls.has(item.url))];
 return {
  ...match,
  ...(displayName?{displayName}:{}),
  ...(mergedFacts.length?{facts:mergedFacts}:{}),
  ...(photos.length?{photos}:{}),
  ...(comparisons.length?{comparisons}:{}),
 };
}

export async function plantKnowledge(name,options={}){
 const entry=findKnowledge(name);
 if(entry)return [await enrichEntry(entry,name,options)];
 const reviews=await reviewPlantNames({name,description:'',commonSearch:async()=>[]});
 const entries=[];
 for(const review of reviews){
  if(!review.name)continue;
  const match=findKnowledge(review.name,review.rank);
  if(match)entries.push(await enrichEntry({...match,lookup:review.kind,input:review.input},name,options));
 }
 return entries;
}

function deduplicateTaxa(candidates){
 const unique=new Map();
 for(const candidate of candidates){
  for(const entry of candidate.entries){
   const key=entry.rank+'\0'+normalize(entry.name);
   if(!unique.has(key))unique.set(key,{...entry,matchedInputs:[candidate.name]});
   else{
    const existing=unique.get(key);
    if(!existing.matchedInputs.includes(candidate.name))existing.matchedInputs.push(candidate.name);
   }
  }
 }
 return [...unique.values()];
}

export async function knowledgeMcp(message,options={}){
 const id=message?.id??null;
 const ok=result=>response({jsonrpc:'2.0',id,result});
 const failed=(code,text)=>response({jsonrpc:'2.0',id,error:{code,message:text}},code===-32600?400:200);
 if(message?.jsonrpc!=='2.0'||typeof message.method!=='string'||
    !(id===null||typeof id==='string'||Number.isSafeInteger(id)))return failed(-32600,'Invalid Request');
 if(!Object.hasOwn(message,'id'))return new Response(null,{status:202});
 if(message.method==='initialize'){
  const requested=message.params?.protocolVersion;
  return ok({
   protocolVersion:versions.has(requested)?requested:'2025-11-25',capabilities:{tools:{},prompts:{}},
   serverInfo:{name:'Leaf Archive Plant Knowledge',title:'识植助手',version:'1.3.0'},
   instructions:'当前会话已接入「识植助手」。进行植物识别或植物问答时，请调用 plant_agent（或选用 identify_plant / plant_question 提示）并用 lookup_plant 核对候选接受名与出处；回复请严格采用识植助手对话页的卡片结构（结论与判定层级、名称核对、同种合并后的候选与100%概率分布、观察/待确认拆分、补拍建议及安全边界）。读取用户在本 AI 对话上传的照片，不要编造图库外来源。',
  });
 }
 if(message.method==='ping')return ok({});
 if(message.method==='prompts/list')return ok({prompts:publicPrompts});
 if(message.method==='prompts/get'){
  const prompt=Object.values(workflows).find(item=>item.name===message.params?.name);
  if(!prompt)return failed(-32602,'Unknown prompt');
  return ok({description:prompt.description,messages:[{role:'user',content:{type:'text',text:prompt.guide}}]});
 }
 if(message.method==='tools/list')return ok({tools:[lookup,agent]});
 if(message.method==='tools/call'){
  const args=message.params?.arguments;
  let result;
  if(message.params?.name===lookup.name&&validName(args?.name)&&Object.keys(args).length===1){
   result={entries:await plantKnowledge(args.name,options)};
  }else if(message.params?.name===agent.name){
   const {task,names=[]}=args??{};
   if((task!=='identify'&&task!=='question')||!Array.isArray(names)||names.length>4||
    !names.every(validName)||Object.keys(args).some(key=>key!=='task'&&key!=='names')){
    return failed(-32602,'Invalid plant_agent input');
   }
   const candidates=await Promise.all([...new Set(names.map(name=>name.trim()))].map(async name=>({
    name,entries:await plantKnowledge(name,options),
   })));
   const acceptedTaxa=deduplicateTaxa(candidates);
   result={
    mode:'识植助手对话模式',
    instructions:workflows[task].guide,
    responseFormat:task==='identify'?identifyFormat:questionFormat,
    candidates,
    acceptedTaxa,
   };
  }else return failed(-32602,'Unknown tool or invalid arguments');
  return ok({content:[{type:'text',text:JSON.stringify(result)}],structuredContent:result});
 }
 return failed(-32601,'Method not found');
}
