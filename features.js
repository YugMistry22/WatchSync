import {seeds,discover} from './catalog.js';
import {personal} from './personal.js';
let ready=false;
export const statuses=['Plan to Watch','Currently Watching','Completed','On Hold','Dropped'];
export async function features(ctx){
 const {db,user,body:b,url,req,reply}=ctx;
 if(!ready){db.exec(`CREATE TABLE IF NOT EXISTS catalog(id TEXT PRIMARY KEY,data TEXT);
 CREATE TABLE IF NOT EXISTS library(uid INTEGER,title TEXT,status TEXT,rating INTEGER,progress INTEGER,favorite INTEGER,review TEXT,spoiler INTEGER,priority INTEGER,PRIMARY KEY(uid,title));
 CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY,uid INTEGER,title TEXT,parent INTEGER,reviewer INTEGER,text TEXT,spoiler INTEGER);
 CREATE TABLE IF NOT EXISTS likes(uid INTEGER,comment INTEGER,PRIMARY KEY(uid,comment));`);
 for(const t of seeds)db.prepare('INSERT OR IGNORE INTO catalog VALUES(?,?)').run(t.id,JSON.stringify(t));ready=true}
 const path=url.pathname.slice(5),q=url.searchParams.get('q')||'',id=url.searchParams.get('id'),ok=v=>reply(200,v);
 if(path==='catalog'){let offline=false,live=[];
 if(url.searchParams.has('live')){const data=await discover(q,url.searchParams.get('sort'));offline=data.offline;live=data.titles;for(const t of live){const old=db.prepare('SELECT data FROM catalog WHERE id=?').get(t.id);db.prepare('INSERT OR REPLACE INTO catalog VALUES(?,?)').run(t.id,JSON.stringify({...JSON.parse(old?.data||'{}'),...t}))}}
 const cached=db.prepare('SELECT data FROM catalog').all().map(x=>JSON.parse(x.data)).filter(t=>t.name.toLowerCase().includes(q.toLowerCase()));return ok({offline,titles:live.length?[...new Map([...live,...(q?cached:[])].map(t=>[t.id,t])).values()]:cached})}
 const visible="(u.id=? OR coalesce(json_extract(u.profile,'$.private'),0)=0)";
 if(path==='detail'){const t=db.prepare('SELECT data FROM catalog WHERE id=?').get(id);if(!t)return reply(404,{error:'Unknown title'});return ok({title:JSON.parse(t.data),entry:user&&db.prepare('SELECT * FROM library WHERE uid=? AND title=?').get(user.id,id),reviews:db.prepare('SELECT l.*,u.name FROM library l JOIN users u ON u.id=l.uid WHERE title=? AND review<> char(0) AND length(review)>0 AND '+visible).all(id,user?.id||0),comments:db.prepare('SELECT c.*,u.name,(SELECT count(*) FROM likes WHERE comment=c.id) likes FROM comments c JOIN users u ON u.id=c.uid WHERE title=? AND '+visible).all(id,user?.id||0),average:db.prepare('SELECT avg(rating) n FROM library l JOIN users u ON u.id=l.uid WHERE title=? AND '+visible).get(id,user?.id||0).n})}
 if(!user)return reply(401,{error:'Sign in to continue'});
 const uid=user.id;
 if(path==='library'&&req.method==='GET')return ok(db.prepare('SELECT l.*,c.data FROM library l JOIN catalog c ON c.id=l.title WHERE uid=? ORDER BY priority').all(uid).map(x=>({...x,data:JSON.parse(x.data)})));
 if(req.method==='POST'&&['entry','comment'].includes(path)&&!db.prepare('SELECT id FROM catalog WHERE id=?').get(b.title||''))return reply(400,{error:'Unknown title'});
 if(path==='entry'&&req.method==='POST'){if(!statuses.includes(b.status)||!Number.isInteger(b.progress)||b.progress<0||(b.rating!==null&&(!Number.isInteger(b.rating)||b.rating<1||b.rating>10)))throw Error('Invalid tracking values');
 db.prepare('INSERT OR REPLACE INTO library VALUES(?,?,?,?,?,?,?,?,coalesce((SELECT priority FROM library WHERE uid=? AND title=?),(SELECT coalesce(max(priority),0)+1 FROM library WHERE uid=?)))').run(uid,b.title,b.status,b.rating,b.progress,+!!b.favorite,String(b.review||'').slice(0,5000),+!!b.spoiler,uid,b.title,uid);return ok(true)}
 if(path==='reorder'&&req.method==='POST'){db.exec('BEGIN');try{b.ids.forEach((id,i)=>db.prepare('UPDATE library SET priority=? WHERE uid=? AND title=?').run(i+1,uid,id));db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}return ok(true)}
 if(path==='comment'&&req.method==='POST'){if(!b.text?.trim())throw Error('Enter a comment');db.prepare('INSERT INTO comments(uid,title,parent,reviewer,text,spoiler) VALUES(?,?,?,?,?,?)').run(uid,b.title,b.parent||null,b.reviewer||null,b.text.slice(0,2000),+!!b.spoiler);return ok(true)}
 if(path==='like'&&req.method==='POST'){const r=db.prepare('DELETE FROM likes WHERE uid=? AND comment=?').run(uid,b.id);if(!r.changes)db.prepare('INSERT INTO likes VALUES(?,?)').run(uid,b.id);return ok(true)}
 return personal(ctx);
}