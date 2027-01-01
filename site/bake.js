// runs the recorded day through the app's own analysis, so the demo shows what the app would show
const fs=require('fs'),app=fs.readFileSync('app/src/main/assets/index.html','utf8')
const cut=(a,b)=>app.slice(app.indexOf(a),app.indexOf(b,app.indexOf(a)))
const real=fetch
const net=async(url,opt={})=>{
  // a refused connection throws instead of answering, so both kinds of failure are retried
  for(let i=1;;i++){
    try{
      const r=await real(url,{...opt,signal:AbortSignal.timeout(60000),headers:{'User-Agent':'AlpiView site build (github.com/ZevroGD/AlpiView)'}})
      if(r.ok||i===6)return r
    }catch(e){if(i===6)throw e}
    await new Promise(x=>setTimeout(x,i*5000))
  }
}
const code=cut('<script id="core">','</script>').replace('<script id="core">','')+cut('async function elevate','const history=')
const {analyse,elevate,liftLines,summary}=new Function('fetch','say',code+';return {analyse,elevate,liftLines,summary}')(net,()=>{})
;(async()=>{
  const pts=[...fs.readFileSync('site/session.gpx','utf8').matchAll(/lat="([^"]+)" lon="([^"]+)"><time>([^<]+)/g)].map(m=>({lat:+m[1],lon:+m[2],t:Date.parse(m[3])/1000}))
  await elevate(pts)
  const segs=analyse(pts,await liftLines(pts))
  const d={id:String(Math.round(pts[0].t)),segs,pts:pts.map(({lat,lon,ele,t})=>({lat,lon,ele,t}))}
  d.summary=summary(d)
  fs.writeFileSync(process.argv[2],'window.DAY='+JSON.stringify(d))
  console.log(`::notice::${d.summary.runs} runs, ${d.summary.lifts.join(' / ')}, ${Math.round(d.summary.drop)} m down`)
})().catch(e=>{console.log(`::error::${e.message} ${e.cause?.code||""}`);process.exit(1)})
