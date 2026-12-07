// The offline scene follows the clock on the display.
(() => {
  'use strict';
  const rooms=window.MochiHaus.rooms;
  rooms.bad.window=[377,68,368,113];
  rooms.waschraum.window=[299,68,339,54];
  rooms.garage.window=[38,63,367,118,367,294,104,311,104,254,38,254];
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
    const hour=date.getHours()+date.getMinutes()/60;
    return {elevation:40*Math.sin((hour-6)*Math.PI/12),rising:hour<12};
  }
  function update(data={}){live=data;minute=-1;}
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
    sky={day,twilight:Math.max(0,1-Math.abs(e-1)/10),rising:sun.rising,kind:weather||offline,
      label:(e < -7?'Nacht':e<5?(sun.rising?'Morgendämmerung':'Abenddämmerung'):'Tag')+' · '+labels[weather||offline],
      source:(localSun?'Sonnenstand von Home Assistant':'Simulierter Tageslauf')+' · '+(weather?'Wetter von Home Assistant':'Simuliertes Winterwetter')};
    return sky;
  }
  function paint(c,room,t){
    const v=current(), win=rooms[room].window;
    const [x,y,w,h]=win.length===4?win:[36,60,336,252];
    c.save(); c.clip(windows[room]);
    c.fillStyle='rgba(233,225,182,'+(.25*v.day)+')'; c.fillRect(x,y,w,h);
    if(v.twilight>.02){
      const g=c.createLinearGradient(0,y,0,y+h);
      g.addColorStop(0,'rgba(250,173,140,0)'); g.addColorStop(1,'rgba(255,176,112,'+(.60*v.twilight)+')');
      c.fillStyle=g; c.fillRect(x,y,w,h);
    }
    const storm=v.kind==='sturm',rain=v.kind==='regen';
    if(storm||v.kind==='wolken'||v.kind==='nebel'){
      c.fillStyle=v.kind==='nebel'?'rgba(208,219,218,.36)':'rgba(51,66,91,'+(storm?.32:.17)+')';
      c.fillRect(x,y,w,h);
    }
    if(storm||rain||v.kind==='schnee'){
      c.fillStyle='rgba(241,246,250,.72)'; c.strokeStyle='rgba(211,231,247,.55)'; c.lineWidth=1.2;
      c.beginPath();
      const count=storm?48:26;
      for(let i=0;i<count;i++){
        const f=flakes[i], fx=x+(f.x/389*w+t*f.s*(storm?3:rain?.8:.26)+3*Math.sin(t+i)+w)%w;
        const fy=y+(f.y/163*h+t*f.s*(storm?2.3:rain?4:1))%h;
        if(rain){c.moveTo(fx,fy);c.lineTo(fx-2,fy+5);}
        else {c.moveTo(fx+f.r,fy);c.arc(fx,fy,f.r,0,Math.PI*2);}
      }
      if(rain)c.stroke();else c.fill();
    }
    c.restore();
    c.fillStyle='rgba(25,32,63,'+(.22*(1-v.day))+')'; c.fillRect(0,0,960,480);
  }
  window.MochiHimmel={current,paint,update};
})();
