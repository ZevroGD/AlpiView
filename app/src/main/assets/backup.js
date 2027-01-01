// all days in one compressed file the person keeps wherever they like; needs no account
{
  const pack64=async o=>{
    const b=new Uint8Array(await new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())
    let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768))
    return btoa(s)
  }
  // 5 decimals is about a metre; the extra digits only made a full day too big to upload
  const slim=d=>({...d,pts:d.pts.map(p=>({...p,lat:+p.lat.toFixed(5),lon:+p.lon.toFixed(5),ele:+p.ele.toFixed(1)}))})
  const collect=()=>history().map(({spark,...entry})=>({entry,d:get(entry.id)})).filter(x=>x.d).map(x=>({entry:x.entry,d:slim(x.d)}))
  const pack=days=>pack64({app:'alpiview',days})
  async function saveFile(say){
    say('Preparing…')
    const days=collect()
    if(!days.length)return say('No sessions to save yet.')
    const ok=native.saveBackup(await pack(days),`alpiview-${new Date().toISOString().slice(0,10)}.json.gz`)
    say(ok?'':'Could not prepare the file.')
  }

  // automatic: one chosen file, rewritten when the days change
  let busy=false,failed=false
  const sign=()=>JSON.stringify(history().map(h=>[h.id,h.title||'',h.note||'']))
  async function auto(){
    if(busy||!native?.autoOn?.())return
    const now=sign(),days=history().length
    // never replace a backup with an empty one
    if(!days||now===get('autoSig'))return
    busy=true
    try{failed=!native.autoWrite(await pack(collect()));if(!failed)put('autoSig',now)}catch(e){failed=true}
    busy=false
  }
  window.autoPicked=()=>{put('autoSig',0);auto().then(()=>{if(view==='settings')go('settings')})}
  if(native?.autoOn){addEventListener('visibilitychange',auto);setInterval(auto,15000);auto()}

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
    if(native.autoOn){
      const b=el('button','switch','<span>Save automatically</span><i></i>'),item=el('div','item'),on=native.autoOn()
      b.setAttribute('role','switch');b.setAttribute('aria-checked',on);b.classList.toggle('on',on)
      b.onclick=()=>{
        if(native.autoOn()){native.autoOff();b.classList.remove('on');b.setAttribute('aria-checked',false);say('')}
        else if(!history().length)say('No sessions to save yet.')
        else native.autoPick('alpiview-auto.json.gz')
      }
      item.append(b);box.append(item)
      if(on&&failed)say('The last automatic save failed. Switch it off and on to choose the file again.')
    }
    box.append(btn('Save backup',()=>saveFile(say),'go wide'),btn('Restore from file',()=>pick.click(),'card wide'),pick,status)
    $('page').append(line('Backup file','h2'),box)
  }

  const before=render
  render=v=>{
    before(v)
    if(v==='settings'&&native?.saveBackup)fileSection()
  }
}
