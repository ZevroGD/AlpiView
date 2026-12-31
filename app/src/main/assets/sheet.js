// drag the panel by its pill, button row or totals; it settles on small, half or tall
const sheet=$('sheet'),STATES=['small','','big']
const stateNow=()=>document.body.classList.contains('small')?0:document.body.classList.contains('big')?2:1
const setState=i=>{document.body.classList.remove('small','big');if(STATES[i])document.body.classList.add(STATES[i])}
let drag=null,swallow=false
sheet.addEventListener('pointerdown',e=>{
  swallow=false
  if(!document.body.classList.contains('day')||!e.target.closest('#grip,#bar,.totals'))return
  drag={y:e.clientY,h:sheet.offsetHeight,from:stateNow(),moved:false,last:e.clientY,t:e.timeStamp,v:0}
})
addEventListener('pointermove',e=>{
  if(!drag)return
  const dy=drag.y-e.clientY
  if(!drag.moved){if(Math.abs(dy)<8)return;drag.moved=true;setState(1);sheet.style.transition='none'}
  drag.v=(drag.last-e.clientY)/Math.max(1,e.timeStamp-drag.t);drag.last=e.clientY;drag.t=e.timeStamp
  sheet.style.height=sheet.style.maxHeight=Math.max(112,Math.min(innerHeight*.9,drag.h+dy))+'px'
})
function release(e){
  if(!drag)return
  const d=drag;drag=null
  if(!d.moved)return
  swallow=true
  const h=sheet.offsetHeight,stops=[112,innerHeight*.58,innerHeight*.86]
  let to=stops.reduce((best,s,i)=>Math.abs(s-h)<Math.abs(stops[best]-h)?i:best,0)
  // a quick flick moves one step even if the finger did not travel far
  if(Math.abs(d.v)>.5&&e.timeStamp-d.t<100)to=Math.max(0,Math.min(2,d.from+Math.sign(d.v)))
  sheet.style.transition='';void sheet.offsetHeight
  sheet.style.height=sheet.style.maxHeight='';setState(to)
}
addEventListener('pointerup',release);addEventListener('pointercancel',release)
// a swipe that starts on a button must not also press it
sheet.addEventListener('click',e=>{if(swallow){e.stopPropagation();e.preventDefault();swallow=false}},true)
