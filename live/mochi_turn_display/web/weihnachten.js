// Christmas props share the same 960 × 480 stage and floor anchors as the painted rooms.
(() => {
  'use strict';
  const {ease,clamp,hop,activities}=window.Mochi, rooms=window.MochiHaus.rooms;
  const tau=Math.PI*2, sin=Math.sin, cos=Math.cos;
  const step=(p,a,b)=>ease((p-a)/(b-a)), pulse=(p,a,b)=>sin(Math.PI*step(p,a,b));
  const mix=(a,b,u)=>a+(b-a)*u;
  const ink='#613429',cream='#fff0c8',gold='#ffd276',red='#b63230',pine='#305e50';
  function at(c,x,y,s,angle,paint){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);paint();c.restore();
  }
  function finish(c,fill,line,width){
    if(fill){c.fillStyle=fill;c.fill();}
    if(line){c.lineWidth=width;c.strokeStyle=line;c.stroke();}
  }
  // The same snowflake, bow and parcel paths occur many times per frame.
  // Only cache fixed geometry. Paths with moving coordinates are short-lived.
  const paths=new Map();
  function path(c,d,fill,line,width=1){
    let p=paths.get(d);
    if(!p){
      p=new Path2D(d);
      if(paths.size<96&&!/\.\d{4}/.test(d))paths.set(d,p);
    }
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(line){c.lineWidth=width;c.strokeStyle=line;c.stroke(p);}
  }
  function oval(c,x,y,w,h,fill,line,width=1){
    c.beginPath();c.ellipse(x,y,w,h,0,0,tau);finish(c,fill,line,width);
  }
  function box(c,x,y,w,h,r,fill,line,width=1){
    c.beginPath();c.roundRect(x,y,w,h,r);finish(c,fill,line,width);
  }
  function ramp(c,y,h,...colors){
    const g=c.createLinearGradient(0,y,0,y+h);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
  }
  let halo;
  function glow(c,x,y,r,alpha=.5){
    if(alpha<=.001)return;
    if(!halo){
      halo=document.createElement('canvas');halo.width=halo.height=144;
      const ctx=halo.getContext('2d'),g=ctx.createRadialGradient(72,72,0,72,72,72);
      g.addColorStop(0,'#fff4aa');g.addColorStop(.38,'rgba(255,174,55,.48)');g.addColorStop(1,'#ff912500');
      ctx.fillStyle=g;ctx.fillRect(0,0,144,144);
    }
    const opacity=c.globalAlpha;
    c.globalAlpha=opacity*alpha;c.drawImage(halo,x-r,y-r,2*r,2*r);c.globalAlpha=opacity;
  }
  function star(c,x,y,r,fill=gold,edge=ink,angle=0){
    c.beginPath();
    for(let i=0;i<10;i++){
      const a=i*tau/10+angle,d=i%2?r*.48:r;
      c.lineTo(x+d*sin(a),y-d*cos(a));
    }
    c.closePath();finish(c,fill,edge,Math.max(.7,r*.06));
  }
  function flake(c,x,y,r,col=cream){
    at(c,x,y,r/10,0,()=>{
      for(let i=0;i<6;i++){
        path(c,'M0 0V-10M-3 -8L0 -5L3 -8',null,col,1.65);c.rotate(tau/6);
      }
    });
  }
  function bauble(c,x,y,r,colour=red){
    box(c,x-r*.28,y-r*1.25,r*.56,r*.48,1,gold,ink,.8);
    const g=c.createRadialGradient(x-r*.35,y-r*.44,0,x,y,r);
    g.addColorStop(0,cream);g.addColorStop(.23,colour===red?'#ff7760':'#ffdf8a');
    g.addColorStop(.68,colour);g.addColorStop(1,colour===red?'#7b2125':'#b37137');
    oval(c,x,y,r,r,g,ink,.7);oval(c,x-r*.33,y-r*.45,r*.16,r*.14,'#fffada');
    path(c,`M${x-.75*r} ${y+.32*r}q${r*.75} ${r*.42} ${r*1.5} 0`,null,'#ffe9a8b8',.8);
  }
  function bow(c,x,y,s,colour=red){
    at(c,x,y,s,0,()=>{
      for(let i=0;i<2;i++){
        c.scale(-1,1);
        path(c,'M0 0Q8 9 12 23L6 19L2 24Q4 14 -2 2Z',colour,ink,1);
        path(c,'M0 -1Q19 -21 19 -8Q23 9 0 3Z',ramp(c,-13,18,'#ffb476',colour,'#8e2425'),ink,1.2);
        path(c,'M2 1Q15 -4 17 0Q12 4 2 1','#6b2222');
        path(c,'M5 -3Q11 -10 15 -10',null,'#ffcc936e',1.8);
      }
      box(c,-4,-5,9,10,3,colour,ink);oval(c,-1,-3,2,1,'#ffe2979e');
    });
  }
  function gift(c,x,y,s,colour=red,ribbon=gold,tie=1){
    at(c,x,y,s,0,()=>{
      path(c,'M-27 -34L13 -31V1L-27 -3Z',colour,ink,1.3);
      path(c,'M13 -31L28 -37V-5L13 1Z',colour,ink);
      path(c,'M13 -31L28 -37V-5L13 1Z','#38162258');
      for(let i=0;i<3;i++)for(let j=0;j<4;j++)oval(c,-22+10*j,-23+7*i+j,.95,.95,'#fff5cd90');
      path(c,'M-29 -37L-14 -42L30 -39L13 -32Z',colour,ink);
      path(c,'M-29 -37L-14 -42L30 -39L13 -32Z','#ffdaa95e');
      path(c,'M-29 -37L13 -32L30 -39V-33L13 -26L-29 -31Z',colour,ink);
      path(c,'M-28 -36L13 -31L29 -38',null,'#fff6bb70',1.6);
      if(tie>0){
        path(c,'M-11 -1V-35L6 -41L13 -40L-4 -34V0Z',ribbon,'#5d251756',.7);
        path(c,'M-23 -39L-18 -41L24 -36V-3L19 -1V-34Z',ribbon);
        bow(c,0,-38,tie*.82,ribbon);
      }
    });
  }
  function stocking(c,x,y,s,angle,col){
    at(c,x,y,s,angle,()=>{
      path(c,'M-12 0H12V34C12 47 -1 49 -20 48C-36 47 -35 29 -21 28L-12 26Z',col,ink,1.4);
      path(c,'M-23 29Q-15 35 -20 47C-35 45 -33 32 -23 29M12 30Q-3 30 3 45Q14 43 12 30',cream,ink,.8);
      path(c,'M-11 24H11M-11 9H11',null,gold,1.6);flake(c,0,16,6);
      box(c,-15,-3,30,11,3,ramp(c,-3,11,'#fff9da','#ecc493'),ink);
      path(c,'M-10 -3Q-10 -18 0 -12Q4 -6 -10 -3',null,red,2.4);
    });
  }
  function cookie(c,x,y,r,icing=1,angle=0){
    at(c,x,y,r/20,angle,()=>{
      star(c,0,2,21,'#98502b',ink);star(c,0,0,21,'#da893c',ink);
      if(icing>0){
        c.save();c.beginPath();c.rect(-22,-24,44,48*icing);c.clip();
        star(c,0,0,17,'#e19749',cream);flake(c,0,0,7);oval(c,0,0,2,2,red);c.restore();
      }
    });
  }
  function candle(c,x,y,s){
    at(c,x,y,s,0,()=>{
      box(c,-9,-23,18,24,3,ramp(c,-24,25,cream,'#e2a35a'),ink);
      oval(c,0,-22,9,3,cream,'#bf7541');path(c,'M0 -23V-28',null,ink,1.4);
      glow(c,0,-32,34,.74);path(c,'M0 -26Q-8 -30 1 -42Q9 -28 0 -26','#fffabc','#ffa648');
    });
  }
  // Also used by the offline WebP prop illustrator.
  const art={at,path,oval,box,ramp,glow,star,flake,bauble,bow,gift,stocking,cookie,candle,cream,ink,gold,red,pine};

  function inSeason(day){
    const year=Number(day.slice(0,4)),md=day.slice(5);
    // Fourth Sunday before Christmas. December 24 can itself be the fourth Advent.
    const advent=new Date(Date.UTC(year,11,24));
    advent.setUTCDate(24-advent.getUTCDay()-21);
    return md<='01-06'||day>=advent.toISOString().slice(0,10);
  }
  const scenes={
    winterstube:{
      detail:'Ein geschmückter Tannenbaum mit Geschenken steht links vom Fenster.',
      hint:'Tippe auf den Baum oder die Geschenke.',
      lights:[[214,54,38],[185,207],[243,147],[292,226],[157,178],[834,92]],
      actions:[
        ['baumschmuck','Baum schmücken',9,[389,376],[213,155,90,110]],
        ['einpacken','Geschenk einpacken',10,[450,413],[210,293,110,32]]
      ]
    },
    kueche:{
      detail:'Lebkuchenhaus, Zimtsterne und getrocknete Orangenscheiben schmücken die Küche.',
      hint:'Tippe auf das Lebkuchenhaus oder eine Orange.',
      lights:[[107,222],[144,222],[171,221],[837,61]],
      actions:[
        ['zimtsterne','Zimtsterne verzieren',11,[374,403],[135,201,60,54]],
        ['kakao','Festtagskakao rühren',9,[544,402],[588,99,30,36],[335,116,29,30],[747,107,30,30]]
      ]
    },
    bad:{
      detail:'Kerzen auf dem Hocker und ein Orangenkranz leuchten am Ofuro.',
      hint:'Tippe auf die Kerzen oder den Kranz.',
      lights:[[195,250,28],[216,239,35],[229,259,21],[273,55]],
      actions:[
        ['lichterschiff','Schwimmlichter aussetzen',10,[649,312],[211,265,50,45]],
        ['schneeblasen','Schneeblasen pusten',8,[649,312],[273,87,56,56]]
      ]
    },
    schlafzimmer:{
      detail:'Papiersterne hängen im Fenster. Im Regal steht eine Schneekugel.',
      hint:'Tippe auf die Papiersterne oder die Schneekugel.',
      lights:[[208,103,34],[289,138,56],[366,94,30],[580,167]],
      actions:[
        ['sternenlicht','Papiersterne anzünden',10,[288,371],[288,112,112,73]],
        ['schneekugel','Schneekugel schütteln',9,[460,326],[580,166,43,43]]
      ]
    },
    waschraum:{
      detail:'Gestrickte Weihnachtsstrümpfe hängen an der Leine neben einem Tannenkranz.',
      hint:'Tippe auf die Strümpfe oder die rote Schleife links.',
      lights:[[309,88],[464,110],[626,82],[812,86]],
      actions:[
        ['stiefel','Strümpfe füllen',12,[465,372],[465,116,193,44]],
        ['muetze','Zipfelmütze aufsetzen',9,[392,403],[131,69,42,38]]
      ]
    },
    simulator:{
      detail:'Über dem Simulator leuchtet eine kleine Lichterkette.',
      hint:'',lights:[[95,51],[263,52],[432,54],[603,50],[768,48],[931,50]],actions:[]
    },
    garage:{
      detail:'Auf dem Autodach sind Päckchen gestapelt. Ein Kranz ziert den Kühlergrill.',
      hint:'Tippe auf die Dachpakete oder den Kranz am Auto.',
      lights:[[106,130],[274,159],[348,139],[562,259],[758,92]],
      actions:[
        ['beladen','Geschenke verladen',10,[416,391],[746,109,91,36]],
        ['glocken','Schellen läuten',8,[425,388],[561,293,45,46]]
      ]
    }
  };
  const ids=[];
  for(const [room,scene] of Object.entries(scenes)){
    scene.stations=[];
    for(const [id,label,duration,spot,...hits] of scene.actions){
      activities[id]={label,duration,spot,group:'Alltag',fest:true,room,pose:(a,p)=>animate(id,a,p)};
      rooms[room].actions.push(id);ids.push(id);
      for(const hit of hits)scene.stations.push([id,...hit,'rect']);
    }
  }

  // The decoration is lazy-loaded per room. A delayed image must never hold up Mochi.
  const layers=new Map();
  function prepare(room,repaint){
    if(layers.has(room))return;
    const image=new Image();layers.set(room,image);
    window.Mochi.loadAsset(image,room+'-fest',repaint,()=>layers.delete(room));
  }
  function decoration(room){
    const layer=layers.get(room);
    return layer?.naturalWidth?layer:null;
  }
  function background(c,room,t,id,p,alreadyDrawn=false){
    const layer=decoration(room);
    if(!layer)return;
    if(id==='schneekugel'){
      // Lift just the glass and its base clear of the shelf, keeping the light cord fixed.
      c.drawImage(layer,0,0,960,126,0,0,960,126);
      c.drawImage(layer,0,126,542,80,0,126,542,80);
      c.drawImage(layer,617,126,343,80,617,126,343,80);
      c.drawImage(layer,0,206,960,274,0,206,960,274);
      const u=pulse(p,.08,.56);
      c.save();c.translate(580+u*5*sin(p*48),164-9*u);c.rotate(.22*u*sin(p*48));
      c.drawImage(layer,542,126,75,80,-38,-38,75,80);c.restore();
    }else if(!alreadyDrawn)c.drawImage(layer,0,0);
    const asleep=id==='schlafen'||id==='mittagsschlaf';
    if(asleep)return;
    scenes[room].lights.forEach(([x,y,r=21],i)=>{
      const power=.5+.5*sin(t*(room==='bad'?4.4:1.55)+i*2.7);
      glow(c,x,y,r,.13+power*.22);
      if(id==='sternenlicht'&&i<3){
        const lit=step(p,.12+i*.19,.22+i*.19)*(1-step(p,.83,1));
        glow(c,x,y,r*1.6,.76*lit);burst(c,x,y,p,.17+.19*i,.23,42);
      }
    });
    if(id==='schneekugel'){
      const u=pulse(p,.08,.56),v=step(p,.11,.44)*(1-step(p,.84,1));
      const x=580+u*5*sin(p*48),y=164-9*u;
      // Snow settles once the glass is back on its shelf.
      glow(c,x,y,45,v*.55);
      if(v<=0)return;
      const opacity=c.globalAlpha;c.fillStyle='#fffff8';
      for(let i=0;i<36;i++){
        const a=tau*(p*2.5+i*.38),h=(i*.217+p*1.8)%1;
        const yy=y-19+40*h,xx=x+sin(a)*(14+7*u)*sin(h*Math.PI);
        c.globalAlpha=opacity*v*sin(Math.PI*h);
        c.beginPath();c.ellipse(xx,yy,i%3===0?1.7:1.1,1.3,0,0,tau);c.fill();
      }
      c.globalAlpha=opacity;
      burst(c,x,y,p,.32,.49,57);
    }
  }
  function blink(p,center,width=.025){return ease(Math.abs(p-center)/width);}
  function jump(a,p,from,to,height,lean){
    const h=hop(clamp((p-from)/(to-from)));
    a.lift+=height*h.lift;a.stretch*=h.stretch;a.angle+=lean*h.lift;
    return h.lift;
  }
  function animate(id,a,p){
    const wave=sin(p*tau),focus=pulse(p,0,1);
    a.happy=true;a.lids=blink(p,.095)*blink(p,.9);
    switch(id){
      case 'baumschmuck':{
        const toss=step(p,.22,.52),up=jump(a,p,.15,.41,53,-10);
        a.gazeX=-10;a.gazeY=8-18*toss*(1-step(p,.83,.98));a.angle-=5*focus;
        a.dx=-19*up;a.lids*=1-pulse(p,.65,.82);break;
      }
      case 'einpacken':{
        const tug=pulse(p,.18,.48)+pulse(p,.47,.74);
        a.gazeX=9;a.gazeY=10;a.stretch-=.095*tug;a.dx=18*tug;a.angle=8*tug;
        a.lids*=1-jump(a,p,.71,.94,25,5);break;
      }
      case 'zimtsterne':
        a.gazeX=8;a.gazeY=7+3*sin(p*tau*4);a.angle=6*focus+4*sin(p*tau*3);
        a.dx=8*focus+5*sin(p*tau*3);a.stretch-=.05*focus;a.lids*=1-pulse(p,.78,.9);break;
      case 'kakao':{
        const sip=step(p,.46,.61)*(1-step(p,.78,.93));
        a.gazeX=8;a.gazeY=9;a.angle=6*focus+3*sin(p*tau*4)*(1-sip);
        a.lids*=1-sip;a.stretch-=.06*sip;a.dx=8*sip;break;
      }
      case 'lichterschiff':
        a.stretch=.93+.025*wave;a.gazeX=10*cos(tau*p);a.gazeY=6;
        a.angle=5*cos(tau*p);a.lids*=1-pulse(p,.74,.92);break;
      case 'schneeblasen':
        a.stretch=.97-.09*sin(p*tau*3)*focus;a.gazeY=5-15*step(p,.18,.55)*(1-step(p,.84,1));
        a.gazeX=-8*focus;a.angle=-7*focus;a.lift=7*focus;a.lids*=1-pulse(p,.75,.9);break;
      case 'sternenlicht':
        a.gazeY=-10;a.gazeX=-10+20*step(p,.2,.55)*(1-step(p,.74,.96));a.angle=a.gazeX*.7;
        for(let i=0;i<3;i++)jump(a,p,.06+i*.19,.245+i*.19,20+i*4,i*4-4);
        a.lids*=1-pulse(p,.72,.93);break;
      case 'schneekugel':
        a.gazeX=9;a.gazeY=-9;a.angle=6*focus+7*sin(p*48)*pulse(p,.08,.56);
        a.dx=10*focus+4*sin(p*48)*pulse(p,.08,.56);a.eyeH+=.09*focus;break;
      case 'stiefel':
        a.gazeY=-9;a.gazeX=20*step(p,.1,.69)*(1-step(p,.82,.97))-10;a.dx=92*(2*step(p,.1,.69)-1)*step(p,0,.1)*(1-step(p,.8,1));
        for(let i=0;i<5;i++)jump(a,p,.035+i*.145,.18+i*.145,33,5);
        a.angle+=wave*4;break;
      case 'muetze':
        a.gazeY=-10*focus;a.gazeX=-7*(1-step(p,.1,.38)+step(p,.8,.99));a.angle=7*sin(tau*p*2)*focus;
        a.stretch-=.13*pulse(p,.33,.46);a.lids*=1-jump(a,p,.51,.75,42,5);break;
      case 'beladen':
        a.gazeY=9-19*step(p,.22,.5)*(1-step(p,.84,1));a.gazeX=9;a.angle=6*focus;
        a.dx=23*jump(a,p,.13,.43,57,9);a.lids*=1-pulse(p,.7,.87);break;
      case 'glocken':
        a.gazeX=9;a.angle=focus*9*sin(p*6*tau);a.dx=8*focus;
        for(let i=0;i<3;i++)a.lids*=1-jump(a,p,.12+i*.23,.32+i*.23,25+6*i,5);
        break;
    }
  }
  function burst(c,x,y,p,start,duration,r){
    const u=clamp((p-start)/duration);
    if(!u||u===1)return;
    for(let i=0;i<7;i++){
      const a=i*tau/7,dist=r*(.45+.55*ease(u));
      at(c,x+cos(a)*dist,y+sin(a)*dist-10*u,(4+i%3)*sin(Math.PI*u),a+.7*u,()=>{
        path(c,'M0 -1.6Q.12 -.1 1 0Q.12 .1 0 1.6Q-.12 .1 -1 0Q-.12 -.1 0 -1.6',cream,'#b06732',.12);
      });
    }
  }
  function shadow(c,x,y,r){
    oval(c,x,y,r,r*.18,'#3b1a2038');oval(c,x,y,r*.76,r*.12,'#35141b30');
  }
  function santaHat(c,p){
    const wobble=.12*sin(p*tau*5)*pulse(p,.33,.85);
    path(c,'M-63 2Q-53 -49 -2 -67Q60 -90 81 -18Q61 -38 47 -36L63 3Z',ramp(c,-67,70,'#fd7254','#be2f2a','#831f27'),ink,2);
    path(c,'M-48 -13Q-16 -57 26 -59Q-4 -61 -22 -50Z','#ffba865f');
    path(c,'M48 -36Q21 -32 18 -13Q31 -27 52 -26Z','#7a172456');
    path(c,'M-65 -8Q-4 -26 63 -9Q81 5 64 16Q3 3 -63 15Q-81 5 -65 -8Z',ramp(c,-15,33,'#fffae7','#fcebd0','#cba498'),ink,1.8);
    flake(c,-17,-34,11);oval(c,79+wobble*24,-16,16,16,cream,ink,1.6);oval(c,75,-21,9,7,'#fff9e6');
  }
  function bell(c,x,y,s,angle){
    at(c,x,y,s,angle,()=>{
      oval(c,0,23,6,6,'#a55829',ink);
      path(c,'M-20 20Q-11 13 -12 -3C-12 -23 12 -23 12 -3Q11 13 20 20Z',ramp(c,-18,39,cream,'#eba43b','#c07727'),ink,1.6);
      box(c,-21,16,42,7,3,gold,ink);path(c,'M-6 -9L-8 9',null,cream,3);bow(c,0,-15,.71);
    });
  }
  function mug(c,x,y,s,p){
    at(c,x,y,s,0,()=>{
      oval(c,30,-21,13,13,null,ink,9);oval(c,30,-21,13,13,null,red,6);
      path(c,'M-28 -38Q-28 -3 -20 0Q0 5 20 0Q28 -3 28 -38Z',ramp(c,-38,42,'#eb6950',red,'#7c2528'),ink,1.5);
      oval(c,0,-38,28,8,'#693224',cream,3);flake(c,0,-17,12);
      for(const x of [-14,3,14])box(c,x-4,-44+cos(x)*3,9,8,2,cream,'#c79868');
      const stir=step(p,.06,.12)*(1-step(p,.38,.48)),xx=14*sin(tau*p*8)*stir;
      path(c,`M${xx} -39l${7+xx*.36} -27`,null,'#663322',5);
      path(c,`M${xx} -40l${7+xx*.36} -26`,null,'#e1a161',2);
      for(let i=0;i<3;i++){
        const u=(p*4+i/3)%1;
        c.save();c.globalAlpha*=.7*sin(Math.PI*u);
        path(c,`M${i*10-17} ${-46-u*31}q-9 -6 0 -16`,null,cream,2);c.restore();
      }
    });
  }
  function foreground(c,id,p,pose,scale){
    if(!activities[id].fest)return;
    c.save();c.lineJoin=c.lineCap='round';
    const fade=step(p,0,.07)*(1-step(p,.93,1));
    c.globalAlpha*=fade;
    switch(id){
      case 'baumschmuck':{
        const u=step(p,.22,.52),sway=sin((p-.52)*42)*(1-step(p,.52,.78))*u;
        const x=316-44*u+4*sway,y=353-141*u-82*sin(Math.PI*u);
        path(c,`M272 182Q${x-4} 184 ${x} ${y-15}`,null,u===1?gold:null,1.3);
        bauble(c,x,y,15);flake(c,x,y,7);burst(c,x,y,p,.51,.28,36);
        glow(c,214,54,72,pulse(p,.54,.91)*.85);break;
      }
      case 'einpacken':{
        const tie=step(p,.45,.67),wrap=step(p,.16,.41);
        shadow(c,540,415,63);
        at(c,540,414,1.84,.045*sin(p*39)*pulse(p,.16,.67),()=>{
          gift(c,0,0,1,pine,gold,tie);
          if(wrap<1)for(const d of [-1,1]){
            c.save();c.scale(d,1);
            path(c,`M26 -30L${49-47*wrap} ${-19-24*wrap}L${25-22*wrap} -38Z`,'#699673',ink);c.restore();
          }
        });
        burst(c,540,345,p,.67,.26,46);break;
      }
      case 'zimtsterne':{
        shadow(c,489,406,78);
        box(c,418,354,143,50,11,'#89512f',ink,2);box(c,421,351,137,46,9,'#d7a268',ink,1.6);
        for(let i=0;i<3;i++){
          const start=.1+i*.21,u=step(p,start,start+.18),x=444+45*i;
          cookie(c,x,375,21,u,i*.12);
          if(p>=start&&p<start+.21){
            at(c,x+13*sin(u*tau*2),354+36*u,1,.46,()=>{
              path(c,'M0 0L-14 -42Q0 -48 14 -42Z',cream,ink,1.4);bow(c,0,-42,.5);
            });
          }
          burst(c,x,372,p,start+.18,.15,26);
        }
        break;
      }
      case 'kakao':{
        const u=step(p,.46,.61)*(1-step(p,.78,.93));
        shadow(c,634,399,40);mug(c,635-73*u,396-23*u,1.02,p);break;
      }
      case 'lichterschiff':
        for(let i=0;i<3;i++){
          const u=step(p,.035+i*.18,.56+i*.18),d=i%2?1:-1;
          if(!u)continue;
          const x=649+d*(69+u*(i===0?69:i===1?86:3)),y=268-9*u+3*sin(p*tau*3+i);
          at(c,x,y,ease(u*4)*.79,.04*sin(p*tau*4+i),()=>{
            oval(c,0,5,39,5,null,'#ffeda977',1.8);oval(c,0,4,25,4,'#ffcc6844');
            path(c,'M-27 -9H28L17 4H-18Z','#c47537',ink);oval(c,0,-9,27,5,gold,ink);candle(c,0,-9,.82);
          });
        }break;
      case 'schneeblasen':
        for(let i=0;i<8;i++){
          const u=clamp((p-.055*i-.09)/.47);
          if(!u||u===1)continue;
          const x=581-115*ease(u)+21*sin(u*tau+i),y=260-170*u;
          const r=(13+i%3*5)*ease(u*5)*(1-step(u,.82,.99));
          if(r>0){
            oval(c,x,y,r,r,'#c5eff541','#fffae6',1.2);flake(c,x,y,r*.64);
            oval(c,x-r*.4,y-r*.6,r*.19,r*.1,'#ffffffcc');
          }
          burst(c,x,y,u,.79,.21,20);
        }break;
      case 'stiefel':
        for(let i=0;i<5;i++){
          const u=step(p,.08+i*.145,.245+i*.145),x=310+i*79,y=108-21*((i-2)/2)**2;
          if(u<=0)continue;
          const xx=mix(465+92*(2*step(.08+i*.145,.1,.69)-1),x,u),yy=mix(215,y,u)-85*sin(Math.PI*u);
          at(c,xx,yy,.8*ease(u*6),.24+.52*sin(Math.PI*u),()=>{
            if(i%2)cookie(c,0,-8,17);
            else{
              path(c,'M0 0V-26C0 -40 19 -40 19 -25',null,ink,8);
              path(c,'M0 0V-26C0 -40 19 -40 19 -25',null,cream,6);
              path(c,'M-2 -3L2 -6M-2 -12L2 -15M-2 -21L2 -24M0 -32L4 -28M9 -37L11 -32M15 -27L21 -29',null,red,3);
            }
          });
          burst(c,x,y,p,.245+i*.145,.13,25);
        }break;
      case 'muetze':{
        const on=step(p,.065,.37)*(1-step(p,.8,.99)),tilt=pose.angle*Math.PI/180;
        const settle=sin((p-.37)*80)*pulse(p,.37,.53);
        const top=(180+4*settle)*pose.stretch*scale;
        at(c,392+pose.dx*scale+sin(tilt)*top-141*(1-on),403-pose.lift*scale-top*cos(tilt)+137*(1-on)-115*sin(Math.PI*on),
          scale,tilt-.12-.55*(1-on)+.046*settle,()=>santaHat(c,p));
        burst(c,392,209,p,.365,.16,75);break;
      }
      case 'beladen':{
        const u=step(p,.23,.61);
        shadow(c,501+136*u,391-46*u,43*(1-u));
        gift(c,501+141*u,387-241*u-86*sin(Math.PI*u),1.3-.56*u,'#3d626b',cream);
        burst(c,642,121,p,.61,.27,44);break;
      }
      case 'glocken':
        for(let i=0;i<2;i++){
          const x=533+53*i,y=280+8*sin(p*6*tau+i);
          bell(c,x,y,.95,.5*sin(p*6*tau+i*2)*pulse(p,.05,.92));
          for(let j=0;j<3;j++)burst(c,x,y,p,.19+j*.23+i*.035,.18,43);
        }break;
    }
    c.restore();
  }
  const score={
    baumschmuck:[[.52,'g']],einpacken:[[.68,'e']],zimtsterne:[[.28,'c'],[.49,'e'],[.7,'g']],
    sternenlicht:[[.17,'c'],[.36,'g'],[.55,'e']],schneekugel:[[.4,'e'],[.56,'g']],
    beladen:[[.61,'c']],glocken:[[.2,'g'],[.43,'e'],[.66,'c']]
  };
  function chime(id,previous,now){
    const note=score[id]?.find(([at])=>previous<at&&now>=at);
    return note?'glocke-'+note[1]:null;
  }
  window.MochiFest={art,chime,scenes,ids,inSeason,prepare,decoration,background,foreground};
})();
