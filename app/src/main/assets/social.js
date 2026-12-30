const API='https://alpiview.zevro.workers.dev'
let acct=get('account')
const setAcct=a=>{acct=a;put('account',a)}
async function api(action,data={}){
  let r
  try{r=await fetch(API,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+(acct?.token||'')},body:JSON.stringify({action,...data})})}
  catch(e){throw Error('Cannot reach the server. Check your connection.')}
  const j=await r.json().catch(()=>({error:'Server error.'}))
  if(!r.ok){if(r.status===401)setAcct(null);throw Error(j.error)}
  return j
}
// the slow hashing happens here, so the password itself never leaves the phone
async function derive(name,pass){
  if(pass.length<8)throw Error('Password needs at least 8 characters.')
  const enc=new TextEncoder(),k=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveBits'])
  const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode('alpiview:'+name.trim().toLowerCase()),iterations:310000},k,256)
  return [...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,'0')).join('')
}
// friends' data is untrusted: keep numbers numbers, names plain text
const num=v=>Number(v)||0,str=v=>String(v??'').slice(0,200)
const cleanSum=s=>({id:str(s.id),t:num(s.t),drop:num(s.drop),m:num(s.m),runs:num(s.runs),max:num(s.max),title:str(s.title),note:str(s.note)})
const cleanTrack=d=>({id:'friend',pts:d.pts.map(p=>({lat:num(p[0]),lon:num(p[1]),ele:num(p[2]),t:num(p[3])})),
  segs:d.segs.map(s=>({type:s.type==='Run'?'Run':'Lift',name:str(s.name),a:num(s.a),b:num(s.b),m:num(s.m),secs:num(s.secs),drop:num(s.drop),max:num(s.max),avg:num(s.avg),turns:num(s.turns)}))})
function pack(d){
  const step=Math.max(1,Math.ceil(d.pts.length/3000)),pts=[]
  for(let i=0;i<d.pts.length;i+=step){const p=d.pts[i];pts.push([+p.lat.toFixed(5),+p.lon.toFixed(5),Math.round(p.ele),Math.round(p.t)])}
  const at=i=>Math.min(pts.length-1,Math.round(i/step))
  return {pts,segs:d.segs.map(s=>({...s,a:at(s.a),b:at(s.b)}))}
}
const share=s=>api('share',{id:s.id,summary:s,track:pack(get(s.id))})

const btn=(label,fn,cls='card')=>{
  const b=el('button',cls);b.textContent=label
  b.onclick=async()=>{b.disabled=true;try{await fn(b)}catch(e){msg(e.message)}b.disabled=false}
  return b
}
const msg=t=>{let m=$('msg');if(!m){m=el('p','');m.id='msg';$('page').querySelector('h1').after(m)}m.textContent=t;$('page').scrollTo({top:0,behavior:'smooth'})}
const field=(label,type='text',value='')=>{const i=el('input','card');i.type=type;i.placeholder=label;i.setAttribute('aria-label',label);i.value=value;i.autocapitalize='off';return i}
const line=(text,tag='p')=>{const e=el(tag,'');e.textContent=text;return e}
// taps twice before doing anything destructive
const sure=(label,fn)=>btn(label,b=>{if(b.dataset.ok)return fn();b.dataset.ok=1;b.textContent='Tap again to confirm'},'link')

window.SOCIAL={
  pages:{
    account(pg){
      if(!acct){
        const n=field('Username'),p=field('Password (8+ characters)','password'),d=field('Display name (new accounts)')
        const enter=action=>async()=>{msg('One moment…');setAcct(await api(action,{name:n.value,display:d.value,key:await derive(n.value,p.value)}));go('account')}
        pg.append(line('There is no password reset yet, so keep your password somewhere safe.'),n,p,btn('Sign in',enter('login')),d,btn('Create account',enter('signup')))
        return
      }
      const d=field('Display name','text',acct.display),old=field('Current password','password'),next=field('New password','password')
      pg.append(line(`Signed in as ${acct.name}`),line('Your friend code','h2'),line(acct.code,'h2'),d,
        btn('Save name',async()=>{await api('rename',{display:d.value});setAcct({...acct,display:d.value.trim()||acct.display});msg('Saved.')}),
        line('Password and account','h2'),old,next,
        btn('Change password',async()=>{await api('password',{key:await derive(acct.name,old.value),next:await derive(acct.name,next.value)});old.value=next.value='';msg('Password changed.')}),
        btn('Sign out',async()=>{await api('logout').catch(()=>{});setAcct(null);go('account')}),
        sure('Delete account (needs current password)',async()=>{await api('delete',{key:await derive(acct.name,old.value)});setAcct(null);put('index',history().map(h=>({...h,shared:''})));go('account')}))
    },
    async friends(pg){
      if(!acct){pg.append(line('Sign in to add friends and see their days.'),btn('Sign in or create an account',()=>go('account')));return}
      const head=pg.firstChild,code=field('Friend’s code')
      pg.append(line(`Your code: ${acct.code}`),code,btn('Add friend',async()=>{await api('add',{code:code.value});go('friends')}))
      try{
        const [f,feed]=await Promise.all([api('friends'),api('feed')])
        if(!head.isConnected)return
        pg.append(line('Their days','h2'))
        if(!feed.list.length)pg.append(line('Nothing shared yet.'))
        for(const r of feed.list){
          const s=cleanSum(JSON.parse(r.summary))
          const c=btn('',async()=>{const t=await api('track',{user:r.user,id:r.id});open_(cleanTrack(t.track));say(`${str(r.display)}’s day`)})
          c.append(line(`${str(r.display)} · ${s.title||day(s.t)}`,'b'),line(`${height(s.drop)} ${hu()} · ${far(s.m)} ${fu()} · ${s.runs} runs · top ${speed(s.max)} ${su()}`,'span'),line(s.note,'div'))
          pg.append(c)
        }
        pg.append(line('Friends','h2'))
        for(const p of f.list){
          pg.append(line(`${str(p.display)} (${str(p.name)})${p.ok?'':p.incoming?' wants to be friends':' · request sent'}`,'div'))
          if(!p.ok&&p.incoming)pg.append(btn('Accept',async()=>{await api('accept',{id:p.id});go('friends')}))
          pg.append(sure(p.ok?'Remove friend':p.incoming?'Decline':'Cancel request',async()=>{await api('remove',{id:p.id});go('friends')}))
        }
      }catch(e){if(head.isConnected)msg(e.message)}
    }
  },
  actions(s,pg){
    const save=next=>put('index',history().map(h=>h.id===s.id?next:h))
    const shared=acct&&s.shared===acct.name
    pg.append(btn('Edit name and note',b=>{
      const t=field('Name','text',s.title||''),n=field('Note','text',s.note||'')
      b.replaceWith(t,n,btn('Save',async()=>{const next={...s,title:t.value.trim(),note:n.value.trim()};save(next);if(shared)await share(next);go('history')}))
    },'link'))
    if(acct)pg.append(btn(shared?'Stop sharing':'Share with friends',async()=>{
      shared?await api('unshare',{id:s.id}):await share(s)
      save({...s,shared:shared?'':acct.name});go('history')
    },'link'))
  },
  async forget(s){if(s.shared){if(s.shared!==acct?.name)throw Error(`Sign in as ${s.shared} first, so the shared copy is removed too.`);await api('unshare',{id:s.id})}},
  msg
}
