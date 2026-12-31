// plays the app like a screen recording: a fake finger, real buttons, captions sent to the page around it
addEventListener('DOMContentLoaded',()=>{
  let paused=false
  addEventListener('message',e=>{if(e.data&&'paused' in e.data)paused=e.data.paused})
  const wait=async ms=>{for(let left=ms*(window.SPEED||.65);left>0||paused;left-=50)await new Promise(r=>setTimeout(r,50))}
  const q=s=>document.querySelector(s),byText=(s,t)=>[...document.querySelectorAll(s)].find(e=>e.textContent.trim().includes(t))
  async function tap(e,after=900){if(!e)return;await wait(500);e.click();await wait(after)}
  const say_=(i,text)=>parent.postMessage({scene:i,of:7,text},'*')
  const open=async name=>{await tap(q('#burger'),500);await tap(byText('#nav button',name),1100)}
  const scroll=async(e,y)=>{e.scrollTo({top:y,behavior:'smooth'});await wait(1800)}
  async function play(){
    say_(0,'Record with one tap')
    await wait(900);await tap(q('#rec'),3200);await tap(q('#rec'),0);await new Promise(r=>setTimeout(r,900));say('')
    say_(1,'Runs and lifts, sorted automatically')
    await tap(q('.seg.run'),1800);await tap(q('#grip'),1000);await scroll(q('#out'),420);await scroll(q('#out'),0);await tap(q('#grip'),500);await tap(q('#grip'),700)
    const box=q('#prof').getBoundingClientRect()
    q('#prof').dispatchEvent(new PointerEvent('pointerdown',{clientX:box.left+box.width*.04,bubbles:true}))
    await tap(q('#play'),3500)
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
    for(const p of way){await wait(500);addPoint({lat:p.lat,lng:p.lon});await wait(300)}
    await tap(byText('#editor button','Medium'),1200);await tap(byText('#editor button','Cancel'))
    say_(6,'Make it yours')
    await open('Settings')
    for(const t of ['Black','Alpenglow','Glacier','Snow'])await tap(byText('.themes button',t),1100)
    await open('Map');await wait(1200)
    location.reload() // start over with fresh data
  }
  setTimeout(play,500)
})
