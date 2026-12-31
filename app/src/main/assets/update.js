// the update prompt, drawn by the page so it follows the theme; Android calls this when a newer build exists
window.showUpdate=(build,name,notes)=>{
  $('menu')?.remove()
  const back=el('div',''),box=el('div','');back.id='menu';back.append(box)
  const later=btn('Later',()=>back.remove(),'card wide')
  box.append(line('Update available','h2'),line(`${name||'A new version'} is ready. Your sessions are kept.`),
    ...(notes?[Object.assign(line(notes),{style:'white-space:pre-line;max-height:35vh;overflow-y:auto'})]:[]),
    btn('Update',()=>{back.remove();native.update(Number(build))},'go wide'),later)
  document.body.append(back)
}
const renderPlain=render
render=v=>{
  renderPlain(v)
  if(v==='settings'&&native?.version)$('page').append(line(`AlpiView ${native.version()}`))
}
