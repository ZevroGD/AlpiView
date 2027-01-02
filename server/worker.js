const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type'}
const reply=(body,status=200)=>Response.json(body,{status,headers:CORS})
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))
const rand=n=>hex(crypto.getRandomValues(new Uint8Array(n)))
const fail=(msg,status=400)=>{throw Object.assign(Error(msg),{status})}
const isKey=k=>typeof k==='string'&&/^[0-9a-f]{64}$/.test(k)
const clip=(s,n)=>String(s??'').trim().slice(0,n)

const SHARDS=9
const shard=(env,user)=>env['D'+(Number(user)%SHARDS)]
export default {async scheduled(event,env){await sweep(env)},async fetch(req,env){
  if(req.method==='OPTIONS')return new Response(null,{headers:CORS})
  if(req.method!=='POST')return reply({ok:'AlpiView'})
  try{
    const text=await req.text()
    if(text.length>700000)fail('That is too large to share.',413)
    return reply(await handle(JSON.parse(text),req,env))
  }catch(e){return reply({error:e.status?e.message:'Server error.'},e.status||500)}
}}

const QUOTA=5e6
// server-wide ceilings, so no number of accounts can fill the database that logins live in
const SHARED=450e6,STASHES=5000,USERS=900,SIGNUPS=30

async function handle(q,req,env){
  const db=env.DB
  const run=(sql,...a)=>db.prepare(sql).bind(...a).run()
  const one=(sql,...a)=>db.prepare(sql).bind(...a).first()
  const all=async(sql,...a)=>(await db.prepare(sql).bind(...a).all()).results
  const login=async u=>{const t=rand(32);await run('DELETE FROM logins WHERE expires<?',Date.now());await run('DELETE FROM limits WHERE until<?',Date.now());await run('INSERT INTO logins VALUES(?,?,?)',await sha(t),u.id,Date.now()+180*86400000);await run('DELETE FROM logins WHERE user=?1 AND hash NOT IN (SELECT hash FROM logins WHERE user=?1 ORDER BY expires DESC LIMIT 10)',u.id);return {token:t,name:u.name,display:u.display,code:u.code}}
  // counts attempts per key in a time window; guessing and spam run into this
  const limit=async(k,max,ms)=>{
    const now=Date.now()
    const r=await one('INSERT INTO limits(k,n,until) VALUES(?1,1,?2) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN until<?3 THEN 1 ELSE n+1 END, until=CASE WHEN until<?3 THEN ?2 ELSE until END RETURNING n',k,now+ms,now)
    if(r.n>max)fail('Too many attempts. Try again later.',429)
  }
  // one IPv6 connection owns billions of addresses, so the whole /64 counts as one
  let ip=req.headers.get('CF-Connecting-IP')||'?'
  if(ip.includes(':')){const [h,t='']=ip.split('::'),a=h?h.split(':'):[],b=t?t.split(':'):[];ip=[...a,...Array(Math.max(0,8-a.length-b.length)).fill('0'),...b].slice(0,4).map(x=>parseInt(x,16).toString(16)).join(':')}
  const check=async(u,key)=>{
    if(u&&isKey(key)&&await sha(u.salt+key)===u.hash)return
    fail('Wrong username or password.',403)
  }

  if(q.action==='signup'){
    const name=clip(q.name,20).toLowerCase()
    if(!/^[a-z0-9_]{3,20}$/.test(name))fail('Username: 3 to 20 letters, numbers or _.')
    if(!isKey(q.key))fail('Bad request.')
    if(/zevrogd|admin|alpiview|support|moderator|system|official|root/.test(name))fail('That username is reserved.')
    await limit('signup:'+ip,5,3600000)
    if(await one('SELECT 1 FROM users WHERE name=?',name))fail('That username is taken.')
    if((await one('SELECT COUNT(*) AS n FROM users')).n>=USERS)fail('No new accounts can be made right now.')
    await limit('signup:all',SIGNUPS,86400000)
    const salt=rand(16)
    try{await run('INSERT INTO users(name,display,salt,hash,code,created) VALUES(?,?,?,?,?,'+Date.now()+')',name,clip(q.display,30)||name,salt,await sha(salt+q.key),rand(4))}
    catch(e){fail('That username is taken.')}
    return login(await one('SELECT * FROM users WHERE name=?',name))
  }
  if(q.action==='login'){
    // per address and name, so a stranger cannot lock you out of your own account
    await limit('ip:'+ip,40,900000);await limit('login:'+ip+':'+clip(q.name,20).toLowerCase(),8,900000)
    // ceiling across all addresses, against guessing from many places at once
    await limit('name:'+clip(q.name,20).toLowerCase(),50,3600000)
    const u=await one('SELECT * FROM users WHERE name=?',clip(q.name,20).toLowerCase())
    await check(u,q.key);return login(u)
  }

  const th=await sha((req.headers.get('authorization')||'').slice(7))
  const me=await one('SELECT users.* FROM logins JOIN users ON users.id=logins.user WHERE logins.hash=? AND logins.expires>?',th,Date.now())
  if(!me)fail('Please sign in again.',401)
  // the name is reserved at signup, so nobody else can register it
  const admin=me.name==='zevrogd'
  const days=(user,sql,...a)=>shard(env,user).prepare(sql).bind(...a)
  const wipe=async id=>{await days(id,'DELETE FROM sessions WHERE user=?',id).run();await db.batch(['DELETE FROM live WHERE user=?1','DELETE FROM slopes WHERE user=?1','DELETE FROM logins WHERE user=?1','DELETE FROM friends WHERE a=?1 OR b=?1','DELETE FROM users WHERE id=?1'].map(s=>db.prepare(s).bind(id)))}
  const friend=async id=>await one('SELECT 1 FROM friends WHERE ok=1 AND ((a=? AND b=?) OR (a=? AND b=?))',me.id,id,id,me.id)
  const unlink=id=>run('DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)',me.id,id,id,me.id)

  if(['rename','newcode','add','accept','remove','slope_save','slope_delete','logout'].includes(q.action))await limit('write:'+me.id,200,3600000)

  switch(q.action){
    case 'logout': await run('DELETE FROM live WHERE user=?',me.id); await run('DELETE FROM logins WHERE hash=?',th);break
    case 'rename': await run('UPDATE users SET display=? WHERE id=?',clip(q.display,30)||me.name,me.id);break
    case 'newcode': {const code=rand(4);await run('UPDATE users SET code=? WHERE id=?',code,me.id);return {code}}
    case 'users':
      if(!admin)fail('Not allowed.',403)
      return {list:await all('SELECT id,name,display FROM users ORDER BY id DESC')}
    case 'ban':
      if(!admin||Number(q.id)===me.id)fail('Not allowed.',403)
      await wipe(Number(q.id));break
    case 'password':{
      await limit('pw:'+me.id,8,900000);await check(me,q.key);if(!isKey(q.next))fail('Bad request.')
      const salt=rand(16)
      await run('UPDATE users SET salt=?,hash=? WHERE id=?',salt,await sha(salt+q.next),me.id)
      await run('DELETE FROM logins WHERE user=? AND hash<>?',me.id,th);break
    }
    case 'delete':
      await limit('pw:'+me.id,8,900000)
      await check(me,q.key)
      await wipe(me.id)
      break
    case 'add':{
      await limit('add:'+me.id,20,3600000)
      const o=await one('SELECT id FROM users WHERE code=?',clip(q.code,8).toLowerCase())
      if(!o||o.id===me.id)fail('No one else has that code.')
      if(await friend(o.id))fail('You are already friends.')
      if(await one('SELECT 1 FROM friends WHERE a=? AND b=?',o.id,me.id))await run('UPDATE friends SET ok=1 WHERE a=? AND b=?',o.id,me.id)
      else{
        if((await one('SELECT COUNT(*) AS n FROM friends WHERE a=? AND ok=0',me.id)).n>=10)fail('You have 10 unanswered requests. Cancel one first.')
        await run('INSERT OR IGNORE INTO friends(a,b) VALUES(?,?)',me.id,o.id)
      }
      break
    }
    case 'friends': return {list:await all('SELECT u.id,u.display,u.name,f.ok,f.b=?1 AS incoming FROM friends f JOIN users u ON u.id=CASE WHEN f.a=?1 THEN f.b ELSE f.a END WHERE f.a=?1 OR f.b=?1',me.id)}
    case 'accept': await run('UPDATE friends SET ok=1 WHERE a=? AND b=?',Number(q.id),me.id);break
    case 'remove': await unlink(Number(q.id));break
    case 'share':
      if(!/^\d{1,12}$/.test(q.id)||typeof q.summary!=='object'||!q.summary||!Array.isArray(q.track?.pts)||q.track.pts.length>3100||!Array.isArray(q.track.segs)||q.track.segs.length>300||JSON.stringify(q.summary).length>6000)fail('Bad request.')
      await limit('share:'+me.id,30,86400000)
      if((await days(me.id,'SELECT COUNT(*) AS n FROM sessions WHERE user=?',me.id).first()).n>=150)fail('You have shared the maximum of 150 sessions.')
      const used=await days(me.id,'SELECT COALESCE(SUM(LENGTH(summary)+LENGTH(track)),0) AS n FROM sessions WHERE user=? AND id<>?',me.id,q.id).first()
      if(used.n+JSON.stringify(q.summary).length+JSON.stringify(q.track).length>QUOTA)fail('Your sharing space is full. Stop sharing an old day first.')
      const all_=await days(me.id,'SELECT COALESCE(SUM(LENGTH(summary)+LENGTH(track)),0) AS n FROM sessions').first()
      if(all_.n+JSON.stringify(q.track).length>SHARED)fail('The server has no room for more shared days.')
      await days(me.id,'INSERT OR REPLACE INTO sessions VALUES(?,?,?,?,?)',me.id,q.id,Number(q.id),JSON.stringify(q.summary),JSON.stringify(q.track)).run();break
    // removing your own data is never refused; only calls with nothing to remove are counted
    case 'unshare':
      if(await days(me.id,'SELECT 1 FROM sessions WHERE user=? AND id=?',me.id,String(q.id)).first())await days(me.id,'DELETE FROM sessions WHERE user=? AND id=?',me.id,String(q.id)).run()
      else await limit('unshare:'+me.id,60,86400000)
      break
    // only the latest point is kept, and friends see it for ten minutes at most
    case 'live_send':{
      const lat=Number(q.lat),lon=Number(q.lon)
      if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180))fail('Bad request.')
      const old=await one('SELECT at FROM live WHERE user=?',me.id)
      if(!old)await limit('live:'+me.id,50,86400000) // starts only, so start/stop spam runs out
      if(!old||Date.now()-old.at>=20000)await run('INSERT OR REPLACE INTO live VALUES(?,?,?,?)',me.id,lat,lon,Date.now())
      break
    }
    case 'live_stop': await run('DELETE FROM live WHERE user=?',me.id);break
    case 'live_see': return {list:await all('SELECT u.display,u.name,l.lat,l.lon,l.at FROM friends f JOIN live l ON l.user=CASE WHEN f.a=?1 THEN f.b ELSE f.a END JOIN users u ON u.id=l.user WHERE f.ok=1 AND (f.a=?1 OR f.b=?1) AND l.at>?2',me.id,Date.now()-600000)}
    case 'feed':{
      const f=await all('SELECT u.id,u.name,u.display FROM friends f JOIN users u ON u.id=CASE WHEN f.a=?1 THEN f.b ELSE f.a END WHERE f.ok=1 AND (f.a=?1 OR f.b=?1)',me.id)
      const who=new Map(f.map(u=>[u.id,u])),by={}
      for(const u of f)(by[u.id%SHARDS]??=[]).push(Number(u.id))
      const rows=(await Promise.all(Object.entries(by).map(async([n,ids])=>(await env['D'+n].prepare(`SELECT user,id,t,summary FROM sessions WHERE user IN (${ids.join(',')}) ORDER BY t DESC LIMIT 30`).all()).results))).flat()
      return {list:rows.sort((a,b)=>b.t-a.t).slice(0,30).map(r=>({user:r.user,id:r.id,summary:r.summary,display:who.get(r.user).display,name:who.get(r.user).name}))}
    }
    case 'track':{
      if(!await friend(Number(q.user)))fail('Not shared with you.',403)
      const r=await days(Number(q.user)||0,'SELECT track FROM sessions WHERE user=? AND id=?',Number(q.user),String(q.id)).first()
      if(!r)fail('No longer shared.',404)
      return {track:JSON.parse(r.track)}
    }
    case 'slopes': return {list:await all('SELECT s.id,s.name,s.level,s.points,u.display,s.user=?1 AS mine FROM slopes s JOIN users u ON u.id=s.user WHERE s.user=?1 OR EXISTS(SELECT 1 FROM friends f WHERE f.ok=1 AND ((f.a=?1 AND f.b=s.user) OR (f.b=?1 AND f.a=s.user)))',me.id)}
    case 'slope_save':{
      const p=q.points
      if(!Array.isArray(p)||p.length<2||p.length>500||!p.every(x=>Array.isArray(x)&&x.length===2&&Math.abs(x[0])<=90&&Math.abs(x[1])<=180&&x.every(Number.isFinite)))fail('A stash needs 2 to 500 points.')
      const args=[clip(q.name,40)||'Stash',[0,1,2].includes(q.level)?q.level:0,JSON.stringify(p.map(x=>x.map(n=>+n.toFixed(5))))]
      if(q.id)await run('UPDATE slopes SET name=?,level=?,points=? WHERE id=? AND user=?',...args,Number(q.id),me.id)
      else{
        if((await one('SELECT COUNT(*) AS n FROM slopes WHERE user=?',me.id)).n>=200)fail('You have reached 200 stashes.')
        if((await one('SELECT COUNT(*) AS n FROM slopes')).n>=STASHES)fail('The server has no room for more stashes.')
        await run('INSERT INTO slopes(name,level,points,user) VALUES(?,?,?,?)',...args,me.id)
      }
      break
    }
    case 'slope_delete': await run('DELETE FROM slopes WHERE id=? AND user=?',Number(q.id),me.id);break
    default: fail('Unknown action.')
  }
  return {}
}

// once a day: accounts a week old with no friend, shared day or stash are removed
async function sweep(env){
  const db=env.DB
  const old=(await db.prepare("SELECT id FROM users u WHERE created<? AND name<>'zevrogd' AND NOT EXISTS(SELECT 1 FROM friends WHERE ok=1 AND (a=u.id OR b=u.id)) AND NOT EXISTS(SELECT 1 FROM slopes WHERE user=u.id)").bind(Date.now()-7*86400000).all()).results.map(r=>Number(r.id))
  if(!old.length)return
  const keep=new Set()
  for(let n=0;n<SHARDS;n++)for(const r of (await env['D'+n].prepare('SELECT DISTINCT user FROM sessions').all()).results)keep.add(r.user)
  const ids=old.filter(i=>!keep.has(i)).join(',')
  if(!ids)return
  await db.batch([`live WHERE user IN (${ids})`,`logins WHERE user IN (${ids})`,`friends WHERE a IN (${ids}) OR b IN (${ids})`,`users WHERE id IN (${ids})`].map(w=>db.prepare('DELETE FROM '+w)))
}
