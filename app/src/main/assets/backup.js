// full sessions, compressed, stored online for accounts the owner has approved; off until switched on
{
  let busy=false,problem=''
  const pack64=async o=>{
    const b=new Uint8Array(await new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())
    let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768))
    return btoa(s)
  }
  const unpack64=s=>new Response(new Blob([Uint8Array.from(atob(s),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
  // 5 decimals is about a metre; the extra digits only made a full day too big to upload
  const slim=d=>({...d,pts:d.pts.map(p=>({...p,lat:+p.lat.toFixed(5),lon:+p.lon.toFixed(5),ele:+p.ele.toFixed(1)}))})
  const sign=h=>JSON.stringify([h.title||'',h.note||'',h.shared||''])

  async function sync(){
    if(busy||!acct||document.hidden)return
    const key='backed-'+acct.name,backed=get(key)||{}
    if(cfg.backup!=='yes'&&!Object.keys(backed).length)return
    busy=true
    let failed=''
    try{
      const r=await api('backup_status'),online=new Set(r.ids)
      // a session this phone had backed up and no longer has was deleted by the person
      for(const id of Object.keys(backed))if(!history().some(h=>h.id===id)){
        if(online.delete(id))await api('backup_delete',{id})
        delete backed[id];put(key,backed)
      }
      if(cfg.backup==='yes'&&r.ok){
        for(const h of history()){
          if(online.has(h.id)&&backed[h.id]===sign(h))continue
          const d=get(h.id);if(!d)continue
          const {spark,...entry}=h
          // one day that fails must not hold up the others
          try{await api('backup_put',{id:h.id,data:await pack64({entry,d:slim(d)})});backed[h.id]=sign(h);put(key,backed)}
          catch(e){failed=e.message}
        }
        let restored=0
        for(const id of online){
          // backed but gone means it was deleted while this ran
          if(backed[id]||history().some(h=>h.id===id))continue
          const {data}=await api('backup_get',{id});if(!data)continue
          const {entry,d}=await unpack64(data)
          if(!put(id,d)||!put('index',[...history(),entry].sort((a,b)=>b.t-a.t)))throw Error('Storage is full.')
          backed[id]=sign(entry);put(key,backed);restored++
        }
        if(restored&&view==='history')go('history')
      }
      problem=failed
    }catch(e){problem=e.message}
    busy=false
  }

  // a file the person keeps wherever they like; needs no account
  async function saveFile(say){
    say('Preparing…')
    const days=history().map(({spark,...entry})=>({entry,d:get(entry.id)})).filter(x=>x.d).map(x=>({entry:x.entry,d:slim(x.d)}))
    if(!days.length)return say('No sessions to save yet.')
    const ok=native.saveBackup(await pack64({app:'alpiview',days}),`alpiview-${new Date().toISOString().slice(0,10)}.json.gz`)
    say(ok?'':'Could not prepare the file.')
  }
  async function restoreFile(file,say){
    try{
      say('Reading…')
      const data=await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).json()
      if(data.app!=='alpiview')throw Error()
      let added=0
      for(const {entry,d} of data.days){
        if(!/^\d{1,12}$/.test(entry?.id)||!Array.isArray(d?.pts)||!Array.isArray(d?.segs)||history().some(h=>h.id===entry.id))continue
        if(!put(entry.id,d)||!put('index',[...history(),entry].sort((a,b)=>b.t-a.t)))return say('Storage is full.')
        added++
      }
      say(added?`Restored ${added} ${added===1?'day':'days'}.`:'Nothing new in that file.')
    }catch(e){say('That is not an AlpiView backup file.')}
  }
  function fileSection(){
    const box=el('div','group'),status=line(''),say=t=>status.textContent=t
    const pick=el('input');pick.type='file';pick.hidden=true
    pick.onchange=()=>{if(pick.files[0])restoreFile(pick.files[0],say);pick.value=''}
    box.append(btn('Save backup',()=>saveFile(say),'go wide'),btn('Restore from file',()=>pick.click(),'card wide'),pick,status)
    $('page').append(line('Backup file','h2'),box)
  }

  const before=render
  render=v=>{
    before(v)
    if(v!=='settings')return
    if(native?.saveBackup)fileSection()
    const box=el('div','group');$('page').append(line('Online backup','h2'),box)
    if(!acct){box.append(btn('Sign in to use backup',()=>go('account'),'go wide'));return}
    api('backup_status').then(r=>{
      if(r.ok){
        const b=el('button','switch','<span>Back up my ski days</span><i></i>'),item=el('div','item')
        b.setAttribute('role','switch')
        const mark=()=>{b.classList.toggle('on',cfg.backup==='yes');b.setAttribute('aria-checked',cfg.backup==='yes')}
        b.onclick=()=>{cfg.backup=cfg.backup==='yes'?'no':'yes';put('cfg',cfg);mark();sync()}
        mark();item.append(b);box.append(item)
        box.append(line(problem?'Last backup failed: '+problem:`${r.ids.length} of ${history().length} days online`))
      }else if(r.asked)box.append(line('Waiting for approval.'))
      else box.append(btn('Request online backup',async()=>{await api('backup_request');go('settings')},'go wide'))
    }).catch(e=>box.append(line(e.message)))
  }
  // requests show up on the owner's Friends page
  const friends=SOCIAL.pages.friends
  SOCIAL.pages.friends=async pg=>{
    await friends(pg)
    if(!acct)return
    const head=pg.firstChild,r=await api('backup_status').catch(()=>null)
    if(!r?.requests.length||!head.isConnected)return
    const decide=async(p,yes)=>{await api('backup_decide',{id:p.id,yes});go('friends')}
    head.after(line('Backup requests','h2'),...r.requests.map(p=>card(str(p.display),'@'+str(p.name),{av:p.display,right:[
      btn('Accept',()=>decide(p,true),'go'),dotsButton([['Decline',()=>decide(p,false),true]])]})))
  }
  addEventListener('online',sync);addEventListener('visibilitychange',sync)
  setInterval(sync,120000);sync()
}
