import {get} from 'node:http';
import {findKnowledge} from './knowledge.mjs';

const defaultSocket='\0leaf-archive-recognition-v1';

export function createArchiveTaxonomy(socketPath=defaultSocket){
 return async (values,signal)=>{
  const names=new Set();
  for(const value of values){
   if(typeof value!=='string')continue;
   const name=value.trim();
   if(/^[\p{Script=Han}]{2,30}$/u.test(name)||/^[A-Za-z][A-Za-z .×-]{0,110}$/.test(name))names.add(name);
  }
  if(!names.size)return [];
  const params=new URLSearchParams();
  for(const name of [...names].slice(0,8))params.append('name',name);
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(700)]);
  const data=await new Promise(resolve=>{
   const request=get({socketPath,path:'/lookup?'+params,signal:deadline},response=>{
    if(response.statusCode!==200){response.resume();resolve([]);return}
    let json='';
    response.setEncoding('utf8');
    response.on('error',()=>resolve([]));
    response.on('data',chunk=>{
     json+=chunk;
     if(json.length>8192){response.destroy();resolve([])}
    });
    response.on('end',()=>{
     try{const rows=JSON.parse(json);resolve(Array.isArray(rows)?rows.slice(0,24):[])}catch{resolve([])}
    });
   });
   request.on('error',()=>resolve([]));
  });
  const checked=new Map();
  for(const name of data){
   const taxon=findKnowledge(name);
   if(taxon&&['species','genus'].includes(taxon.rank)){
    checked.set(taxon.name,{name:taxon.name,rank:taxon.rank,source:taxon.source,sourceName:taxon.sourceName});
   }
   if(checked.size===8)break;
  }
  return [...checked.values()];
 };
}
