'use strict';
(() => {
  let map,marker,token,selectable=false;
  const markers=new Map();
  const notice=document.getElementById('notice');
  const send=(type,extra={})=>parent.postMessage({scope:'fp-location-map194',token,type,...extra},'*');
  function valid(p){return p&&Number.isFinite(p.latitude)&&Math.abs(p.latitude)<=90&&Number.isFinite(p.longitude)&&Math.abs(p.longitude)<=180;}
  function point(p,recenter){
    if(!valid(p))return;
    const ll=[p.longitude,p.latitude];
    if(!marker)marker=new maplibregl.Marker().setLngLat(ll).addTo(map);else marker.setLngLat(ll);
    if(recenter)map.jumpTo({center:ll,zoom:15});
  }
  function people(items,fit){
    if(!Array.isArray(items)||!map)return;
    const seen=new Set(),bounds=new maplibregl.LngLatBounds();
    for(const p of items){
      if(!valid(p)||typeof p.id!=='string'||seen.has(p.id))continue;
      seen.add(p.id);const ll=[p.longitude,p.latitude];bounds.extend(ll);
      let entry=markers.get(p.id);
      if(!entry){
        const node=document.createElement('div');node.className='fp-person-marker';
        node.dataset.personId=p.id;
        const dot=document.createElement('span');dot.className='fp-person-dot';
        const label=document.createElement('span');label.className='fp-person-label';
        node.append(dot,label);
        entry={node,label,marker:new maplibregl.Marker({element:node,anchor:'center'}).setLngLat(ll).addTo(map)};
        markers.set(p.id,entry);
      }
      entry.node.classList.toggle('own',p.own===true);
      entry.label.textContent=String(p.name||'Участник').slice(0,80);
      entry.marker.setLngLat(ll);
    }
    for(const [id,entry] of markers)if(!seen.has(id)){entry.marker.remove();markers.delete(id);}
    if(fit&&!bounds.isEmpty()){
      if(seen.size===1)map.jumpTo({center:bounds.getCenter(),zoom:15});
      else map.fitBounds(bounds,{padding:50,maxZoom:16,duration:0});
    }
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
        if(typeof ResizeObserver==='function')new ResizeObserver(()=>map.resize()).observe(document.getElementById('map'));
        map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right');
        point(d.point,false);
        if(Array.isArray(d.people))people(d.people,true);
        map.on('load',()=>{notice.textContent='';send('loaded');});
        map.on('error',()=>{notice.textContent='Не удалось загрузить часть карты';});
        if(selectable)map.on('click',event=>{const p={latitude:event.lngLat.lat,longitude:((event.lngLat.lng+180)%360+360)%360-180,accuracy:0};point(p,false);send('selected',{point:p});});
      }catch{notice.textContent='Карта недоступна';send('error');}
    }else if(d.type==='point'&&map)point(d.point,d.recenter===true);
    else if(d.type==='people'&&map)people(d.people,d.fit===true);
  });
  parent.postMessage({scope:'fp-location-map194',type:'ready'},'*');
})();
