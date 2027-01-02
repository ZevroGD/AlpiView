// days on their way to the server, so History can show it
const UPLOADING=new Set()
async function upload(s){
  const redraw=()=>{if(view==='history')go('history')}
  UPLOADING.add(s.id);redraw()
  try{await share(s)}finally{UPLOADING.delete(s.id);redraw()}
}
const API='https://alpiview.alpiview-3496f2.workers.dev'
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
  segs:d.segs.map(s=>({type:s.type==='Run'?'Run':'Lift',name:str(s.name),a:Math.max(0,Math.min(d.pts.length-1,Math.floor(num(s.a)))),b:Math.max(0,Math.min(d.pts.length-1,Math.floor(num(s.b)))),m:num(s.m),secs:num(s.secs),drop:num(s.drop),max:num(s.max),avg:num(s.avg),turns:num(s.turns)}))})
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
// three dot menu: rows are [label, action, destructive]; destructive ones need a second tap
function openMenu(rows){
  const back=el('div',''),box=el('div','');back.id='menu';back.append(box)
  back.onclick=e=>{if(e.target===back)back.remove()}
  for(const [label,fn,bad] of rows){
    const b=btn(label,async()=>{
      if(bad&&!b.dataset.ok){b.dataset.ok=1;b.textContent='Tap again: '+label.toLowerCase();return}
      back.remove();await fn()
    },bad?'bad':'')
    box.append(b)
  }
  document.body.append(back)
}
const dotsButton=rows=>{const b=btn('⋮',()=>openMenu(rows),'dots');b.setAttribute('aria-label','More options');return b}
// one card: optional avatar, tappable text, then whatever goes on the right
function card(title,sub,{av,tap,right=[],body}={}){
  const c=el('div','card has')
  if(av)c.append(line((str(av)[0]||'?').toUpperCase(),'span')),c.lastChild.className='av'
  if(!body){body=el(tap?'button':'div','body');body.append(line(title,'b'),line(sub,'span'));if(tap)body.onclick=async()=>{try{await tap()}catch(e){msg(e.message)}}}
  c.append(body,...right);return c
}

