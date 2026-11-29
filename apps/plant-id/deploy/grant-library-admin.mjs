import {DatabaseSync} from 'node:sqlite';
import {existsSync} from 'node:fs';
import {join} from 'node:path';

const username=(process.argv[2]||'').trim().toLowerCase();
const filename=join(process.env.PLANT_ID_DATA_DIR||'/var/lib/plant-id','plant-id.sqlite');
if(!/^[a-z0-9_]{3,32}$/.test(username)||!existsSync(filename)){
 console.error('请先安装并启动识植助手，然后传入一个已注册的识植助手账号。');
 process.exit(1);
}
const db=new DatabaseSync(filename);
try{
 db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
 const user=db.prepare('SELECT id FROM users WHERE username=?').get(username);
 if(!user)throw Error('识植助手中找不到该账号。请先在识植助手注册该账号，再运行授权命令。');
 db.prepare('INSERT OR IGNORE INTO material_admins(owner) VALUES (?)').run(user.id);
 console.log(username+' 已获得识植助手资料库管理权限。');
}catch(error){console.error(error.message);process.exitCode=1}
finally{db.close()}
