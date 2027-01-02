// two finger twist for the flat map, written for AlpiView. The map element is turned with CSS,
// and touch positions and drags are turned back before Leaflet sees them.
{
  const el0=map.getContainer(),frame=document.createElement('div')
  frame.id='mapbox';el0.before(frame);frame.append(el0)
  // credits must stay upright, so they leave the turning element
  const credits=document.createElement('div');credits.id='credits';credits.append(map.attributionControl.getContainer());frame.append(credits)
  const north=document.createElement('button');north.id='north';north.setAttribute('aria-label','Point north');north.className='off'
  // compass needle: the red half points north
  north.innerHTML='<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 2l4 10H8z" style="fill:var(--flag)"/><path d="M12 22L8 12h8z" style="fill:var(--mute)"/></svg>'
  frame.append(north)

  let bearing=0,big=false,start=null,anim=0
  const turn=(x,y,deg)=>{const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return L.point(x*c-y*s,x*s+y*c)}
  // a turned map needs to be a square as wide as the screen area's diagonal, or the corners are empty
  const size=want=>{
    big=want
    const d=Math.ceil(Math.hypot(frame.clientWidth,frame.clientHeight))
    Object.assign(el0.style,want?{width:d+'px',height:d+'px',left:(frame.clientWidth-d)/2+'px',top:(frame.clientHeight-d)/2+'px'}:{width:'',height:'',left:'',top:''})
    map.invalidateSize({animate:false,pan:true})
  }
  const set=deg=>{
    bearing=((deg%360)+540)%360-180
    el0.style.transform=bearing?`rotate(${bearing}deg)`:''
    frame.style.setProperty('--unturn',-bearing+'deg')
    north.classList.toggle('off',!bearing);if(bearing)north.firstChild.style.rotate=bearing+'deg'
  }
  const reset=()=>{cancelAnimationFrame(anim);set(0);if(big)size(false)}
  // the button turns the map back smoothly, the short way round
  north.onclick=()=>{
    cancelAnimationFrame(anim)
    const from=bearing,t0=performance.now()
    const step=now=>{
      const k=Math.min(1,Math.max(0,(now-t0)/400))
      if(k<1){set(from*(1-k)**3);anim=requestAnimationFrame(step)}else reset()
    }
    anim=requestAnimationFrame(step)
  }

  // zoom stays exactly where the fingers leave it, with no settling animation to wait for
  map.options.zoomSnap=0
  const animate=map._animateZoom
  map._animateZoom=function(center,zoom,...rest){
    if(zoom!==this._zoom)return animate.call(this,center,zoom,...rest)
    this._move(center,zoom);this._moveEnd(true)
  }

  map.mouseEventToContainerPoint=e=>{
    const r=frame.getBoundingClientRect(),p=turn(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2,-bearing)
    return p.add([el0.clientWidth/2,el0.clientHeight/2])
  }
  map.dragging._draggable.on('predrag',function(){
    if(!bearing)return
    const d=this._newPos.subtract(this._startPos)
    this._newPos=this._startPos.add(turn(d.x,d.y,-bearing))
  })

  const angle=t=>Math.atan2(t[1].clientY-t[0].clientY,t[1].clientX-t[0].clientX)*180/Math.PI
  // one handler for pinch and twist, so neither can lock the other out
  map.touchZoom.disable()
  const points=t=>{const a=map.mouseEventToContainerPoint(t[0]),b=map.mouseEventToContainerPoint(t[1]);return{mid:a.add(b).divideBy(2),dist:a.distanceTo(b)||1}}
  let nodes=[]
  const move=e=>{
    if(!start||e.touches.length!==2)return
    e.preventDefault()
    if(!document.body.classList.contains('editing')){
      const d=((angle(e.touches)-start.a)%360+540)%360-180
      // a small wobble while pinching must not turn the map
      if(!start.on&&Math.abs(d)>12){start.on=true;start.b-=d}
      if(start.on)set(start.b+d)
    }
    const p=points(e.touches),zoom=map._limitZoom(map.getScaleZoom(p.dist/start.dist,start.zoom))
    const centre=map.unproject(map.project(start.at,zoom).subtract(p.mid.subtract(map.getSize().divideBy(2))),zoom)
    if(!start.moved){start.moved=true;map._moveStart(true,false)}
    map._move(centre,zoom,{pinch:true,round:false})
  }
  const end=e=>{
    if(!start||e.touches.length>1)return
    // a full view reset would drop every tile and flash the background
    if(start.moved){map._move(map.getCenter(),map.getZoom());map._moveEnd(true)}
    start=null
    for(const n of nodes){n.removeEventListener('touchmove',move);n.removeEventListener('touchend',end);n.removeEventListener('touchcancel',end)}
    nodes=[]
  }
  frame.addEventListener('touchstart',e=>{
    if(start||e.touches.length!==2||!el0.contains(e.target))return
    cancelAnimationFrame(anim)
    if(!big&&!document.body.classList.contains('editing'))size(true)
    map._stop()
    const p=points(e.touches)
    start={a:angle(e.touches),b:bearing,on:!!bearing,dist:p.dist,zoom:map.getZoom(),at:map.containerPointToLatLng(p.mid),moved:false}
    // listen on the touched elements: one that the map removes mid-gesture still gets its events
    nodes=[...new Set([e.touches[0].target,e.touches[1].target])]
    for(const n of nodes){n.addEventListener('touchmove',move,{passive:false});n.addEventListener('touchend',end);n.addEventListener('touchcancel',end)}
  },true)
  new ResizeObserver(()=>{if(big)size(true)}).observe(frame)

  // a newly opened day is framed north up, and the stash editor drags points, so both start straight
  const before=show
  show=(pts,segs)=>{reset();before(pts,segs)}
  $('draw')?.addEventListener('click',reset,true)
}
