// a recording is safe on the phone from the moment it stops; turning it into a session can wait for a connection
if(native&&native.recordings){
  let working=false
  const waiting=()=>JSON.parse(native.recordings()).map(name=>{
    const pts=parse(native.raw(name))
    if(pts.length<30)return null
    const id=String(Math.round(pts[0].t))
    if(history().some(h=>h.id===id)){native.processed(name);return null}
    return {name,id,pts}
  }).filter(Boolean).sort((a,b)=>b.pts[0].t-a.pts[0].t)
  const why=e=>/fetch|abort|time/i.test(e.name+e.message)?'No connection':e.message

  // loud: the person asked for it, so report on the map and open the newest result
  async function work(loud,only,useGps){
    if(working)return
    working=true
    let first=null,added=0,error=''
    for(const r of waiting().filter(r=>!only||r.name===only)){
      try{
        const {d}=await build(r.pts,useGps,loud?say:()=>{})
        if(!save(d))throw Error('Storage may be full')
        native.processed(r.name);added++;first??=d
      }catch(e){error=why(e)}
    }
    working=false
    if(loud){
      go('map')
      if(first)open_(first)
      say(error?`Recording saved. Not processed yet (${error}). It is in History and will be retried.`:'')
    }else if(added&&view==='history')go('history')
  }

  const before=render
  render=v=>{
    before(v)
    if(v!=='history')return
    const list=waiting();if(!list.length)return
    const pg=$('page')
    ;[...pg.children].find(c=>c.textContent.startsWith('No sessions yet'))?.remove()
    pg.querySelector('h1').after(...list.map(r=>{
      const t=r.pts[0].t,mins=Math.round((r.pts[r.pts.length-1].t-t)/60)
      const rows=[['Process now',()=>work(true,r.name)]]
      if(r.pts.some(p=>isFinite(p.gps)))rows.push(['Process with GPS height',()=>work(true,r.name,true)])
      rows.push(['Delete recording',()=>{native.discard(r.name);go('history')},true])
      return card(`${day(t)}, ${new Date(t*1000).toLocaleTimeString(window.LOCALE,{hour:'2-digit',minute:'2-digit'})}`,`Waiting to be processed · ${mins} min recorded`,{right:[dotsButton(rows)]})
    }))
  }

  const begin=()=>native.start()
  // HyperOS can stop apps despite their notification, so say it once, before the first recording
  function batteryTip(){
    const back=el('div',''),box=el('div','');back.id='menu';back.append(box)
    const close=()=>{put('batteryTip',1);back.remove()}
    box.append(line('Keep recording alive','h2'),line('Some phones stop apps to save battery. In the app settings, set battery saver to “No restrictions” and turn on Autostart.'),
      btn('Open app settings',()=>{close();native.appSettings()},'go wide'),btn('Start recording',()=>{close();begin()},'card wide'))
    document.body.append(back)
  }
  rec.onclick=()=>{
    if(native.recording()){native.stop();say('Recording saved.');setTimeout(()=>work(true),600)}
    else if(!get('batteryTip'))batteryTip()
    else begin()
  }
  last.onclick=()=>{
    const t=native.track(),pts=t.includes('<trkpt')?parse(t):[]
    if(!pts.length)return say('Nothing recorded yet.')
    const d=get(String(Math.round(pts[0].t)))
    d?open_(d):load(t)
  }

  const retry=()=>{if(!document.hidden)work(false)}
  addEventListener('online',retry);addEventListener('visibilitychange',retry)
  setInterval(retry,120000);retry()
}
