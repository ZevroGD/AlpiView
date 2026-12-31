// stands in for the Android side and the server, with invented data kept in memory only
;(()=>{
const files={}
files.cfg=JSON.stringify({theme:'light',winter:1,map:'winter'})
const DAY=window.DAY
files[DAY.id]=JSON.stringify(DAY)
files.index=JSON.stringify([DAY.summary])
files.account=JSON.stringify({token:'demo',name:'demo',display:'Demo skier',code:'1a2b3c4d'})
let rec=0
window.App={read:k=>files[k]||'',write:(k,v)=>(files[k]=v,true),delete:k=>delete files[k],bars(){},update(){},
  dark:()=>matchMedia('(prefers-color-scheme: dark)').matches,
  recording:()=>!!rec,start:()=>rec=Date.now(),stop:()=>rec=0,track:()=>rec?`<time>${new Date(rec).toISOString()}</time>`:''}
const realFetch=window.fetch.bind(window)
window.fetch=(url,opt)=>{
  if(!String(url).includes('workers.dev'))return realFetch(url,opt)
  const q=JSON.parse(opt.body),d=DAY
  const summary={...DAY.summary,id:'1',title:'Demo friend’s day'}
  const answers={friends:{list:[{id:1,display:'Demo friend',name:'friend',ok:1}]},slopes:{list:[]},
    feed:{list:[{user:1,id:'1',display:'Demo friend',summary:JSON.stringify(summary)}]},
    track:d&&{track:{pts:d.pts.map(p=>[p.lat,p.lon,p.ele,p.t]),segs:d.segs}}}
  return Promise.resolve(new Response(JSON.stringify(answers[q.action]||{})))
}
})()
