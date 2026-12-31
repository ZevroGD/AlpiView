// two tracks are duplicates when most of the shorter one happened during the other, e.g. phone and watch
function findDupes(){
  const rows=history().map(h=>{const d=get(h.id);return d&&{h,a:d.pts[0].t,b:d.pts[d.pts.length-1].t,n:d.pts.length}}).filter(Boolean)
  // the one worth keeping comes first: shared, then named, then most GPS points
  rows.sort((x,y)=>!!y.h.shared-!!x.h.shared||!!y.h.title-!!x.h.title||y.n-x.n)
  const keep=[],extra=[]
  for(const r of rows){
    const same=keep.some(k=>Math.min(r.b,k.b)-Math.max(r.a,k.a)>.6*Math.min(r.b-r.a,k.b-k.a))
    ;(same?extra:keep).push(r)
  }
  return extra.map(r=>r.h)
}
async function removeDupes(list){
  for(const s of list){
    if(s.shared){
      if(s.shared!==acct?.name)continue // its online copy can only be removed by its owner
      await api('unshare',{id:s.id})
    }
    put('index',history().filter(x=>x.id!==s.id));native?native.delete(s.id):localStorage.removeItem(s.id)
    if(current?.id===s.id){current=null;layer.clearLayers();out.innerHTML='';document.body.classList.remove('day')}
  }
}
const renderBefore=render
render=v=>{
  renderBefore(v)
  if(v!=='history')return
  const list=findDupes();if(!list.length)return
  const n=list.length
  $('page').querySelector('h1').after(card(`${n} duplicate track${n>1?'s':''}`,'Recorded at the same time as another one',{right:[btn('Remove',async b=>{
    if(!b.dataset.ok){b.dataset.ok=1;b.textContent='Confirm';return}
    await removeDupes(list);go('history')},'go')]}))
}
