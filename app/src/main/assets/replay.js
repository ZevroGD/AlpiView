// drag along the height profile to place a dot on the track, then replay from there
const showBefore=show
let stopReplay=()=>{}
show=(pts,segs)=>{
  stopReplay()
  showBefore(pts,segs)
  const t0=pts[0].t,end=pts[pts.length-1].t,RATES=[10,30,60]
  let now=t0,rate=RATES[0],frame=0,dot=null,cursor=null,down=false
  const bar=el('div','');bar.id='replay'
  const info=line('Drag on the profile to replay','span'),play=el('button','','▶'),fast=el('button','',rate+'×')
  play.id='play';play.setAttribute('aria-label','Play');bar.append(info,play,fast);prof.before(bar)
  const at=t=>{let a=0,b=pts.length-1;while(a<b){const m=(a+b)>>1;pts[m].t<t?a=m+1:b=m}return a}
  const place=()=>{
    const i=at(now),p=pts[i]
    let a=i,b=i;while(a>0&&p.t-pts[a].t<6)a--;while(b<pts.length-1&&pts[b].t-p.t<6)b++
    const kmh=dist(pts[a],pts[b])/(pts[b].t-pts[a].t||1)*3.6
    dot??=L.circleMarker([p.lat,p.lon],{radius:9,color:'#fff',weight:3,fillColor:'#e5322d',fillOpacity:1,interactive:false}).addTo(layer)
    dot.setLatLng([p.lat,p.lon]).bringToFront()
    if(!map.getBounds().pad(-.1).contains([p.lat,p.lon]))map.panTo([p.lat,p.lon],{animate:false})
    if(!cursor){cursor=document.createElementNS('http://www.w3.org/2000/svg','path');cursor.setAttribute('stroke','var(--ink)');prof.append(cursor)}
    cursor.setAttribute('d',`M${(now-t0)/(end-t0)*1000} 0V96`)
    info.textContent=`${new Date(now*1000).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})} · ${speed(kmh)} ${su()} · ${height(p.ele)} ${hu()}`
  }
  const pause=()=>{cancelAnimationFrame(frame);frame=0;play.textContent='▶'}
  stopReplay=pause
  play.onclick=()=>{
    if(frame)return pause()
    if(now>=end)now=t0
    play.textContent='❚❚';let last=performance.now()
    const step=ms=>{
      if(!play.isConnected)return pause()
      now=Math.min(end,now+Math.max(0,ms-last)/1000*rate);last=ms;place()
      if(now<end)frame=requestAnimationFrame(step);else pause()
    }
    frame=requestAnimationFrame(step)
  }
  fast.onclick=()=>{rate=RATES[(RATES.indexOf(rate)+1)%3];fast.textContent=rate+'×'}
  const scrub=e=>{const r=prof.getBoundingClientRect();now=t0+Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*(end-t0);place()}
  prof.onclick=null
  prof.onpointerdown=e=>{down=true;pause();try{prof.setPointerCapture(e.pointerId)}catch(x){}scrub(e)}
  prof.onpointermove=e=>{if(down)scrub(e)}
  prof.onpointerup=prof.onpointercancel=()=>down=false
}
if(current)show(current.pts,current.segs)
