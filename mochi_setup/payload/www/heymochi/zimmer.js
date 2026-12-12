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
  let today=localDay(), nap=stored('mittag',{}), bag=[], nightGrace=0, voice=null, afterWake=null;
  const season=()=>query.get('fest')==='an'||(query.get('fest')!=='aus'&&F.inSeason(today.day));
  let festive=season(), tourUntil=0, tourBag=[], frozenAt=0;
  function decorate(){
    const scene=F.scenes[state.room];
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
  function stopTour(){tourUntil=frozenAt=0;tourBag=[];}
  function tourStatus(){
    const active=!!tourUntil;
    const disabled=!!voice||(!active&&(today.night||sleeping()));
    const remaining=Math.ceil((tourUntil-(frozenAt||Date.now()))/60000);
    const label=active?'Runde beenden · '+Math.max(1,remaining)+' Min.':'Weihnachtsrunde · 30 Min.';
    for(const button of [el('tour'),el('tour-display')]){
      button.disabled=disabled;
      button.setAttribute('aria-pressed',String(active));
      if(button.textContent!==label)button.textContent=label;
    }
  }
  function freezeTour(){
    if(!tourUntil)return;
    if(state.paused&&!frozenAt)frozenAt=Date.now();
    if(!state.paused&&frozenAt){tourUntil+=Date.now()-frozenAt;frozenAt=0;}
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
  function stopSpeech(){
    if(!speech)return;
    speech.onend=speech.onerror=null; speech=null; window.speechSynthesis.cancel();
  }
  function caption(message=''){el('caption').textContent=message;el('caption').hidden=!message;}
  function stopSequence(keepDemo=false){clearTimeout(sceneTimer);if(!keepDemo)clearTimeout(demoTimer);stopSpeech();stopSound();caption();}
  function sleeping(){return state.id==='mittagsschlaf'||state.id==='schlafen';}
  const depth=y=>.67+M.clamp((y-315)/147)*.32;
  const furniture=['schlafen','tee','lesen'];
  const shade=document.createElement('canvas');
  shade.width=216;shade.height=32;
  const sc=shade.getContext('2d');sc.translate(108,16);sc.scale(1,.14);
  const grad=sc.createRadialGradient(0,0,0,0,0,108);
  grad.addColorStop(0,'rgba(63,39,45,.4)');grad.addColorStop(.52,'rgba(69,43,43,.19)');grad.addColorStop(1,'rgba(65,40,44,0)');
  sc.fillStyle=grad;sc.fillRect(-108,-108,216,216);
  function drawProp(ctx,id,time){
    const [x,y]=M.activities[id].spot,s=depth(y);
    ctx.save();ctx.translate(x,y);ctx.scale(s,s);M.restingProp(ctx,id,time);ctx.restore();
  }
  function drawRoom(ctx,id,t,pos,ambientTime,move={},room=state.room,pose=M.pose(id,t)){
    const home=room==='winterstube',tub=['baden','yuzu','lichterschiff','schneeblasen'].includes(id), s=depth(pos.y);
    window.MochiHimmel.paint(ctx,room,ambientTime);
    if(room==='bad')H.bath(ctx,ambientTime);
    const p=(t%M.activities[id].duration)/M.activities[id].duration;
    if(festive)F.background(ctx,room,ambientTime,id,p);
    if(id==='kochen')window.MochiDinge.fridge(ctx,p,background);
    if(id==='licht'){
      ctx.fillStyle='rgba(23,28,58,'+(.34*(1-pose.signal))+')';ctx.fillRect(0,0,960,480);
      const glow=ctx.createRadialGradient(922,196,3,922,196,115);
      glow.addColorStop(0,'rgba(255,215,132,'+(.2*pose.signal)+')');glow.addColorStop(1,'rgba(255,197,110,0)');
      ctx.fillStyle=glow;ctx.fillRect(800,70,160,265);
    }
    if(home)for(const prop of furniture)if(prop!==id&&M.activities[prop].spot[1]<=pos.y)drawProp(ctx,prop,ambientTime);
    ctx.save();
    if(tub)H.clipBath(ctx);
    else {
      const w=216*s*(1-M.clamp(((move.lift||0)+pose.lift)/165)*.47);
      ctx.drawImage(shade,pos.x+pose.dx*s-w/2,pos.y-15*s,w,32*s);
    }
    ctx.translate(pos.x,pos.y);ctx.scale(s,s);M.actor(ctx,id,t,{...move,onFuton:room==='schlafzimmer'},pose);ctx.restore();
    if(home)for(const prop of furniture)if(prop!==id&&M.activities[prop].spot[1]>pos.y)drawProp(ctx,prop,ambientTime);
    if(tub)H.ripples(ctx,t);
    if(id==='waesche')H.laundry(ctx,p);
    if(id==='polieren')H.polish(ctx,p);
    window.MochiDinge[id]?.(ctx,p,background);
    if(festive)F.foreground(ctx,id,p,pose,s);
  }
  function current(){
    if(!state.trip)return {id:state.id,time:state.t,x:state.x,y:state.y,move:{}};
    const q=state.trip, units=M.clamp(q.elapsed/q.duration)*q.count;
    const step=Math.min(q.count-1,Math.floor(units)),h=M.hop(units-step), p=(step+h.progress)/q.count;
    return {id:'ruhen',time:state.clock,x:q.x+(q.tx-q.x)*p,y:q.y+(q.ty-q.y)*p,
      move:{lift:h.lift*q.height,stretch:h.stretch,angle:Math.sign(q.tx-q.x)*h.lift*5}};
  }
  const blends=['angle','stretch','lift','gazeX','gazeY','lids','eyeH','eyeW','asym'];
  function visiblePose(v){
    const a=M.pose(v.id,v.time);
    if(state.blend){
      const f=M.ease(state.blend.age/.34);
      for(const field of blends)a[field]=state.blend.pose[field]*(1-f)+a[field]*f;
    }
    return a;
  }
  let loaded=false, raf=0, timer=0, lastTime=null, nextPaint=0, hideTimeout;
  function paint(){
    if(!loaded)return;
    c.clearRect(0,0,960,480);const v=current();
    drawRoom(c,v.id,v.time,v,state.clock,v.move,state.room,visiblePose(v));
  }
  function syncFrames(){
    if(!loaded||document.hidden||state.paused){
      cancelAnimationFrame(raf);clearTimeout(timer);raf=timer=0;lastTime=null;nextPaint=0;return;
    }
    if(!raf&&!timer)raf=requestAnimationFrame(tick);
  }
  function tick(now){
    raf=0;if(state.paused||document.hidden){lastTime=null;return;}
    if(now<nextPaint-.8){raf=requestAnimationFrame(tick);return;}
    const dt=lastTime===null?0:Math.min((now-lastTime)/1000,.18);lastTime=now;
    advance(dt);paint();
    // Schedule just one outstanding paint. Sleeping eyes only need eight frames a second.
    if(!raf&&!timer&&!state.paused){
      const interval=sleeping()&&!state.trip?125:1000/30;
      nextPaint=(now-nextPaint<interval?nextPaint:now)+interval;
      timer=setTimeout(()=>{timer=0;syncFrames();},Math.max(0,nextPaint-performance.now()));
    }
  }
  function status(){
    freezeTour();tourStatus();
    const label=state.id==='mittagsschlaf'?'Mittagsschlaf bis '+dayClock.format(new Date(nap.until)).slice(-5)+' Uhr':
      today.night&&state.auto&&state.id==='schlafen'?'Nachtruhe bis 7 Uhr':M.activities[state.id].label;
    frame.classList.toggle('night',state.auto&&today.night&&sleeping());
    el('status').textContent=state.trip?'Mochi ist unterwegs':label+(state.paused?' · pausiert':'');
    el('wake').hidden=!sleeping();el('auto').setAttribute('aria-pressed',String(state.auto));
    el('pause').setAttribute('aria-pressed',String(state.paused));el('pause').textContent=state.paused?'Weiter':'Pause';
    for(const [id,b] of buttons){
      b.hidden=M.activities[id].group==='Alltag'&&(!rooms[state.room].actions.includes(id)||(!festive&&!!M.activities[id].fest));
      b.setAttribute('aria-pressed',String(id===state.id));
    }
    for(const [room,b] of roomButtons)b.setAttribute('aria-pressed',String(room===state.room));
    el('hint').textContent=rooms[state.room].hint+(festive?' '+F.scenes[state.room].hint:'');
    const sky=window.MochiHimmel.current();el('weather').textContent=sky.label;el('weather').title=sky.source;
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
  function start(id,{auto=false,target=null,quiet=false,instant=false,room=null,keepVoice=false,fortsetzen=null,rundeBis=0,station=false}={}){
    if(!Object.hasOwn(M.activities,id)||room&&!Object.hasOwn(rooms,room))return false;
    const activity=M.activities[id];
    if(activity.fest&&(!festive||room&&room!==activity.room))return false;
    if(!keepVoice&&(!auto||id==='schlafen'||id==='mittagsschlaf'))stopTour();
    // A native conversation may reopen the browser in a new page.
    if(auto&&festive&&!today.night&&rundeBis>Date.now()&&rundeBis<=Date.now()+1800000)tourUntil=rundeBis;
    stopSequence(keepVoice);if(!keepVoice)voice=null;afterWake=null;
    if(state.id==='mittagsschlaf'&&id!=='mittagsschlaf'&&nap.until){nap.until=0;save('mittag',nap);}
    if(id==='mittagsschlaf'&&nap.until<=Date.now()){
      nap.until=Date.now()+(30+Math.floor(Math.random()*31))*60000;nap.taken=true;save('mittag',nap);
    }
    const v=current(),pre=visiblePose(v), dest=room||roomFor(id), changed=dest!==state.room;
    state.x=v.x+pre.dx*depth(v.y);state.y=v.y;pre.lift+=(v.move.lift||0);pre.angle+=(v.move.angle||0);
    state.blend=instant||changed||media.matches?null:{pose:pre,age:0};
    state.trip=null;state.t=0;state.id=id;state.auto=auto;state.room=dest;state.paused=media.matches;
    if(changed){
      decorate();background.src='assets/haus/'+dest+'.webp';
      state.x=322;state.y=399;
      frame.classList.toggle('arriving',!background.complete);
    }
    const spot=target||spotFor(id,dest)||[state.x,state.y];
    const distance=Math.hypot(spot[0]-state.x,spot[1]-state.y), duration=M.activities[id].duration;
    state.chime=station||!auto;
    state.hold=duration*(activity.fest?1:1+Math.floor(Math.random()*3));
    if(instant||media.matches||distance<=9||fortsetzen!==null){
      [state.x,state.y]=spot;
      if(Number.isFinite(fortsetzen))state.t=M.clamp(fortsetzen,0,duration-.001);
      else if(media.matches)state.t=duration*.55;
    }else{
      const count=Math.ceil(distance/106);
      state.trip={x:state.x,y:state.y,tx:spot[0],ty:spot[1],count,height:Math.min(52,17+distance/count*.29),elapsed:0,duration:count*.47};
    }
    if(!quiet&&!auto)playCue(id);
    status();paint();syncFrames();publish();return true;
  }
  function shuffled(list){
    for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}
    return list;
  }
  function nextDaily(firstRoom=null){
    if(today.night&&Date.now()>=nightGrace){start('schlafen',{room:'schlafzimmer',auto:true});return;}
    if(!nap.taken&&today.minutes>=nap.at&&today.minutes<900){start('mittagsschlaf',{auto:true,room:'schlafzimmer'});return;}
    if(tourUntil){
      if(!tourBag.length){
        // Visit each room once per circuit, with a quiet everyday break between its two festive activities.
        const order=shuffled(Object.keys(rooms));
        if(firstRoom)order.unshift(...order.splice(order.indexOf(firstRoom),1));
        else if(order[0]===state.room)order.push(order.shift());
        for(const room of order){
          const actions=rooms[room].actions;
          const pair=shuffled(actions.filter(id=>M.activities[id].fest));
          if(firstRoom==='winterstube'&&room===firstRoom&&state.id!=='baumschmuck'){
            if(pair[0]!=='baumschmuck')pair.reverse();
          }else if(pair[0]===state.id)pair.reverse();
          const rest=shuffled(actions.filter(id=>!M.activities[id].fest&&!['schlafen','mittagsschlaf','ruhen'].includes(id)))[0];
          tourBag.push(...[pair[0],rest,pair[1]].map(id=>({id,room})));
        }
      }
      const next=tourBag.shift();start(next.id,{room:next.room,auto:true});return;
    }
    if(!bag.length){
      bag=shuffled(Object.keys(M.activities).filter(id=>M.activities[id].group==='Alltag'&&(festive||!M.activities[id].fest)&&!['schlafen','mittagsschlaf'].includes(id)));
      if(bag.at(-1)===state.id)[bag[0],bag[bag.length-1]]=[bag.at(-1),bag[0]];
    }
    const id=bag.pop();start(id,{auto:true,room:id==='ruhen'?'winterstube':null});
  }
  function resumeRoutine(instant=false){
    today=localDay();prepareDay();
    if(today.night&&Date.now()>=nightGrace)start('schlafen',{room:'schlafzimmer',auto:true,instant});
    else if(nap.until>Date.now())start('mittagsschlaf',{room:'schlafzimmer',auto:true,instant});
    else start(media.matches?'ruhen':'huepfen',{auto:true,room:'winterstube',instant});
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
        festive=season();bag=[];stopTour();decorate();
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
    if(state.id==='mittagsschlaf'&&Date.now()>=nap.until)
      start('strecken',{auto:state.auto,room:'schlafzimmer',quiet:true});
  }
  function advance(dt){
    state.clock+=dt;
    if(state.blend){state.blend.age+=dt;if(state.blend.age>=.34)state.blend=null;}
    if(state.trip){
      const q=state.trip;q.elapsed+=dt;
      if(q.elapsed>=q.duration){state.x=q.tx;state.y=q.ty;state.t=q.elapsed-q.duration;state.trip=null;status();publish();}
    }else{
      state.t+=dt;
      if(festive&&sound&&!today.night&&!voice&&(state.chime||tourUntil)){
        const duration=M.activities[state.id].duration;
        const note=F.chime(state.id,(state.t-dt)/duration,state.t/duration);
        if(note)playCue(note,.24);
      }
      if(state.id==='kochen'&&state.t-dt<6.85&&state.t>=6.85&&!today.night)playCue('schneidebrett',.42);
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
      else start(back.id,{auto:back.auto,room:back.room,target:back.target,quiet:true,fortsetzen:back.elapsed});
      return;
    }
    if(!ids[phase]||voice?.phase===phase)return;
    const back=voice||{id:state.id,room:state.room,auto:state.auto,asleep:sleeping(),
      elapsed:state.trip?null:state.t%M.activities[state.id].duration,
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
    b.addEventListener('click',()=>{start(info.entry,{room,auto:state.auto});reveal();});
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
  function pause(){stopSequence();state.paused=!state.paused;if(!state.paused&&afterWake&&media.matches)finishWake();status();paint();syncFrames();}
  el('pause').addEventListener('click',pause);el('wake').addEventListener('click',()=>wake(null,true));
  function toggleTour(){
    if(tourUntil){stopTour();resumeRoutine();return;}
    if(!festive||today.night||voice||sleeping())return;
    tourUntil=Date.now()+30*60000;nextDaily(state.room);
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
  canvas.addEventListener('pointermove',reveal);
  canvas.addEventListener('pointerdown',e=>{
    reveal();const box=canvas.getBoundingClientRect(),x=(e.clientX-box.left)*960/box.width,y=(e.clientY-box.top)*480/box.height;
    if(sleeping()&&Math.abs(x-state.x)<100&&y>=state.y-159&&y<=state.y+16){wake(null,true);return;}
    const room=rooms[state.room],stations=festive?[...F.scenes[state.room].stations,...room.stations]:room.stations;
    const hit=stations.find(([,cx,cy,rx,ry,shape])=>shape==='rect'?
      Math.abs(x-cx)<=rx&&Math.abs(y-cy)<=ry:Math.hypot((x-cx)/rx,(y-cy)/ry)<=1);
    if(hit)start(hit[0],{auto:state.auto,station:true});
    else if(y>=room.floor-35)start('ruhen',{auto:state.auto,target:[M.clamp(x,108,850),M.clamp(y,room.floor,455)]});
  });
  canvas.addEventListener('keydown',e=>{
    const v=current(),dx={ArrowLeft:-90,ArrowRight:90}[e.key]||0,dy={ArrowUp:-42,ArrowDown:42}[e.key]||0;
    if(dx||dy){e.preventDefault();start('ruhen',{target:[M.clamp(v.x+dx,108,850),M.clamp(v.y+dy,rooms[state.room].floor,455)]});}
    if(e.code==='Space'){e.preventDefault();pause();}
    if(e.key==='Enter'){if(sleeping())wake(null,true);else reveal();}
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('immersive'))display(false);});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){checkTime();paint();}syncFrames();});
  media.addEventListener('change',()=>{state.paused=media.matches;if(state.paused&&state.trip){state.x=state.trip.tx;state.y=state.trip.ty;state.trip=null;}
    state.blend=null;status();paint();syncFrames();});
  background.addEventListener('load',()=>{
    frame.classList.remove('arriving');
    if(loaded&&!media.matches&&!state.paused)background.animate(
      [{opacity:.65,transform:'scale(1.012)'},{opacity:1,transform:'scale(1)'}],{duration:280,easing:'ease-out'});
    paint();
  });
  background.addEventListener('error',()=>{frame.classList.remove('arriving');el('status').textContent='Zimmerbild konnte nicht geladen werden.';});
  decorate();
  if(query.has('display'))display(true);
  const initial=query.get('start');
  if(initial&&Object.hasOwn(M.activities,initial)&&(festive||!M.activities[initial].fest)&&M.activities[initial].group!=='Reaktion'&&!(today.night&&query.has('display'))){
    const daily=M.activities[initial].group==='Alltag';
    start(initial,{auto:daily,instant:true,quiet:true});
    if(!daily){
      const notice=new URLSearchParams(location.hash.slice(1)).get('text');caption(notice?.slice(0,120)||M.activities[initial].label);
      sceneTimer=setTimeout(()=>resumeRoutine(),7000);
    }
  }else if(!initial&&query.get('runde')==='30'&&festive&&!today.night&&!(nap.until>Date.now())){
    toggleTour();
  }else resumeRoutine(true);
  setInterval(checkTime,1000);
  window.MochiZimmer={spiele:start,zeichne:drawRoom,status:snapshot,gespraech:voicePhase,wecken:()=>wake(null,true),
    nachWeckruf:auto=>{nap.until=0;save('mittag',nap);nightGrace=Date.now()+45000;
      start('aufwachen',{auto,room:'schlafzimmer',target:[474,312],instant:true});
      afterWake=()=>start('strecken',{auto,room:'schlafzimmer'});if(media.matches)sceneTimer=setTimeout(finishWake,900);},
    wetter:data=>{window.MochiHimmel.update(data);status();paint();}};
  status();
  M.actorReady.then(()=>{loaded=true;paint();status();syncFrames();publish();}).catch(e=>{caption(e.message);el('status').textContent=e.message;});
  M.ready.then(()=>{if(state.paused)paint();}).catch(()=>{});
})();
