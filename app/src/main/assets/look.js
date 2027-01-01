// the alpine look: menu with icons, season history with day profiles, poster style dashboard
const ICON={map:'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2v14M15 6v14',history:'M12 7v5l3 2M4 12a8 8 0 1 0 2-5M4 4v4h4',dashboard:'M5 20v-7M12 20V4M19 20v-11',
  friends:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 7M18 15c3 1 4 3 4 6',account:'M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10M3 22c0-5 4-7 9-7s9 2 9 7',
  settings:'M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6'}
const icon=k=>`<svg class="ic" viewBox="0 0 24 24"><path d="${ICON[k]}"/></svg>`
const PEAKS='<svg class="peaks" viewBox="0 0 300 80" preserveAspectRatio="none"><path class="far" d="M0 80 60 28 100 55 170 8 240 60 270 40 300 58V80Z"/><path d="M0 80 40 55 90 72 140 38 200 70 250 50 300 76V80Z"/></svg>'

$('burger').onclick=()=>{
  const box=$('nav').firstElementChild;box.innerHTML=''
  box.append(el('header','',`<b>AlpiView</b><small></small>${PEAKS}`))
  box.querySelector('small').textContent=acct?'@'+acct.name:'Not signed in'
  for(const [k,n] of Object.entries(PAGES)){const b=el('button',k===view?'on':'',icon(k)+`<span>${n}</span>`);b.onclick=()=>go(k);box.append(b)}
  const n=$('nav');n.getAnimations().forEach(x=>x.cancel());box.getAnimations().forEach(x=>x.cancel());n.hidden=false
}

// a small outline of the day's height, stored with the session so it is worked out only once
function spark(s){
  if(!s.spark){
    const d=get(s.id);if(!d)return ''
    const e=Array.from({length:60},(_,i)=>d.pts[Math.floor(i*(d.pts.length-1)/59)].ele),lo=Math.min(...e),span=Math.max(...e)-lo||1
    s.spark=e.map((v,i)=>`${i*5},${Math.round(38-(v-lo)/span*34)}`).join(' ')
    put('index',history().map(h=>h.id===s.id?{...h,spark:s.spark}:h))
  }
  return `<svg class="spark" viewBox="0 0 295 40" preserveAspectRatio="none"><polygon points="0,40 ${s.spark} 295,40"/><polyline points="${s.spark}"/></svg>`
}
const season=t=>{const d=new Date(t*1000),y=d.getFullYear()-(d.getMonth()<7?1:0);return `Season ${y}/${String(y+1).slice(2)}`}
const stat=(v,u,k)=>`<span><b>${v}<i>${u}</i></b>${k}</span>`

const pages={
  history(pg,h){
    let last=''
    for(const s of h){
      const name=season(s.t)
      if(name!==last){
        last=name;const all=h.filter(x=>season(x.t)===name)
        pg.append(el('div','season',`<b>${name}</b><span>${all.length} day${all.length>1?'s':''} · ${height(all.reduce((a,x)=>a+x.drop,0))} ${hu()}</span>`))
      }
      const body=el('button','body',`<strong></strong><small></small><div class="stats">${stat(height(s.drop),hu(),'downhill')}${stat(far(s.m),fu(),'on snow')}${stat(s.runs,'','runs')}</div>${spark(s)}`)
      body.querySelector('strong').textContent=s.title||day(s.t)
      body.querySelector('small').textContent=[s.title?day(s.t):'',s.note,[...new Set(s.lifts)].join(', ')].filter(Boolean).join(' · ')
      body.onclick=()=>{const d=get(s.id);d?open_(d):SOCIAL.msg('This session could not be read.')}
      const row=SOCIAL.historyRow(s,body);row.classList.add('dayc');pg.append(row)
    }
  },
  dashboard(pg,h){
    const sum=k=>h.reduce((a,s)=>a+s[k],0),top=k=>Math.max(...h.map(s=>s[k])),max=top('drop')||1
    pg.insertAdjacentHTML('beforeend',`<div class="hero"><small>Total downhill</small><b>${height(sum('drop')).toLocaleString()}<i>${hu()}</i></b><div class="stats">${stat(h.length,'','ski days')}${stat(sum('runs'),'','runs')}${stat(far(sum('m')),fu(),'on snow')}</div>${PEAKS}</div>
<h2>Personal bests</h2><div class="group stats bests">${stat(speed(top('max')),su(),'top speed')}${stat(far(top('longest')),fu(),'longest run')}${stat(height(max),hu(),'biggest day')}</div>
<h2>Last ${Math.min(h.length,10)} days</h2><div class="group chart">${h.slice(0,10).reverse().map(s=>`<span><em>${height(s.drop)}</em><i style="height:${90*s.drop/max}px"></i>${new Date(s.t*1000).toLocaleDateString(window.LOCALE,{day:'numeric',month:'numeric'})}</span>`).join('')}</div><h2>Favourite lifts</h2>`)
    const lifts={};h.forEach(s=>s.lifts.forEach(n=>lifts[n]=(lifts[n]||0)+1))
    const list=Object.entries(lifts).sort((a,b)=>b[1]-a[1]).slice(0,5),box=el('div','group')
    for(const [n,c] of list){
      const e=el('div','lift-row',`<span></span><b>${c}×</b><i style="width:${100*c/list[0][1]}%"></i>`);e.querySelector('span').textContent=n;box.append(e)
    }
    pg.append(box)
  }
}
const plainRender=render
render=v=>{
  const h=history()
  if(!pages[v]||!h.length)return plainRender(v)
  const pg=$('page')
  pg.classList.remove('in');void pg.offsetWidth;pg.classList.add('in')
  pg.innerHTML=`<h1>${PAGES[v]}</h1>`;pages[v](pg,h)
}
