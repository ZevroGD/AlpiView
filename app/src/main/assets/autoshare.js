// optional: share each newly added day with friends. Off by default, and days already there are never touched
{
  let busy=false
  const queue=()=>get('toShare')||[]
  const unqueue=id=>put('toShare',queue().filter(q=>q.id!==id))

  async function send(){
    if(busy||!acct||cfg.autoShare!=='yes')return
    busy=true
    let sent=0
    for(const {id,by} of queue().filter(q=>q.by===acct.name)){
      const s=history().find(h=>h.id===id)
      if(!s||s.shared){unqueue(id);continue}
      try{
        await upload(s)
        // it may have been deleted while uploading
        if(!history().some(h=>h.id===id))await api('unshare',{id})
        else{put('index',history().map(h=>h.id===id?{...h,shared:by}:h));sent++}
        unqueue(id)
      }catch(e){}
    }
    busy=false
    if(sent&&view==='history')go('history')
  }
  // only days added while the switch is on are queued; without signal they wait here
  window.newDay=id=>{
    if(!acct||cfg.autoShare!=='yes')return
    put('toShare',[...queue(),{id,by:acct.name}])
    setTimeout(send)
  }

  const before=render
  render=v=>{
    before(v)
    if(v!=='settings'||!acct)return
    const box=el('div','group'),item=el('div','item'),b=el('button','switch','<span>Share new days automatically</span><i></i>')
    b.setAttribute('role','switch')
    const mark=()=>{b.classList.toggle('on',cfg.autoShare==='yes');b.setAttribute('aria-checked',cfg.autoShare==='yes')}
    b.onclick=()=>{cfg.autoShare=cfg.autoShare==='yes'?'no':'yes';put('cfg',cfg);if(cfg.autoShare!=='yes')put('toShare',[]);mark()}
    mark();item.append(b);box.append(item)
    $('page').append(line('Friends','h2'),box)
  }
  addEventListener('online',send);addEventListener('visibilitychange',send)
  setInterval(send,120000);send()
}
