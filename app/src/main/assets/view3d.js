// the day draped over real terrain with satellite imagery. MapLibre is only loaded when first opened
{
  let gl=null,box=null,loading=null,rider=null,watch=null
  const load=()=>loading??=new Promise((ok,no)=>{
    const css=el('link');css.rel='stylesheet';css.href='maplibre-gl.css'
    const js=el('script');js.src='maplibre-gl.js';js.onload=ok;js.onerror=()=>{loading=null;no(Error('Could not load 3D.'))}
    document.head.append(css,js)
  })
  const close=()=>{watch?.disconnect();gl?.remove();box?.remove();gl=box=rider=null;document.body.classList.remove('in3d')}
  // replay moves a dot here too; the camera stays where you put it
  window.riderMoved=ll=>{
    if(!gl)return
    if(rider)rider.setLngLat([ll.lng,ll.lat])
    else{const d=el('div','');d.className='rider';rider=new maplibregl.Marker({element:d}).setLngLat([ll.lng,ll.lat]).addTo(gl)}
  }
  const raster=(url,more)=>({type:'raster',tiles:[url],tileSize:256,...more})
  const line=(pts,color)=>({type:'Feature',properties:{color},geometry:{type:'LineString',coordinates:pts.map(p=>[p.lon,p.lat])}})

  async function open3d(pts,segs){
    close()
    box=el('div','');box.id='view3d'
    const canvas=el('div',''),note=el('p','','Loading terrain…'),x=btn('2D',close,'card')
    box.append(canvas,note,x);document.body.append(box);document.body.classList.add('in3d')
    // follow the panel as it is dragged; the 18px tucks under its rounded corners
    watch=new ResizeObserver(()=>{if(box){box.style.height=$('mapbox').offsetHeight+18+'px';gl?.resize()}});watch.observe($('mapbox'))
    const mine=box
    try{
      await load()
      if(box!==mine)return
      const bounds=pts.reduce((b,p)=>b.extend([p.lon,p.lat]),new maplibregl.LngLatBounds())
      gl=new maplibregl.Map({container:canvas,bounds,fitBoundsOptions:{padding:40},maxPitch:75,pixelRatio:Math.min(1.5,devicePixelRatio),
        attributionControl:false,style:{version:8,
          sources:{
            photo:raster('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxzoom:17,attribution:'Imagery © Esri'}),
            pistes:raster('https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png',{maxzoom:18,attribution:'Pistes © OpenStreetMap, OpenSnowMap'}),
            height:{type:'raster-dem',tiles:['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],tileSize:256,maxzoom:14,encoding:'terrarium',attribution:'Terrain: Mapzen, AWS'},
            track:{type:'geojson',data:{type:'FeatureCollection',features:[line(pts,'#fff'),
              ...segs.map(s=>line(pts.slice(s.a,s.b+1),s.type==='Run'?cfg.run:cfg.lift))]}}
          },
          layers:[{id:'photo',type:'raster',source:'photo'},{id:'pistes',type:'raster',source:'pistes'},
            {id:'track',type:'line',source:'track',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['get','color'],'line-width':4}}],
          terrain:{source:'height',exaggeration:1}}})
      gl.addControl(new maplibregl.AttributionControl({compact:false}),'top-right')
      gl.once('load',()=>{note.remove();gl.easeTo({pitch:60,duration:800})})
      gl.on('error',()=>{if(note.isConnected)note.textContent='Waiting for map data. 3D needs a connection.'})
    }catch(e){if(box===mine)note.textContent='3D does not work here: '+e.message}
  }

  const before=show
  show=(pts,segs)=>{
    before(pts,segs)
    if(box)open3d(pts,segs)
    $('replay')?.append(dotsButton([['View in 3D',()=>open3d(pts,segs)]]))
  }
  const back=window.back
  window.back=()=>{if(box&&$('nav').hidden&&view==='map'){close();return true}return back()}
  // leaving the map for another page ends 3D
  addEventListener('click',()=>setTimeout(()=>{if(box&&view!=='map')close()}))
  if(current)show(current.pts,current.segs)
}
