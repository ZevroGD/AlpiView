// friends on the map, and the switch for showing them where you are. Android does the sending
if(native?.liveStart){
  const friends=L.layerGroup().addTo(map),button=document.createElement('button')
  button.id='live';button.setAttribute('aria-label','Live location')
  button.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="2.5"/><path d="M7.5 16.5a6.4 6.4 0 0 1 0-9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.5 19.5a10.6 10.6 0 0 1 0-15M19.5 4.5a10.6 10.6 0 0 1 0 15"/></svg>'
  $('mapbox').append(button)

  const dot=(lat,lon,cls,text,name)=>{
    const icon=document.createElement('span');icon.textContent=text
    const m=L.marker([lat,lon],{icon:L.divIcon({className:cls,html:icon,iconSize:cls==='friend'?[30,30]:[20,20]}),interactive:false}).addTo(friends)
    if(name){const t=document.createElement('span');t.textContent=name;m.bindTooltip(t,{permanent:true,direction:'top',offset:[0,-16]})}
  }
  let seen=[],asked=0
  function paint(){
    friends.clearLayers()
    for(const f of seen){
      const name=str(f.display),mins=Math.round((Date.now()-f.at)/60000)
      dot(f.lat,f.lon,'friend',[...name][0]?.toUpperCase()||'?',mins>1?`${name} · ${mins} min`:name)
    }
    const me=native.liveHere()
    if(me){const [lat,lon]=me.split(',').map(Number);dot(lat,lon,'rider','')}
    button.classList.toggle('on',cfg.live==='yes')
  }
  async function refresh(force){
    paint()
    if(!acct){seen=[];return paint()}
    if(document.hidden||(!force&&Date.now()-asked<30000))return
    asked=Date.now()
    try{seen=(await api('live_see')).list}catch(e){seen=seen.filter(f=>Date.now()-f.at<600000)}
    paint()
  }
  button.onclick=()=>{
    const back=el('div',''),box=el('div','');back.id='menu';back.append(box)
    back.onclick=e=>{if(e.target===back)back.remove()}
    const done=()=>back.remove()
    box.append(line('Live location','h2'))
    if(!acct)box.append(line('Sign in to see friends and share your location.'),btn('Sign in',()=>{done();go('account')},'go wide'))
    else{
      const on=cfg.live==='yes'
      box.append(line('Only while you record: friends see where you are, updated every 30 seconds.'),
        on?btn('Stop sharing location',()=>{cfg.live='no';put('cfg',cfg);native.liveStop();done();setTimeout(refresh,500)},'go wide')
          :btn('Share while recording',()=>{cfg.live='yes';put('cfg',cfg);if(native.recording())native.liveStart(acct.token);done();setTimeout(refresh,1000)},'go wide'))
      if(on&&!native.recording())box.append(line('Starts when you press Record.'))
    }
    box.append(btn('Close',done,'card wide'));document.body.append(back)
  }
  // starts and ends with the recording. Only on the change, so Stop in the notification stays stopped
  let was=native.recording()
  setInterval(()=>{
    const now=native.recording()
    if(now&&!was&&acct&&cfg.live==='yes')native.liveStart(acct.token)
    if(!now&&was)native.liveStop()
    was=now
  },1000)
  addEventListener('visibilitychange',()=>refresh(true))
  setInterval(refresh,5000);refresh(true)
}
