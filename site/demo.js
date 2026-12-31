// stands in for the Android side and the server, with invented data kept in memory only
;(()=>{
const files={},hours=3600
function day(daysAgo,n){
  const start=Math.round(Date.now()/1000)-daysAgo*86400,pts=[],segs=[]
  let t=start
  const top=[46.744,11.953],base=[46.726,11.962]
  for(let i=0;i<n*2;i++){
    const lift=i%2===0,a=pts.length,len=lift?360:420,side=(i%4<2?1:-1)*.004
    for(let j=0;j<len;j+=3){
      const k=j/len,u=lift?k:1-k,bend=lift?0:Math.sin(k*Math.PI)*side+Math.sin(k*40)*.0004
      pts.push({lat:base[0]+(top[0]-base[0])*u,lon:base[1]+(top[1]-base[1])*u+bend,ele:1550+u*620+(lift?0:Math.sin(k*9)*12),t:t+=3})
    }
    segs.push({type:lift?'Lift':'Run',name:lift?(i%4?'Demo Chairlift':'Demo Gondola'):'',a,b:pts.length-1,m:lift?2150:2600+i*60,secs:len,drop:lift?-620:620,max:lift?18:52+(i*7+daysAgo)%23,avg:lift?18:29,turns:lift?0:14+i})
  }
  const runs=segs.filter(s=>s.type==='Run'),id=String(start),sum=k=>runs.reduce((x,s)=>x+s[k],0)
  files[id]=JSON.stringify({id,pts,segs})
  return {id,t:start,drop:sum('drop'),m:sum('m'),max:Math.max(...runs.map(r=>r.max)),longest:Math.max(...runs.map(r=>r.m)),runs:runs.length,lifts:segs.filter(s=>s.type==='Lift').map(s=>s.name)}
}
files.cfg=JSON.stringify({theme:'light',winter:1,map:'winter'})
files.index=JSON.stringify([day(1,5),day(6,3),day(13,4)])
files.account=JSON.stringify({token:'demo',name:'demo',display:'Demo skier',code:'1a2b3c4d'})
let rec=0
window.App={read:k=>files[k]||'',write:(k,v)=>(files[k]=v,true),delete:k=>delete files[k],bars(){},update(){},
  dark:()=>matchMedia('(prefers-color-scheme: dark)').matches,
  recording:()=>!!rec,start:()=>rec=Date.now(),stop:()=>rec=0,track:()=>rec?`<time>${new Date(rec).toISOString()}</time>`:''}
const realFetch=window.fetch.bind(window)
window.fetch=(url,opt)=>{
  if(!String(url).includes('workers.dev'))return realFetch(url,opt)
  const q=JSON.parse(opt.body),d=JSON.parse(files[JSON.parse(files.index)[1]?.id]||'null')
  const summary={id:'1',t:Date.now()/1000-86400,drop:2480,m:11200,runs:4,max:61,title:'Powder morning'}
  const answers={friends:{list:[{id:1,display:'Alex',name:'alex',ok:1}]},slopes:{list:[{id:1,name:'Forest shortcut',level:0,display:'Alex',mine:0,points:'[[46.741,11.952],[46.737,11.949],[46.732,11.955],[46.728,11.961]]'}]},
    feed:{list:[{user:1,id:'1',display:'Alex',summary:JSON.stringify(summary)}]},
    track:d&&{track:{pts:d.pts.map(p=>[p.lat,p.lon,p.ele,p.t]),segs:d.segs}}}
  return Promise.resolve(new Response(JSON.stringify(answers[q.action]||{})))
}
})()
