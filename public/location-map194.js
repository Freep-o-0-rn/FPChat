'use strict';
(() => {
  let map,marker,token,selectable=false;
  const notice=document.getElementById('notice');
  const send=(type,extra={})=>parent.postMessage({scope:'fp-location-map194',token,type,...extra},'*');
  function valid(p){return p&&Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=90&&Number.isFinite(p.longitude)&&Math.abs(p.longitude)<=180;}
  function point(p,recenter){
    if(!valid(p))return;
    const ll=[p.longitude,p.latitude];
    if(!marker)marker=new maplibregl.Marker().setLngLat(ll).addTo(map);else marker.setLngLat(ll);
    if(recenter)map.jumpTo({center:ll,zoom:15});
  }
  window.addEventListener('message',e=>{
    if(e.source!==parent||e.data?.scope!=='fp-location-map194'||typeof e.data.token!=='string')return;
    const d=e.data;
    if(token&&token!==d.token)return;
    if(d.type==='init'&&!map){
      token=d.token;selectable=d.selectable===true;
      try{
        if(!window.maplibregl)throw Error('SDK unavailable');
        map=new maplibregl.Map({container:'map',style:'https://tiles.openfreemap.org/styles/'+(d.dark?'dark':'liberty'),center:valid(d.point)?[d.point.longitude,d.point.latitude]:[0,0],zoom:valid(d.point)?15:1,renderWorldCopies:false});
        map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');
        point(d.point,false);
        map.on('load',()=>{notice.textContent='';send('loaded');});
        map.on('error',()=>{notice.textContent='Не удалось загрузить часть карты';});
        if(selectable)map.on('click',event=>{const p={latitude:event.lngLat.lat,longitude:((event.lngLat.lng+180)%360+360)%360-180,accuracy:0};point(p,false);send('selected',{point:p});});
      }catch{notice.textContent='Карта недоступна';send('error');}
    }else if(d.type==='point'&&map)point(d.point,d.recenter===true);
  });
  parent.postMessage({scope:'fp-location-map194',type:'ready'},'*');
})();
