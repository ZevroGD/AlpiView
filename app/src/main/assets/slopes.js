const slopeLayer=L.layerGroup().addTo(map),LEVELS=[['Easy','#0a6cff'],['Medium','#e5322d'],['Hard','#111111']]
let slopes=acct?get('slopes')||[]:[],edit=null
const draw=el('button','','✎');draw.id='draw';draw.setAttribute('aria-label','Draw a stash');document.body.append(draw)

function paintSlopes(){
  slopeLayer.clearLayers()
  for(const s of slopes){
    if(edit&&edit.id===s.id)continue
    const tip=line(`${LEVELS[s.level][0]} · ${str(s.display)}`,'span')
    L.polyline(s.pts,{color:'#fff',weight:10,opacity:.7,interactive:false}).addTo(slopeLayer)
    L.polyline(s.pts,{color:LEVELS[s.level][1],dashArray:'2 10',weight:6,opacity:.8,interactive:false}).addTo(slopeLayer)
    // a wide invisible line takes the taps, so a finger does not have to be exact
    const l=L.polyline(s.pts,{weight:30,opacity:0,bubblingMouseEvents:false}).bindTooltip(tip,{sticky:true}).addTo(slopeLayer)
    l.on('click',e=>{if(edit)addPoint(e.latlng);else if(s.mine)startEdit(s);else l.openTooltip()})
  }
}
async function syncSlopes(){
  if(!acct){slopes=[];return paintSlopes()}
  try{
    const r=await api('slopes')
    slopes=r.list.map(s=>({id:num(s.id),name:str(s.name),display:str(s.display),mine:!!s.mine,level:[0,1,2].includes(s.level)?s.level:0,pts:JSON.parse(s.points).map(p=>[num(p[0]),num(p[1])])}))
    put('slopes',slopes)
  }catch(e){}
  paintSlopes()
}

let editLine,dots
const addPoint=ll=>{if(edit.pts.length<500){edit.pts.push([ll.lat,ll.lng]);redraw()}}
function redraw(){
  editLine.setLatLngs(edit.pts).setStyle({color:LEVELS[edit.level][1]})
  dots.clearLayers()
  edit.pts.forEach((p,i)=>{
    const m=L.marker(p,{draggable:true,icon:L.divIcon({className:'dot',iconSize:[22,22]})}).addTo(dots)
    m.on('drag',()=>{const ll=m.getLatLng();edit.pts[i]=[ll.lat,ll.lng];editLine.setLatLngs(edit.pts)})
    m.on('click',()=>{edit.pts.splice(i,1);redraw()})
  })
}
function stopEdit(){
  edit=null;editLine.remove();dots.remove();$('editor').remove()
  document.body.classList.remove('editing');map.off('click',onTap);paintSlopes()
}
const onTap=e=>addPoint(e.latlng)
function startEdit(s){
  if(edit)return
  edit=s?{...s,pts:s.pts.map(p=>[...p])}:{name:'',level:0,pts:[]}
  document.body.classList.add('editing');paintSlopes()
  editLine=L.polyline([],{weight:6,interactive:false}).addTo(map);dots=L.layerGroup().addTo(map)
  const box=el('div','');box.id='editor'
  const note=line(s?'Edit your stash. Drag points, or tap one to remove it.':'New stash: tap the map to add points.')
  const levels=el('div','row'),acts=el('div','row')
  const act=(label,fn)=>{const b=btn(label,async()=>{try{await fn()}catch(e){note.textContent=e.message}},'');return b}
  LEVELS.forEach(([n],i)=>{const b=act(n,()=>{edit.level=i;[...levels.children].forEach((c,j)=>c.classList.toggle('on',i===j));redraw()});b.className=i===edit.level?'on':'';levels.append(b)})
  acts.append(act('Cancel',stopEdit),act('Undo',()=>{edit.pts.pop();redraw()}),
    act('Save',async()=>{await api('slope_save',{id:edit.id,level:edit.level,points:edit.pts});stopEdit();await syncSlopes()}))
  const top=el('div','top');top.append(note);box.append(top,levels,acts)
  if(s)top.append(dotsButton([['Delete stash',async()=>{try{await api('slope_delete',{id:s.id});stopEdit();await syncSlopes()}catch(e){note.textContent=e.message}},true]]))
  document.body.append(box)
  map.on('click',onTap);redraw()
  if(s)map.fitBounds(edit.pts,{padding:[40,160]})
}
draw.onclick=()=>acct?startEdit():go('account')

const backBefore=window.back
window.back=()=>{if($('menu')){$('menu').remove();return true}if(edit){stopEdit();return true}return backBefore()}
// refresh whenever the map comes back, e.g. after signing in or adding a friend
const goBefore=go
go=v=>{goBefore(v);if(v==='map')syncSlopes()}
paintSlopes();syncSlopes()
