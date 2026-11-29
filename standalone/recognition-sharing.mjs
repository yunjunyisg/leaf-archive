import {createServer} from 'node:http';

export const recognitionSocket='\0leaf-archive-recognition-v1';
const latin="trim(coalesce(json_extract(data,'$.latin'),''))";
const genus="trim(coalesce(json_extract(data,'$.genus'),''))";
const species="trim(coalesce(json_extract(data,'$.species'),''))";
const taxon=`lower(CASE
 WHEN ${latin}<>'' THEN ${latin}
 WHEN instr(${species},' ')>0 THEN ${species}
 WHEN ${genus}<>'' AND ${species}<>'' THEN ${genus}||' '||${species}
 ELSE ${genus} END)`;
const eligible="coalesce(json_extract(data,'$.identification'),'') IN ('','species')";
const alias=`lower(${species})`;
const active="NOT EXISTS (SELECT 1 FROM account_security WHERE owner=plants.owner AND disabled=1)";

export function recognitionLookup(sql){
 // The indexes change in the same transaction as the plant, even during bulk deletion.
 sql.exec(`CREATE INDEX IF NOT EXISTS recognition_taxon_v1 ON plants(${taxon}) WHERE ${eligible};
  CREATE INDEX IF NOT EXISTS recognition_taxon_alias_v1 ON plants(${alias},${taxon}) WHERE ${eligible}`);
 const base=`SELECT DISTINCT ${taxon} AS name FROM plants WHERE ${eligible} AND ${active}`;
 const exact=sql.prepare(`${base} AND ${taxon}=? LIMIT 1`);
 const byAlias=sql.prepare(`${base} AND ${alias}=? AND ${taxon}<>'' AND length(${taxon})<=150 ORDER BY ${taxon} LIMIT 6`);
 const byGenus=sql.prepare(`${base} AND ${taxon}>=? AND ${taxon}<? AND length(${taxon})<=150 ORDER BY ${taxon} LIMIT 8`);
 return names=>{
  const result=new Set();
  for(const name of names){
   const key=name.trim().toLowerCase();
   for(const row of [...exact.all(key),...byAlias.all(key)])result.add(row.name);
  }
  for(const name of names){
   if(!/^[a-z]+$/i.test(name))continue;
   const prefix=name.toLowerCase()+' ';
   for(const row of byGenus.all(prefix,prefix+'\uffff'))result.add(row.name);
  }
  return [...result].slice(0,24);
 };
}

// A Unix listener keeps lookup outside the public website's HTTP router.
export function recognitionServer(lookup){
 return createServer({requestTimeout:3000,headersTimeout:3000,maxHeaderSize:8192},(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  if(req.method!=='GET'||!req.url?.startsWith('/lookup?')){
   res.writeHead(404);res.end();return;
  }
  const names=new URLSearchParams(req.url.slice('/lookup?'.length)).getAll('name');
  if(!names.length||names.length>8||names.some(name=>!name.trim()||name.length>150)){
   res.writeHead(400);res.end();return;
  }
  try{
   res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(lookup(names)));
  }catch{res.destroy()}
 });
}
