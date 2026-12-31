// friend codes as QR: show yours, or scan someone else's
let stream=null
function closeQr(){
  stream?.getTracks().forEach(t=>t.stop());stream=null;$('qr')?.remove()
}
function overlay(...kids){
  closeQr()
  const box=el('div','');box.id='qr';box.append(...kids,btn('Close',closeQr,'wide'));document.body.append(box);return box
}
function showQr(){
  const q=qrcode(0,'M');q.addData('alpiview:'+acct.code);q.make()
  const pic=el('div','pic',q.createSvgTag({cellSize:8,margin:32,scalable:true}))
  overlay(line('Let your friend scan this'),pic,line(acct.code,'b'))
}
async function scanQr(){
  const video=el('video','pic'),note=line('Point the camera at your friend’s code')
  video.muted=true;video.onplaying=()=>video.classList.add('live');video.playsInline=true
  const box=overlay(note,video)
  try{
    const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}})
    if(!box.isConnected){s.getTracks().forEach(t=>t.stop());return} // closed while waiting for permission
    stream=s;video.srcObject=s;await video.play()
  }catch(e){note.textContent='No camera access. Allow it in the phone’s app settings, or type the code instead.';return}
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
  const look=async()=>{
    if(!box.isConnected)return
    if(video.videoWidth){
      const k=Math.min(1,640/video.videoWidth)
      canvas.width=video.videoWidth*k;canvas.height=video.videoHeight*k
      ctx.drawImage(video,0,0,canvas.width,canvas.height)
      const hit=jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)
      const code=hit?.data.match(/^alpiview:([0-9a-f]{8})$/)?.[1]
      if(code){
        closeQr()
        try{await api('add',{code});go('friends')}catch(e){msg(e.message)}
        return
      }
    }
    setTimeout(look,200)
  }
  look()
}
const qrRow=()=>{const r=el('div','inline');r.append(btn('Scan QR',()=>{scanQr()},'half'),btn('My QR',showQr,'half'));return r}
// never leave the camera running behind another screen
addEventListener('visibilitychange',()=>{if(document.hidden)closeQr()})
const backQr=window.back
window.back=()=>{if($('qr')){closeQr();return true}return backQr()}
