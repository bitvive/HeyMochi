// Pairs of short, silent scenes. Positions are relative to the actor's ground
// anchor. Drawing and sampled poses use the same normalized clock.
(() => {
  'use strict';
  const M=window.Mochi, {clamp,ease}=M, {rooms}=window.MochiHaus;
  const tau=Math.PI*2, sin=Math.sin,cos=Math.cos, wave=t=>sin(t*tau);
  const ramp=(t,a,b)=>ease((t-a)/(b-a)), bell=(t,a,b)=>sin(Math.PI*ramp(t,a,b));
  const span=(t,a,b,c,d)=>ramp(t,a,b)*(1-ramp(t,c,d));
  const arc=u=>4*clamp(u)*(1-clamp(u));
  const ink='#572f32',milk='#fff2cd',gold='#ffc355',red='#d9504b',jade='#3a988a',blue='#649cca';
  function at(c,x,y,angle,scale,fn){
    if(scale<=.001)return;
    c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);fn();c.restore();
  }
  function finish(c,f,s,w){
    if(f){c.fillStyle=f;c.fill();}
    if(s){c.strokeStyle=s;c.lineWidth=w;c.stroke();}
  }
  function oval(c,x,y,w,h,f,s=ink,l=2){
    c.beginPath();c.ellipse(x,y,w,h,0,0,tau);finish(c,f,s,l);
  }
  const paths=new Map();
  function shape(c,d,f,s=ink,w=2){
    if(!paths.has(d))paths.set(d,new Path2D(d));
    const path=paths.get(d);
    if(f){c.fillStyle=f;c.fill(path);}
    if(s){c.strokeStyle=s;c.lineWidth=w;c.stroke(path);}
  }
  function line(c,x,y,u,v,s=ink,w=2){
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);finish(c,null,s,w);
  }
  function spark(c,x,y,r){
    at(c,x,y,0,r/10,()=>shape(c,'M0 -13 Q2 -2 10 0 Q2 2 0 13 Q-2 2 -10 0 Q-2 -2 0 -13',milk,'#ef973a',1.3));
  }
  function shadow(c,x,y,w){oval(c,x,y,w,5,'#50251e42',null);}
  function bounce(a,p,start,end,height){
    const h=M.hop(clamp((p-start)/(end-start)));
    a.lift+=height*h.lift;a.stretch*=h.stretch;a.roll+=h.roll;
  }
  const stories=[], byRoom={};
  function pair(room,title,spot,...parts){
    const story={room,title,ids:parts.map(part=>part[0])};
    stories.push(story);(byRoom[room]??=[]).push(story);
    for(const [id,label,duration,animate,paint,peak,position=spot] of parts){
      rooms[room].actions.push(id);
      M.activities[id]={room,label,duration,spot:position,group:'Alltag',story,peak,
        play(a,p){
          const u=span(p,0,.09,.91,1);
          a.lids=1-bell(p,.072,.10);
          a.shine=.15+.36*u;a.blush=.35*u;a.smile=.28*u;
          animate(a,p,u);
        },
        paint(c,p,a){
          c.save();c.lineJoin=c.lineCap='round';
          c.globalAlpha*=span(p,0,.065,.945,1);
          paint(c,p,a);c.restore();
        }};
    }
  }
  // The string bows under drag. On the second pass it pulls the dough up
  // before the feet leave the floor.
  function balloon(c,x,y,p,ax,ay){
    c.beginPath();c.moveTo(ax,ay);c.bezierCurveTo(ax+24*wave(p*2),ay-38,x-13,y+70,x,y+35);
    finish(c,null,'#fff2bb',2.4);
    at(c,x,y,.13*wave(p*2),1,()=>{
      shape(c,'M0 37 L-5 44 L5 44 Z M0 37 C-42 23 -41 -37 0 -37 C41 -37 42 23 0 37',red);
      shape(c,'M-23 -6 Q-21 -23 -9 -25',null,'#ffecdb',5);
      shape(c,'M0 15 C-29 -2 -5 -14 0 -3 C7 -14 26 -2 0 15',milk,null);
    });
  }
  pair('winterstube','Einmal schwerelos',[472,428],
    ['luftballon','Ballon einfangen',7,(a,p,u)=>{
      const x=wave(p*1.5);
      a.dx=39*x*u;a.angle=11*x*u;a.gazeX=10*x*u;a.gazeY=-11*u;
      bounce(a,p,.14,.42,32);bounce(a,p,.54,.85,51);
      a.small=.65*bell(p,.38,.54);a.stars=bell(p,.76,.96);
    },(c,p,a)=>balloon(c,154*wave(1.5*p),-256-23*wave(3*p),p,104*wave(1.5*p),-172-a.lift),.69],
    ['schweben','Am Ballon schweben',8,(a,p,u)=>{
      const f=span(p,.18,.38,.67,.85);
      a.lift=f*(61+9*wave(p*3));a.dx=f*49*wave(p*1.6);a.angle=-10*f*wave(p*1.6);
      a.stretch+=.17*bell(p,.07,.29)-.21*bell(p,.79,.92);
      a.lids*=1-f;a.happy=u;a.puff=f*.55;
    },(c,p,a)=>balloon(c,a.dx+68+21*wave(p*2),-253-a.lift+6*wave(p*3),p,a.dx+54,-137-a.lift),.5]);

  function top(c,p,x,tilt){
    shadow(c,x,4,36);
    at(c,x,0,tilt,1,()=>{
      shape(c,'M-4 -1 L-4 -71 Q0 -78 4 -71 L4 -1 Z','#e0ab69');
      shape(c,'M-39 -44 Q0 -75 39 -44 Q33 -16 0 -6 Q-33 -16 -39 -44',jade);
      shape(c,'M-39 -44 Q0 -30 39 -44 L35 -33 Q0 -20 -35 -33Z',gold);
      oval(c,0,-45,39,9,red);oval(c,0,-45,11,4,milk);
      oval(c,27*wave(p),-45+4*cos(p*tau),5,2.4,milk,null);
    });
  }
  pair('winterstube','Kreiselkönigin',[416,419],
    ['andrehen','Kreisel anstupsen',6,(a,p,u)=>{
      const push=bell(p,.09,.36);a.angle=12*push-4*u;a.dx=36*push;a.gazeX=11*u;a.gazeY=8*u;
      a.stretch-=.11*push;a.slant=.8*push;a.upper=.42*push;a.stars=bell(p,.4,.89);
    },(c,p)=>top(c,16*ramp(p,.22,1),145+30*ramp(p,.23,.55),-.48*(1-ramp(p,.16,.29))+.08*wave(8*p)),.27],
    ['taumeln','Um die Wette taumeln',7,(a,p,u)=>{
      const r=wave(4*p)*u;a.sway=11*r;a.angle=14*r;a.roll=r;a.dx=15*r;
      a.gazeX=9*u*cos(p*tau*4);a.gazeY=8*r;a.small=.83*span(p,.5,.68,.84,.99);
      a.stretch-=.17*bell(p,.68,.96);
    },(c,p,a)=>{
      top(c,12*(2*p-p*p),175-24*ramp(p,.62,.94),(.07+.56*ramp(p,.48,1))*wave(5*p));
      for(let i=0;i<3;i++){const t=2*p+i/3;spark(c,a.dx+75*wave(t),-212+14*cos(t*tau),10*bell(p,.45,1));}
    },.72]);

  function cake(c,x,y,theta,flip=1){
    at(c,x,y,theta,1,()=>{
      oval(c,0,0,42,6+9*flip,'#ac552c');
      oval(c,0,-5,42,5+9*flip,'#faca70');
      oval(c,0,-6,36,3+8*flip,'#e99848',null);
      oval(c,-14,-8,8,2,'#ffdd8e',null);
    });
  }
  pair('kueche','Pfannkuchenturm',[445,418],
    ['wenden','Pfannkuchen wenden',7,(a,p,u)=>{
      const flight=arc((p-.31)/.42);a.gazeX=10*u;a.gazeY=7*u-19*flight;
      a.stretch+=.15*bell(p,.26,.4)-.16*(bell(p,.14,.3)+bell(p,.7,.84));
      a.angle=8*u-17*flight;a.small=.69*flight;a.puff=bell(p,.68,.88);
    },(c,p)=>{
      const t=clamp((p-.31)/.42),f=arc(t),y=-55-26*bell(p,.24,.39)+12*bell(p,.7,.84);
      shadow(c,143,6,56);
      at(c,142,y,.29*bell(p,.16,.32)-.23*bell(p,.28,.45),1,()=>{
        shape(c,'M-50 -7 L-106 -19 Q-117 -11 -107 -7 L-49 5',ink);
        shape(c,'M-56 -8 Q-47 27 0 22 Q51 22 56 -8Z','#395254');oval(c,0,-8,56,12,'#27353e');
      });
      cake(c,142+22*wave(t),y-13-215*f,t*tau,.45+.55*Math.abs(cos(t*tau)));
    },.5],
    ['tuerme','Frühstück balancieren',8,(a,p,u)=>{
      a.angle=7*wave(2*p)*u;a.sway=6*wave(p*2)*u;
      a.gazeY=-10*u;a.stretch-=.055*u+.08*(bell(p,.25,.37)+bell(p,.48,.60));
      a.wink=bell(p,.63,.89);a.happy=u;
    },(c,p,a)=>{
      const x=2.8*a.angle+a.sway,y=-181*a.stretch;
      for(let i=0;i<3;i++){
        const f=ramp(p,.08+.21*i,.29+.21*i);
        if(f)cake(c,x+i*a.angle*.72+(1-f)*112,y-17*i-98*(1-f),a.angle*.019+(1-f)*.65);
      }
      at(c,x+1.6*a.angle,y-56,0,ramp(p,.71,.79),()=>{
        shape(c,'M-14 3 L-12 -8 L9 -11 L15 -1 L12 6 L-9 9Z','#fff394');
        oval(c,19,-1,8,8,red);
      });
    },.82]);

  function plant(c,h,open){
    shadow(c,151,6,50);
    shape(c,'M113 -56 L125 0 Q151 8 177 0 L189 -56Z','#bf6344');
    oval(c,151,-54,41,12,'#eb9968');oval(c,151,-55,34,8,'#643c32');
    if(h<=0)return;
    at(c,151,-56,0,h,()=>{
      shape(c,'M0 0 Q-10 -52 5 -96',null,'#30583e',6);
      shape(c,'M-3 -22 Q-44 -20 -49 -55 Q-4 -56 -3 -22 M-2 -42 Q10 -79 42 -69 Q42 -41 -2 -42','#75ae65');
      for(let i=0;i<8;i++)at(c,5,-96,i*tau/8,open,()=>oval(c,0,-19,11,20,i%2?'#ee8390':'#ffb3af'));
      oval(c,5,-96,6+8*open,6+8*open,gold);
    });
  }
  pair('kueche','Der kleine Garten',[417,428],
    ['giessen','Keimling gießen',8,(a,p,u)=>{
      a.gazeX=10*u;a.gazeY=6*wave(p)*u;a.angle=9*bell(p,.13,.68);
      a.puff=span(p,.15,.29,.51,.7);a.stars=bell(p,.56,.98);
    },(c,p)=>{
      plant(c,.46*ramp(p,.46,.91),0);
      at(c,101,-159,1.22*span(p,.1,.24,.51,.65),span(p,0,.13,.68,.85),()=>{
        oval(c,-34,-8,17,22,null,jade,7);
        shape(c,'M24 -6 L66 -34 L73 -26 L25 13 M-30 -26 L30 -26 L32 22 Q0 32 -32 22Z',jade);
        oval(c,0,-25,30,7,'#204b4d');oval(c,-3,0,8,8,milk);
      });
      for(let i=0;i<9;i++){
        const t=clamp((p-.22-i*.034)/.155);
        if(t>0&&t<1)oval(c,153+7*wave(i*.22),-108+52*t*t,3,6,'#a5eaff','#57849b',1);
      }
    },.43],
    ['aufbluehen','Blüte begrüßen',9,(a,p,u)=>{
      a.gazeX=9*u;a.gazeY=(6-14*ramp(p,.24,.72))*u;
      a.stretch+=.105*bell(p,.18,.68);a.hearts=bell(p,.49,.98);a.blush+=.5*u;
    },(c,p)=>{
      plant(c,.46+.54*ramp(p,.08,.51),ramp(p,.38,.64));
      at(c,165+99*wave(p*1.2),-207+24*wave(p*3),.25,span(p,.36,.48,.88,1),()=>{
        for(const s of [-1,1])oval(c,10*s,0,10+5*wave(p*19),16,gold);
        oval(c,0,0,3,12,ink);
      });
    },.68]);
  function bubble(c,x,y,r){
    oval(c,x,y,r,r,'#b5ebf890','#edffff',1.6);
    oval(c,x-r*.35,y-r*.4,r*.26,r*.16,'white',null);
  }
  pair('bad','Königin der Wanne',[649,312],
    ['ente','Entenrennen',7,(a,p,u)=>{
      a.gazeX=11*u*wave(p-.25);a.gazeY=8*u;a.angle=8*u*wave(p-.25);
      a.stretch+=.065*u*wave(4*p);a.wink=bell(p,.43,.57);
    },(c,p)=>{
      const x=139*wave(p-.25);
      oval(c,x,-65,48,5,null,'#fffada',2);
      at(c,x,-81+3*wave(4*p),.1*wave(6*p),1,()=>{
        c.scale(1-2*ramp(p,.47,.53),1);
        shape(c,'M-34 -11 Q-18 1 4 -12 C39 -21 38 16 0 16 Q-32 16 -34 -11',gold);
        oval(c,28,-19,13,5,'#ff8728');oval(c,14,-21,16,16,gold);
        oval(c,19,-24,2.6,3,ink);oval(c,-8,2,12,6,'#ffe276','#e09131');
      });
    },.36],
    ['schaum','Schaumkrone',8,(a,p,u)=>{
      a.gazeY=-9*u;a.puff=u;a.stretch-=.12*bell(p,.55,.72);
      a.happy=bell(p,.64,.9);a.angle=6*u*wave(p*2);
    },(c,p,a)=>{
      for(let i=0;i<11;i++){
        const q=(p+i*.31)%1;
        bubble(c,(i%2?1:-1)*(104+29*wave(q+i)),-66-195*q,3+9*arc(q));
      }
      at(c,2*a.angle,-177*a.stretch,0,span(p,.08,.42,.76,.95),()=>{
        for(let i=-3;i<=3;i++)bubble(c,i*17,2*i*i,18);
        shape(c,'M-31 -18 L-39 -55 -13 -36 0 -66 15 -36 38 -55 30 -18Z',gold);
        oval(c,0,-34,6,9,red);spark(c,39,-55,10+4*wave(p*4));
      });
    },.52]);
  const sky=[[-130,-202],[-70,-262],[-42,-213],[32,-241],[76,-193],[143,-253]];
  pair('schlafzimmer','Ein Stern für dich',[430,424],
    ['fernrohr','Sterne suchen',8,(a,p,u)=>{
      a.wink=-u;a.gazeX=10*u;a.gazeY=-7*u;a.angle=8*u;a.dx=11*u;
      a.stretch+=.06*u*wave(p*2);
    },(c,p)=>{
      at(c,64,-102-6*wave(p*2),-.65+.22*wave(p*2),1,()=>{
        for(const [x,w,h,f] of [[0,52,10,gold],[40,79,16,'#385276'],[108,15,20,gold]]){
          c.fillStyle=f;c.fillRect(x,-h,w,h);c.fillRect(x,0,w,h);
          c.strokeStyle=ink;c.lineWidth=2;c.strokeRect(x,-h,w,h*2);
        }
        oval(c,123,0,6,20,'#9be5ee');
      });
      for(const [x,y] of sky)spark(c,x,y,7+4*wave(p*3+x));
    },.43],
    ['sternbild','Sternbild zeichnen',8,(a,p,u)=>{
      a.gazeY=-10*u;a.gazeX=u*(ramp(p,.08,.68)*18-9);a.stars=ramp(p,.52,.7)*u;
      a.angle=a.gazeX*.8;a.hearts=bell(p,.65,.91);
    },(c,p)=>{
      sky.forEach(([x,y],i)=>{
        if(i){const [l,t]=sky[i-1],q=ramp(p,i*.11,i*.11+.11);
          line(c,l,t,l+(x-l)*q,t+(y-t)*q,milk,3);}
        spark(c,x,y,5+9*ramp(p,i*.11,i*.11+.1)+2*wave(3*p+i));
      });
    },.78]);
  function wool(c,x,y,s){
    at(c,x,y,0,s,()=>shape(c,'M-30 14 C-60 12 -52 -20 -32 -16 Q-21 -39 0 -26 Q18 -39 29 -15 C58 -19 57 16 31 16 Q18 31 2 19 Q-18 31 -30 14','#fff9ec','#9c7971'));
  }
  pair('schlafzimmer','Drei Schäfchen',[450,426],
    ['schaefchen','Schäfchen zählen',9,(a,p,u)=>{
      a.gazeX=9*u*wave(p*3-.25);a.gazeY=-10*u*arc((3*p)%1);
      a.lids*=1-u*.68*p;a.stretch-=.13*u*arc((3*p)%1);
    },(c,p)=>{
      const t=p*3%1;
      at(c,360*t-180,-44-187*arc(t),.32*(2*t-1),span(t,0,.13,.87,1),()=>{
        for(const s of [-1,1])line(c,s*20,0,s*26,31+4*wave(3*t+s),ink,8);
        wool(c,0,0,.94);oval(c,37,-10,17,19,ink);oval(c,40,-14,3,4,milk);
        oval(c,24,-22,10,5,'#ba9587');oval(c,28,6,6,6,[red,blue,jade][Math.floor(p*3)]);
      });
    },.5],
    ['wolke','Wolkenschlummer',8,(a,p,u)=>{
      a.lids*=1-span(p,.13,.28,.8,.93);a.stretch-=.17*u;
      a.lift=(42+8*wave(p*3))*u;a.angle=-10*u;a.dx=13*u*wave(p);
    },(c,p,a)=>{
      wool(c,a.dx,-a.lift+14,1.88*span(p,0,.12,.87,1));
      at(c,104,-198,.2,1,()=>shape(c,'M0 -43 C-61 -17 -16 65 34 14 Q-11 20 0 -43',gold));
      for(let i=0;i<4;i++)spark(c,-124+35*i,-206-28*wave(i*.33),7+3*wave(p*3+i));
    },.48]);
  pair('waschraum','Ein Faden Glück',[420,426],
    ['wolle','Wollknäuel jagen',7,(a,p,u)=>{
      a.dx=42*wave(p*2)*u;a.angle=11*u*wave(2*p);a.gazeY=8*u;a.gazeX=a.angle*.8;
      bounce(a,p,.19,.44,41);bounce(a,p,.58,.86,39);
    },(c,p)=>{
      const x=161*wave(2*p);
      c.beginPath();c.moveTo(-162,-7);c.bezierCurveTo(-100,35,x-19,-45,x,-3);finish(c,null,red,5);
      at(c,x,-38,x/38,1,()=>{
        oval(c,0,0,38,38,red);
        for(let i=-2;i<=2;i++){c.beginPath();c.ellipse(0,0,12+i*5,36,.58,0,tau);finish(c,null,'#ffb283',2);}
      });
    },.15],
    ['schal','Kuschelschal anlegen',7,(a,p,u)=>{
      a.stretch-=.14*bell(p,.38,.84);a.puff=u;a.happy=bell(p,.38,.9);a.blush=u;
      a.angle=7*u*wave(p*2);
    },(c,p,a)=>{
      at(c,0,-49,a.angle*.006,span(p,.04,.32,.82,.98),()=>{
        for(const [color,w] of [[ink,36],[red,32],[milk,7]]){
          c.beginPath();c.moveTo(-94,-13);c.quadraticCurveTo(0,20,91,-12);
          c.quadraticCurveTo(65,-5,108,33);finish(c,null,color,w);
        }
        oval(c,76,-4,20,21,red);spark(c,76,-4,12);
      });
    },.6]);
  function sock(c,p,sing){
    at(c,154,-64+7*wave(4*p),.22*wave(2*p),1,()=>{
      shape(c,'M-24 59 L-24 -6 Q-72 -12 -60 -40 Q-51 -58 1 -47 Q29 -45 24 -7 L24 59Z',jade);
      oval(c,-39,-9,21,4+(sing?10:4)*(1+wave(7*p)),ink);
      oval(c,-22,-48,13,14,'white');oval(c,-26,-49,5,6,ink);
      for(const y of [26,39])line(c,-23,y,23,y,milk,7);
    });
  }
  pair('waschraum','Das Sockenduett',[420,426],
    ['sockenpuppe','Socke erschrickt',7,(a,p,u)=>{
      a.gazeX=10*u;a.angle=-10*bell(p,.29,.66);a.small=bell(p,.26,.56);
      bounce(a,p,.28,.54,46);a.wink=bell(p,.7,.87);
    },(c,p)=>{at(c,0,129*(1-span(p,.14,.31,.8,.93)),0,span(p,.13,.31,.81,.94),()=>sock(c,p,false));},.43],
    ['duett','Stummes Sockenduett',8,(a,p,u)=>{
      a.stretch+=.087*wave(p*6)*u;a.angle=10*u*wave(3*p);a.happy=u*(.5+.5*wave(p*3));
      a.gazeX=7*u;a.puff=u;
    },(c,p)=>{
      sock(c,p,true);
      for(let i=0;i<4;i++){const t=(2*p+i*.25)%1;
        at(c,(i%2?124:-95)+13*wave(t),-139-124*t,.25,arc(t),()=>{
          oval(c,0,0,10,7,i%2?gold:red);line(c,8,0,8,-30,milk,5);line(c,8,-30,22,-24,milk,5);
        });}
    },.43]);
  function toy(c,x,y,r,key){
    at(c,x,y,r,1,()=>{
      shape(c,'M-43 4 L-41 -11 L-24 -16 Q-6 -54 19 -17 L40 -9 43 4Z',jade);
      shape(c,'M-17 -17 Q-4 -41 13 -17Z',milk);
      for(const s of [-1,1]){oval(c,s*25,6,11,11,ink);oval(c,s*25,6,5,5,milk);}
      line(c,-25,-14,-25,-46,ink,4);
      for(const s of [-1,1])oval(c,-25+s*8*key,-45,1+7*Math.abs(key),7,null,gold,4);
    });
  }
  pair('garage','Der große Sprung',[450,428],
    ['aufziehen','Flitzer aufziehen',7,(a,p,u)=>{
      a.gazeX=-10*u;a.gazeY=7*u;a.angle=-9*u;a.stretch-=u*(.07+.06*wave(4*p));
      a.slant=u;a.puff=u;
    },(c,p)=>{shadow(c,-137,0,51);toy(c,-137+3*wave(p*8),-17,.045*wave(8*p),cos(8*tau*p));},.5],
    ['rampe','Stunt über Mochi',7,(a,p,u)=>{
      a.gazeX=10*(2*ramp(p,.24,.77)-1)*u;a.gazeY=-10*bell(p,.22,.79);
      a.stretch-=.26*bell(p,.32,.68);a.lids*=1-bell(p,.4,.59);a.stars=bell(p,.68,.94);
    },(c,p)=>{
      const t=ramp(p,.09,.91),x=440*t-220,h=arc((t-.18)/.64);
      shape(c,'M-220 0 L-132 -36 -132 0Z M132 0 L132 -36 220 0Z',red);
      shadow(c,x,0,42-25*h);
      toy(c,x,-17-36*Math.min(1,(220-Math.abs(x))/88)-157*h,.62*(2*t-1),1);
    },.5]);
  // Simulator: separate seat, workbench and keyboard positions in one visit.
  pair('simulator','Vom Lötkolben zur Pole',[749,358],
    ['loeten','Platine löten',9,(a,p,u)=>{
      a.angle=9*u;a.gazeX=9*u;a.gazeY=8*u;a.lids*=1-.27*u;
      a.stretch-=.07*u*(1+wave(3*p));a.stars=bell(p,.76,.95);
    },(c,p)=>{
      at(c,125,-47,0,1,()=>{
        shape(c,'M-63 -16 L39 -16 65 20 -55 20Z','#136454');
        for(let i=0;i<3;i++){
          const x=i*31-37;
          line(c,x,-6,x+6,10,gold,3);oval(c,x+6,10,5,4,milk);
          oval(c,x,-6,8,7,p>.28+i*.23?'#b0ff8d':'#3e4148');
          spark(c,x,-15,14*bell(p,.28+i*.23,.41+i*.23));
        }
        const t=ramp(p,.28,.51)+ramp(p,.51,.74);
        at(c,-31+31*t,10-22*(1-cos(tau*(p-.28)/.23)),.63,1,()=>{
          line(c,0,0,0,-59,'#d7e1e9',7);line(c,0,-47,0,-98,ink,18);
          line(c,0,-49,0,-95,blue,12);
        });
      });
    },.8],
    ['entwickeln','Code testen',10,(a,p,u)=>{
      a.gazeX=u*(8*wave(p*4)-2);a.gazeY=-6*u;a.angle=4*u*wave(4*p);
      a.stretch+=.035*u*wave(p*12);a.slant=bell(p,.31,.57);a.wink=bell(p,.74,.92);
    },(c,p)=>{
      at(c,141,-215,0,1,()=>{
        shape(c,'M-83 -36 H83 V36 H-83Z','#172939','#567385');
        for(let i=0;i<5;i++){
          const w=(76+i*8)*ramp(p,.06+i*.116,.18+i*.116);
          if(w)line(c,-68,-25+i*12,-68+w,-25+i*12,i===2&&p<.53?red:['#80efd8','#fed986'][i%2],4);
        }
        at(c,53,4,0,ramp(p,.64,.76),()=>{oval(c,0,0,20,20,jade);shape(c,'M-10 0 L-3 8 10 -8',null,milk,5);});
      });
      at(c,0,-26,0,1,()=>{
        shape(c,'M-76 -12 H76 L86 16 H-86Z','#344050');
        for(let i=0;i<12;i++)line(c,-66+12*i,-2,-66+12*i,6,i===Math.floor(p*60)%12?gold:'#778598',7);
      });
    },.82,[421,357]],
    ['simrig','Proberunde fahren',12,(a,p,u)=>{
      a.angle=11*u*wave(p*3);a.dx=9*wave(p*3)*u;a.stretch-=.06*u;
      a.gazeX=9*u;a.slant=.8*u;a.stars=bell(p,.81,.97);
    },(c,p)=>{
      // Far road markings move slowly, near ones accelerate past the hood.
      // Undo the seat's depth transform so the marks stay on the painted display.
      at(c,-153/.67,-277/.67,0,1/.67,()=>{
        for(let i=0;i<5;i++){
          const t=(i/5+p*4)%1,d=t*t;
          const x=278+16*wave(3*p)*(1-d),y=175+16*d;
          line(c,x,y,x,y+1+4*d,'#fff8dd',.7+d);
        }
        for(let i=0;i<12;i++){
          c.fillStyle=i<7+4*wave(p*5)?(i<8?'#96fdd5':'#ffb554'):'#51423e';
          c.fillRect(251+5*i,211,4,2);
        }
      });
      at(c,104,-76,.85*wave(p*3),1,()=>{
        for(const s of [-1,1])line(c,0,0,34*s,-7,'#242432',10);
        line(c,0,0,0,36,'#242432',11);oval(c,0,0,35,35,null,'#201e27',13);
        oval(c,0,0,11,11,gold);line(c,0,-31,0,-40,red,6);
      });
      at(c,164,-172,0,span(p,.71,.83,.94,1),()=>{
        line(c,0,-39,0,36,milk,4);
        for(let x=0;x<6;x++)for(let y=0;y<4;y++){
          c.fillStyle=(x+y)%2?ink:'white';c.fillRect(10*x,y*10-39+3*wave(x*.15+p*6),10,10);
        }
      });
    },.86,[153,277]]);
  window.MochiGeschichten={stories,byRoom};
})();
