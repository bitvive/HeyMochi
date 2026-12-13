/* Each pose is relative to the ground directly below Mochi. Times are seconds. */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const wave = v => Math.sin(TAU * v);
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = v => { const x = clamp(v); return x * x * (3 - 2 * x); };
  function keys(t, points) {
    for (let i = 1; i < points.length; i++) {
      const [a, u] = points[i-1], [b, v] = points[i];
      if (t <= b) return u + (v-u)*ease((t-a)/(b-a));
    }
    return points[points.length-1][1];
  }
  function blink(t, center, width = .20) {
    return ease(Math.abs(t-center)/(width*.5));
  }
  const hopScale=[[0,1],[.14,.875],[.245,1.115],[.45,1.005],[.705,1.075],[.79,.835],[.91,1.028],[1,1]];
  function hop(t) {
    const air = clamp((t-.17)/.565);
    return {
      // Move most of the distance in free flight. Smooth the contact at both ends.
      progress: .68*air+.32*ease(air),
      lift: 4*air*(1-air),
      stretch: keys(t,hopScale)
    };
  }
  // Coordinates use the Echo Show 5's 960 × 480 room.
  const activities = {
    ruhen:     { label:'Ruhen', group:'Alltag', duration:5.2, spot:[480,410] },
    huepfen:   { label:'Umherhüpfen', group:'Alltag', duration:3.2, spot:[405,428] },
    schnee:    { label:'Schnee schauen', group:'Alltag', duration:5.8, spot:[402,339] },
    tee:       { label:'Tee trinken', group:'Alltag', duration:5.0, spot:[719,414] },
    lesen:     { label:'Lesen', group:'Alltag', duration:5.6, spot:[252,415] },
    schlafen:  { label:'Schlafen', group:'Alltag', duration:5.4, spot:[139,372] },
    baden:     { label:'Im Ofuro baden', group:'Alltag', duration:8, spot:[649,312] },
    strecken:  { label:'Sich strecken', group:'Alltag', duration:5, spot:[474,312] },
    waesche:   { label:'Wäsche falten', group:'Alltag', duration:6, spot:[548,386] },
    polieren:  { label:'Auto putzen', group:'Alltag', duration:7, spot:[420,371] },
    kochen:    { label:'Gemüsesuppe kochen', group:'Alltag', duration:15, spot:[347,355] },
    ruehren:   { label:'Suppe umrühren', group:'Alltag', duration:5, spot:[636,354] },
    origami:   { label:'Papierflieger falten', group:'Alltag', duration:8, spot:[495,428] },
    yuzu:      { label:'Yuzu anstupsen', group:'Alltag', duration:6, spot:[649,312] },
    socken:    { label:'Socken sortieren', group:'Alltag', duration:7, spot:[590,386] },
    sterne:    { label:'Den Himmel betrachten', group:'Alltag', duration:7, spot:[280,365] },
    mittagsschlaf:{label:'Mittagsschlaf', group:'Alltag', duration:6, spot:[474,312] },
    aufwachen: { label:'Verschlafen blinzeln', group:'Reaktion', duration:2.2 },
    zuhoeren:  { label:'Zuhören', group:'Assistenz', duration:3.6 },
    denken:    { label:'Nachdenken', group:'Assistenz', duration:4.2 },
    antworten: { label:'Antworten', group:'Assistenz', duration:3.4 },
    licht:     { label:'Licht schalten', group:'Assistenz', duration:3.6, spot:[740,405] },
    timer:     { label:'Timer klingelt', group:'Assistenz', duration:3.2 },
    erledigt:  { label:'Erledigt', group:'Assistenz', duration:2.8 },
    unklar:    { label:'Nachfragen', group:'Assistenz', duration:3.0 },
    notieren:  { label:'Aufgabe notieren', group:'Planung', duration:3.2 },
    abhaken:   { label:'Aufgabe abhaken', group:'Planung', duration:2.8 },
    kalender:  { label:'Terminerinnerung', group:'Planung', duration:3.6 }
  };
  const assets = {};
  const files = {body:'koerper',left:'auge-links',right:'auge-rechts',tea:'teeschale',
    book:'buch',cushion:'kissen',table:'teetisch'};
  function loadAsset(img,file,ready,failed) {
    const url='assets/haus/'+file+'.webp';
    let attempt=0;
    function loaded(){
      img.onload=img.onerror=null;
      ready?.();
    }
    function retry(){
      img.onerror=null;
      if(++attempt>2){
        img.onload=null;
        failed?.(new Error('Bild konnte nicht geladen werden: '+url));
        return;
      }
      setTimeout(()=>{
        // A room switch reuses the same element. Never replace a newer room.
        if(img.onload!==loaded)return;
        img.onerror=retry;
        img.src=url+'?versuch='+attempt;
      },300*attempt);
    }
    img.onload=loaded;img.onerror=retry;
    // The first background may already have loaded or failed before defer.
    if(img.src&&img.getAttribute('src')===url){
      if(img.complete){if(img.naturalWidth)loaded();else retry();}
    }else img.src=url;
  }
  function loadImage(name) {
    return new Promise((resolve,reject)=>{
      const img=new Image();
      loadAsset(img,files[name],()=>{assets[name]=img;resolve();},reject);
    });
  }
  const actorReady=Promise.all(['body','left','right'].map(loadImage));
  const propsReady=Promise.allSettled(['tea','book','cushion','table'].map(loadImage));
  const ready=Promise.all([actorReady,propsReady]);
  function pose(id, time) {
    const t=time%activities[id].duration, p=t/activities[id].duration;
    const a={dx:0, lift:0, stretch:1+.012*wave(p), angle:0, gazeX:0, gazeY:0,
      eyeH:1, eyeW:1, asym:0, lids:1, happy:false, cup:0, page:0, sparkle:0, signal:0};
    if(activities[id].pose){activities[id].pose(a,p);return a;}
    switch(id){
      case 'ruhen': {
        // A short glance, a longer fixation, then a look back. Breathing,
        // head movement and the occasional double blink run on different clocks.
        const beat=time%13.7;
        const look=keys(beat,[[0,0],[1.3,0],[1.52,6],[3.3,6],[3.54,1],[6,1],[6.22,-7],
          [8.52,-7],[8.72,-3],[10.4,-3],[10.62,3],[12.52,3],[12.86,0]]);
        a.gazeX=look+.8*wave(time/4.7);
        a.gazeY=2.2*wave(time/7.9)-3*ease(Math.abs(look)/7);
        a.angle=1.65*wave((time-.4)/8.6)+.65*wave(time/5.2);
        a.stretch+=.005*wave(time/3.7);
        a.lids=blink(beat,3.43,.2)*blink(beat,8.64,.18)*blink(beat,8.94,.15)*blink(beat,12.7,.22);
        break;
      }
      case 'huepfen': {
        const part=p*2, u=part%1, dir=part<1?1:-1, h=hop(u);
        a.dx=(dir>0?h.progress:1-h.progress)*88; a.lift=h.lift*(dir>0?60:34);
        a.stretch=h.stretch; a.angle=dir*h.lift*7;
        a.gazeX=dir*6*ease(u/.12)*(1-ease((u-.7)/.24));a.gazeY=-4*h.lift;
        a.lids=blink(u,.15,.13); break;
      }
      case 'schnee':
        a.angle=-6+2*wave(p); a.gazeX=keys(p,[[0,0],[.17,10],[.46,3],[.66,11],[1,0]]);
        a.gazeY=-9+3*wave(p); a.eyeH=1.05; a.lids=blink(t,4.35); break;
      case 'tee': {
        a.cup=keys(p,[[0,0],[.22,0],[.40,1],[.65,1],[.86,0],[1,0]]);
        a.dx=7*a.cup; a.angle=5*a.cup+1.4*wave(p*4)*a.cup; a.stretch-=.055*a.cup;
        a.gazeX=9*(1-a.cup); a.gazeY=8-5*a.cup; a.lids=1-a.cup; a.happy=true; break;
      }
      case 'lesen':
        a.gazeX=keys(p,[[0,-7],[.27,8],[.31,-7],[.55,8],[.62,-6],[.88,7],[1,-7]]);
        a.gazeY=8+2*wave(p); a.angle=2*wave(p); a.eyeH=.91;
        a.lids=blink(p,.605,.08); a.page=clamp((p-.52)/.22); break;
      case 'mittagsschlaf':
      case 'schlafen':
        a.lids=0; a.stretch=.84+.026*wave(p); a.angle=-5+1.6*wave(p);
        a.happy=true; break;
      case 'yuzu':
        a.dx=7*wave(p); a.angle=5+4*wave(p); a.gazeX=9; a.gazeY=5*wave(p); a.lids=blink(p,.73,.11); break;
      case 'baden':
        a.lift=3+3*wave(p*2); a.angle=2.5*wave(p); a.stretch=.91+.024*wave(p*2);
        a.happy=true; a.lids=keys(p,[[0,.95],[.14,.95],[.23,0],[.67,0],[.78,1],[1,.95]]);
        a.gazeY=-3; break;
      case 'strecken': {
        const reach=keys(p,[[0,0],[.16,-.32],[.42,1],[.55,1],[.77,-.15],[1,0]]);
        a.stretch=.94+.2*reach; a.angle=-8*reach; a.lift=4*Math.max(0,reach);
        a.happy=true; a.lids=1-ease(reach); a.gazeY=-5*reach; break;
      }
      case 'waesche':
      case 'socken':
        a.angle=4+4*wave(p*2); a.gazeX=8; a.gazeY=8+4*wave(p);
        a.stretch=1-.045*wave(p*2); a.lids=blink(p,.72,.08); break;
      case 'sterne':
        a.angle=-7+3*wave(p); a.gazeY=-10; a.gazeX=7*wave(p); a.lids=blink(p,.79,.07); break;
      case 'origami': {
        const fly=ease((p-.57)/.15)*(1-ease((p-.88)/.12));
        a.gazeY=8-18*fly; a.gazeX=8*fly; a.angle=3+6*fly;
        a.lift=12*fly; a.lids=blink(p,.45,.07); break;
      }
      case 'kochen': {
        // Keep the board clear of his eyes. The weight shifts with each chop.
        const board=ease((p-.26)/.18),pot=ease((p-.64)/.10),back=ease((p-.90)/.10);
        const chop=ease((p-.44)/.05)*(1-ease((p-.60)/.05)),strike=Math.abs(wave(p*21))*chop;
        a.dx=144*board+212*pot-356*back;
        a.gazeX=-8+16*(ease((p-.23)/.02)-ease((p-.865)/.026));
        a.gazeY=-4+4*strike-4*pot*(1-back);
        const leg=wave(board*1.5+pot*1.5+back*2);
        a.lift=19*leg*leg;a.angle=3*leg+4*chop+2*strike;
        a.stretch+=.038*leg*leg-.038*(chop-strike);
        a.lids=blink(p,.24,.014)*blink(p,.56,.014)*blink(p,.872,.015);break;
      }
      case 'ruehren':
        a.angle=4+3*wave(p*3); a.gazeX=9; a.gazeY=-8+3*wave(p*3); a.lids=blink(p,.85,.06); break;
      case 'aufwachen':
        a.stretch=keys(p,[[0,.84],[.28,.88],[.50,.97],[.75,.94],[1,1]]);
        a.lids=keys(p,[[0,0],[.20,.32],[.34,.12],[.45,.54],[.74,.44],[1,.96]]);
        a.asym=.23*Math.sin(Math.PI*p); a.angle=-5+5*ease(p); a.gazeX=-6*Math.sin(Math.PI*p); break;
      case 'polieren': {
        const rub=ease(p/.12)*(1-ease((p-.64)/.12));
        const bounce=hop(clamp((p-.72)/.28));
        a.dx=(7+6*wave(p*5))*rub; a.angle=(6+4*wave(p*5))*rub;
        a.stretch=bounce.stretch-.032*rub; a.lift=24*bounce.lift;
        a.gazeX=9; a.gazeY=-6+3*wave(p*5)*rub;
        a.happy=true; a.lids=(1-bounce.lift)*blink(p,.19,.04); break;
      }
      case 'zuhoeren':
        a.angle=keys(p,[[0,0],[.075,-9],[.13,-6],[.58,-7],[.8,-2],[1,0]]);
        a.stretch=1+.045*Math.sin(Math.PI*p)+.032*wave(p*2);
        a.eyeH=1.10; a.eyeW=1.05;
        a.gazeY=-2; a.lids=blink(p,.84,.058); break;
      case 'denken':
        a.angle=-4+4*wave(p); a.gazeX=keys(p,[[0,0],[.2,-9],[.52,-8],[.66,8],[.87,8],[1,0]]);
        a.gazeY=-6; a.eyeH=.88; a.asym=.14*Math.sin(Math.PI*p); a.lids=blink(p,.57,.07); break;
      case 'antworten':
        a.syllable=(.5+.5*wave(p*11+.13*wave(p*3)))*(.55+.45*wave(p*2));
        a.stretch=1+.023*wave(p*3)+.013*wave(p*5)+.028*a.syllable;
        a.angle=2.2*wave(p*2)+.55*wave(p*5);
        a.gazeY=2*wave(p*3); a.eyeH=1+.055*wave(p*3); a.lids=blink(p,.76,.065); break;
      case 'unklar':
        a.angle=-9+2*wave(p); a.gazeY=4; a.asym=.14; a.lids=blink(p,.72,.10); break;
      case 'licht':
        a.gazeX=9*Math.sin(Math.PI*p); a.gazeY=-8*Math.sin(Math.PI*p);
        a.angle=6*Math.sin(Math.PI*p); a.signal=keys(p,[[0,0],[.21,0],[.35,1],[.55,1],[.93,0],[1,0]]);
        a.lids=blink(p,.62,.09); break;
      case 'timer':
        a.signal=.5-.5*Math.cos(p*TAU*3); a.angle=wave(p*9)*a.signal*6;
        a.lift=9*a.signal; a.gazeX=-8; a.eyeH=1+.09*a.signal;
        a.lids=blink(p,.85,.075); break;
      case 'notieren':
        a.gazeX=8; a.gazeY=8+2*wave(p*3); a.angle=5+2*wave(p*3);
        a.lids=blink(p,.88,.08); break;
      case 'kalender':
        a.angle=4*wave(p); a.lift=4*(1-Math.cos(TAU*p));
        a.gazeX=keys(p,[[0,0],[.22,8],[.53,8],[.7,0],[1,0]]);
        a.lids=blink(p,.78,.08); break;
      case 'abhaken':
      case 'erledigt': {
        const u=clamp((p-.1)/.60), h=hop(u);
        a.lift=55*h.lift; a.stretch=h.stretch; a.angle=-6*h.lift;
        a.lids=keys(p,[[0,1],[.19,1],[.32,0],[.64,0],[.76,1],[1,1]]);
        a.happy=true; a.sparkle=Math.sin(Math.PI*clamp((p-.26)/.53)); break;
      }
    }
    return a;
  }
  function eye(c, img, x, y, openness, a) {
    c.save(); c.translate(x+a.gazeX, y+a.gazeY+12*(1-openness));
    // Narrow the painted iris into the lid instead of swapping it for a line.
    const ink=1-ease((openness-.065)/.19);
    const alpha=c.globalAlpha;
    if(ink<1){
      c.globalAlpha=alpha*(1-ink);
      const w=54*a.eyeW, h=54*openness;
      c.drawImage(img,-w/2,-h/2,w,h);
    }
    if(ink>0){
      c.globalAlpha=alpha*ink;
      const curve=5-16*Number(a.happy), blend=1-clamp(openness/.22);
      c.strokeStyle='#141019'; c.lineCap='round'; c.lineWidth=3.0+1.1*blend;
      c.beginPath(); c.moveTo(-20,1); c.quadraticCurveTo(0,curve*blend,20,1); c.stroke();
    }
    c.restore();
  }
  function object(c, img, x, y, width, opacity=1) {
    if(!img)return;
    const h=width*img.height/img.width;
    c.save(); c.globalAlpha*=opacity; c.drawImage(img,x-width/2,y-h,width,h); c.restore();
  }
  function glint(c,x,y,size,opacity) {
    c.save(); c.translate(x,y); c.scale(size,size); c.globalAlpha*=opacity;
    c.fillStyle='#ffdf8a'; c.strokeStyle='#ac794b'; c.lineWidth=.10;
    c.beginPath(); c.moveTo(0,-1); c.quadraticCurveTo(.12,-.15,.85,0);
    c.quadraticCurveTo(.14,.12,0,1); c.quadraticCurveTo(-.12,.13,-.85,0);
    c.quadraticCurveTo(-.14,-.12,0,-1); c.fill(); c.stroke(); c.restore();
  }
  function steam(c,x,y,t) {
    const opacity=c.globalAlpha;
    c.save(); c.strokeStyle='#fff7e2'; c.lineWidth=2; c.lineCap='round';
    for(let i=0;i<2;i++){
      const u=(t/2+i*.5)%1, yy=y-20*u;
      c.globalAlpha=opacity*.7*Math.sin(Math.PI*u); c.beginPath(); c.moveTo(x+i*7,yy);
      c.bezierCurveTo(x-7+i*7,yy-5,x+6+i*7,yy-10,x+1+i*7,yy-15); c.stroke();
    } c.restore();
  }
  function clock(c,x,y,t,a) {
    c.save(); c.translate(x,y); c.rotate(.13*wave(t*6)*a.signal);
    c.strokeStyle='#4f525f'; c.lineWidth=3; c.fillStyle='#dca363';
    c.beginPath(); c.arc(0,-16,16,0,TAU); c.fill(); c.stroke();
    c.fillStyle='#f9ebce'; c.beginPath(); c.arc(0,-16,12,0,TAU); c.fill();
    c.lineWidth=2; c.lineCap='round'; c.beginPath(); c.moveTo(0,-24); c.lineTo(0,-16); c.lineTo(6,-13); c.stroke();
    c.beginPath(); c.moveTo(-10,-3); c.lineTo(-12,1); c.moveTo(10,-3); c.lineTo(12,1); c.stroke();
    c.fillStyle='#e7b266'; for(const s of [-1,1]){
      c.save(); c.translate(12*s,-29); c.rotate(.5*s);
      c.beginPath(); c.ellipse(0,0,6,3,0,0,TAU); c.fill(); c.stroke(); c.restore();
    } c.restore();
  }
  function teaTable(c,t,lift=0) {
    object(c,assets.table,99,10,126);
    const x=99-64*lift, y=-29-24*lift-8*Math.sin(lift*Math.PI);
    c.save();c.translate(x,y);c.rotate(-.16*lift);
    object(c,assets.tea,0,0,49); steam(c,-4,-53,t);c.restore();
  }
  function sleepLetters(c,p) {
    c.save(); c.textAlign='center'; c.lineJoin='round';
    for(let i=0;i<3;i++){
      const u=(p+i/3)%1;
      c.save(); c.translate(48+48*u+4*wave(u),-150-70*u); c.rotate(.10+.12*wave(u));
      c.globalAlpha*=.92*Math.pow(Math.sin(Math.PI*u),.65);
      c.scale((13+14*u)/24,(13+14*u)/24);
      c.font='bold 24px Georgia, serif';
      c.strokeStyle='#514356'; c.lineWidth=2.8; c.fillStyle='#ffedcd';
      const letter=i===1?'z':'Z'; c.strokeText(letter,0,0); c.fillText(letter,0,0);
      c.restore();
    }
    c.restore();
  }
  function planner(c,id,p) {
    const calendar=id==='kalender';
    c.save(); c.translate(83,-43+(calendar?2*wave(p):0)); c.rotate(calendar?.05*wave(p):-.09);
    c.lineJoin='round'; c.lineCap='round'; c.lineWidth=2.5;
    c.strokeStyle='#685047'; c.fillStyle='#fff0ce';
    c.beginPath(); c.roundRect(-29,-28,58,56,6); c.fill(); c.stroke();
    c.fillStyle=calendar?'#ad594c':'#63857a'; c.fillRect(-27,-24,54,10);
    for(const x of [-16,16]){c.beginPath(); c.moveTo(x,-31); c.lineTo(x,-22); c.stroke();}
    if(calendar){
      for(let row=0;row<2;row++)for(let col=0;col<3;col++){
        c.fillStyle=row===0&&col===1?'#bd6353':'#d6b98e';
        c.fillRect(-19+15*col,-6+14*row,8,7);
      }
      glint(c,2,-3,5+2*wave(p),.95);
    }else{
      c.strokeRect(-20,-2,11,11);
      const progress=ease((p-.18)/.47)*(1-ease((p-.88)/.12));
      c.strokeStyle='#588370'; c.lineWidth=3.5; c.beginPath();
      if(id==='abhaken'){
        c.moveTo(-21,2); c.lineTo(-21+6*clamp(progress*3),2+7*clamp(progress*3));
        if(progress>1/3)c.lineTo(-15+13*(progress*1.5-.5),9-16*(progress*1.5-.5));
      }else{
        c.moveTo(-2,3); c.lineTo(-2+22*progress,3);
      }
      c.stroke(); c.fillStyle='#cfb79a'; c.fillRect(-20,17,35,2);
      if(id==='notieren'){
        c.translate(-2+22*progress,2); c.rotate(.56);
        c.fillStyle='#dda34e'; c.fillRect(-2,-21,5,16);
        c.fillStyle='#644a43'; c.beginPath(); c.moveTo(-2,-5); c.lineTo(3,-5); c.lineTo(0,0); c.fill();
      }
    }
    c.restore();
  }
  function speechMarks(c,id,p,syllable) {
    c.save(); c.strokeStyle='#f9e3b9'; c.lineCap='round';
    const alpha=c.globalAlpha;
    for(let i=0;i<3;i++){
      const pulse=id==='antworten'?.32+.32*wave(p*7-i*.18)+.36*syllable:.5+.5*wave(p-i*.18);
      c.globalAlpha=alpha*(.5+.45*pulse);
      const x=88+i*9, y=-135-i*2;
      c.beginPath(); c.moveTo(x,y); c.lineTo(x,y-5-pulse*(id==='antworten'?17:8));
      c.lineWidth=6; c.strokeStyle='#796050'; c.stroke();
      c.lineWidth=3; c.strokeStyle='#ffe9b9'; c.stroke();
    }
    c.restore();
  }
  function actor(c,id,time,movement={},a=pose(id,time)) {
    const lift=a.lift+(movement.lift||0);
    const sy=a.stretch*(movement.stretch||1);
    const sx=1/Math.sqrt(sy);
    const propVisibility=movement.propVisibility??1;
    const onCushion=id==='schlafen' && !movement.onFuton;
    if(onCushion)object(c,assets.cushion,0,6,180);
    const padding=movement.padding??(onCushion?14:0);
    c.save(); c.translate(a.dx,-lift-padding); c.rotate((a.angle+(movement.angle||0))*Math.PI/180);
    c.scale(sx,sy);
    c.drawImage(assets.body,-100,-186.7,200,186.7);
    eye(c,assets.left,-39.1,-124.4,a.lids*(a.eyeH+a.asym),a);
    eye(c,assets.right,39.7,-124.4,a.lids*(a.eyeH-a.asym),a);
    c.restore();
    if(propVisibility>0)accessory(c,id,time,a,propVisibility,movement.clock);
  }
  function accessory(c,id,time,a,opacity,clockTime) {
    c.save(); c.globalAlpha*=opacity;
    const p=(time%activities[id].duration)/activities[id].duration;
    if(id==='tee'){
      teaTable(c,clockTime??time,a.cup);
    }else if(id==='schlafen'||id==='mittagsschlaf'){
      sleepLetters(c,p);
    }else if(id==='antworten'||id==='zuhoeren'){
      speechMarks(c,id,p,a.syllable);
    }else if(activities[id].group==='Planung'){
      planner(c,id,p);
    }else if(id==='lesen'){
      object(c,assets.book,12,10,124);
      if(a.page>0 && a.page<1){
        const edge=12+49*Math.cos(Math.PI*a.page), top=28*Math.sin(Math.PI*a.page);
        c.globalAlpha*=ease(a.page*9)*ease((1-a.page)*9);
        c.fillStyle='#f1d8ae'; c.strokeStyle='#9e7958'; c.lineWidth=.9;
        c.beginPath(); c.moveTo(12,1); c.quadraticCurveTo((12+edge)/2,-7-top,edge,-5-top);
        c.lineTo(edge-4,-23-top*.77); c.quadraticCurveTo((12+edge)/2,-23-top*.6,12,-20); c.closePath(); c.fill(); c.stroke();
      }
    }else if(id==='timer')clock(c,-107,2,time,a);
    else if(id==='erledigt' && a.sparkle>.01){
      glint(c,111,-128-a.sparkle*19,9*a.sparkle,a.sparkle);
      glint(c,-95,-169-a.sparkle*18,6*a.sparkle,a.sparkle);
    }else if(id==='licht' && a.signal>.01)glint(c,106,-140,9*a.signal,a.signal);
    c.restore();
  }
  function restingProp(c,id,t,cup=0) {
    if(id==='schlafen')object(c,assets.cushion,0,6,180);
    if(id==='lesen')object(c,assets.book,12,10,124);
    if(id==='tee')teaTable(c,t,cup);
  }
  window.Mochi = {activities,ready,actorReady,loadAsset,pose,hop,actor,accessory,restingProp,ease,clamp};
})();
