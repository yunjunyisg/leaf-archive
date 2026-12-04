import {randomUUID} from 'node:crypto';
import {enrichIdentification,findKnowledge} from './knowledge.mjs';

const normalize=value=>String(value||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');

export function threadPlantIdentity(threadId,answer,plantName=''){
 const enriched=enrichIdentification(answer);
 const first=enriched?.candidates?.[0];
 const rawLatin=String(first?.knowledge?.name||first?.scientificName||'').trim();
 const matched=rawLatin?findKnowledge(rawLatin,first?.rank):null;
 const speciesName=matched?.rank==='species'?matched.name:(first?.rank==='种'&&rawLatin?rawLatin:'');
 const label=String(first?.displayName||first?.name||matched?.name||rawLatin||plantName||'').trim().slice(0,120);
 const key=speciesName?`species:${normalize(speciesName)}`:`thread:${threadId}`;
 return {key,label};
}

function parseJson(raw,fallback){
 try{return JSON.parse(raw)}catch{return fallback}
}

export function createPlantChats(sql,now){
 const maxChats=200,maxMessages=200;
 sql.exec(`CREATE TABLE IF NOT EXISTS plant_chats(
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  label TEXT NOT NULL,
  plant TEXT NOT NULL DEFAULT '',
  rank TEXT NOT NULL DEFAULT '',
  record_json TEXT NOT NULL DEFAULT '{}',
  last_preview TEXT NOT NULL DEFAULT '',
  message_count INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL,
  UNIQUE(owner,subject)
 );
 CREATE INDEX IF NOT EXISTS plant_chats_owner ON plant_chats(owner,updated DESC,id);
 CREATE TABLE IF NOT EXISTS plant_chat_messages(
  id TEXT PRIMARY KEY,
  chat TEXT NOT NULL REFERENCES plant_chats(id) ON DELETE CASCADE,
  owner TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('user','assistant')),
  content TEXT NOT NULL,
  meta_json TEXT NOT NULL DEFAULT '{}',
  created INTEGER NOT NULL
 );
 CREATE INDEX IF NOT EXISTS plant_chat_messages_chat ON plant_chat_messages(chat,owner,created);`);

 const findBySubject=sql.prepare('SELECT * FROM plant_chats WHERE owner=? AND subject=?');
 const findById=sql.prepare('SELECT * FROM plant_chats WHERE id=? AND owner=?');
 const countByOwner=sql.prepare('SELECT count(*) AS total FROM plant_chats WHERE owner=?');
 const listChats=sql.prepare('SELECT id,subject,label,plant,rank,last_preview,message_count,created,updated FROM plant_chats WHERE owner=? ORDER BY updated DESC,id LIMIT 200');
 const searchChats=sql.prepare(`SELECT DISTINCT c.id,c.subject,c.label,c.plant,c.rank,c.last_preview,c.message_count,c.created,c.updated
  FROM plant_chats c
  LEFT JOIN plant_chat_messages m ON m.chat=c.id AND m.owner=c.owner
  WHERE c.owner=? AND (
   instr(lower(c.label),?)>0 OR
   instr(lower(c.plant),?)>0 OR
   instr(lower(c.subject),?)>0 OR
   instr(lower(c.last_preview),?)>0 OR
   instr(lower(coalesce(m.content,'')),?)>0
  )
  ORDER BY c.updated DESC,c.id LIMIT 200`);
 const listMessages=sql.prepare('SELECT id,role,content,meta_json,created FROM plant_chat_messages WHERE chat=? AND owner=? ORDER BY created,rowid');
 const countMessages=sql.prepare('SELECT count(*) AS total FROM plant_chat_messages WHERE chat=? AND owner=?');
 const insertChat=sql.prepare('INSERT INTO plant_chats(id,owner,subject,label,plant,rank,record_json,last_preview,message_count,created,updated) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
 const updateChatMeta=sql.prepare('UPDATE plant_chats SET label=?,plant=?,rank=?,record_json=?,updated=? WHERE id=? AND owner=?');
 const updateChatAfterMessage=sql.prepare('UPDATE plant_chats SET label=?,plant=?,rank=?,record_json=?,last_preview=?,message_count=?,updated=? WHERE id=? AND owner=?');
 const insertMessage=sql.prepare('INSERT INTO plant_chat_messages(id,chat,owner,role,content,meta_json,created) VALUES (?,?,?,?,?,?,?)');
 const trimMessages=sql.prepare('DELETE FROM plant_chat_messages WHERE rowid IN (SELECT rowid FROM plant_chat_messages WHERE chat=? AND owner=? ORDER BY created DESC,rowid DESC LIMIT -1 OFFSET ?)');
 const removeChat=sql.prepare('DELETE FROM plant_chats WHERE id=? AND owner=?');

 const serializeChat=row=>({
  id:row.id,
  subject:row.subject,
  label:row.label,
  plant:row.plant,
  rank:row.rank,
  lastPreview:row.last_preview,
  messageCount:row.message_count,
  created:row.created,
  updated:row.updated,
 });

 const serializeMessage=row=>({
  id:row.id,
  role:row.role,
  content:row.content,
  meta:parseJson(row.meta_json,{}),
  created:row.created,
 });

 const normalizeRecord=record=>({
  summary:String(record?.summary||'').slice(0,1000),
  candidates:Array.isArray(record?.candidates)?record.candidates.map(item=>String(item||'').trim().slice(0,120)).filter(Boolean).slice(0,4):[],
 });

 const chooseRecord=(next,existingJson)=>{
  const clean=normalizeRecord(next);
  if(clean.summary||clean.candidates.length)return JSON.stringify(clean);
  return existingJson||'{}';
 };

 const previewOf=text=>String(text||'').replace(/\s+/g,' ').trim().slice(0,120);

 return {
  list(owner,query=''){
   const term=normalize(query);
   const rows=term?searchChats.all(owner,term,term,term,term,term):listChats.all(owner);
   return rows.map(serializeChat);
  },
  resolve(owner,subjectKey){
   const row=findBySubject.get(owner,subjectKey);
   if(!row)return null;
   return {
    chat:serializeChat(row),
    record:normalizeRecord(parseJson(row.record_json,{})),
    messages:listMessages.all(row.id,owner).map(serializeMessage),
   };
  },
  get(owner,chatId){
   const row=findById.get(chatId,owner);
   if(!row)return null;
   return {
    chat:serializeChat(row),
    record:normalizeRecord(parseJson(row.record_json,{})),
    messages:listMessages.all(row.id,owner).map(serializeMessage),
   };
  },
  ensure(owner,{subject,plant='',rank='',record={}}){
   const ts=now();
   const existing=findBySubject.get(owner,subject.key);
   if(existing){
    const label=subject.label||existing.label;
    const nextPlant=plant||existing.plant;
    const nextRank=rank||existing.rank;
    const nextRecord=chooseRecord(record,existing.record_json);
    updateChatMeta.run(label,nextPlant,nextRank,nextRecord,Math.max(ts,existing.updated),existing.id,owner);
    const updated=findById.get(existing.id,owner);
    return {
     chat:serializeChat(updated),
     record:normalizeRecord(parseJson(updated.record_json,{})),
     messages:listMessages.all(updated.id,owner).map(serializeMessage),
    };
   }
   if(countByOwner.get(owner).total>=maxChats)return null;
   const id=randomUUID();
   const label=subject.label||plant||'未确定的植物';
   const recordJson=JSON.stringify(normalizeRecord(record));
   insertChat.run(id,owner,subject.key,label,plant,rank,recordJson,'',0,ts,ts);
   const created=findById.get(id,owner);
   return {
    chat:serializeChat(created),
    record:normalizeRecord(parseJson(created.record_json,{})),
    messages:[],
   };
  },
  recordExchange(owner,{chatId=null,subject,plant='',rank='',record={},question,answer,meta={}}){
   const ts=now();
   sql.exec('BEGIN IMMEDIATE');
   try{
    let existing=chatId?findById.get(chatId,owner):null;
    if(!existing&&subject?.key)existing=findBySubject.get(owner,subject.key);
    let targetId=existing?.id;
    if(!targetId){
     if(countByOwner.get(owner).total>=maxChats){
      sql.exec('ROLLBACK');
      return null;
     }
     targetId=randomUUID();
     const label=subject?.label||plant||'未确定的植物';
     const recordJson=JSON.stringify(normalizeRecord(record));
     insertChat.run(targetId,owner,subject.key,label,plant,rank,recordJson,'',0,ts,ts);
     existing=findById.get(targetId,owner);
    }
    insertMessage.run(randomUUID(),targetId,owner,'user',String(question||''), '{}',ts);
    insertMessage.run(randomUUID(),targetId,owner,'assistant',String(answer||''),JSON.stringify(meta||{}),ts);
    trimMessages.run(targetId,owner,maxMessages);
    const total=countMessages.get(targetId,owner).total;
    const label=subject?.label||existing.label;
    const nextPlant=plant||existing.plant;
    const nextRank=rank||existing.rank;
    const nextRecord=chooseRecord(record,existing.record_json);
    const preview=previewOf(answer||question);
    updateChatAfterMessage.run(label,nextPlant,nextRank,nextRecord,preview,total,ts,targetId,owner);
    sql.exec('COMMIT');
    return targetId;
   }catch(error){
    sql.exec('ROLLBACK');
    throw error;
   }
  },
  remove(owner,chatId){
   return Boolean(removeChat.run(chatId,owner).changes);
  },
 };
}
