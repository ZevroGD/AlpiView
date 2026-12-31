const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type'}
const reply=(body,status=200)=>Response.json(body,{status,headers:CORS})
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))
const rand=n=>hex(crypto.getRandomValues(new Uint8Array(n)))
const fail=(msg,status=400)=>{throw Object.assign(Error(msg),{status})}
const isKey=k=>typeof k==='string'&&/^[0-9a-f]{64}$/.test(k)
const clip=(s,n)=>String(s??'').trim().slice(0,n)

export default {async fetch(req,env){
  if(req.method==='OPTIONS')return new Response(null,{headers:CORS})
  if(req.method!=='POST')return reply({ok:'AlpiView'})
  try{
    const text=await req.text()
    if(text.length>700000)fail('That is too large to share.',413)
    return reply(await handle(JSON.parse(text),req,env.DB))
  }catch(e){return reply({error:e.status?e.message:'Server error.'},e.status||500)}
}}

async function handle(q,req,db){
  const run=(sql,...a)=>db.prepare(sql).bind(...a).run()
  const one=(sql,...a)=>db.prepare(sql).bind(...a).first()
  const all=async(sql,...a)=>(await db.prepare(sql).bind(...a).all()).results
  const login=async u=>{const t=rand(32);await run('INSERT INTO tokens VALUES(?,?)',await sha(t),u.id);return {token:t,name:u.name,display:u.display,code:u.code}}
  const check=async(u,key)=>{
    if(u&&u.locked>Date.now())fail('Too many attempts. Try again in 15 minutes.',429)
    if(u&&isKey(key)&&await sha(u.salt+key)===u.hash){await run('UPDATE users SET fails=0 WHERE id=?',u.id);return}
    if(u)await run('UPDATE users SET fails=fails+1, locked=CASE WHEN fails>=7 THEN ? ELSE 0 END WHERE id=?',Date.now()+900000,u.id)
    fail('Wrong username or password.',403)
  }

  if(q.action==='signup'){
    const name=clip(q.name,20).toLowerCase()
    if(!/^[a-z0-9_]{3,20}$/.test(name))fail('Username: 3 to 20 letters, numbers or _.')
    if(!isKey(q.key))fail('Bad request.')
    if(await one('SELECT 1 FROM users WHERE name=?',name))fail('That username is taken.')
    const salt=rand(16)
    await run('INSERT INTO users(name,display,salt,hash,code) VALUES(?,?,?,?,?)',name,clip(q.display,30)||name,salt,await sha(salt+q.key),rand(4))
    return login(await one('SELECT * FROM users WHERE name=?',name))
  }
  if(q.action==='login'){
    const u=await one('SELECT * FROM users WHERE name=?',clip(q.name,20).toLowerCase())
    await check(u,q.key);return login(u)
  }

  const th=await sha((req.headers.get('authorization')||'').slice(7))
  const me=await one('SELECT users.* FROM tokens JOIN users ON users.id=tokens.user WHERE tokens.hash=?',th)
  if(!me)fail('Please sign in again.',401)
  const friend=async id=>await one('SELECT 1 FROM friends WHERE ok=1 AND ((a=? AND b=?) OR (a=? AND b=?))',me.id,id,id,me.id)
  const unlink=id=>run('DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)',me.id,id,id,me.id)

  switch(q.action){
    case 'logout': await run('DELETE FROM tokens WHERE hash=?',th);break
    case 'rename': await run('UPDATE users SET display=? WHERE id=?',clip(q.display,30)||me.name,me.id);break
    case 'password':{
      await check(me,q.key);if(!isKey(q.next))fail('Bad request.')
      const salt=rand(16)
      await run('UPDATE users SET salt=?,hash=? WHERE id=?',salt,await sha(salt+q.next),me.id)
      await run('DELETE FROM tokens WHERE user=? AND hash<>?',me.id,th);break
    }
    case 'delete':
      await check(me,q.key)
      await db.batch(['DELETE FROM sessions WHERE user=?1','DELETE FROM slopes WHERE user=?1','DELETE FROM tokens WHERE user=?1','DELETE FROM friends WHERE a=?1 OR b=?1','DELETE FROM users WHERE id=?1'].map(s=>db.prepare(s).bind(me.id)))
      break
    case 'add':{
      const o=await one('SELECT id FROM users WHERE code=?',clip(q.code,8).toLowerCase())
      if(!o||o.id===me.id)fail('No one else has that code.')
      if(await friend(o.id))fail('You are already friends.')
      if(await one('SELECT 1 FROM friends WHERE a=? AND b=?',o.id,me.id))await run('UPDATE friends SET ok=1 WHERE a=? AND b=?',o.id,me.id)
      else await run('INSERT OR IGNORE INTO friends(a,b) VALUES(?,?)',me.id,o.id)
      break
    }
    case 'friends': return {list:await all('SELECT u.id,u.display,u.name,f.ok,f.b=?1 AS incoming FROM friends f JOIN users u ON u.id=CASE WHEN f.a=?1 THEN f.b ELSE f.a END WHERE f.a=?1 OR f.b=?1',me.id)}
    case 'accept': await run('UPDATE friends SET ok=1 WHERE a=? AND b=?',Number(q.id),me.id);break
    case 'remove': await unlink(Number(q.id));break
    case 'share':
      if(!/^\d{1,12}$/.test(q.id))fail('Bad request.')
      await run('INSERT OR REPLACE INTO sessions VALUES(?,?,?,?,?)',me.id,q.id,Number(q.id),JSON.stringify(q.summary),JSON.stringify(q.track));break
    case 'unshare': await run('DELETE FROM sessions WHERE user=? AND id=?',me.id,String(q.id));break
    case 'feed': return {list:await all('SELECT s.user,s.id,s.summary,u.display FROM sessions s JOIN users u ON u.id=s.user JOIN friends f ON f.ok=1 AND ((f.a=?1 AND f.b=s.user) OR (f.b=?1 AND f.a=s.user)) ORDER BY s.t DESC LIMIT 30',me.id)}
    case 'track':{
      if(!await friend(Number(q.user)))fail('Not shared with you.',403)
      const r=await one('SELECT track FROM sessions WHERE user=? AND id=?',Number(q.user),String(q.id))
      if(!r)fail('No longer shared.',404)
      return {track:JSON.parse(r.track)}
    }
    case 'slopes': return {list:await all('SELECT s.id,s.name,s.level,s.points,u.display,s.user=?1 AS mine FROM slopes s JOIN users u ON u.id=s.user WHERE s.user=?1 OR EXISTS(SELECT 1 FROM friends f WHERE f.ok=1 AND ((f.a=?1 AND f.b=s.user) OR (f.b=?1 AND f.a=s.user)))',me.id)}
    case 'slope_save':{
      const p=q.points
      if(!Array.isArray(p)||p.length<2||p.length>500||!p.every(x=>Array.isArray(x)&&x.length===2&&Math.abs(x[0])<=90&&Math.abs(x[1])<=180&&x.every(Number.isFinite)))fail('A path needs 2 to 500 points.')
      const args=[clip(q.name,40)||'Secret path',[0,1,2].includes(q.level)?q.level:0,JSON.stringify(p)]
      if(q.id)await run('UPDATE slopes SET name=?,level=?,points=? WHERE id=? AND user=?',...args,Number(q.id),me.id)
      else{
        if((await one('SELECT COUNT(*) AS n FROM slopes WHERE user=?',me.id)).n>=200)fail('You have reached 200 paths.')
        await run('INSERT INTO slopes(name,level,points,user) VALUES(?,?,?,?)',...args,me.id)
      }
      break
    }
    case 'slope_delete': await run('DELETE FROM slopes WHERE id=? AND user=?',Number(q.id),me.id);break
    default: fail('Unknown action.')
  }
  return {}
}
