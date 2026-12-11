const SVG_NS='http://www.w3.org/2000/svg';

function svgNode(tag,attrs){
 var node=document.createElementNS(SVG_NS,tag);
 if(attrs){
  var keys=Object.keys(attrs);
  for(var i=0;i<keys.length;i++){
   node.setAttribute(keys[i],String(attrs[keys[i]]));
  }
 }
 return node;
}

export function greetingPeriod(){
 var h=new Date().getHours();
 if(h<6)return '夜深了';
 if(h<11)return '早安';
 if(h<14)return '午好';
 if(h<18)return '午后好';
 return '晚上好';
}

export function createBotanicalIllustration(kind){
 var svg=svgNode('svg',{viewBox:'0 0 120 120',width:'96',height:'96','aria-hidden':'true',class:'id-botanical-art'});
 svg.appendChild(svgNode('circle',{cx:'60',cy:'60',r:'52',fill:'#eaf1e2'}));
 if(kind==='notebook'){
  svg.appendChild(svgNode('rect',{x:'30',y:'24',width:'60',height:'72',rx:'10',fill:'#fffef9',stroke:'#7e9b76','stroke-width':'2.2'}));
  svg.appendChild(svgNode('path',{d:'M42 40h36M42 52h26',stroke:'#b5c8aa','stroke-width':'2.2','stroke-linecap':'round'}));
  svg.appendChild(svgNode('path',{d:'M60 82c0-15 10-25 20-26-1 14-9 23-20 26Zm0 0c-9-3-16-11-16-22 9 1 16 9 16 22Z',fill:'#dce8b9',stroke:'#193e31','stroke-width':'2','stroke-linejoin':'round'}));
  return svg;
 }
 if(kind==='chat'){
  svg.appendChild(svgNode('path',{d:'M26 36c0-6 5-11 11-11h46c6 0 11 5 11 11v34c0 6-5 11-11 11H52l-16 13V81h-1c-5 0-9-5-9-11V36Z',fill:'#fffef9',stroke:'#7e9b76','stroke-width':'2.2','stroke-linejoin':'round'}));
  svg.appendChild(svgNode('path',{d:'M60 66c0-14 9-23 19-24-1 13-9 21-19 24Zm0 0c-8-3-14-10-14-20 8 1 14 8 14 20Z',fill:'#dce8b9',stroke:'#193e31','stroke-width':'2','stroke-linejoin':'round'}));
  return svg;
 }
 svg.appendChild(svgNode('path',{d:'M60 92V44',stroke:'#193e31','stroke-width':'2.4','stroke-linecap':'round'}));
 svg.appendChild(svgNode('path',{d:'M60 68c13-1 23-10 25-23-13 1-23 10-25 23Z',fill:'#dce8b9',stroke:'#193e31','stroke-width':'2.2','stroke-linejoin':'round'}));
 svg.appendChild(svgNode('path',{d:'M60 60c-13-1-23-10-25-23 13 1 23 10 25 23Z',fill:'#cbe0ae',stroke:'#193e31','stroke-width':'2.2','stroke-linejoin':'round'}));
 svg.appendChild(svgNode('circle',{cx:'60',cy:'34',r:'8',fill:'#f5dfb0',stroke:'#9f7130','stroke-width':'2'}));
 svg.appendChild(svgNode('path',{d:'M42 92h36',stroke:'#8ba283','stroke-width':'2.4','stroke-linecap':'round'}));
 return svg;
}

export function createEmptyCard(kind,title,text,actionNode){
 var box=document.createElement('div');
 box.className='id-empty-card';
 box.appendChild(createBotanicalIllustration(kind));
 var heading=document.createElement('h3');
 heading.textContent=title;
 var desc=document.createElement('p');
 desc.className='muted';
 desc.textContent=text;
 box.appendChild(heading);
 box.appendChild(desc);
 if(actionNode)box.appendChild(actionNode);
 return box;
}
