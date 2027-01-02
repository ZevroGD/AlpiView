// your own position on the map, and the day building up live while recording. Nothing leaves the phone
if(native?.here){
  let me=null,centred=!!seen&&!native.recording()
  const where=()=>{
    const s=!document.hidden&&native.here()
    if(!s)return
    const ll=s.split(',').map(Number)
    me??=L.marker(ll,{icon:L.divIcon({className:'me',iconSize:[18,18]}),interactive:false,zIndexOffset:500}).addTo(map)
    me.setLatLng(ll)
    if(!centred){centred=true;if(!current)map.setView(ll,14)}
  }

  const panel=document.createElement('div'),track=L.layerGroup()
  panel.id='now';panel.hidden=true;$('out').before(panel)
  let lifts=[],asked=0,on=false
  const read=text=>[...text.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)">(?:<ele>([^<]+)<\/ele>)?<time>([^<]+)</g)]
    .map(m=>({lat:+m[1],lon:+m[2],gps:parseFloat(m[3]),t:Date.parse(m[4])/1000}))
  const tile=(value,unit,label)=>`<div><b>${value}<small>${unit}</small></b>${label}</div>`

  const live=()=>{
    const rec=native.recording()
    if(rec!==on){
      on=rec;panel.hidden=!rec;$('out').hidden=rec;$('st').hidden=rec
      // the opened day steps aside while a new one is being skied
      if(rec){layer.remove();track.addTo(map)}else{track.remove().clearLayers();layer.addTo(map)}
    }
    if(!rec||document.hidden)return
    const pts=read(native.track()),n=pts.length
    let segs=[],now=0
    if(n>1){
      try{gpsHeight(pts)}catch(e){pts.forEach(p=>p.ele=0)}
      // the lift map is asked for now and then, not on every refresh
      if(n>30&&Date.now()-asked>600000){asked=Date.now();liftLines(pts).then(l=>lifts=l).catch(()=>{})}
      segs=analyse(pts,lifts)
      const a=pts[Math.max(0,n-8)],b=pts[n-1]
      now=dist(a,b)/((b.t-a.t)||1)*3.6
    }
    const sm=n?summary({id:'0',pts,segs}):{drop:0,m:0,max:0,runs:0}
    const last=segs[segs.length-1],current=last&&last.b>=n-10?last:null
    const label=!current?'Recording':current.type==='Lift'?current.name||'Unnamed lift':`Run ${sm.runs}`
    panel.innerHTML=`<h2></h2><div class="totals">${tile(speed(now),su(),'now')}${tile(height(sm.drop),hu(),'skied downhill')}${tile(far(sm.m),fu(),'on snow')}</div>
      <div class="totals">${tile(speed(sm.max),su(),'top speed')}${tile(sm.runs,'','runs')}${tile(n?height(pts[n-1].ele):0,hu(),'height')}</div>`
    panel.firstChild.textContent=label
    track.clearLayers()
    const path=(part,color)=>L.polyline(part.map(p=>[p.lat,p.lon]),{color,weight:cfg.width,interactive:false}).addTo(track)
    path(pts,'#8a99a6');segs.forEach(s=>path(pts.slice(s.a,s.b+1),s.type==='Run'?cfg.run:cfg.lift))
  }
  where();live()
  setInterval(where,3000);setInterval(live,5000)
  $('rec').addEventListener('click',()=>setTimeout(live,800))
  addEventListener('visibilitychange',()=>{where();live()})
}
