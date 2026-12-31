// plays the app like a screen recording: a fake finger, real buttons, captions sent to the page around it
addEventListener('DOMContentLoaded',()=>{
  let paused=false
  addEventListener('message',e=>{if(e.data&&'paused' in e.data)paused=e.data.paused})
  const dot=document.createElement('div');dot.id='finger';document.body.append(dot)
  document.head.insertAdjacentHTML('beforeend',`<style>#finger{position:fixed;z-index:9999;left:0;top:0;width:44px;height:44px;margin:-22px;border-radius:50%;background:#ffffff70;border:2px solid #fff;box-shadow:0 2px 12px #0006;transform:translate(200px,900px);transition:transform .6s cubic-bezier(.3,.7,.2,1),scale .15s}#finger.press{scale:.65}</style>`)
  const wait=async ms=>{for(let left=ms*(window.SPEED||1);left>0||paused;left-=50)await new Promise(r=>setTimeout(r,50))}
  const q=s=>document.querySelector(s),byText=(s,t)=>[...document.querySelectorAll(s)].find(e=>e.textContent.trim().includes(t))
  const point=async(x,y)=>{dot.style.transform=`translate(${x}px,${y}px)`;await wait(650);dot.classList.add('press');await wait(150);dot.classList.remove('press')}
  async function tap(e,after=900){if(!e)return;const r=e.getBoundingClientRect();await point(r.left+r.width/2,r.top+r.height/2);e.click();await wait(after)}
  const say_=(i,text)=>parent.postMessage({scene:i,of:7,text},'*')
  const open=async name=>{await tap(q('#burger'),500);await tap(byText('#nav button',name),1100)}
  const scroll=async(e,y)=>{e.scrollTo({top:y,behavior:'smooth'});await wait(1800)}
  async function play(){
    say_(0,'Record with one tap')
    await wait(900);await tap(q('#rec'),3200);await tap(q('#rec'),0);await new Promise(r=>setTimeout(r,900));say('')
    say_(1,'Runs and lifts, sorted automatically')
    await tap(q('.seg.run'),1800);await tap(q('#grip'),1000);await scroll(q('#out'),420);await scroll(q('#out'),0);await tap(q('#grip'),500);await tap(q('#grip'),700)
    say_(2,'Your whole season')
    await open('History');await scroll(q('#page'),260);await scroll(q('#page'),0)
    say_(3,'Totals and personal bests')
    await open('Dashboard');await scroll(q('#page'),500)
    say_(4,'See where your friends skied')
    await open('Friends');await wait(900);await tap(byText('.has button.body','Demo friend'),2800)
    say_(5,'Draw stashes only friends can see')
    await tap(q('#draw'),800)
    const run=DAY.segs.find(s=>s.type==='Run'),way=[0,.2,.4,.6].map(k=>DAY.pts[Math.round(run.a+(run.b-run.a)*k)])
    map.fitBounds(way.map(p=>[p.lat,p.lon]),{padding:[60,180],animate:false});await wait(500)
    for(const p of way){const at=map.latLngToContainerPoint([p.lat,p.lon]);await point(at.x,at.y);addPoint({lat:p.lat,lng:p.lon});await wait(300)}
    await wait(1200);await tap(byText('#editor button','Cancel'))
    say_(6,'Make it yours')
    await open('Settings')
    for(const t of ['Black','Alpenglow','Glacier','Snow'])await tap(byText('.themes button',t),1100)
    await open('Map');await wait(1200)
    location.reload() // start over with fresh data
  }
  setTimeout(play,500)
})
