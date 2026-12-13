(() => {
  'use strict';
  const M=window.Mochi, H=window.MochiHaus, rooms=H.rooms, F=window.MochiFest;
  const el=id=>document.getElementById(id);
  const canvas=el('scene'), c=canvas.getContext('2d'), frame=document.querySelector('.frame'), background=frame.querySelector('.room');
  const media=matchMedia('(prefers-reduced-motion: reduce)'), query=new URLSearchParams(location.search);
  const buttons=new Map(), roomButtons=new Map();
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
        art.width=200;art.height=100;art.src='assets/haus/'+room+'-fest-klein.webp';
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
  const inBath=id=>id==='baden'||id==='yuzu'||id==='lichterschiff'||id==='schneeblasen';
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
    window.MochiHimmel.paint(ctx,room,ambientTime,state.paused);
    if(room==='bad')H.bath(ctx,ambientTime);
    const p=(t%M.activities[id].duration)/M.activities[id].duration;
    if(festive)F.background(ctx,room,ambientTime,id,p);
    const opacity=move.propVisibility??1,old=move.previous;
    if(old)roomEffects(ctx,old.id,old.p,old.pose,1-opacity);
    roomEffects(ctx,id,p,pose,opacity);
    // At the reading spot the open book stays in front when Mochi looks up.
    if(home)for(const prop of furniture)if(prop!==id&&!inFront(prop,pos.y))drawProp(ctx,prop,ambientTime,pose.cup);
    ctx.save();
    if(water>0)H.clipBath(ctx,water);
    if(water<1){
      const w=216*s*(1-M.clamp(((move.lift||0)+pose.lift)/165)*.47);
      ctx.globalAlpha=1-water;
      ctx.drawImage(shade,pos.x+pose.dx*s-w/2,pos.y-15*s,w,32*s);
      ctx.globalAlpha=1;
    }
    ctx.translate(pos.x,pos.y);ctx.scale(s,s);
    M.actor(ctx,id,t,{...move,clock:ambientTime,onFuton:room==='schlafzimmer',padding:pose.padding,
      propVisibility:id==='tee'||id==='lesen'?1:opacity},pose);ctx.restore();
    if(home)for(const prop of furniture)if(prop!==id&&inFront(prop,pos.y))drawProp(ctx,prop,ambientTime,pose.cup);
    if(water>0)H.ripples(ctx,ambientTime,water);
    if(old&&opacity<1){
      const scale=depth(old.y);
      if(old.id!=='tee'&&old.id!=='lesen'){
        ctx.save();ctx.translate(old.x,old.y);ctx.scale(scale,scale);
        M.accessory(ctx,old.id,old.time,old.pose,1-opacity);ctx.restore();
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
      move:{lift:h.lift*q.height,stretch:h.stretch,angle:direction*h.lift*5,direction,water}};
  }
  const blends=['dx','angle','stretch','lift','padding','happy','cup'];
  const eyes=['gazeX','gazeY','lids','eyeH','eyeW','asym'];
  const attention={x:0,y:0,tx:0,ty:0,weight:0,until:0,tap:-10};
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
      a.lids=1;
    }
    // Read two or three groups of lines before turning each page.
    if(v.id==='lesen'&&state.auto){
      const group=Math.floor(v.time/M.activities.lesen.duration)%5;
      if(group!==1&&group!==4)a.page=0;
    }
    if(!media.matches&&!sleeping()&&!state.trip&&v.id!=='aufwachen'){
      const age=state.clock-attention.tap, gaze=attention.weight;
      if(gaze>0){
        const x=M.clamp((attention.x-v.x-a.dx*depth(v.y))/130,-1,1);
        const y=M.clamp((attention.y-v.y+116*depth(v.y))/100,-1,1);
        a.gazeX+=(x*10-a.gazeX)*gaze;a.gazeY+=(y*8-a.gazeY)*gaze;
        a.angle+=x*2.7*gaze;
      }
      if(age<.68){
        const pop=M.hop(age/.68);
        a.stretch*=1+(pop.stretch-1)*.52;a.lift+=pop.lift*15;
        a.happy=true;a.lids*=1-M.ease(pop.lift*1.3);
      }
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
      ctx.drawImage(background,0,0,960,480);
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
  function paint(){
    if(!loaded)return;
    c.clearRect(0,0,960,480);const v=current();
    const opacity=state.blend?M.ease(state.blend.age/Math.min(.15,state.blend.duration)):1;
    drawRoom(c,v.id,v.time,v,state.clock,{propVisibility:opacity,previous:state.blend?.previous},state.room,visiblePose(v));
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
  function tick(now){
    raf=0;if(state.paused||document.hidden){lastTime=null;return;}
    // Use vsync directly. A timeout *then* rAF regularly misses the intended
    // refresh. On fast panels limit rendering to roughly 60 frames per second.
    if(now<nextPaint-1){raf=requestAnimationFrame(tick);return;}
    const dt=lastTime===null?0:Math.min((now-lastTime)/1000,resting() ? .18 : .065);
    lastTime=now;
    ticking=true;advance(dt);ticking=false;paint();
    if(state.paused||document.hidden)return;
    const sleep=resting(), interval=sleep?125:1000/60;
    nextPaint=(Math.abs(now-nextPaint)<interval?nextPaint:now)+interval;
    if(sleep){
      timer=setTimeout(()=>{timer=0;syncFrames();},Math.max(0,nextPaint-performance.now()-18));
    }else raf=requestAnimationFrame(tick);
  }
  function status(){
    freezeTour();tourStatus();
    const label=state.id==='mittagsschlaf'?'Mittagsschlaf bis '+dayClock.format(new Date(nap.until)).slice(-5)+' Uhr':
      today.night&&state.auto&&state.id==='schlafen'?'Nachtruhe bis 7 Uhr':M.activities[state.id].label;
    frame.classList.toggle('night',state.auto&&today.night&&sleeping());
    setText(el('status'),state.trip?'Mochi ist unterwegs':label+(state.paused?' · pausiert':''));
    setHidden(el('wake'),!sleeping());
    setPressed(el('auto'),state.auto);
    setPressed(el('pause'),state.paused);setText(el('pause'),state.paused?'Weiter':'Pause');
    for(const [id,b] of buttons){
      const hidden=M.activities[id].group==='Alltag'&&(!rooms[state.room].actions.includes(id)||(!festive&&!!M.activities[id].fest));
      setHidden(b,hidden);
      setPressed(b,id===state.id);
    }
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
      sekunden:state.t%M.activities[state.id].duration,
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
  function start(id,{auto=false,target=null,quiet=false,instant=false,room=null,keepVoice=false,fortsetzen=null,rundeBis=0,station=false,loops=null,resume=null}={}){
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
    attention.until=attention.weight=0;attention.tap=-10;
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
      if(Number.isFinite(fortsetzen))state.t=resume?fortsetzen:M.clamp(fortsetzen,0,duration-.001);
      else if(media.matches)state.t=duration*.55;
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
  function nextDaily(firstRoom=null){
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
  function voicePhase(phase){
    const ids={listening:'zuhoeren',processing:'denken',responding:'antworten',done:'erledigt',failed:'unklar'};
    if(phase==='idle'){
      if(!voice)return;
      const back=voice;voice=null;
      if(back.auto&&today.night&&Date.now()>=nightGrace&&!back.asleep){resumeRoutine();return;}
      if(!festive&&M.activities[back.id].fest){start('ruhen',{auto:back.auto});return;}
      if(back.asleep){if(back.auto)nextDaily();else start('strecken',{room:'schlafzimmer'});}
      else start(back.id,{auto:back.auto,room:back.room,target:back.target,quiet:true,fortsetzen:back.elapsed,resume:back});
      return;
    }
    if(!ids[phase]||voice?.phase===phase)return;
    if(!voice&&query.has('display')&&query.has('live'))liveStatus();
    const back=voice||{id:state.id,room:state.room,auto:state.auto,asleep:sleeping(),
      elapsed:state.trip?null:state.t,hold:state.hold,chime:state.chime,paused:state.paused,
      target:state.trip?[state.trip.tx,state.trip.ty]:[state.x,state.y]};
    const speak=()=>{
      voice=back;back.phase=phase;
      start(ids[phase],{quiet:phase!=='listening',keepVoice:true});
    };
    if(!voice&&back.asleep&&phase==='listening'){
      wake(speak);voice=back;back.phase=phase;
    }else speak();
  }
  function previewConversation(){
    if(voice)voicePhase('idle');
    voicePhase('listening');caption('Ich höre zu.');
    // The preview has timed phases. The Echo sends its own phase changes.
    const demoListen=sleeping()||afterWake?3000:1600;
    demoTimer=setTimeout(()=>{
      voicePhase('processing');caption('Einen Moment …');
      demoTimer=setTimeout(()=>{
        const line='Ich bin da. Schön, dass du da bist!';
        voicePhase('responding');caption(line);
        const finish=()=>{clearTimeout(demoTimer);voicePhase('done');caption('Gespräch beendet');demoTimer=setTimeout(()=>voicePhase('idle'),1500);};
        const synth=window.speechSynthesis,local=sound&&synth?.getVoices().find(v=>v.localService&&/^de(?:-|_)/i.test(v.lang));
        if(local){speech=new SpeechSynthesisUtterance(line);speech.voice=local;speech.lang=local.lang;
          speech.onend=speech.onerror=finish;demoTimer=setTimeout(finish,8000);synth.speak(speech);}
        else demoTimer=setTimeout(finish,2500);
      },1150);
    },demoListen);
  }
  for(const [room,info] of Object.entries(rooms)){
    const b=document.createElement('button');b.type='button';
    const img=document.createElement('img');img.src='assets/haus/'+room+'-klein.webp';img.alt='';img.width=200;img.height=100;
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
  const demo=document.createElement('button');demo.type='button';demo.textContent='Gespräch vorspielen';
  demo.addEventListener('click',previewConversation);el('assist').prepend(demo);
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
  el('auto').addEventListener('click',()=>{if(state.auto){stopTour();state.auto=false;status();publish();}else resumeRoutine();});
  function reveal(){
    if(!document.body.classList.contains('immersive'))return;
    document.body.classList.add('show-tools');clearTimeout(hideTimeout);
    hideTimeout=setTimeout(()=>document.body.classList.remove('show-tools'),3500);
  }
  function display(on){
    document.body.classList.toggle('immersive',on);
    if(on)canvas.focus({preventScroll:true});else el('display').focus({preventScroll:true});
  }
  el('display').addEventListener('click',()=>{display(true);reveal();});el('back').addEventListener('click',()=>display(false));
  function notice(x,y,tap){
    if(voice||sleeping()||state.paused||state.trip||media.matches)return;
    if(!attention.weight){attention.x=x;attention.y=y;}
    attention.tx=x;attention.ty=y;attention.until=state.clock+(tap?1.65:.85);
    if(tap&&state.clock-attention.tap>.42)attention.tap=state.clock;
  }
  canvas.addEventListener('pointermove',e=>{
    reveal();
    if(e.pointerType==='mouse'&&state.id==='ruhen'){
      const box=canvas.getBoundingClientRect();
      notice((e.clientX-box.left)*960/box.width,(e.clientY-box.top)*480/box.height,false);
    }
  });
  canvas.addEventListener('pointerdown',e=>{
    reveal();const box=canvas.getBoundingClientRect(),x=(e.clientX-box.left)*960/box.width,y=(e.clientY-box.top)*480/box.height;
    if(sleeping()&&Math.abs(x-state.x)<100&&y>=state.y-159&&y<=state.y+16){wake(null,true);return;}
    const room=rooms[state.room],stations=festive?[...F.scenes[state.room].stations,...room.stations]:room.stations;
    const hit=stations.find(([,cx,cy,rx,ry,shape])=>shape==='rect'?
      Math.abs(x-cx)<=rx&&Math.abs(y-cy)<=ry:Math.hypot((x-cx)/rx,(y-cy)/ry)<=1);
    if(hit){choose(hit[0],state.room,null,true);return;}
    const v=current(),s=depth(v.y),pose=visiblePose(v);
    if(!state.trip&&Math.hypot((x-v.x)/s-pose.dx,(y-v.y)/s+pose.lift+95)<92)notice(x,y,true);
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
  window.MochiZimmer={spiele:start,zeichne:drawRoom,status:snapshot,liveStatus,returnToVisit,gespraech:voicePhase,wecken:()=>wake(null,true),
    nachWeckruf:auto=>{nap.until=0;save('mittag',nap);nightGrace=Date.now()+45000;
      start('aufwachen',{auto,room:'schlafzimmer',target:[474,312],instant:true});
      afterWake=()=>start('strecken',{auto,room:'schlafzimmer'});if(media.matches)sceneTimer=setTimeout(finishWake,900);},
    wetter:data=>{window.MochiHimmel.update(data);status();paint();}};
  status();
  M.actorReady.then(()=>{loaded=true;paint();status();syncFrames();publish();}).catch(e=>{caption(e.message);el('status').textContent=e.message;});
  M.ready.then(()=>{if(state.paused)paint();}).catch(()=>{});
})();
