import {actions,compatibility,recommend} from './engine.js';
export function personal({db,user,req,url,body:b,reply}){
 db.exec(`CREATE TABLE IF NOT EXISTS feedback(id INTEGER PRIMARY KEY,uid INTEGER,title TEXT,action TEXT,reason TEXT);
 CREATE TABLE IF NOT EXISTS follows(uid INTEGER,target INTEGER,PRIMARY KEY(uid,target));
 CREATE TABLE IF NOT EXISTS gifts(id INTEGER PRIMARY KEY,uid INTEGER,target INTEGER,title TEXT);
 CREATE TABLE IF NOT EXISTS lists(id INTEGER PRIMARY KEY,uid INTEGER,name TEXT,shared INTEGER,grouped INTEGER);
 CREATE TABLE IF NOT EXISTS listitems(list INTEGER,title TEXT,tier TEXT,PRIMARY KEY(list,title));`);
 const path=url.pathname.slice(5),uid=user.id,post=req.method==='POST',ok=x=>reply(200,x);
 const rows=id=>db.prepare('SELECT l.*,c.data FROM library l JOIN catalog c ON c.id=l.title WHERE uid=? ORDER BY priority').all(id).map(r=>({...r,data:JSON.parse(r.data)}));
 const profile=JSON.parse(user.profile),mine=rows(uid);
 const follows=(a,b)=>!!db.prepare('SELECT 1 FROM follows WHERE uid=? AND target=?').get(a,b);
 const friend=id=>follows(uid,id)&&follows(id,uid);
 const people=db.prepare('SELECT id,name,profile FROM users WHERE id<>?').all(uid).map(p=>({...p,profile:JSON.parse(p.profile)})).filter(p=>!p.profile.private);
 const peers=people.map(p=>{const theirs=rows(p.id),compare=type=>compatibility(mine,theirs,profile,p.profile,type);return {...p,rows:theirs,...compare(),formats:Object.fromEntries(['Anime','Movie','TV'].map(t=>[t,compare(t).score])),following:follows(uid,p.id),friend:friend(p.id)}}).sort((a,b)=>(b.score??-1)-(a.score??-1));
 const feedback=db.prepare('SELECT * FROM feedback WHERE uid=? ORDER BY id DESC').all(uid);
 const catalog=db.prepare('SELECT data FROM catalog').all().map(t=>JSON.parse(t.data));
 const gifts=db.prepare('SELECT g.*,u.name FROM gifts g JOIN users u ON u.id=g.uid WHERE target=?').all(uid);
 const findTitle=()=>{if(!catalog.some(t=>t.id===b.title))throw Error('Unknown title')};
 if(path==='profile'&&post){const name=String(b.name||user.name);if(!/^[\w-]{2,32}$/.test(name))throw Error('Invalid username');const clean=k=>String(b[k]||'').split(',').map(x=>x.trim()).filter(Boolean).slice(0,50);db.prepare('UPDATE users SET name=?,profile=? WHERE id=?').run(name,JSON.stringify({bio:String(b.bio||'').slice(0,500),picture:/^https:\/\//.test(b.picture)?b.picture:'',private:!!b.private,genres:clean('genres'),themes:clean('themes'),excluded:clean('excluded')}),uid);return ok(true)}
 if(path==='community')return ok(peers);
 if(path==='follow'&&post){if(!people.some(p=>p.id===b.id))throw Error('Unknown member');if(follows(uid,b.id))db.prepare('DELETE FROM follows WHERE uid=? AND target=?').run(uid,b.id);else db.prepare('INSERT INTO follows VALUES(?,?)').run(uid,b.id);return ok(true)}
 if(path==='gift'&&post){findTitle();if(!friend(b.id))throw Error('Mutual follow required');db.prepare('INSERT INTO gifts(uid,target,title) VALUES(?,?,?)').run(uid,b.id,b.title);return ok(true)}
 if(path==='picks')return ok({titles:recommend({catalog,rows:mine,profile,feedback,peers,gifts,...Object.fromEntries(url.searchParams),watched:url.searchParams.get('watched')==='on'}),feedback});
 if(path==='feedback'&&post){findTitle();if(!actions.includes(b.action))throw Error('Invalid feedback');db.exec('BEGIN');try{db.prepare('INSERT INTO feedback(uid,title,action,reason) VALUES(?,?,?,?)').run(uid,b.title,b.action,String(b.reason||'').slice(0,400));if(['Already Watched','Add to Watchlist'].includes(b.action)){const status=b.action==='Already Watched'?'Completed':'Plan to Watch';db.prepare('INSERT INTO library(uid,title,status,progress,priority) VALUES(?,?,?,0,(SELECT coalesce(max(priority),0)+1 FROM library WHERE uid=?)) ON CONFLICT(uid,title) DO UPDATE SET status=excluded.status').run(uid,b.title,status,uid)}db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}return ok(true)}
 if(path==='undo'&&post){db.prepare('DELETE FROM feedback WHERE uid=? AND id=?').run(uid,b.id);return ok(true)}
 if(path==='reset'&&post){db.prepare('DELETE FROM feedback WHERE uid=?').run(uid);profile.excluded=[];db.prepare('UPDATE users SET profile=? WHERE id=?').run(JSON.stringify(profile),uid);return ok(true)}
 const lists=db.prepare('SELECT l.*,u.name owner FROM lists l JOIN users u ON u.id=l.uid').all().filter(l=>l.uid===uid||(l.shared&&people.some(p=>p.id===l.uid))||(l.grouped&&friend(l.uid)));
 if(path==='lists')return ok(lists.map(l=>({...l,editable:l.uid===uid||!!(l.grouped&&friend(l.uid)),items:db.prepare('SELECT i.*,c.data FROM listitems i JOIN catalog c ON c.id=i.title WHERE list=?').all(l.id).map(i=>({...i,data:JSON.parse(i.data)}))})));
 if(path==='list'&&post){if(!b.name?.trim())throw Error('Enter list name');db.prepare('INSERT INTO lists(uid,name,shared,grouped) VALUES(?,?,?,?)').run(uid,b.name.slice(0,100),+!!b.shared,+!!b.grouped);return ok(true)}
 if(path==='listitem'&&post){findTitle();const l=lists.find(x=>x.id===b.list);if(!l||!(l.uid===uid||(l.grouped&&friend(l.uid))))throw Error('List is not editable');if(b.remove)db.prepare('DELETE FROM listitems WHERE list=? AND title=?').run(b.list,b.title);else db.prepare('INSERT OR REPLACE INTO listitems VALUES(?,?,?)').run(b.list,b.title,String(b.tier||'').slice(0,10));return ok(true)}
 return reply(404,{error:'Not found'});
}