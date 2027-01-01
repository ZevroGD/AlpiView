// drag along the height profile to place a dot on the track, then replay from there
const showBefore=show
let stopReplay=()=>{}
show=(pts,segs)=>{
  stopReplay()
  showBefore(pts,segs)
  const t0=pts[0].t,end=pts[pts.length-1].t,RATES=[10,30,60]
  let now=t0,rate=RATES[0],frame=0,follow=true,wait=0,dot=null,cursor=null,down=false
  const bar=el('div','');bar.id='replay'
  const info=line('Drag on the profile to replay','span'),play=el('button','','▶'),fast=el('button','',rate+'×')
  play.id='play';play.setAttribute('aria-label','Play');bar.append(info,play,fast);prof.before(bar)
  const at=t=>{let a=0,b=pts.length-1;while(a<b){const m=(a+b)>>1;pts[m].t<t?a=m+1:b=m}return a}
  const place=()=>{
    const i=at(now),p=pts[i]
    let a=i,b=i;while(a>0&&p.t-pts[a].t<6)a--;while(b<pts.length-1&&pts[b].t-p.t<6)b++
    const kmh=dist(pts[a],pts[b])/(pts[b].t-pts[a].t||1)*3.6
    const q=pts[Math.max(0,i-1)],k=p.t>q.t?Math.max(0,Math.min(1,(now-q.t)/(p.t-q.t))):1
    const ll=L.latLng(q.lat+(p.lat-q.lat)*k,q.lon+(p.lon-q.lon)*k)
    dot??=L.marker(ll,{icon:L.divIcon({className:'rider',iconSize:[20,20]}),interactive:false}).addTo(layer)
    dot.setLatLng(ll)
    window.riderMoved?.(ll,!frame?'jump':follow?'chase':null)
    if(!cursor){cursor=document.createElementNS('http://www.w3.org/2000/svg','path');cursor.setAttribute('stroke','var(--ink)');prof.append(cursor)}
    cursor.setAttribute('d',`M${(now-t0)/(end-t0)*1000} 0V96`)
    if(!frame&&!zooming)map.panTo(ll,{animate:true,duration:.25})
    info.textContent=`${new Date(now*1000).toLocaleTimeString(window.LOCALE,{hour:'2-digit',minute:'2-digit'})} · ${speed(kmh)} ${su()} · ${height(p.ele)} ${hu()}`
  }
  // leave the camera alone while a zoom is running
  let zooming=false
  const zs=()=>zooming=true,ze=()=>zooming=false
  map.on('zoomstart',zs);map.on('zoomend',ze)
  const chase=dt=>{
    if(!follow||zooming)return
    const off=map.latLngToContainerPoint(dot.getLatLng()).subtract(map.getSize().divideBy(2)),k=1-Math.exp(-dt/250)
    const step=v=>Math.abs(v)<1?0:Math.sign(v)*Math.max(1,Math.round(Math.abs(v)*k))
    map.panBy([step(off.x),step(off.y)],{animate:false})
  }
  const hands=()=>follow=false;map.on('dragstart',hands)
  window.riderLetGo=hands
  const pause=()=>{cancelAnimationFrame(frame);clearTimeout(wait);frame=0;play.textContent='▶'}
  stopReplay=()=>{pause();map.off('dragstart',hands);map.off('zoomstart',zs);map.off('zoomend',ze)}
  play.onclick=()=>{
    if(frame)return pause()
    if(now>=end)now=t0
    play.textContent='❚❚';follow=true;place()
    // zoom in first, then start moving
    const far=map.getZoom()<15
    if(far)map.flyTo(dot.getLatLng(),15,{duration:.8})
    window.riderZoom?.(dot.getLatLng())
    let last=0
    const step=ms=>{
      if(!play.isConnected)return pause()
      const dt=last?Math.min(100,ms-last):0;last=ms
      now=Math.min(end,now+dt/1000*rate);place();chase(dt)
      if(now<end)frame=requestAnimationFrame(step);else pause()
    }
    frame=-1;wait=setTimeout(()=>frame=requestAnimationFrame(step),far?850:0)
  }
  fast.onclick=()=>{rate=RATES[(RATES.indexOf(rate)+1)%3];fast.textContent=rate+'×'}
  const scrub=e=>{const r=prof.getBoundingClientRect();now=t0+Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*(end-t0);place()}
  prof.onclick=null
  prof.onpointerdown=e=>{down=true;pause();try{prof.setPointerCapture(e.pointerId)}catch(x){}scrub(e)}
  prof.onpointermove=e=>{if(down)scrub(e)}
  prof.onpointerup=prof.onpointercancel=()=>down=false
}
if(current)show(current.pts,current.segs)
