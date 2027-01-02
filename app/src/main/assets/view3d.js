// the day draped over real terrain with satellite imagery. MapLibre is only loaded when first opened
{
  let gl=null,box=null,loading=null,rider=null,watch=null,fingers=false,last=0,people=[],ticking=0
  const load=()=>loading??=new Promise((ok,no)=>{
    const css=el('link');css.rel='stylesheet';css.href='maplibre-gl.css'
    const js=el('script');js.src='maplibre-gl.js';js.onload=ok;js.onerror=()=>{loading=null;no(Error('Could not load 3D.'))}
    document.head.append(css,js)
  })
  const close=()=>{label(false);clearInterval(ticking);people=[];watch?.disconnect();gl?.remove();box?.remove();gl=box=rider=null;document.body.classList.remove('in3d')}
  // the camera follows as on the flat map: glides after a playing dot, centres a scrubbed one,
  // and lets go once the map is dragged. Angle, tilt and zoom stay as they are
  window.riderMoved=(ll,how)=>{
    if(!gl)return
    const at=[ll.lng,ll.lat]
    if(rider)rider.setLngLat(at)
    // never faded: the library's hidden-behind-a-hill guess dims a dot that is lying on the slope
    else{const d=el('div','');d.className='rider';rider=new maplibregl.Marker({element:d,opacityWhenCovered:'1'}).setLngLat(at).addTo(gl)}
    const now=performance.now(),dt=Math.min(100,now-last);last=now
    if(!how||fingers||gl.isZooming()||gl.isRotating())return
    if(how==='jump')return look(at)
    const c=gl.getCenter(),k=1-Math.exp(-dt/250)
    look([c.lng+(at[0]-c.lng)*k,c.lat+(at[1]-c.lat)*k])
  }
  // the library leaves the camera at the old ground height when it is moved from code, which puts
  // the dot off centre on a mountain, so the height is set too (internal API of the bundled 4.7.1)
  const look=at=>{
    gl.jumpTo({center:at})
    if(gl.terrain){gl.transform.elevation=gl.terrain.getElevationForLngLatZoom(gl.transform.center,gl.transform.tileZoom);gl.triggerRepaint()}
  }
  // pressing play from far out zooms in first (this map counts zoom one level lower)
  window.riderZoom=ll=>{if(gl&&gl.getZoom()<14)gl.easeTo({center:[ll.lng,ll.lat],zoom:14,duration:800})}
  const raster=(url,more)=>({type:'raster',tiles:[url],tileSize:256,...more})
  const line=(pts,color)=>({type:'Feature',properties:{color},geometry:{type:'LineString',coordinates:pts.map(p=>[p.lon,p.lat])}})

  async function open3d(pts,segs,from2d){
    close()
    box=el('div','');box.id='view3d';label(true)
    const canvas=el('div',''),note=el('p','','Loading terrain…')
    // the flat map stays on screen until the terrain is drawn
    box.append(canvas,note);document.body.append(box)
    box.style.cssText='background:transparent;pointer-events:none';canvas.style.opacity=0
    // follow the panel as it is dragged; the 18px tucks under its rounded corners
    watch=new ResizeObserver(()=>{if(box){box.style.height=$('mapbox').offsetHeight+18+'px';gl?.resize()}});watch.observe($('mapbox'))
    const mine=box
    try{
      await load()
      if(box!==mine)return
      // without a day open, look at the same place as the flat map (which counts zoom one level higher)
      const c=map.getCenter(),turned=parseFloat($('map').style.transform.slice(7))||0
      // switching over starts from exactly what the flat map shows, so the crossfade does not jump
      const view=pts.length&&!from2d?{bounds:pts.reduce((b,p)=>b.extend([p.lon,p.lat]),new maplibregl.LngLatBounds()),fitBoundsOptions:{padding:40}}
        :{center:[c.lng,c.lat],zoom:map.getZoom()-1,bearing:-turned}
      gl=new maplibregl.Map({container:canvas,...view,maxPitch:75,pixelRatio:Math.min(1.5,devicePixelRatio),
        attributionControl:false,style:{version:8,
          sources:{
            photo:raster('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxzoom:17,attribution:'Imagery © Esri'}),
            pistes:raster('https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png',{maxzoom:18,attribution:'Pistes © OpenStreetMap, OpenSnowMap'}),
            height:{type:'raster-dem',tiles:['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],tileSize:256,maxzoom:14,encoding:'terrarium',attribution:'Terrain: Mapzen, AWS'},
            track:{type:'geojson',data:{type:'FeatureCollection',features:pts.length<2?[]:[line(pts,'#fff'),
              ...segs.map(s=>line(pts.slice(s.a,s.b+1),s.type==='Run'?cfg.run:cfg.lift))]}}
          },
          layers:[{id:'photo',type:'raster',source:'photo'},{id:'pistes',type:'raster',source:'pistes'},
            {id:'track',type:'line',source:'track',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['get','color'],'line-width':4}}],
          terrain:{source:'height',exaggeration:1}}})
      gl.addControl(new maplibregl.AttributionControl({compact:false}),'top-right')
      clearInterval(ticking);people=[];ticking=setInterval(everyone,3000);everyone()
      gl.on('dragstart',()=>window.riderLetGo?.())
      fingers=false
      for(const [n,v] of [['touchstart',true],['touchend',false],['touchcancel',false]])canvas.addEventListener(n,e=>fingers=v&&e.touches.length>0||e.touches.length>0,{passive:true})
      gl.once('load',()=>{
        note.remove();box.style.pointerEvents=''
        canvas.style.transition='opacity .4s';canvas.style.opacity=1
        const shown=gl
        setTimeout(()=>{
          if(gl!==shown)return
          document.body.classList.add('in3d');box.style.background=''
          gl.easeTo({pitch:60,duration:800})
        },420)
      })
      gl.on('error',()=>{if(note.isConnected)note.textContent='Waiting for map data. 3D needs a connection.'})
    }catch(e){if(box===mine)note.textContent='3D does not work here: '+e.message}
  }

  // you and your friends, as on the flat map
  const everyone=()=>{
    if(!gl||document.hidden)return
    people.forEach(m=>m.remove());people=[]
    const put3d=(lat,lon,cls,text,name)=>{
      const d=el('div','');d.className=cls;d.textContent=text||''
      if(name){const t=el('b','');t.textContent=name;d.append(t)}
      people.push(new maplibregl.Marker({element:d,opacityWhenCovered:'1'}).setLngLat([lon,lat]).addTo(gl))
    }
    for(const f of window.liveFriends?.()||[]){const name=str(f.display);put3d(f.lat,f.lon,'friend',[...name][0]?.toUpperCase()||'?',name)}
    const me=native?.here?.()
    if(me){const [lat,lon]=me.split(',').map(Number);put3d(lat,lon,'me')}
  }
  const before=show
  show=(pts,segs)=>{
    before(pts,segs)
    if(box)open3d(pts,segs)
  }
  // back to flat: the camera tilts down first, then the flat map, set to the same spot, shows through
  let leaving=null
  const flat=()=>{
    const m=gl,mine=box
    if(!m||!m.loaded()&&m.getPitch()===0)return close()
    if(leaving===mine)return
    leaving=mine
    const turned=parseFloat($('map').style.transform.slice(7))||0
    m.stop();m.easeTo({pitch:0,bearing:-turned,duration:700})
    setTimeout(()=>{
      if(box!==mine)return
      const c=m.getCenter()
      map.setView([c.lat,c.lng],m.getZoom()+1,{animate:false})
      // visible again underneath, so the fade has something to fade into
      document.body.classList.remove('in3d')
      mine.style.transition='opacity .25s';mine.style.opacity=0
      setTimeout(()=>{if(box===mine)close()},260)
    },720)
  }
  // one button, always in the same corner, switching between the two maps
  const toggle=el('button','','3D');toggle.id='three'
  const kind=el('button','','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/></svg>');kind.id='kind'
  kind.setAttribute('aria-label','Map style')
  kind.onclick=()=>{const all=Object.keys(MAPS);cfg.map=all[(all.indexOf(cfg.map)+1)%all.length];put('cfg',cfg);apply()}
  const label=three=>toggle.textContent=three?'2D':'3D'
  toggle.onclick=()=>box?flat():open3d(current?.pts||[],current?.segs||[],true)
  // mapbox is made by a later script, which a timer could beat
  addEventListener('DOMContentLoaded',()=>$('mapbox').append(kind,toggle))
  const back=window.back
  window.back=()=>{if(box&&$('nav').hidden&&view==='map'){flat();return true}return back()}
  // leaving the map for another page ends 3D
  addEventListener('click',()=>setTimeout(()=>{if(box&&view!=='map')close()}))
  if(current)show(current.pts,current.segs)
}
