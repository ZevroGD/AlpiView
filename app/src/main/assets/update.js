// the update prompt, drawn by the page so it follows the theme; Android calls this when a newer build exists
window.showUpdate=build=>{
  $('menu')?.remove()
  const back=el('div',''),box=el('div','');back.id='menu';back.append(box)
  const later=btn('Later',()=>back.remove(),'card wide')
  box.append(line('Update available','h2'),line(`Build ${Number(build)} is ready. Your sessions are kept.`),
    btn('Update',()=>{back.remove();native.update(Number(build))},'go wide'),later)
  document.body.append(back)
}
