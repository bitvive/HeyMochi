(() => {
  'use strict';
  const M=window.Mochi, E=window.MochiMimik, H=window.MochiHaus, rooms=H.rooms, F=window.MochiFest;
  const el=id=>document.getElementById(id);
  const media=matchMedia('(prefers-reduced-motion: reduce)'), query=new URLSearchParams(location.search);
  // The Show renders the entire 960 × 480 surface in software. Reserve
  // headroom for the microphone and the first frame after a touch.
  const panel=query.has('display')&&query.has('live');
  const canvas=el('scene'),frame=document.querySelector('.frame'),background=frame.querySelector('.room');
  // Give the software compositor one opaque surface instead of blending
  // a full-screen alpha layer on top of a second full-screen photo.
  const c=canvas.getContext('2d',panel?{alpha:false,willReadFrequently:true}:undefined);
  let frameCount=0,frameStart=0,frameRate=0;
  const storyButtons=new Map(), buttons=new Map(), roomButtons=new Map();
  const state={id:'ruhen',room:'winterstube',x:405,y:428,t:0,clock:0,auto:true,paused:media.matches,
    trip:null,blend:null,hold:0};
  const dayClock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',
    day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function localDay(){
    const [day,hm]=dayClock.format(new Date()).split(' '), [h,m]=hm.split(':').map(Number);
    return {day,minutes:60*h+m,night:h>=22||h<7};
  }
  function stored(key,fallback){try{return JSON.parse(localStorage.getItem('mochi-'+key))??fallback;}catch{return fallback;}}
  function save(key,value){try{localStorage.setItem('mochi-'+key,JSON.stringify(value));}catch{}}
  let today=localDay(), nap=stored('mittag',{}), nightGrace=0, voice=null, afterWake=null;
  const season=()=>query.get('fest')==='an'||(query.get('fest')!=='aus'&&F.inSeason(today.day));
  let festive=season(), tourUntil=0, frozenAt=0;
  let order=[], steps=[], previousRoom=null, variant=1;
  function resetRoute(){order=[];steps=[];previousRoom=null;}
  function decorate(){
    const scene=F.scenes[state.room];
    if(state.room==='kueche')window.MochiDinge.prepareKitchen(paint);
    background.alt=rooms[state.room].alt+(festive?' '+scene.detail:'');
    if(festive)F.prepare(state.room,paint);
    for(const [room,button] of roomButtons){
      const layer=button.querySelector('.fest-deko');
      if(festive&&!layer){
        const art=document.createElement('img');art.className='fest-deko';art.alt='';
        if(panel)art.loading='lazy';art.width=200;art.height=100;art.src='assets/haus/'+room+'-fest-klein.webp';
        art.onerror=()=>art.remove();button.firstChild.after(art);
      }else if(!festive)layer?.remove();
    }
    document.body.classList.toggle('fest',festive);
    el('christmas').hidden=!festive;
    el('tour').hidden=el('tour-display').hidden=!festive;
  }
  function stopTour(){
    if(tourUntil)resetRoute();
    tourUntil=frozenAt=0;
  }
  function setPressed(button,active){
    const value=String(active);
    if(button.getAttribute('aria-pressed')!==value)button.setAttribute('aria-pressed',value);
  }
  function setText(node,value){
    if(node.textContent!==value)node.textContent=value;
  }
  function setHidden(node,hidden){
    if(node.hidden!==hidden)node.hidden=hidden;
  }
  function tourStatus(){
    const active=!!tourUntil;
    const disabled=!!voice||(!active&&(today.night||sleeping()));
    const remaining=Math.ceil((tourUntil-(frozenAt||Date.now()))/60000);
    const label=active?'Runde beenden · '+Math.max(1,remaining)+' Min.':'Weihnachtsrunde · 30 Min.';
    for(const button of [el('tour'),el('tour-display')]){
      if(button.disabled!==disabled)button.disabled=disabled;
      setPressed(button,active);
      setText(button,label);
    }
  }
  function freezeTour(){
    if(!tourUntil)return;
    const paused=state.paused||voice?.paused;
    if(paused&&!frozenAt)frozenAt=Date.now();
    if(!paused&&frozenAt){tourUntil+=Date.now()-frozenAt;frozenAt=0;}
  }
  function prepareDay(){
    if(nap.day!==today.day){
      nap={day:today.day,at:720+Math.floor(Math.random()*151),until:0,taken:false}; save('mittag',nap);
    }
  }
  prepareDay();
  let sceneTimer,demoTimer,speech,playing,sound=true;
  try {sound=localStorage.getItem('mochi-ton')!=='aus';} catch {}
  const cues={zuhoeren:'zuhoeren',notieren:'notieren',abhaken:'abhaken',erledigt:'abhaken',kalender:'kalender',
    wecklaut:'wecklaut',schneidebrett:'schneidebrett'};
  for(const name of ['glocke-c','glocke-e','glocke-g'])cues[name]=name;
  function stopSound(){if(playing){playing.pause();playing=null;}}
  function playCue(id,volume=1){
    stopSound(); if(!sound||!cues[id])return;
    playing=new Audio('assets/toene/'+cues[id]+'.wav'); playing.volume=volume;playing.play().catch(()=>{});
  }
  // A chime or chopping board is an occasional accent. Touch and Assist respond immediately.
  let nextAmbient=0;
  function ambientCue(id,volume){
    if(!sound||today.night||voice)return;
    const automatic=state.auto&&!state.chime;
    if(automatic&&(state.clock<nextAmbient||today.minutes>=21*60))return;
    nextAmbient=state.clock+120;
    playCue(id,automatic?volume*.6:volume);
  }
  function stopSpeech(){
    if(!speech)return;
    speech.onend=speech.onerror=null; speech=null; window.speechSynthesis.cancel();
  }
  function caption(message=''){el('caption').textContent=message;el('caption').hidden=!message;}
  function stopSequence(keepDemo=false){
    clearTimeout(sceneTimer);
    puzzle.hidden=true;
    if(!keepDemo){clearTimeout(demoTimer);demoTimer=0;}
    stopSpeech();stopSound();caption();
  }
  function sleeping(){return state.id==='mittagsschlaf'||state.id==='schlafen';}
  const depth=y=>.67+M.clamp((y-315)/147)*.32;
  const furniture=['schlafen','tee','lesen'];
  const inFront=(prop,y)=>M.activities[prop].spot[1]>y||(prop==='lesen'&&y===M.activities.lesen.spot[1]);
  const shade=document.createElement('canvas');
  shade.width=216;shade.height=32;
  const sc=shade.getContext('2d');sc.translate(108,16);sc.scale(1,.14);
  const grad=sc.createRadialGradient(0,0,0,0,0,108);
  grad.addColorStop(0,'rgba(63,39,45,.4)');grad.addColorStop(.52,'rgba(69,43,43,.19)');grad.addColorStop(1,'rgba(65,40,44,0)');
  sc.fillStyle=grad;sc.fillRect(-108,-108,216,216);
  function drawProp(ctx,id,time,cup){
    const [x,y]=M.activities[id].spot,s=depth(y);
    ctx.save();ctx.translate(x,y);ctx.scale(s,s);M.restingProp(ctx,id,time,cup);ctx.restore();
  }
  const inBath=id=>M.activities[id]?.story?.room==='bad'||id==='baden'||id==='yuzu'||id==='lichterschiff'||id==='schneeblasen';
  function roomEffects(ctx,id,p,pose,opacity){
    if(!opacity||id!=='kochen'&&id!=='licht')return;
    ctx.save();ctx.globalAlpha*=opacity;
    if(id==='kochen')window.MochiDinge.fridge(ctx,p,background);
    if(id==='licht'){
      const dim=M.ease(p/.065)*(1-M.ease((p-.935)/.065));
      ctx.fillStyle='rgba(23,28,58,'+(.34*(1-pose.signal)*dim)+')';ctx.fillRect(0,0,960,480);
      if(pose.signal>0){
        const glow=ctx.createRadialGradient(922,196,3,922,196,115);
        glow.addColorStop(0,'rgba(255,215,132,'+(.2*pose.signal)+')');glow.addColorStop(1,'rgba(255,197,110,0)');
        ctx.fillStyle=glow;ctx.fillRect(800,70,160,265);
      }
    }
    ctx.restore();
  }
  function props(ctx,id,t,p,pose,s,opacity){
    if(!opacity)return;
    ctx.save();ctx.globalAlpha*=opacity;
    if(id==='waesche')H.laundry(ctx,p);
    if(id==='polieren')H.polish(ctx,p);
    if(id!=='sterne'||!state.auto||t<M.activities.sterne.duration)window.MochiDinge[id]?.(ctx,p,background);
    if(festive)F.foreground(ctx,id,p,pose,s);
    ctx.restore();
  }
  function drawRoom(ctx,id,t,pos,ambientTime,move={},room=state.room,pose=M.pose(id,t)){
    const home=room==='winterstube',water=pose.water??Number(inBath(id)), s=depth(pos.y);
    if(!move.baked)window.MochiHimmel.paint(ctx,room,ambientTime,state.paused);
    if(room==='bad')H.bath(ctx,ambientTime);
    const p=(t%M.activities[id].duration)/M.activities[id].duration;
    if(festive)F.background(ctx,room,ambientTime,id,p,move.baked);
    const opacity=move.propVisibility??1,old=move.previous;
    if(old)roomEffects(ctx,old.id,old.p,old.pose,1-opacity);
    roomEffects(ctx,id,p,pose,opacity);
    // At the reading spot the open book stays in front when Mochi looks up.
    if(home)for(const prop of furniture)if(prop!==id&&!inFront(prop,pos.y))drawProp(ctx,prop,ambientTime,pose.cup);
    ctx.save();
    if(water>0)H.clipBath(ctx,water);
    if(water<1){
      const w=216*s/Math.sqrt(pose.stretch)*(1-M.clamp(((move.lift||0)+pose.lift)/165)*.47);
      ctx.globalAlpha=(1-water)*(1-.55*M.clamp(pose.lift/85));
      ctx.drawImage(shade,pos.x+pose.dx*s-w/2,pos.y-15*s,w,32*s);
      ctx.globalAlpha=1;
    }
    ctx.translate(pos.x,pos.y);ctx.scale(s,s);
    M.actor(ctx,id,t,{...move,speechSide:pos.x+158*s>960?-1:1,clock:ambientTime,onFuton:room==='schlafzimmer',padding:pose.padding,
      propVisibility:id==='tee'||id==='lesen'?1:opacity},pose);ctx.restore();
    if(home)for(const prop of furniture)if(prop!==id&&inFront(prop,pos.y))drawProp(ctx,prop,ambientTime,pose.cup);
    if(water>0)H.ripples(ctx,ambientTime,water);
    if(old&&opacity<1){
      const scale=depth(old.y);
      if(old.id!=='tee'&&old.id!=='lesen'){
        ctx.save();ctx.translate(old.x,old.y);ctx.scale(scale,scale);
        M.accessory(ctx,old.id,old.time,old.pose,1-opacity,ambientTime,old.x+158*scale>960?-1:1);ctx.restore();
      }
      props(ctx,old.id,old.time,old.p,old.pose,scale,1-opacity);
    }
    props(ctx,id,t,p,pose,s,opacity);
  }
  function current(){
    if(!state.trip)return {id:state.id,time:state.t,x:state.x,y:state.y,move:{}};
    const q=state.trip, units=M.clamp(q.elapsed/q.duration)*q.count;
    const step=Math.min(q.count-1,Math.floor(units)),h=M.hop(units-step), p=(step+h.progress)/q.count;
    const direction=M.clamp((q.tx-q.x)/70,-1,1);
    const water=q.fromWater*(1-M.ease(units/.5))+q.toWater*M.ease((units-q.count+.54)/.34);
    return {id:'ruhen',time:state.clock,x:q.x+(q.tx-q.x)*p,y:q.y+(q.ty-q.y)*p,
      move:{lift:h.lift*q.height,stretch:h.stretch,angle:direction*h.lift*5,sway:direction*h.sway,roll:h.roll,direction,water}};
  }
  const blends=['dx','angle','stretch','lift','padding','happy','cup',...E.fields];
  const eyes=['gazeX','gazeY','lids','eyeH','eyeW','asym'];
  const attention={x:0,y:0,tx:0,ty:0,weight:0,until:0};
  const gestures=new Map(),quietGestures=['scheu','frech','zwinkern','skepsis','staunen','kicher','muffelig','mut','verdutzt','stolz','schmelzen','niesen'];
  let performanceId=null,contact=null,taps=0,visit=0,performed=false;
  function perform(a,t){
    if(performanceId){
      E.gesture(a,performanceId,M.clamp(t/2.5));
      return;
    }
    // A gesture fits into an existing rest, even a short one. Change it on
    // successive visits without consuming the random stream of the day planner.
    const u=t%12.7-1.6;
    if(performed&&t<12.7)return;
    if(u<0||u>=2.6)return;
    const n=visit+Math.floor(t/12.7);
    E.gesture(a,quietGestures[n%quietGestures.length],u/2.6,n%2?-1:1);
  }
  function blendFrom(pose,duration){
    return {pose,duration,age:0};
  }
  function mix(a,pre,fields,f){
    for(const field of fields)a[field]=pre[field]*(1-f)+a[field]*f;
  }
  function visiblePose(v){
    const a=M.pose(v.id,v.time);
    a.padding=v.id==='schlafen'&&state.room==='winterstube'?14:0;
    a.water=v.move.water??Number(inBath(v.id)||(state.room==='bad'&&
      v.y===312&&Math.abs(v.x-649)<24));
    if(state.trip){
      a.lift+=v.move.lift;a.stretch*=v.move.stretch;a.angle+=v.move.angle;
      a.gazeX=8*v.move.direction;a.gazeY=-3-2*v.move.lift/state.trip.height;
      a.lids=1;a.skew=0;a.roll=v.move.roll;a.sway=v.move.sway;
      a.turn=.63*v.move.direction;a.pitch=-.35*v.move.lift/state.trip.height;
      a.crown=-.41*v.move.sway;a.flex=.52*v.move.roll;a.jowl=9*(a.stretch-1);
    }else if(v.id==='ruhen'&&(!media.matches||performanceId)){
      if(!contact)perform(a,v.time);
      else if(state.clock-contact.start<.09){
        const prior={...a};
        perform(a,v.time);
        mix(a,prior,[...eyes,...blends],M.ease((.09-state.clock+contact.start)/.09));
      }
    }
    if(v.id==='antworten'&&voice?.demoMood)E.delivery(a,voice.demoMood,v.time);
    // Read two or three groups of lines before turning each page.
    if(v.id==='lesen'&&state.auto){
      const group=Math.floor(v.time/M.activities.lesen.duration)%5;
      if(group!==1&&group!==4)a.page=0;
    }
    if(!media.matches&&!sleeping()&&!state.trip&&v.id!=='aufwachen'){
      const gaze=attention.weight;
      if(gaze>0){
        const x=M.clamp((attention.x-v.x-a.dx*depth(v.y))/130,-1,1);
        const y=M.clamp((attention.y-v.y+116*depth(v.y))/100,-1,1);
        a.gazeX+=(x*10-a.gazeX)*gaze;a.gazeY+=(y*8-a.gazeY)*gaze;
        a.angle+=x*2.7*gaze;
        a.turn+=(x*.9-a.turn)*gaze;a.pitch+=(y*.73-a.pitch)*gaze;
      }
      if(contact)E.touch(a,contact,state.clock);
    }
    if(state.blend){
      const {age,duration,pose}=state.blend,f=M.ease(age/duration);
      mix(a,pose,blends,f);
      mix(a,pose,eyes,M.ease(age/Math.min(.115,duration)));
      if(!state.trip)a.water=pose.water*(1-f)+a.water*f;
    }
    return a;
  }
  // Keep the last complete room visible while the next image decodes. There is
  // just one temporary layer, even if several room buttons are tapped in a row.
  let cover=null, coverTimer, fade;
  function uncover(){
    clearTimeout(coverTimer);
    fade?.cancel();fade=null;
    cover?.remove();cover=null;
  }
  function coverRoom(){
    if(!loaded||media.matches||document.hidden){uncover();return;}
    if(background.complete&&background.naturalWidth){
      const old=cover;
      const still=document.createElement('canvas');
      still.width=960;still.height=480;still.className='previous-room';
      still.setAttribute('aria-hidden','true');
      const ctx=still.getContext('2d');
      if(frame.classList.contains('night'))ctx.filter='brightness(.56) saturate(.80)';
      if(!panel)ctx.drawImage(background,0,0,960,480);
      ctx.filter=frame.classList.contains('night')?'brightness(.83)':'none';
      ctx.drawImage(canvas,0,0);
      if(old){
        ctx.filter='none';ctx.globalAlpha=Number(getComputedStyle(old).opacity);ctx.drawImage(old,0,0);
      }
      uncover();cover=still;canvas.after(cover);
    }
    clearTimeout(coverTimer);
    coverTimer=setTimeout(uncover,700);
  }
  function revealRoom(){
    if(!cover||fade)return;
    if(media.matches||state.paused||document.hidden||!cover.animate){uncover();return;}
    clearTimeout(coverTimer);
    fade=cover.animate([{opacity:1},{opacity:0}],{duration:210,easing:'ease-in-out',fill:'forwards'});
    fade.onfinish=uncover;
  }
  let loaded=false, raf=0, timer=0, lastTime=null, nextPaint=0, hideTimeout, ticking=false;
  // One reusable opaque surface (~1.76 MiB). Keep weather transitions,
  // moving decorations, lights, the bath and all actor poses live.
  let base, cached;
  function paintBase(id){
    const room=state.room, night=frame.classList.contains('night'), sky=window.MochiHimmel;
    const baked=room!=='bad'&&id!=='schneekugel'&&sky.settled(room);
    const art=baked&&festive?F.decoration(room):null;
    const src=background.currentSrc||background.src;
    const light=baked?sky.current():null;
    if(!cached||cached.src!==src||cached.night!==night||cached.art!==art||cached.light!==light||cached.room!==room){
      if(!base){
        const layer=document.createElement('canvas');
        layer.width=960;layer.height=480;
        base=layer.getContext('2d',{alpha:false,willReadFrequently:true});
      }
      if(night)base.filter='brightness(.6747) saturate(.80)';
      base.drawImage(background,0,0,960,480);
      if(night)base.filter='none';
      if(baked)sky.paint(base,room,state.clock,state.paused);
      if(art)base.drawImage(art,0,0);
      cached={src,night,art,light,room};
    }
    c.drawImage(base.canvas,0,0);
    return baked;
  }
  function paint(){
    if(!loaded)return;
    const v=current();
    let baked=false;
    if(panel){
      if(!background.complete||!background.naturalWidth)return;
      baked=paintBase(v.id);
    }else c.clearRect(0,0,960,480);
    const opacity=state.blend?M.ease(state.blend.age/Math.min(.15,state.blend.duration)):1;
    drawRoom(c,v.id,v.time,v,state.clock,{baked,propVisibility:opacity,previous:state.blend?.previous},state.room,visiblePose(v));
  }
  const resting=()=>sleeping()&&!state.trip&&!state.blend&&!cover;
  function syncFrames(){
    // Input can arrive while a sleeping frame is still waiting on its timer.
    if(timer){clearTimeout(timer);timer=0;lastTime=null;nextPaint=0;}
    if(!loaded||document.hidden||state.paused){
      cancelAnimationFrame(raf);raf=0;lastTime=null;nextPaint=0;
      if(state.paused||document.hidden)uncover();
      return;
    }
    if(!raf&&!ticking)raf=requestAnimationFrame(tick);
  }
  function urgentFrame(){
    if(!panel||!loaded||document.hidden||state.paused)return;
    if(timer&&!resting()){clearTimeout(timer);timer=0;}
    nextPaint=0;
    syncFrames();
  }
  function tick(now){
    raf=0;if(state.paused||document.hidden){lastTime=null;return;}
    // Use vsync directly. A timeout *then* rAF regularly misses the intended
    // refresh. On fast panels limit rendering to roughly 60 frames per second.
    if(now<nextPaint-1){raf=requestAnimationFrame(tick);return;}
    const dt=lastTime===null?0:Math.min(Math.max(0,now-lastTime)/1000,resting() ? .18 : panel ? .16 : .065);
    lastTime=now;
    ticking=true;advance(dt);ticking=false;paint();
    if(state.paused||document.hidden)return;
    const sleep=resting();
    const active=state.trip||state.blend||contact||voice||attention.weight>.02||cover;
    const calm=state.id==='ruhen'||state.id==='lesen'||state.id==='schnee'||state.id==='tee';
    const interval=sleep?125:!panel?1000/60:active?1000/30:calm?100:1000/18;
    nextPaint=(Math.abs(now-nextPaint)<interval?nextPaint:now)+interval;
    if(panel){
      if(!frameStart||now-frameStart>10000){frameStart=now;frameCount=0;}
      else frameCount++;
      if(now-frameStart>=4000){
        frameRate=Math.round(frameCount*10000/(now-frameStart))/10;
        frameStart=now;frameCount=0;
      }
    }
    if(panel&&interval>34){
      // No spin between slow frames. Input cancels this timer immediately.
      // Leave a scheduling gap even if the previous frame overran. Using
      // the completion time prevents an overloaded renderer from spinning.
      const delay=Math.max(calm?56:26,nextPaint-performance.now()-17);
      timer=setTimeout(()=>{timer=0;syncFrames();},delay);
    }else if(sleep){
      timer=setTimeout(()=>{timer=0;syncFrames();},Math.max(0,nextPaint-performance.now()-18));
    }else raf=requestAnimationFrame(tick);
  }
  function status(){
    freezeTour();tourStatus();
    const label=state.id==='mittagsschlaf'?'Mittagsschlaf bis '+dayClock.format(new Date(nap.until)).slice(-5)+' Uhr':
      today.night&&state.auto&&state.id==='schlafen'?'Nachtruhe bis 7 Uhr':E.gestures[performanceId]||M.activities[state.id].label;
    frame.classList.toggle('night',state.auto&&today.night&&sleeping());
    setText(el('status'),state.trip?'Mochi ist unterwegs':label+(state.paused?' · pausiert':''));
    setHidden(el('wake'),!sleeping());
    setPressed(el('auto'),state.auto);
    setPressed(el('pause'),state.paused);setText(el('pause'),state.paused?'Weiter':'Pause');
    for(const [id,b] of buttons){
      const hidden=M.activities[id].group==='Alltag'&&(!rooms[state.room].actions.includes(id)||(!festive&&!!M.activities[id].fest));
      setHidden(b,hidden);
      setPressed(b,!performanceId&&id===state.id);
    }
    for(const [story,b] of storyButtons)setPressed(b,M.activities[state.id].story===story);
    for(const [id,b] of gestures)setPressed(b,id===performanceId);
    for(const [room,b] of roomButtons)setPressed(b,room===state.room);
    setText(el('hint'),rooms[state.room].hint+(festive?' '+F.scenes[state.room].hint:''));
    const sky=window.MochiHimmel.current(), weather=el('weather');
    setText(weather,sky.label);
    if(weather.title!==sky.source)weather.title=sky.source;
  }
  function snapshot(){
    const v=current(), a=visiblePose(v);
    return {room:state.room,id:state.id,x:Math.round(v.x+a.dx*depth(v.y)),y:Math.round(v.y),
      basisX:state.trip?.tx??state.x,basisY:state.trip?.ty??state.y,
      sekunden:state.t%E.period(state.id),
      fest:festive,rundeBis:tourUntil,automatisch:state.auto,pausiert:state.paused,unterwegs:!!state.trip,schlafBis:state.id==='mittagsschlaf'?nap.until:0};
  }
  function publish(){window.dispatchEvent(new CustomEvent('mochi-szene',{detail:snapshot()}));}
  function roomFor(id){
    if(rooms[state.room].actions.includes(id)||M.activities[id].group!=='Alltag'&&id!=='licht')return state.room;
    return Object.keys(rooms).find(room=>rooms[room].actions.includes(id))||'winterstube';
  }
  function spotFor(id,room){
    if(room==='schlafzimmer'&&id==='schlafen')return [474,312];
    return M.activities[id].spot;
  }
  function start(id,{auto=false,target=null,quiet=false,instant=false,room=null,keepVoice=false,fortsetzen=null,rundeBis=0,station=false,loops=null,resume=null,gesture=null}={}){
    if(!Object.hasOwn(M.activities,id)||room&&!Object.hasOwn(rooms,room))return false;
    const activity=M.activities[id];
    if(activity.fest&&(!festive||room&&room!==activity.room))return false;
    if(!keepVoice&&(!auto||id==='schlafen'||id==='mittagsschlaf')){
      stopTour();resetRoute();
    }
    // A native conversation may reopen the browser in a new page.
    if(auto&&festive&&!today.night&&rundeBis>Date.now()&&rundeBis<=Date.now()+1800000)tourUntil=rundeBis;
    stopSequence(keepVoice);if(!keepVoice)voice=null;afterWake=null;
    if(state.id==='mittagsschlaf'&&id!=='mittagsschlaf'&&nap.until){nap.until=0;save('mittag',nap);}
    if(id==='mittagsschlaf'&&nap.until<=Date.now()){
      nap.until=Date.now()+(30+Math.floor(Math.random()*31))*60000;nap.taken=true;save('mittag',nap);
    }
    const v=current(),pre=visiblePose(v), dest=room||roomFor(id), changed=dest!==state.room;
    // Rebase the *visible* pose, including any interrupted hop, exactly once.
    const fromX=v.x+pre.dx*depth(v.y);
    state.x=fromX;state.y=v.y;
    attention.until=attention.weight=0;contact=null;
    performanceId=id==='ruhen'&&Object.hasOwn(E.gestures,gesture)?gesture:null;
    performed=resume?.performed??!!performanceId;
    if(id==='ruhen'&&!performanceId&&!resume)visit++;
    state.blend=null;
    state.trip=null;state.t=0;state.id=id;state.auto=auto;state.room=dest;state.paused=media.matches||!!resume?.paused;
    if(changed){
      coverRoom();decorate();loadRoom();
      state.x=322;state.y=399;
    }
    const spot=target||spotFor(id,dest)||[state.x,state.y];
    const distance=Math.hypot(spot[0]-state.x,spot[1]-state.y), duration=M.activities[id].duration;
    state.chime=resume?.chime??(station||!auto);
    state.hold=resume?.hold??duration*(loops??H.repetitions(id));
    if(instant||media.matches||distance<=9||fortsetzen!==null){
      [state.x,state.y]=spot;
      if(Number.isFinite(fortsetzen))state.t=resume?fortsetzen:M.clamp(fortsetzen,0,E.period(id)-.001);
      else if(media.matches)state.t=performanceId?E.highlight[performanceId]*2.5:duration*(activity.peak??.55);
    }else{
      const count=Math.ceil(distance/125);
      state.trip={x:state.x,y:state.y,tx:spot[0],ty:spot[1],count,height:Math.min(48,12+distance/count*.29),
        fromWater:changed?0:pre.water,toWater:Number(inBath(id)),elapsed:0,duration:count*(.34+.00068*distance/count)};
    }
    if(!instant&&!changed&&!state.paused){
      const durationBefore=M.activities[v.id].duration;
      const previous={...v,pose:{...pre},p:(v.time%durationBefore)/durationBefore};
      pre.dx=(fromX-state.x)/depth(state.y);
      pre.lift+=(state.y-v.y)/depth(state.y);
      state.blend=blendFrom(pre,state.trip ? .105 : keepVoice ? .16 : sleeping() ? .42 : .23);
      state.blend.previous=previous;
    }
    if(!quiet&&!auto)playCue(id);
    status();
    if(!ticking){
      // Avoid applying the tail of a 125 ms sleep interval to the first
      // gesture, including the short interval after its timeout has fired.
      if(lastTime!==null&&nextPaint-lastTime>80){lastTime=null;nextPaint=0;}
      paint();syncFrames();
    }
    publish();return true;
  }
  function planVisit(firstRoom=null){
    if(!order.length){
      order=H.itinerary(state.room,firstRoom,previousRoom);
      variant=firstRoom&&tourUntil?0:1-variant;
    }
    const room=order.shift();
    previousRoom=state.room;
    steps=H.visit(room,festive,!!tourUntil,variant).map(step=>({...step,room}));
  }
  const manualStory=()=>steps[0]?.manual||steps[0]?.finish;
  function nextDaily(firstRoom=null){
    if(steps[0]?.finish){
      start(state.room==='bad'?'baden':'ruhen',{room:state.room,target:[state.x,state.y],quiet:true});
      return;
    }
    if(steps[0]?.manual){
      const step=steps.shift();
      start(step.id,{room:step.room,auto:true,quiet:true,loops:1});
      return;
    }
    if(today.night&&Date.now()>=nightGrace){start('schlafen',{room:'schlafzimmer',auto:true});return;}
    if(!nap.taken&&today.minutes>=nap.at&&today.minutes<900){start('mittagsschlaf',{auto:true,room:'schlafzimmer'});return;}
    if(!steps.length)planVisit(firstRoom);
    const {id,room,loops}=steps.shift();
    const target=id==='ruhen'?[state.x,state.y]:null;
    start(id,{auto:true,room,loops,target});
  }
  // A room selection or tap supersedes the pending steps in the old room.
  function planAfter(id,room){
    resetRoute();planVisit(room);
    if(id==='ruhen'||id==='huepfen')return;
    const at=steps.findIndex(step=>step.id===id);
    if(at>=0)steps.splice(0,at+1);
    else steps=[];
  }
  function choose(id,room=state.room,target=null,station=false){
    if(state.auto)planAfter(id,room);
    start(id,{room,auto:state.auto,target,station});
  }
  // TECHO5 can close this page during a conversation. Keep the remaining visit
  // on the display itself. The relay only carries the current pose and turn time.
  function liveStatus(){
    const scene=snapshot();
    if(panel&&frameRate)scene.paintHz=frameRate;
    if(state.auto&&!voice&&!sleeping()&&M.activities[state.id].group==='Alltag'){
      save('besuch',{at:Date.now(),id:state.id,room:state.room,festive,tourUntil,frozenAt,
        elapsed:state.t,hold:state.hold,paused:state.paused,quiet:Math.max(0,nextAmbient-state.clock),
        variant,order,steps,previousRoom});
    }
    return scene;
  }
  function returnToVisit(back){
    const {id,room,automatisch:auto,rundeBis}=back;
    if(auto&&today.night&&Date.now()>=nightGrace){resumeRoutine(true);return;}
    const last=stored('besuch',null);
    // A native conversation can outlast the old wall-clock deadline. Keep
    // the time that was left when Pause was pressed, including across reloads.
    const remaining=last?.paused&&last.frozenAt?rundeBis-last.frozenAt:0;
    const frozen=remaining>0&&remaining<=1800000;
    const valid=auto&&last&&last.id===id&&last.room===room&&last.festive===festive&&
      Math.abs(last.at-back.turn)<120000&&last.tourUntil===(rundeBis||0)&&(!rundeBis||frozen||rundeBis>Date.now())&&
      Number.isFinite(last.hold)&&last.hold>0&&last.hold<120&&Number.isFinite(last.elapsed)&&
      Array.isArray(last.order)&&last.order.every(key=>Object.hasOwn(rooms,key))&&
      Array.isArray(last.steps)&&last.steps.every(step=>step?.room===room&&rooms[room]?.actions.includes(step.id)&&
        Number.isInteger(step.loops)&&step.loops>0&&step.loops<=13);
    const until=valid&&frozen?Date.now()+remaining:rundeBis;
    if(!start(id,{room,auto,instant:true,quiet:true,target:[back.basisX,back.basisY],rundeBis:until,
      fortsetzen:valid?last.elapsed:back.sekunden,resume:valid?last:{paused:back.pausiert===true}}))return;
    if(valid){
      ({steps,order,previousRoom,variant}=last);
      nextAmbient=state.clock+last.quiet;
    }else if(auto&&!sleeping())planAfter(id,room);
  }
  function resumeRoutine(instant=false){
    today=localDay();prepareDay();
    if(today.night&&Date.now()>=nightGrace)start('schlafen',{room:'schlafzimmer',auto:true,instant});
    else if(nap.until>Date.now())start('mittagsschlaf',{room:'schlafzimmer',auto:true,instant});
    else {
      resetRoute();
      start(media.matches?'ruhen':'huepfen',{auto:true,room:'winterstube',instant});
      planVisit('winterstube');
    }
  }
  function wake(next,audible=false){
    const auto=state.auto;
    if(today.night)nightGrace=Date.now()+45000;
    start('aufwachen',{auto,quiet:true,instant:media.matches});
    if(audible)playCue('wecklaut',.38);
    afterWake=next||(()=>auto?nextDaily():start('strecken',{room:'schlafzimmer'}));
    if(media.matches){sceneTimer=setTimeout(finishWake,900);}
  }
  function finishWake(){const next=afterWake;afterWake=null;next?.();}
  let lastMinute=Math.floor(Date.now()/60000);
  function checkTime(){
    if(manualStory())return;
    const minute=Math.floor(Date.now()/60000);
    if(lastMinute!==minute){
      lastMinute=minute;const before=today.night;today=localDay();prepareDay();
      if(season()!==festive){
        festive=season();resetRoute();stopTour();decorate();
        if(!festive&&M.activities[state.id].fest)start('ruhen',{auto:state.auto,instant:true});
      }
      if(today.night)stopTour();
      if(before!==today.night&&state.auto&&!voice)resumeRoutine();
      else if(state.auto&&!voice&&!state.paused&&!sleeping()&&!nap.taken&&today.minutes>=nap.at&&today.minutes<900)nextDaily();
      status();if(state.paused)paint();
    }
    if(tourUntil&&!frozenAt){
      if(Date.now()>=tourUntil){
        stopTour();if(!voice)resumeRoutine();else tourStatus();
      }else tourStatus();
    }
    if(state.auto&&!voice&&!state.paused&&!sleeping()&&today.night&&Date.now()>=nightGrace)
      start('schlafen',{auto:true,room:'schlafzimmer'});
    if(state.id==='mittagsschlaf'&&Date.now()>=nap.until)
      start('strecken',{auto:state.auto,room:'schlafzimmer',quiet:true});
  }
  function advance(dt){
    state.clock+=dt;
    if(contact){
      contact.drag+=(contact.target-contact.drag)*(1-Math.exp(-dt/.04));
      if(state.clock-contact.end>1.48){contact=null;performed=true;}
    }
    if(state.blend){state.blend.age+=dt;if(state.blend.age>=state.blend.duration)state.blend=null;}
    const looking=attention.until>state.clock;
    if(looking||attention.weight){
      const follow=1-Math.exp(-dt/.045);
      attention.x+=(attention.tx-attention.x)*follow;attention.y+=(attention.ty-attention.y)*follow;
      attention.weight+=((looking?1:0)-attention.weight)*(1-Math.exp(-dt/(looking ? .053 : .145)));
      if(!looking&&attention.weight<.001)attention.weight=0;
    }
    if(state.trip){
      const q=state.trip;q.elapsed+=dt;
      if(q.elapsed>=q.duration){
        const landed=visiblePose(current());
        state.x=q.tx;state.y=q.ty;state.t=q.elapsed-q.duration;state.trip=null;
        state.blend=blendFrom(landed,sleeping()?.44:.21);
        status();publish();
      }
    }else{
      state.t+=dt;
      if(performanceId&&state.t>=2.5){performanceId=null;status();}
      if(festive&&sound&&!today.night&&!voice&&(state.chime||tourUntil)){
        const duration=M.activities[state.id].duration;
        const note=F.chime(state.id,(state.t-dt)/duration,state.t/duration);
        if(note)ambientCue(note,.24);
      }
      if(state.id==='kochen'&&state.t-dt<6.85&&state.t>=6.85)ambientCue('schneidebrett',.42);
      if(afterWake&&state.t>=M.activities.aufwachen.duration){finishWake();return;}
      if(state.auto&&!voice&&!sleeping()&&state.t>=state.hold)nextDaily();
      else if(state.auto&&state.id==='schlafen'&&!today.night&&state.t>=state.hold)nextDaily();
    }
  }
  // A spoken request supersedes this visit. Run one cycle, then return
  // to the normal planner, or settle if the room was in manual mode.
  function requestedAction(id){
    if(voice||!Object.hasOwn(M.activities,id)||M.activities[id].group!=='Alltag'||
        M.activities[id].fest||['schlafen','mittagsschlaf','ruhen'].includes(id))return false;
    const auto=state.auto,room=roomFor(id);
    if(auto)planAfter(id,room);
    else {resetRoute();steps.push({room,id:'ruhen',loops:1,finish:true});}
    if(today.night)nightGrace=Date.now()+45000;
    return start(id,{room,quiet:true,auto:true,loops:1});
  }
  function voicePhase(phase,mood){
    const ids={listening:'zuhoeren',processing:'denken',responding:'antworten',done:'erledigt',failed:'unklar'};
    if(phase==='idle'){
      if(!voice)return;
      const back=voice;voice=null;
      if(back.auto&&!manualStory()&&today.night&&Date.now()>=nightGrace&&!back.asleep){resumeRoutine();return;}
      if(!festive&&M.activities[back.id].fest){start('ruhen',{auto:back.auto});return;}
      if(back.asleep){if(back.auto)nextDaily();else start('strecken',{room:'schlafzimmer'});}
      else start(back.id,{auto:back.auto,room:back.room,target:back.target,quiet:true,fortsetzen:back.elapsed,resume:back,gesture:back.gesture});
      return;
    }
    if(!ids[phase]||voice?.phase===phase)return;
    if(!voice&&query.has('display')&&query.has('live'))liveStatus();
    const back=voice||{id:state.id,room:state.room,auto:state.auto,asleep:sleeping(),gesture:performanceId,performed,
      elapsed:state.trip?null:state.t,hold:state.hold,chime:state.chime,paused:state.paused,
      target:state.trip?[state.trip.tx,state.trip.ty]:[state.x,state.y]};
    const speak=()=>{
      voice=back;back.phase=phase;
      if(phase==='responding'&&E.moods.includes(mood))back.demoMood=mood;
      start(ids[phase],{quiet:phase!=='listening',keepVoice:true});
    };
    if(!voice&&back.asleep&&phase==='listening'){
      wake(speak);voice=back;back.phase=phase;
    }else speak();
  }
  const examples=[
    ['frech','Ich wollte dir einen Witz über Klebreis erzählen. Aber ich hänge noch an der Pointe.'],
    ['staunen','Ein Oktopus hat drei Herzen. Zwei pumpen Blut zu den Kiemen. Wohin pumpt das dritte?'],
    ['muffelig','Hmpf. Die Socken sind schon wieder durcheinander. Komm, wir suchen gemeinsam die Paare.'],
    ['stolz','Genau, vier Paare sind acht Socken! Jetzt muss ich nur noch herausfinden, wo die neunte herkommt.'],
    ['sanft','Manchmal klappt es erst beim dritten Versuch. Wir können es zusammen noch einmal probieren.']
  ];
  let example=0;
  function readLocally(line,finish=null){
    const synth=window.speechSynthesis;
    const local=sound&&synth?.getVoices().find(v=>v.localService&&/^de(?:-|_)/i.test(v.lang));
    if(!local)return false;
    speech=new SpeechSynthesisUtterance(line);speech.voice=local;speech.lang=local.lang;
    speech.onend=speech.onerror=finish;
    synth.speak(speech);
    return true;
  }
  function showRoom(){
    const box=frame.getBoundingClientRect();
    if(box.top<0||box.bottom>innerHeight)frame.scrollIntoView({block:'start',behavior:'instant'});
  }
  function previewConversation(){
    showRoom();
    if(voice)voicePhase('idle');
    voicePhase('listening');caption('Ich höre zu.');
    // The preview has timed phases. The Echo sends its own phase changes.
    const demoListen=sleeping()||afterWake?3000:750;
    demoTimer=setTimeout(()=>{
      voicePhase('processing');caption('Einen Moment …');
      demoTimer=setTimeout(()=>{
        const [mood,line]=examples[example++%examples.length];
        if(voice)voice.demoMood=mood;
        voicePhase('responding');caption(line);
        const finish=()=>{clearTimeout(demoTimer);voicePhase('done');caption('Gespräch beendet');demoTimer=setTimeout(()=>voicePhase('idle'),1100);};
        demoTimer=setTimeout(finish,readLocally(line,finish)?10000:4800);
      },350);
    },demoListen);
  }
  for(const [room,info] of Object.entries(rooms)){
    const b=document.createElement('button');b.type='button';
    const img=document.createElement('img');if(panel)img.loading='lazy';img.src='assets/haus/'+room+'-klein.webp';img.alt='';img.width=200;img.height=100;
    const label=document.createElement('span');label.textContent=info.label;b.append(img,label);
    b.addEventListener('click',()=>{choose(info.entry,room);reveal();});
    el('rooms').append(b);roomButtons.set(room,b);
  }
  for(const [id,a] of Object.entries(M.activities)){
    if(a.group==='Reaktion')continue;
    const b=document.createElement('button');b.type='button';b.textContent=a.label;
    b.addEventListener('click',()=>start(id,{auto:id==='mittagsschlaf'}));buttons.set(id,b);
    el(a.fest?'festive':{Alltag:'daily',Assistenz:'assist',Planung:'planning'}[a.group]).append(b);
  }
  function playStory(index){
    const story=window.MochiGeschichten.stories[index];
    if(!story)return false;
    showRoom();stopTour();resetRoute();
    steps=story.ids.map(id=>({id,room:story.room,loops:1,manual:true}));
    steps.push({room:story.room,id:'ruhen',loops:1,finish:true});
    nextDaily();return true;
  }
  window.MochiGeschichten.stories.forEach((story,index)=>{
    const b=document.createElement('button');b.type='button';
    const name=document.createElement('strong'),meta=document.createElement('small');
    name.textContent=story.title;
    meta.textContent=rooms[story.room].label+' · '+story.ids.reduce((s,id)=>s+M.activities[id].duration,0)+' s';
    b.title=story.ids.map(id=>M.activities[id].label).join(' → ');
    b.append(name,meta);b.addEventListener('click',()=>playStory(index));
    storyButtons.set(story,b);el('stories').append(b);
  });
  function showGesture(gesture){
    if(!Object.hasOwn(E.gestures,gesture))return false;
    showRoom();
    return start('ruhen',{gesture,quiet:true});
  }
  for(const [id,label] of Object.entries(E.gestures)){
    const b=document.createElement('button');b.type='button';b.textContent=label;
    b.addEventListener('click',()=>showGesture(id));gestures.set(id,b);el('gestures').append(b);
  }
  // Only render thumbnails in the control panel. The immersive Echo surface
  // never allocates the extra canvases unless the user exits that view.
  function portraits(){
    if(!loaded||document.body.classList.contains('immersive')||el('gestures').querySelector('canvas'))return;
    for(const [story,b] of storyButtons){
      const id=story.room==='simulator'?'loeten':story.ids[1];
      const activity=M.activities[id],t=activity.peak*activity.duration;
      const icon=document.createElement('canvas'),g=icon.getContext('2d');
      icon.width=180;icon.height=144;icon.setAttribute('aria-hidden','true');
      const scale=id==='schweben'?.37:id==='rampe'?.39:.46;
      g.translate(story.room==='simulator'?68:88,129);g.scale(scale,scale);
      M.actor(g,id,t,{propVisibility:1},M.pose(id,t));
      b.prepend(icon);
    }
    for(const [id,b] of gestures){
      const icon=document.createElement('canvas'),g=icon.getContext('2d');
      icon.width=150;icon.height=130;icon.setAttribute('aria-hidden','true');
      const p=E.highlight[id],a=M.pose('ruhen',p*2.5);
      E.gesture(a,id,p);
      g.translate(75,125);g.scale(.55,.55);M.actor(g,'ruhen',0,{propVisibility:0},a);
      b.prepend(icon);
    }
  }
  const demo=document.createElement('button');demo.type='button';demo.textContent='Gespräch vorspielen';
  demo.addEventListener('click',previewConversation);el('assist').prepend(demo);
  // Short, local exchanges. The next line is always the child's choice.
  // No timers, scores, microphone or network calls.
  const riddles={
    winterstube:{
      ask:'Ein Schneekristall mit sechs Armen landet auf mir. Welche Zahl kommt direkt nach sechs?',
      choices:['Fünf','Sieben','Acht'],correct:1,
      hint:'Zähl mit mir. Vier, fünf, sechs … Jetzt noch einen Schritt vorwärts!',
      why:'Nach sechs kommt sieben. Ein zweiter Kristall landet auf meiner Nase. Moment mal … ich habe gar keine Nase!'
    },
    bad:{
      ask:'Hmpf. Der Spiegel ist schon wieder beschlagen. Was sitzt auf dem Glas?',
      choices:['Winzige Wassertropfen','Mehl','Seifenschaum'],correct:0,
      hint:'Wenn die feuchte Luft am kühlen Spiegel abkühlt, wird aus Wasserdampf etwas Flüssiges.',
      why:'Es sind winzige Wassertropfen. Das nennt man Kondensation. Die Tröpfchen streuen das Licht. Darum sehe ich mich so verschwommen!'
    },
    schlafzimmer:{
      ask:'Heute will ich bis zum Mond hüpfen. Woher kommt das Licht, das ihn für uns hell macht?',
      choices:['Aus seiner Mitte','Von meiner Lampe','Von der Sonne'],correct:2,
      hint:'Der Mond leuchtet wie ein angeleuchteter Ball. Welcher Stern ist uns am nächsten?',
      why:'Die Sonne scheint auf den Mond. Er wirft einen Teil ihres Lichts zu uns zurück. Für den Hüpfer brauche ich wohl noch etwas Übung.'
    },
    waschraum:{
      ask:'Ich habe neun einzelne Socken. Wie viele Paare kann ich daraus machen, wenn alle zusammenpassen?',
      choices:['Drei','Vier','Fünf'],correct:1,
      hint:'Nimm immer zwei weg. Nach dem ersten Paar bleiben sieben Socken. Wie oft geht das noch?',
      why:'Vier Paare sind acht Socken. Eine bleibt übrig. Die nehme ich als Schlafsack!'
    },
    kueche:{
      ask:'In meinem Kochtopf brodelt ein Reim. Welches Wort klingt am Ende wie Reis?',
      choices:['Regen','Reim','Eis'],correct:2,
      hint:'Hör auf den letzten Teil von Reis. Welches Wort endet genauso?',
      why:'Reis reimt sich auf Eis. Mein Reis ist heiß, mein Eis wird klein. Das muss wohl eine Suppe sein!'
    },
    simulator:{
      ask:'Mein Programm sagt zweimal „hüpf, hüpf, dreh dich“. Wie oft hüpfe ich insgesamt?',
      choices:['Zweimal','Viermal','Sechsmal'],correct:1,
      hint:'Zähl nur die Hüpfer. Zwei vor der ersten Drehung und zwei vor der zweiten.',
      why:'Vier Hüpfer! Wenn ein Programm eine Folge wiederholt, heißt das Schleife. Meine hat zwei Drehungen und einen kleinen Drehwurm.'
    },
    garage:{
      ask:'Mein Auto braucht vier Räder. Welche Form rollt am besten über den glatten Boden?',
      choices:['Kreis','Dreieck','Quadrat'],correct:0,
      hint:'Stell dir ein Rad mit Ecken vor. Da müsste das Auto über jede Ecke hüpfen.',
      why:'Ein Kreis! Vom Mittelpunkt bis zum Rand ist es überall gleich weit. So bleibt die Achse beim Rollen gleich hoch. Ich wackle da etwas mehr.'
    }
  };
  const puzzle=el('puzzle'),question=el('question'),answers=el('answers');
  const roomsToExplore=Object.keys(riddles);
  function ask(room,mode='question'){
    const r=riddles[room],hint=mode==='hint',solved=mode==='solved',end=solved||mode==='reveal';
    const gesture=solved?'stolz':hint?'sanft':end?'staunen':room==='bad'?'muffelig':'frech';
    start('ruhen',{room,gesture,quiet:true});
    const line=end?(solved?'Genau! ':'')+r.why:hint?r.hint:r.ask;
    question.textContent=hint?r.ask+' '+line:line;
    answers.replaceChildren();
    function option(label,run){
      const b=document.createElement('button');b.type='button';b.textContent=label;
      b.addEventListener('click',run);answers.append(b);
    }
    if(end){
      option('Nächstes Zimmer',()=>ask(roomsToExplore[(roomsToExplore.indexOf(room)+1)%roomsToExplore.length]));
    }else{
      r.choices.forEach((text,i)=>option(text,()=>ask(room,i===r.correct?'solved':'hint')));
      option(hint?'Auflösen':'Tipp',()=>ask(room,hint?'reveal':'hint'));
    }
    puzzle.hidden=false;
    question.focus({preventScroll:true});
    if(frame.getBoundingClientRect().top<0||puzzle.getBoundingClientRect().bottom>innerHeight){
      puzzle.scrollIntoView({block:'end',behavior:'instant'});
    }
    readLocally(line);
  }
  el('riddle').addEventListener('click',()=>ask(state.room));
  el('end-riddle').addEventListener('click',()=>{
    stopSpeech();puzzle.hidden=true;el('riddle').focus();
  });
  function soundStatus(){el('sound').textContent=sound?'Ton an':'Ton aus';el('sound').setAttribute('aria-pressed',String(sound));}
  el('sound').addEventListener('click',()=>{
    sound=!sound;soundStatus();stopSound();stopSpeech();
    try{localStorage.setItem('mochi-ton',sound?'an':'aus');}catch{}
    if(sound)playCue('zuhoeren');
  });
  soundStatus();
  function pause(){
    const paused=!state.paused;
    if(voice&&demoTimer)voicePhase('idle');
    stopSequence();state.paused=paused;
    if(!state.paused&&afterWake&&media.matches)finishWake();
    status();paint();syncFrames();publish();
  }
  el('pause').addEventListener('click',pause);el('wake').addEventListener('click',()=>wake(null,true));
  function toggleTour(){
    if(tourUntil){stopTour();resumeRoutine();return;}
    if(!festive||today.night||voice||sleeping())return;
    resetRoute();tourUntil=Date.now()+30*60000;nextDaily(state.room);
  }
  for(const button of [el('tour'),el('tour-display')])button.addEventListener('click',toggleTour);
  el('auto').addEventListener('click',()=>{if(state.auto){stopTour();resetRoute();state.auto=false;status();publish();}else resumeRoutine();});
  function reveal(){
    if(!document.body.classList.contains('immersive'))return;
    document.body.classList.add('show-tools');clearTimeout(hideTimeout);
    hideTimeout=setTimeout(()=>document.body.classList.remove('show-tools'),3500);
  }
  function display(on){
    if(on&&!puzzle.hidden){stopSpeech();puzzle.hidden=true;}
    document.body.classList.toggle('immersive',on);
    if(on)canvas.focus({preventScroll:true});else {el('display').focus({preventScroll:true});portraits();}
  }
  el('display').addEventListener('click',()=>{display(true);reveal();});el('back').addEventListener('click',()=>display(false));
  function notice(x,y,tap){
    if(voice||sleeping()||state.paused||state.trip||media.matches)return;
    if(!attention.weight){attention.x=x;attention.y=y;}
    attention.tx=x;attention.ty=y;attention.until=state.clock+(tap?1.65:.85);
  }
  function release(e){
    if(contact&&e.pointerId===contact.id&&contact.end===Infinity){
      contact.end=state.clock;attention.until=state.clock+1.35;urgentFrame();
    }
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,release);
  canvas.addEventListener('pointermove',e=>{
    if(contact&&contact.id===e.pointerId&&contact.end===Infinity){
      contact.target=M.clamp((e.clientX-contact.x)*contact.gain,-1,1);
      return;
    }
    reveal();
    if(e.pointerType==='mouse'&&state.id==='ruhen'){
      const box=canvas.getBoundingClientRect();
      notice((e.clientX-box.left)*960/box.width,(e.clientY-box.top)*480/box.height,false);
    }
  });
  canvas.addEventListener('pointerdown',e=>{
    urgentFrame();const box=canvas.getBoundingClientRect(),x=(e.clientX-box.left)*960/box.width,y=(e.clientY-box.top)*480/box.height;
    reveal();
    if(sleeping()&&Math.abs(x-state.x)<100&&y>=state.y-159&&y<=state.y+16){wake(null,true);return;}
    const room=rooms[state.room],stations=festive?[...F.scenes[state.room].stations,...room.stations]:room.stations;
    const hit=stations.find(([,cx,cy,rx,ry,shape])=>shape==='rect'?
      Math.abs(x-cx)<=rx&&Math.abs(y-cy)<=ry:Math.hypot((x-cx)/rx,(y-cy)/ry)<=1);
    if(hit){choose(hit[0],state.room,null,true);return;}
    const v=current(),s=depth(v.y),pose=visiblePose(v);
    const localX=(x-v.x)/s-pose.dx,localY=((y-v.y)/s+pose.lift)/pose.stretch;
    if(!state.trip&&Math.hypot(localX,localY+95)<95){
      if(voice||sleeping()||state.paused||media.matches||v.id==='aufwachen'||
        contact&&(contact.end===Infinity||state.clock-contact.end<.56))return;
      notice(x,y,true);
      const captured=e.isTrusted&&e.buttons===1&&e.isPrimary;
      if(captured)canvas.setPointerCapture(e.pointerId);
      contact={id:e.pointerId,x:e.clientX,gain:960/box.width/70,target:0,drag:0,start:state.clock,end:captured?Infinity:state.clock,
        side:Math.abs(localX)>32?Math.sign(localX):0,crown:localY<-140,variant:taps++%3};
      if(panel){
        // Acknowledge pressure during the input event itself. Sample the
        // contact just beyond its zero pose without advancing room time.
        contact.start-=.035;
        lastTime=performance.now();
        paint();
      }
    }
    else if(y>=room.floor-35)choose('ruhen',state.room,[M.clamp(x,108,850),M.clamp(y,room.floor,455)]);
    else notice(x,y,false);
  });
  canvas.addEventListener('keydown',e=>{
    const v=current(),dx={ArrowLeft:-90,ArrowRight:90}[e.key]||0,dy={ArrowUp:-42,ArrowDown:42}[e.key]||0;
    if(dx||dy){
      e.preventDefault();
      if(e.repeat&&state.trip)return;
      start('ruhen',{target:[M.clamp(v.x+dx,108,850),M.clamp(v.y+dy,rooms[state.room].floor,455)]});
    }
    if(e.code==='Space'){e.preventDefault();pause();}
    if(e.key==='Enter'){if(sleeping())wake(null,true);else reveal();}
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('immersive'))display(false);});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){checkTime();paint();}syncFrames();});
  media.addEventListener('change',()=>{state.paused=media.matches;if(state.paused&&state.trip){state.x=state.trip.tx;state.y=state.trip.ty;state.trip=null;}
    state.blend=null;status();paint();syncFrames();publish();});
  function loadRoom(){
    M.loadAsset(background,state.room,()=>{paint();revealRoom();},()=>{
      uncover();el('status').textContent='Zimmerbild konnte nicht geladen werden.';
    });
  }
  decorate();loadRoom();
  if(query.has('display'))display(true);
  const initial=query.get('start');
  if(initial&&Object.hasOwn(M.activities,initial)&&(festive||!M.activities[initial].fest)&&M.activities[initial].group!=='Reaktion'&&!(today.night&&query.has('display'))){
    const daily=M.activities[initial].group==='Alltag';
    start(initial,{auto:daily,instant:true,quiet:true});
    if(daily&&!sleeping())planAfter(initial,state.room);
    if(!daily){
      const notice=new URLSearchParams(location.hash.slice(1)).get('text');caption(notice?.slice(0,120)||M.activities[initial].label);
      sceneTimer=setTimeout(()=>resumeRoutine(),7000);
    }
  }else if(!initial&&query.get('runde')==='30'&&festive&&!today.night&&!(nap.until>Date.now())){
    toggleTour();
  }else resumeRoutine(true);
  setInterval(checkTime,1000);
  window.MochiZimmer={aufBitte:requestedAction,geschichte:playStory,spiele:start,mimik:showGesture,zeichne:drawRoom,status:snapshot,liveStatus,returnToVisit,gespraech:voicePhase,wecken:()=>wake(null,true),
    nachWeckruf:auto=>{nap.until=0;save('mittag',nap);nightGrace=Date.now()+45000;
      start('aufwachen',{auto,room:'schlafzimmer',target:[474,312],instant:true});
      afterWake=()=>start('strecken',{auto,room:'schlafzimmer'});if(media.matches)sceneTimer=setTimeout(finishWake,900);},
    wetter:data=>{window.MochiHimmel.update(data);status();paint();}};
  status();
  M.actorReady.then(()=>{loaded=true;paint();status();syncFrames();publish();portraits();}).catch(e=>{caption(e.message);el('status').textContent=e.message;});
  M.ready.then(()=>{if(state.paused)paint();}).catch(()=>{});
})();
