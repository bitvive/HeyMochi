// Home Assistant supplies the actual home's sun and weather. Offline, the reference city is Berlin.
(() => {
  'use strict';
  const rooms=window.MochiHaus.rooms;
  const sunlight=document.createElement('canvas');
  sunlight.width=sunlight.height=64;
  const light=sunlight.getContext('2d'),glow=light.createRadialGradient(32,32,4,32,32,32);
  glow.addColorStop(0,'rgba(255,230,174,.77)');glow.addColorStop(1,'rgba(255,218,156,0)');
  light.fillStyle=glow;light.fillRect(0,0,64,64);light.fillStyle='#ffedbb';
  light.beginPath();light.arc(32,32,8,0,Math.PI*2);light.fill();
  const windows={};
  for(const [id,room] of Object.entries(rooms)){
    const a=room.window, path=new Path2D();
    if(a.length===4)path.rect(...a);
    else { path.moveTo(a[0],a[1]); for(let i=2;i<a.length;i+=2)path.lineTo(a[i],a[i+1]); path.closePath(); }
    windows[id]=path;
  }
  const flakes=Array.from({length:48},(_,i)=>({x:(137*i+9)%389,y:(97*i+37)%163,r:.8+i%4*.28,s:9+i%13}));
  const labels={klar:'Klar',wolken:'Bewölkt',schnee:'Schneefall',sturm:'Sturm',regen:'Regen',nebel:'Nebel'};
  const kinds={sunny:'klar','clear-night':'klar',partlycloudy:'wolken',cloudy:'wolken',fog:'nebel',
    snowy:'schnee','snowy-rainy':'schnee',rainy:'regen',pouring:'regen',hail:'sturm',windy:'sturm',
    'windy-variant':'sturm',lightning:'sturm','lightning-rainy':'sturm',exceptional:'sturm'};
  let live={}, minute=-1, sky;
  function solar(date){
    const rad=Math.PI/180, utc=date.getUTCHours()+date.getUTCMinutes()/60;
    const days=(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())-Date.UTC(date.getUTCFullYear(),0,1))/86400000;
    const gamma=2*Math.PI/365*(days+(utc-12)/24);
    const equation=229.18*(.000075+.001868*Math.cos(gamma)-.032077*Math.sin(gamma)-.014615*Math.cos(2*gamma)-.040849*Math.sin(2*gamma));
    const decl=.006918-.399912*Math.cos(gamma)+.070257*Math.sin(gamma)-.006758*Math.cos(2*gamma)+.000907*Math.sin(2*gamma)-.002697*Math.cos(3*gamma)+.00148*Math.sin(3*gamma);
    const angle=(utc*15+13.405+equation/4-180)*rad, lat=52.52*rad;
    return {elevation:Math.asin(Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*Math.cos(decl)*Math.cos(angle))/rad,
      azimuth:(Math.atan2(Math.sin(angle),Math.cos(angle)*Math.sin(lat)-Math.tan(decl)*Math.cos(lat))/rad+180)%360,
      rising:Math.sin(angle)<0};
  }
  function update(data){live=data||{};minute=-1;}
  function current(){
    const now=Date.now(), next=Math.floor(now/60000);
    if(minute===next)return sky;
    minute=next;
    const fresh=Math.abs(now-live.at)<20*60000, localSun=fresh&&Number.isFinite(live.elevation);
    const sun=localSun?live:solar(new Date(now));
    const slot=Math.floor(now/900000), hash=Math.sin(slot*78.233)*43758.5453;
    const offline=['klar','schnee','wolken','schnee','klar','sturm'][Math.floor((hash-Math.floor(hash))*6)];
    const weather=fresh&&Object.hasOwn(kinds,live.weather)?kinds[live.weather]:null;
    const e=sun.elevation, day=window.Mochi.ease((e+7)/18);
    sky={day,elevation:e,azimuth:Number.isFinite(sun.azimuth)?sun.azimuth:solar(new Date(now)).azimuth,
      twilight:Math.max(0,1-Math.abs(e-1)/10),rising:sun.rising,kind:weather||offline,
      gustsOnly:weather==='sturm'&&['windy','windy-variant','lightning','exceptional'].includes(live.weather),
      stormRain:weather==='sturm'&&live.weather==='lightning-rainy',
      label:(e < -7?'Nacht':e<5?(sun.rising?'Morgendämmerung':'Abenddämmerung'):'Tag')+' · '+labels[weather||offline],
      source:(localSun?'Sonnenstand von Home Assistant':'Sonnenstand für Berlin')+' · '+(weather?'Wetter von Home Assistant':'Simuliertes Winterwetter')};
    return sky;
  }
  // Only the weather particles need fresh geometry on each frame. Build the
  // sunlight and twilight once at window size, not at full room size.
  function windowLight(room,v){
    const win=rooms[room].window;
    const [x,y,w,h]=win.length===4?win:[36,60,336,252];
    const layer=document.createElement('canvas');
    layer.width=w;layer.height=h;
    const c=layer.getContext('2d');
    c.translate(-x,-y);
    c.fillStyle='rgba(233,225,182,'+(.25*v.day)+')'; c.fillRect(x,y,w,h);
    if(v.elevation>-3&&['klar','schnee'].includes(v.kind)){
      const climb=Math.min(1,Math.max(0,v.elevation/50));
      const sx=x+w*(.08+.84*window.Mochi.clamp((v.azimuth-60)/240));
      const sy=y+h*(.62-.58*climb),radius=Math.max(2,Math.min(w,h)*.039);
      c.save();c.globalAlpha=window.Mochi.ease((v.elevation+3)/6)*(v.kind==='klar'?.86:.40);
      c.drawImage(sunlight,sx-radius*4,sy-radius*4,radius*8,radius*8);c.restore();
    }
    if(v.twilight>.02){
      const g=c.createLinearGradient(0,y,0,y+h);
      g.addColorStop(0,'rgba(250,173,140,0)'); g.addColorStop(1,'rgba(255,176,112,'+(.60*v.twilight)+')');
      c.fillStyle=g; c.fillRect(x,y,w,h);
    }
    const storm=v.kind==='sturm';
    if(storm||v.kind==='wolken'||v.kind==='nebel'){
      c.fillStyle=v.kind==='nebel'?'rgba(208,219,218,.36)':'rgba(51,66,91,'+(storm?.32:.17)+')';
      c.fillRect(x,y,w,h);
    }
    return {room,v,layer,x,y,w,h};
  }
  function drawWindow(c,{v,layer,x,y,w,h},t,opacity){
    if(opacity<=0)return;
    c.globalAlpha=opacity;c.drawImage(layer,x,y);
    const storm=v.kind==='sturm',rain=v.kind==='regen'||v.stormRain;
    if(storm||rain||v.kind==='schnee'){
      c.fillStyle='rgba(241,246,250,.72)'; c.strokeStyle='rgba(211,231,247,.55)'; c.lineWidth=1.2;
      c.beginPath();
      const count=storm?48:26;
      for(let i=0;i<count;i++){
        // Wrap beyond the clipped edge so a gust never vanishes mid-stroke.
        const f=flakes[i], fx=x-16+(f.x/389*w+t*f.s*(storm?3:rain?.8:.26)+3*Math.sin(t+i)+w+20)%(w+20);
        const fy=y-6+(f.y/163*h+t*f.s*(storm?2.3:rain?4:1))%(h+10);
        if(v.gustsOnly){c.moveTo(fx,fy);c.quadraticCurveTo(fx+7,fy-3,fx+14,fy-2);}
        else if(rain){c.moveTo(fx,fy);c.lineTo(fx-2,fy+5);}
        else {c.moveTo(fx+f.r,fy);c.arc(fx,fy,f.r,0,Math.PI*2);}
      }
      if(v.gustsOnly){c.globalAlpha*=.38;c.stroke();}
      else if(rain)c.stroke();else c.fill();
    }
  }
  let visible,previous,since;
  function paint(c,room,t,still=false){
    const v=current();
    if(visible?.room!==room||visible.v!==v){
      previous=visible?.room===room?visible:null;
      visible=windowLight(room,v);since=t;
    }
    if(still||t-since>=1.2||t<since)previous=null;
    const f=previous?window.Mochi.ease((t-since)/1.2):1;
    c.save();c.clip(windows[room]);
    if(previous)drawWindow(c,previous,t,1-f);
    drawWindow(c,visible,t,f);c.restore();
    const day=previous?previous.v.day*(1-f)+v.day*f:v.day;
    if(day<1){
      c.fillStyle='rgba(25,32,63,'+(.22*(1-day))+')'; c.fillRect(0,0,960,480);
    }
  }
  // Only a settled, particle-free sky can be baked into the Show backdrop.
  function settled(room){
    return visible?.room===room && visible.v===current() && !previous &&
      !['regen','schnee','sturm'].includes(visible.v.kind);
  }
  window.MochiHimmel={current,paint,update,settled};
})();
