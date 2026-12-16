export const actions=['Interested','Not Interested','Already Watched','Show Me More Like This','Show Me Less Like This','Add to Watchlist','Never Recommend Again'];
const tags=t=>[...(t?.genres||[]),...(t?.themes||[])].map(x=>x.toLowerCase());
const overlap=(a,b)=>{const x=new Set(a),y=new Set(b);return [...x].filter(i=>y.has(i)).length/(new Set([...x,...y]).size||1)};
export function compatibility(a,b,pa,pb,type){
 const select=rows=>rows.filter(r=>(!type||r.data.type===type)&&(r.rating||r.progress||r.status==='Completed'||r.favorite));
 a=select(a);b=select(b);const shared=a.map(r=>[r,b.find(x=>x.title===r.title)]).filter(([,s])=>s);
 const pairs=shared.filter(([r,s])=>r.rating&&s.rating);
 if(a.length<3||b.length<3||pairs.length<2)return {score:null,shared:pairs.map(([r,s])=>[r.data.name,r.rating,s.rating]),favorites:[]};
 const fav=r=>r.filter(x=>x.favorite).map(x=>x.title);
 const habits=r=>r.map(x=>x.data.type+':'+x.status);
 const genres=(rows,p)=>[...(type?[]:[...(p.genres||[]),...(p.themes||[])]),...rows.filter(r=>r.favorite||r.rating>=7).flatMap(r=>tags(r.data))].map(x=>x.toLowerCase());
 const weighted=[[.4,1-pairs.reduce((n,[r,s])=>n+Math.abs(r.rating-s.rating),0)/(9*pairs.length)],[.2,overlap(a.map(x=>x.title),b.map(x=>x.title))],[.1,overlap(habits(a),habits(b))]];
 if(fav(a).length||fav(b).length)weighted.push([.15,overlap(fav(a),fav(b))]);if(genres(a,pa).length||genres(b,pb).length)weighted.push([.15,overlap(genres(a,pa),genres(b,pb))]);
 return {score:Math.round(100*weighted.reduce((n,[w,s])=>n+w*s,0)/weighted.reduce((n,[w])=>n+w,0)),shared:pairs.map(([r,s])=>[r.data.name,r.rating,s.rating]),favorites:a.filter(r=>r.favorite&&fav(b).includes(r.title)).map(r=>r.data.name)};
}
export function recommend({catalog,rows,profile,feedback,peers,gifts,query='',include='',exclude='',year='',type='',service='',watched=false}){
 const q=query.toLowerCase(),words=s=>s.toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
 const allTags=[...new Set(catalog.flatMap(tags))],neg=q.split(/without |excluding |no /)[1]||'';
 const want=[...words(include),...allTags.filter(x=>q.includes(x)&&!neg.includes(x))],avoid=[...words(exclude),...(profile.excluded||[]).map(x=>x.toLowerCase()),...allTags.filter(x=>neg.includes(x))];
 const ref=catalog.find(t=>q.includes(t.name.toLowerCase())),minEp=Number(q.match(/(?:more than|over) (\d+) episodes/)?.[1]||0);
 const weights=new Map(),boost=(k,n)=>weights.set(k,(weights.get(k)||0)+n);
 for(const k of [...(profile.genres||[]),...(profile.themes||[])])boost(k.toLowerCase(),3);
 for(const r of rows){const sentiment=/\b(love|great|excellent)\b/i.test(r.review)?1:/\b(boring|dislike|poor)\b/i.test(r.review)?-1:0;for(const k of tags(r.data))boost(k,(r.rating?(r.rating-5.5)/2:0)+(r.favorite?4:0)+(r.status==='Completed'?1:0)+sentiment)}
 for(const f of feedback){const t=catalog.find(x=>x.id===f.title);const w={'Interested':2,'Show Me More Like This':4,'Show Me Less Like This':-3,'Not Interested':-2}[f.action]||0;for(const k of tags(t))boost(k,w);if(f.reason)for(const k of allTags.filter(x=>f.reason.toLowerCase().includes(x)))boost(k,-2)}
 const format=type||(['anime','movie','tv'].find(x=>q.includes(x))||'').toLowerCase();
 return catalog.flatMap(t=>{const ks=tags(t),r=rows.find(x=>x.title===t.id),blocked=feedback.some(f=>f.title===t.id&&['Not Interested','Never Recommend Again'].includes(f.action));
 if(blocked||(!watched&&r&&(r.progress||r.rating||r.status==='Completed'))||ref?.id===t.id||avoid.some(x=>ks.includes(x))||want.some(x=>!ks.includes(x))||(year&&!String(t.date).startsWith(year))||(format&&t.type.toLowerCase()!==format.toLowerCase())||(service&&!t.links?.some(l=>l.site.toLowerCase().includes(service.toLowerCase())))||(minEp&&!(t.episodes>minEp)))return [];
 const source=rows.filter(x=>x.status==='Completed'||x.progress).map(x=>[x,overlap(ks,tags(x.data))]).sort((a,b)=>b[1]-a[1])[0];
 const favorite=rows.some(x=>x.favorite&&overlap(ks,tags(x.data))>0);
 const peer=peers.find(p=>p.score>=60&&p.rows.some(x=>x.title===t.id&&x.rating>=8));
 const gift=gifts.find(g=>g.title===t.id);const matched=ks.filter(k=>(weights.get(k)||0)>0);
 const gem=t.score>=7.5&&t.popularity>0&&t.popularity<100000;
 if(/underrated|hidden gem/.test(q)&&!gem)return [];
 let score=(t.score||0)/3+ks.reduce((n,k)=>n+(weights.get(k)||0),0)+(peer?4:0)+(gift?4:0)+(ref?10*overlap(ks,tags(ref)):0);
 const sections=[];if(favorite)sections.push('Based on your favorites');if(peer)sections.push('Similar tastes');if(source?.[1])sections.push('Because you watched '+source[0].data.name);if(gem)sections.push('Hidden gems');if(weights.size&&!matched.length)sections.push('Outside your usual genres');if(gift)sections.push('From friends');
 const reason=[gift&&('Suggested by '+gift.name),peer&&('Rated highly by '+peer.name+' ('+peer.score+'% compatibility)'),ref&&overlap(ks,tags(ref))>0&&('Shares genres or themes with '+ref.name),matched.length&&('Matches your interest in '+matched.slice(0,3).join(', ')),source?.[1]>0&&('Similar to '+source[0].data.name)].filter(Boolean).join('. ')||('Discovery pick: '+(t.genres?.join(', ')||t.type)+(t.score?' with a provider rating of '+t.score.toFixed(1)+'/10':''));
 return [{...t,scoreRank:score,sections,reason}]
 }).sort((a,b)=>b.scoreRank-a.scoreRank);
}