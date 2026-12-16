import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { features } from './features.js';
const derive = promisify(scrypt);
mkdirSync('data',{recursive:true});
const db=new DatabaseSync(process.env.DB_PATH || 'data/watchsync.sqlite');
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE,password TEXT,profile TEXT DEFAULT '{}');
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER,expires INTEGER);`);
const digest=t=>createHash('sha256').update(t).digest('hex');
const attempts=new Map();
setInterval(()=>attempts.clear(),600000).unref();
const assets={'/views.js':['views.js','text/javascript'],'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']};
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const reply=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
 try{
 if(req.method==='GET' && Object.hasOwn(assets,url.pathname)){const [file,type]=assets[url.pathname];res.setHeader('Content-Type',type+'; charset=utf-8');res.end(readFileSync(file));return}
 const token=(req.headers.cookie||'').match(/(?:^|; )ws=([a-f0-9]+)/)?.[1]||'';
 const user=db.prepare('SELECT users.id,name,profile FROM users JOIN sessions ON users.id=uid WHERE token=? AND expires>?').get(digest(token),Date.now());
 let body={};
 if(req.method==='POST'){
 if(req.headers.origin && new URL(req.headers.origin).host!==req.headers.host)return reply(403,{error:'Origin mismatch'});
 if(!req.headers['content-type']?.startsWith('application/json'))return reply(415,{error:'JSON required'});
 let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>1000000)return reply(413,{error:'Request too large'});chunks.push(chunk)}body=JSON.parse(Buffer.concat(chunks).toString()||'{}');
 }
 if(req.method==='POST' && ['/api/login','/api/register'].includes(url.pathname)){
 const {name,password}=body;if(!/^[\w-]{2,32}$/.test(name)||typeof password!=='string'||password.length<8||password.length>256)return reply(400,{error:'Use a 2–32 character username and 8–256 character password.'});
 const ip=req.socket.remoteAddress;attempts.set(ip,(attempts.get(ip)||0)+1);if(attempts.get(ip)>40)return reply(429,{error:'Please try again later.'});
 let account=db.prepare('SELECT * FROM users WHERE name=?').get(name);
 if(url.pathname.endsWith('register')){if(account)return reply(409,{error:'Username taken'});const salt=randomBytes(16).toString('hex');const hash=await derive(password,salt,64);const result=db.prepare('INSERT INTO users(name,password) VALUES(?,?)').run(name,salt+':'+hash.toString('hex'));account={id:result.lastInsertRowid}}
 else{const [salt,hash]=(account?.password||'missing:').split(':');const key=await derive(password,salt,64);if(!account||!timingSafeEqual(key,Buffer.from(hash,'hex')))return reply(401,{error:'Invalid credentials'})}
 const session=randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(session),account.id,Date.now()+2592000000);res.setHeader('Set-Cookie','ws='+session+'; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000'+(process.env.COOKIE_SECURE==='1'?'; Secure':''));return reply(200,{ok:true})
 }
 if(url.pathname==='/api/me')return reply(200,user||null);
 if(req.method==='POST'&&url.pathname==='/api/logout'){db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token));return reply(200,{ok:true})}
 await features({db,user,body,url,req,reply});
 }catch(e){reply(e.status||400,{error:e.message||'Request failed'})}
}).listen(Number(process.env.PORT||3000),()=>console.log('WatchSync listening on '+(process.env.PORT||3000)));