let joining=false
window.SOCIAL={
  msg,
  pages:{
    account(pg){
      if(!acct){
        const tabs=el('div','sl wide'),form=el('div','group')
        tabs.style.setProperty('--n',2)
        const paint=()=>{
          tabs.style.setProperty('--i',joining?1:0);[...tabs.children].forEach((b,i)=>b.classList.toggle('on',!!i===joining))
          const n=field('Username'),d=field('Display name'),p=field('Password (8+ characters)','password')
          form.replaceChildren(n,...(joining?[d]:[]),p,btn(joining?'Create account':'Sign in',async()=>{
            msg('One moment…');setAcct(await api(joining?'signup':'login',{name:n.value,display:d.value,key:await derive(n.value,p.value)}));go('account')},'go wide'))
        }
        for(const [i,t] of ['Sign in','New account'].entries())tabs.append(btn(t,()=>{joining=!!i;paint()},''))
        paint();pg.append(tabs,form,line('No password reset yet, so keep your password somewhere safe.'));return
      }
      const danger=el('div','group');danger.hidden=true
      const pw=field('Current password','password')
      danger.append(pw,btn('Delete account for good',async()=>{await api('delete',{key:await derive(acct.name,pw.value)});setAcct(null);put('index',history().map(h=>({...h,shared:''})));go('account')},'go wide'))
      const who=card(acct.display,'@'+acct.name,{av:acct.display,right:[dotsButton([
        ['Sign out',async()=>{await api('logout').catch(()=>{});setAcct(null);go('account')}],
        ['Delete account',()=>{danger.hidden=false;danger.scrollIntoView({behavior:'smooth'})}]])]})
      const code=card('','',{body:line(acct.code,'span'),right:[btn('Copy',async b=>{await navigator.clipboard.writeText(acct.code);b.textContent='Copied'},'go')]})
      code.querySelector('span').className='body code'
      code.append(dotsButton([['New code',async()=>{const r=await api('newcode');setAcct({...acct,code:r.code});go('account')},true]]))
      const d=field('Display name','text',acct.display),old=field('Current password','password'),next=field('New password','password')
      const profile=el('div','group'),secure=el('div','group')
      profile.append(d,btn('Save name',async()=>{await api('rename',{display:d.value});setAcct({...acct,display:d.value.trim()||acct.display});go('account')},'go wide'))
      secure.append(old,next,btn('Change password',async()=>{await api('password',{key:await derive(acct.name,old.value),next:await derive(acct.name,next.value)});old.value=next.value='';msg('Password changed.')},'go wide'))
      pg.append(who,line('Your friend code','h2'),code,line('Profile','h2'),profile,line('Password','h2'),secure,danger)
      if(acct.name==='zevrogd'){
        const all=el('div','group')
        all.append(btn('Show all accounts',async()=>{
          const {list}=await api('users')
          all.replaceChildren(...list.map(u=>card(str(u.display),'@'+str(u.name),{right:u.name===acct.name?[]:[dotsButton([['Delete account',async()=>{await api('ban',{id:u.id});go('account')},true]])]})))
        },'go wide'))
        pg.append(line('Admin','h2'),all)
      }
    },
    async friends(pg){
      if(!acct){pg.append(line('Sign in to add friends and see their days.'),btn('Sign in or create an account',()=>go('account'),'go wide'));return}
      const head=pg.firstChild,code=field('Friend’s code'),add=el('div','inline')
      add.append(code,btn('Add',async()=>{await api('add',{code:code.value});go('friends')},'go'))
      pg.append(add,qrRow())
      try{
        const [f,feed]=await Promise.all([api('friends'),api('feed')])
        if(!head.isConnected)return
        const group=(title,list,make)=>{if(list.length){pg.append(line(title,'h2'));list.forEach(x=>pg.append(make(x)))}}
        const remove=async p=>{await api('remove',{id:p.id});go('friends')}
        group('Requests',f.list.filter(p=>!p.ok&&p.incoming),p=>card(`${str(p.display)} (@${str(p.name)})`,'wants to be friends',{av:p.display,right:[
          btn('Accept',async()=>{await api('accept',{id:p.id});go('friends')},'go'),dotsButton([['Decline',()=>remove(p),true]])]}))
        group('Their days',feed.list,r=>{
          const s=cleanSum(JSON.parse(r.summary))
          return card(`${str(r.display)} (@${str(r.name)}) · ${s.title||day(s.t)}`,`${height(s.drop)} ${hu()} · ${far(s.m)} ${fu()} · ${s.runs} runs · top ${speed(s.max)} ${su()}${s.note?' · '+s.note:''}`,
            {av:r.display,tap:async()=>{const t=await api('track',{user:r.user,id:r.id});open_(cleanTrack(t.track));say(`${str(r.display)}’s day`)}})
        })
        group('Friends',f.list.filter(p=>p.ok),p=>card(str(p.display),'@'+str(p.name),{av:p.display,right:[dotsButton([['Remove friend',()=>remove(p),true]])]}))
        group('Sent requests',f.list.filter(p=>!p.ok&&!p.incoming),p=>card(str(p.display),'waiting for an answer',{av:p.display,right:[dotsButton([['Cancel request',()=>remove(p),true]])]}))
        if(!f.list.length)pg.append(line('No friends yet. Swap codes with someone.'))
      }catch(e){if(head.isConnected)msg(e.message)}
    }
  },
  historyRow(s,body){
    const shared=!!acct&&s.shared===acct.name
    const save=next=>put('index',history().map(h=>h.id===s.id?next:h))
    const state=UPLOADING.has(s.id)?['Uploading…','<i class="spin"></i>']:shared?['Shared with friends','<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-8 13-8 13 0M16 5a3.5 3.5 0 010 7M18 14.500c2.500.8 3.500 2.800 3.500 5.500"/></svg>']:null
    if(state){
      const badge=el('span','badge',state[1]);badge.append(line(state[0],'span'))
      body.insertBefore(badge,body.querySelector('.spark'))
    }
    let row
    const rows=[['Edit name and note',()=>{
      const t=field('Name','text',s.title||''),n=field('Note','text',s.note||''),form=el('div','group')
      form.append(t,n,btn('Save',async()=>{const next={...s,title:t.value.trim(),note:n.value.trim()};save(next);if(shared)await upload(next);go('history')},'go wide'))
      row.replaceWith(form)
    }]]
    if(acct)rows.push([shared?'Stop sharing':'Share with friends',async()=>{
      shared?await api('unshare',{id:s.id}):await upload(s)
      save({...s,shared:shared?'':acct.name});go('history')}])
    rows.push(['Delete session',async()=>{
      if(s.shared){if(s.shared!==acct?.name)throw Error(`Sign in as ${s.shared} first, so the shared copy is removed too.`);await api('unshare',{id:s.id})}
      put('index',history().filter(x=>x.id!==s.id));native?native.delete(s.id):localStorage.removeItem(s.id)
      if(current?.id===s.id){current=null;layer.clearLayers();out.innerHTML='';document.body.classList.remove('day')}
      go('history')},true])
    return row=card('','',{body,right:[dotsButton(rows)]})
  }
}
