// the "i" in the corner of the menu: what the app is, where to go, what leaves the phone
{
  const link=(label,url)=>{const a=el('a','aboutlink');a.href=url;a.textContent=label;return a}
  const DONATE={'Ko-fi':'',PayPal:''} // put your https links here
  function about(){
    const back=el('div',''),box=el('div','');back.id='menu';box.className='about';back.append(box)
    back.onclick=e=>{if(e.target===back)back.remove()}
    const version=native?.version?.()
    box.append(line('AlpiView','h2'),...(version?[line(`AlpiView ${version}`)]:[]),
      line('A ski tracker: runs, lifts, season history and friends.'),
      link('Website','https://alpiview.pages.dev'),
      link('What’s new','https://github.com/ZevroGD/AlpiView/releases'),
      link('Report a problem','https://github.com/ZevroGD/AlpiView/issues'),
      link('Source code','https://github.com/ZevroGD/AlpiView'),
      line('Free, for good','h2'),
      line('AlpiView stays free, with no ads and no trackers.'),
      line('If it made a ski day better, a small donation helps keep the server running. Only if you like. Thank you!'),
      ...['Ko-fi','PayPal'].map(n=>DONATE[n]?link(n,DONATE[n]):btn(n,b=>{b.textContent='Donations are not set up yet'},'card wide')),
      line('Privacy','h2'),
      line('Your days are on your phone, in backup files you save and in Android’s backup if that is on. The server keeps your account, friends, stashes, the days you share and your live position while you share it.'),
      line('Map, height and lift services receive the area you look at.'),
      line('Made with','h2'),
      line('Leaflet, MapLibre GL, jsQR, QR Code Generator, OpenStreetMap, OpenSnowMap, Open-Meteo, Esri, Mapzen'),
      btn('Close',()=>back.remove(),'card wide'))
    document.body.append(back)
  }
  const open=$('burger').onclick
  $('burger').onclick=e=>{
    open(e)
    // drawn and styled like the other menu entries, just parked at the bottom
    ICON.info='M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 11v6M12 7v.5'
    const b=el('button','',icon('info')+'<span>About</span>');b.id='about'
    b.onclick=()=>{$('nav').hidden=true;about()}
    $('nav').firstElementChild.append(b)
  }
}
