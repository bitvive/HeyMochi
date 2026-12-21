// The face, soft silhouette and small gestures share a numeric pose. Nothing
// here reads a wall clock. Seeking, pausing and handing off to Dashcast stay deterministic.
(() => {
  'use strict';
  const {ease,clamp,hop}=window.Mochi, tau=Math.PI*2;
  const wave=u=>Math.sin(tau*u);
  const ramp=(t,a,b)=>ease((t-a)/(b-a));
  const hold=(t,a,b,c,d)=>ramp(t,a,b)*(1-ramp(t,c,d));
  const beat=(t,a,b)=>Math.sin(Math.PI*ramp(t,a,b));
  const fields=['wink','upper','slant','smile','pinch','small','stars','hearts','dew',
    'blush','shine','puff','roll','dent','side','sway','turn','pitch','crown','jowl','flex','skew'];
  const neutral=Object.fromEntries(fields.map(k=>[k,0]));

  // Eyes change fixation first. The centre of mass follows, the soft parts
  // follow that. Sampling two earlier poses makes seeking identical to playback.
  const cycles={ruhen:27.4,zuhoeren:10.8,denken:12.6,antworten:13.6};
  function period(id){return cycles[id]??window.Mochi.activities[id].duration;}
  function articulate(a,near,late,id){
    const moving=clamp((a.lift||0)/30);
    a.turn=clamp(.055*near.gazeX+.026*late.gazeX+.018*near.angle,-1,1);
    a.pitch=clamp(.08*near.gazeY+.026*late.gazeY+1.6*(1-near.stretch),-1,1);
    // Inertia relative to the body, measured in ground coordinates. A landing
    // flattens the crown first, then widens the base, then settles the cheeks.
    a.crown=clamp(.65*(near.angle-a.angle)+.47*(late.angle-near.angle)
      +.22*(late.sway-a.sway)-.21*(a.dx-near.dx),-6.2,6.2);
    a.jowl=clamp(11*(a.stretch-near.stretch)+6*(near.stretch-late.stretch)
      +.032*(a.lift-late.lift),-4.8,4.8);
    a.flex=clamp(2.1*(a.stretch-late.stretch)+.42*(near.roll-a.roll),-.69,.69);
    a.skew=clamp((near.lids-a.lids)*(.092+.04*a.turn),-.11,.11);
    if(id==='schlafen'||id==='mittagsschlaf'){
      a.pitch=.15+.11*wave(a.stretch*8);a.skew=0;
    }
    a.sway+=.58*a.crown;
    a.puff+=Math.max(0,-a.flex)*.22;
    a.eyeW*=1-.045*moving;
    return a;
  }

  // Irregular fixation and hesitation times, independent of the planner's
  // duration. Returns to the same neutral pose at the end of the long cycle.
  function attentive(a,id,time){
    const t=time%period(id);
    const glance=(at,duration=1)=>hold(t,at,at+.135,at+duration-.18,at+duration);
    const tilt=(at,duration=1)=>hold(t,at,at+.34,at+duration-.38,at+duration);
    const down=(at,d=.22)=>beat(t,at,at+d);
    const blink=(at,d=.19)=>1-hold(t,at,at+d*.36,at+d*.45,at+d);
    if(id==='zuhoeren'){
      const focus=tilt(.04,2.52),consider=tilt(3.88,2.97),curious=tilt(7.71,2.48);
      const nod=down(1.48,.34)+.56*down(1.93,.26)+.88*down(5.96,.4)+.67*down(9.27,.39);
      const gather=down(0,.15),rise=down(.10,.31),settle=down(.38,.24);
      a.angle=-6.5*focus-2*down(.11,.38)+4.8*consider-3.1*curious+wave(t/5.4)*.68;
      a.gazeX=-2.9*glance(.01,.65)+3.6*glance(3.73,1.22)-3.4*glance(7.53,1.16);
      a.gazeY=-2-2.6*rise+4.4*nod+.7*wave(t/3.6);
      a.stretch=1-.042*gather+.073*rise-.018*settle+.034*focus+.025*consider
        +.013*wave(t/3.6)-.068*nod;
      a.eyeH=1.075+.085*rise-.06*nod+.03*curious;a.eyeW=1.035;
      a.lids=blink(2.72)*blink(6.39,.21)*blink(6.72,.16)*blink(10.21,.2);
      a.asym=.078*focus-.064*consider+.085*curious;
      a.shine=.32+.39*focus+.28*consider+.33*curious;
      a.smile=.14+.36*nod+.17*curious;
      a.sway=-3.6*focus+3.3*consider-2.2*curious;
      a.blush=.16+.18*focus+.20*nod;a.roll=-.19*nod+.19*rise;
    }else if(id==='denken'){
      const left=tilt(.08,2.02),right=tilt(2.31,1.64),up=tilt(4.52,2.94);
      const doubt=tilt(8.06,2.34),found=tilt(10.58,1.62);
      const idea=down(2.33,.58)+down(6.79,.61)+down(10.53,.61);
      a.gazeX=-8.5*glance(.01,2.12)+7.3*glance(2.16,1.76)-3*glance(4.36,2.62)
        +8.5*glance(7.98,2.21)-3*glance(10.39,1.19);
      a.gazeY=-2-6*left-3*right-7*up+4.3*doubt-1.6*idea;
      a.angle=-5.4*left+3*right-2.3*up+6.6*doubt-1.8*found;
      a.upper=.19*left+.09*right+.17*up+.31*doubt;
      a.slant=-.16*left-.22*up+.19*doubt;
      a.wink=.24*tilt(.49,1.29)-.28*tilt(8.32,1.33);
      a.puff=.54*left+.36*up+.43*doubt;
      a.lids=blink(2.05,.24)*blink(4.23)*blink(7.64,.27)*blink(10.22,.19)*blink(10.54,.15);
      a.sway=-4*left+3.2*right+3.9*doubt-2*found;
      a.stretch=1+.015*wave(t/4.2)-.041*left-.033*doubt+.051*idea;
      a.asym=.075*left-.09*doubt;a.shine=.16+.64*idea+.42*found;
      a.eyeH=.97-.1*left+.12*idea;a.smile=.36*found;
    }else{
      const strong=down(.14,.46)+.9*down(2.49,.62)+.83*down(5.06,.53)
        +down(6.22,.46)+.7*down(8.82,.48)+.8*down(11.98,.59);
      const soft=tilt(.93,1.8)-tilt(3.37,1.84)+.75*tilt(7.11,2.5)-.68*tilt(10.57,2.27);
      const nod=down(.62,.27)+.6*down(3.05,.39)+down(6.72,.33)+down(9.32,.37)+.72*down(12.88,.27);
      const accent=.49+.23*wave(t/3.4)+.19*wave(t/2.72)+.09*wave(t/1.36);
      a.syllable=(.5+.5*wave(t*43/13.6+.12*wave(t/1.7)))*accent;
      a.stretch=1+.012*wave(t/3.4)+.04*strong-.049*nod+.022*a.syllable;
      a.angle=3.5*soft+1.16*wave(t/3.4)+.9*strong;
      a.gazeX=3.8*glance(.76,1.23)-4.5*glance(3.2,1.46)+3*glance(6.93,1.94)-2.5*glance(10.47,1.5);
      a.gazeY=-2.5*strong+3.2*nod+.8*wave(t/1.7);
      a.eyeH=1+.074*strong-.05*nod;a.asym=.055*soft;
      a.lids=blink(2.17)*blink(5.73,.22)*blink(9.84)*blink(10.16,.155)*blink(13.13,.205);
      a.smile=.28+.38*accent;a.blush=.25+.32*accent;
      a.puff=.39*a.syllable+.13*nod;a.shine=.26+.37*a.syllable+.31*strong;
      a.sway=3*soft+1.8*wave(t/3.4);a.roll=.24*strong-.18*nod;
    }
  }

  // Emotions are envelopes over an activity, not replacements for its blocking.
  // Signed channels choose an eye or a direction. The others vary continuously.
  function express(a,id,p,time){
    Object.assign(a,neutral);
    const pulse=(from,to)=>beat(p,from,to);
    const arc=(from,to)=>hold(p,from,from+.065,to-.065,to);
    const cycle=Math.floor(time/window.Mochi.activities[id].duration);
    const focus=pulse(0,1);
    a.shine=.15+.12*wave(p*2);
    switch(id){
      case 'ruhen':{
        const t=time%13.7;
        a.upper=.32*hold(t,5.25,5.9,6.03,6.3);
        a.asym+=.095*beat(t,1.42,3.3);
        a.smile=.32*beat(t,10.48,12.61);
        a.shine=.15+.42*beat(t,1.45,3.27)+.28*beat(t,6.17,8.52);
        a.sway=3*beat(t,1.42,3.8)-4*beat(t,6.28,8.8);
        break;
      }
      case 'huepfen':{
        const u=(p*2)%1,h=hop(u);
        a.roll=h.roll;a.sway=(p<.5?1:-1)*h.sway;
        a.smile=h.lift*.8;a.blush=.55*h.lift;
        a.pinch=beat(u,.69,.94);a.lids*=1-a.pinch;
        break;
      }
      case 'tee': case 'kakao':{
        const sip=id==='tee'?a.cup:hold(p,.46,.61,.78,.93);
        a.happy=1;a.blush=.9*sip;a.puff=sip*(.63+.25*wave(5*p));
        a.smile=.65*focus;a.upper=.35*(1-sip)*focus;
        a.stretch-=.035*sip*wave(5*p);break;
      }
      case 'baden': case 'lichterschiff':
        a.blush=.5+.38*focus;a.smile=.7*focus;a.puff=.26*focus;
        a.upper=.3*(1-focus);a.happy=1;break;
      case 'lesen':
        a.upper=.38+.12*wave(p*3);a.slant=.26*focus;
        a.asym+=.09*wave(p);a.shine=.22+.4*pulse(.61,.8);
        if(cycle%4===2){a.smile=.85*arc(.18,.52);a.blush=a.smile;}
        break;
      case 'schlafen': case 'mittagsschlaf':
        a.happy=0;a.puff=.46+.2*wave(p-.1);a.blush=.48;
        a.sway=3*wave(p-.18);a.roll=.2*wave(p-.12);break;
      case 'strecken': case 'aufwachen':
        a.upper=id==='aufwachen'?.68*(1-ramp(p,.52,.97)):.35*(1-focus);
        a.pinch=arc(.28,.65);a.blush=.6*focus;a.puff=.46*pulse(.55,.93);
        a.shine+=.48*pulse(.74,1);a.sway=-5*pulse(.3,.72);break;
      case 'schnee': case 'sterne': case 'schneekugel': case 'sternenlicht':
        a.stars=arc(.24,.76)*(cycle%3===1?.32:1);
        a.eyeH+=.09*focus;a.eyeW+=.08*focus;a.shine+=.68*focus;
        a.blush=.45*focus;a.sway=.38*a.gazeX;
        if(cycle%3===2){a.dew=.8*focus;a.slant=-.32*focus;}
        break;
      case 'origami': case 'baumschmuck': case 'beladen':
        a.upper=.42*arc(.03,.44);a.slant=.56*arc(.04,.44);
        a.stars=pulse(.49,.88);a.blush=.6*pulse(.58,.98);a.smile=.7*pulse(.62,.95);
        a.shine+=.5*focus;break;
      case 'kochen':{
        const chop=arc(.39,.69);
        a.slant=.93*chop;a.upper=.47*chop;a.puff=.56*chop;
        a.sway=3*wave(p*21)*chop;a.smile=.9*pulse(.72,.91);
        a.blush=.8*pulse(.69,.94);break;
      }
      case 'ruehren': case 'waesche': case 'socken': case 'notieren': case 'einpacken':
        a.upper=.38*arc(.03,.68);a.slant=.58*arc(.05,.69);
        a.smile=.72*pulse(.7,.99);a.sway=3*wave(2*p);
        a.puff=.47*focus;
        if(id==='socken'){a.wink=-arc(.77,.96);a.happy=1;}
        break;
      case 'yuzu': case 'schneeblasen':
        a.puff=.9*pulse(.08,.56);a.blush=.67*focus;
        a.small=.65*pulse(.43,.64);a.stars=pulse(.61,.94);a.smile=.64*pulse(.7,1);
        break;
      case 'polieren': case 'stiefel': case 'glocken':
        a.slant=.72*arc(.08,.54);a.upper=.38*arc(.06,.55);
        a.stars=pulse(.66,.95);a.smile=.75*pulse(.6,1);a.blush=.7*focus;break;
      case 'muetze': case 'zimtsterne':
        a.pinch=pulse(.32,.5);a.lids*=1-a.pinch;
        a.hearts=arc(.58,.89);a.blush=focus;a.smile=.42*focus;break;
      case 'zuhoeren': case 'denken': case 'antworten':
        attentive(a,id,time);break;
      case 'unklar':
        a.upper=.22*focus;a.slant=-.85*focus;a.wink=-.48*focus;
        a.dew=.86*focus;a.sway=-5*focus;break;
      case 'licht': case 'kalender': case 'timer':
        a.small=id==='timer'?.96*arc(.03,.27):0;
        a.shine+=.6*focus;a.stars=(id==='licht'?a.signal:.54*pulse(.36,.79));
        a.smile=.54*pulse(.7,1);break;
      case 'abhaken': case 'erledigt':{
        const h=hop(clamp((p-.1)/.60));
        a.roll=h.roll;a.sway=-h.sway;a.blush=.92*focus;
        a.pinch=.85*arc(.26,.64);a.smile=.82*focus;
        a.wink=arc(.71,.95);a.stars=pulse(.65,.97);break;
      }
    }
    return a;
  }

  // Local performances fit inside a quiet pause. They never add a new
  // room or voice protocol state. Each starts and finishes at the source pose.
  const gestures={
    frech:'Frech',muffelig:'Schmollen',stolz:'Stolz',sanft:'Trösten',
    zwinkern:'Zwinkern',staunen:'Staunen',kicher:'Kichern',skepsis:'Skeptisch',
    schmelzen:'Schmelzen',niesen:'Niesen',verliebt:'Verliebt',mut:'Entschlossen',
    scheu:'Schüchtern',verdutzt:'Verdutzt',traurig:'Kullertränen',knautsch:'Knautschen'
  };
  const highlight={frech:.29,muffelig:.47,stolz:.48,sanft:.40,zwinkern:.41,staunen:.42,
    kicher:.44,skepsis:.46,schmelzen:.55,niesen:.523,verliebt:.48,mut:.46,
    scheu:.35,verdutzt:.43,traurig:.5,knautsch:.45};
  function gesture(a,id,p,side=1){
    if(p<=0||p>=1)return;
    const blend=hold(p,0,.08,.91,1);
    const before=blend<1?{...a}:null;
    const show=hold(p,0,.22,.74,1),peak=hold(p,.12,.27,.68,.86);
    const blink=beat(p,.06,.17),bounce=beat(p,.68,.93);
    const direction=(x,y)=>{a.gazeX+=(side*x-a.gazeX)*show;a.gazeY+=(y-a.gazeY)*show;};
    a.lids+=(1-a.lids)*show;
    a.happy=Number(a.happy)*(1-show);
    a.upper*=1-show;a.smile*=1-show;
    switch(id){
      case 'frech':
        direction(8-13*ramp(p,.33,.41),-2);
        a.upper+=.25*peak;a.wink=-side*(.29*peak+.71*hold(p,.36,.43,.58,.67));a.happy+=show;
        a.angle+=side*(9*beat(p,.06,.47)-7*beat(p,.41,.83));
        a.puff=.57*peak;a.blush=.78*show;a.smile+=.58*peak;
        a.stretch+=.09*beat(p,.33,.57)-.075*beat(p,.56,.75);break;
      case 'muffelig':{
        const huff=hold(p,.11,.24,.56,.69);
        direction(-9+10*ramp(p,.54,.67),3);a.upper+=.94*huff;a.slant=.19*huff;a.wink=side*.16*huff;
        a.angle-=5*side*huff;a.puff=huff;a.blush=huff;a.sway=-9*side*huff;
        a.stretch+=.055*beat(p,.12,.32)-.16*beat(p,.35,.67)+.07*beat(p,.63,.79);
        a.roll=.72*beat(p,.48,.68);a.lids*=1-beat(p,.54,.68);
        a.smile+=.75*beat(p,.69,.97);break;
      }
      case 'stolz':
        direction(0,-5);a.happy+=show;a.lids*=1-peak;a.blush=.86*show;
        a.puff=show;a.stretch+=.13*peak-.075*beat(p,.07,.27)-.065*bounce;
        a.angle+=side*5*wave(p)*show;a.shine+=.58*bounce;break;
      case 'sanft':
        direction(0,2);a.slant=-.48*peak;a.smile+=.58*show;
        a.angle+=side*9*peak;a.blush=.7*show;
        a.stretch-=.065*peak;a.happy+=show;a.lids*=1-beat(p,.43,.81);break;
      case 'zwinkern':
        direction(0,1);a.wink=side*hold(p,.18,.28,.54,.66);
        a.angle+=side*8*show;a.happy+=show;a.blush=.9*show;a.smile+=.5*peak;
        a.stretch+=.065*beat(p,.12,.44)-.036*beat(p,.44,.74);break;
      case 'staunen':
        direction(4,-6);a.lids*=1-blink;a.stars=peak;a.shine+=.78*show;
        a.stretch+=.115*beat(p,.11,.44)+.05*peak-.052*bounce;
        a.eyeW+=.105*show;a.eyeH+=.1*show;a.sway=side*7*show;break;
      case 'kicher':{
        const laugh=hold(p,.12,.23,.69,.82),giggle=wave(p*5)*laugh;
        direction(0,0);a.happy+=show;a.lids*=1-laugh;a.pinch=.72*laugh;
        a.puff=.72*laugh;a.blush=show;a.stretch+=.066*giggle-.055*laugh;
        a.angle+=5*wave(p*2)*show;a.roll=wave(p*5-.19)*laugh;break;
      }
      case 'skepsis':
        direction(8,1);a.upper+=.69*show;a.slant=.32*peak;
        a.wink=-side*.38*peak;a.angle-=side*7*peak;a.sway=-side*5*show;
        a.stretch-=.055*show;a.lids*=1-beat(p,.62,.75);break;
      case 'schmelzen':
        direction(0,4);a.happy+=show;a.lids*=1-peak;a.blush=show;
        a.stretch-=.29*show-.094*beat(p,.84,1);a.puff=show;
        a.sway=side*10*peak;a.roll=-.8*bounce;break;
      case 'niesen':{
        const inhale=beat(p,.09,.49),sneeze=beat(p,.43,.615),rebound=beat(p,.556,.79);
        direction(-2,-6+14*sneeze);a.stretch+=.16*inhale-.26*sneeze+.1*rebound-.05*beat(p,.73,.92);
        a.angle+=side*(-7*inhale+11*sneeze);a.puff=inhale;a.blush=show;
        a.lids*=1-hold(p,.31,.43,.615,.69);a.pinch=hold(p,.31,.43,.62,.69);
        a.roll=wave((p-.46)*4)*hold(p,.43,.51,.72,.95);a.small=.8*beat(p,.64,.92);break;
      }
      case 'verliebt':
        direction(0,0);a.lids*=1-blink;a.hearts=peak;a.blush=show;
        a.angle+=side*6*peak;a.smile+=.34*show;a.puff=.6*show;
        a.stretch+=.06*wave(p*3)*peak;a.sway=side*4*wave(p)*show;break;
      case 'mut':
        direction(1,1);a.slant=show;a.upper+=.55*show;a.puff=.94*peak;
        a.stretch-=.09*show-.06*beat(p,.18,.42);a.sway=side*6*peak;
        a.shine+=.55*beat(p,.15,.46);break;
      case 'scheu':
        direction(-7+9*ramp(p,.47,.54),8-6*ramp(p,.47,.54));
        a.angle-=8*side*show;a.blush=show;a.smile+=.7*show;a.upper+=.25*show;
        a.lids*=1-beat(p,.41,.53);a.stretch-=.11*show;a.sway=side*4*peak;break;
      case 'verdutzt':
        direction(6*wave(p),-1);a.lids*=1-blink;a.small=hold(p,.13,.19,.56,.67);
        a.stretch+=.095*beat(p,.1,.33)-.07*beat(p,.33,.79);
        a.angle+=side*6*beat(p,.32,.71);a.lids*=1-beat(p,.57,.7);break;
      case 'traurig':
        direction(0,4);a.slant=-.9*show;a.upper+=.18*show;a.dew=peak;
        a.stretch-=.085*show;a.blush=.86*show;a.sway=1.6*wave(p*6)*peak;
        a.lids*=1-beat(p,.68,.83);break;
      case 'knautsch':
        direction(0,1);a.stretch-=.225*show-.112*beat(p,.8,.99);
        a.happy+=show;a.lids*=1-peak;a.blush=show;a.dent=1.36*peak;
        a.roll=wave(p*3)*show;a.puff=.84*show;a.sway=side*8*wave(p*2)*show;break;
    }
    if(before){
      for(const field of Object.keys(before)){
        if(a[field]!==before[field])a[field]=before[field]*(1-blend)+a[field]*blend;
      }
    }
  }

  // The same reply poses are sampled for the native display. A grumble or wink
  // happens once, even when the answer lasts more than one speaking cycle.
  const moods=['warm','frech','muffelig','staunen','stolz','sanft','sachlich','trotzig','grummeln','zuversicht'];
  function delivery(a,mood,t){
    const u=hold(t,0,.19,.95,1.52);
    if(mood==='sanft'||mood==='sachlich'){
      const calm=mood==='sanft';
      a.crown*=.52;a.jowl*=.52;a.turn*=.66;a.pitch*=.65;a.flex*=.52;
      a.stretch=1+(a.stretch-1)*.52;a.angle*=.48;a.sway*=.5;a.smile*=calm?.7:.26;
      a.blush*=calm?1:.4;a.slant=calm?-.35*u:0;
      if(calm)a.angle+=4*u;
    }else if(mood==='trotzig'){
      // Briefly turn away, press the cheeks out and sneak a peek back.
      const sulk=hold(t,0,.24,.84,1.43),peek=hold(t,.68,.84,1.02,1.38);
      a.upper=.84*sulk;a.slant=.46*sulk;a.puff+=.8*sulk;
      a.gazeX+=-12*sulk+17*peek;a.angle-=7*sulk;a.sway-=6*sulk;
      a.stretch-=.11*sulk;a.wink=-.45*peek;a.smile*=1-sulk;
      a.lids*=1-beat(t,.22,.38);a.blush+=.32*sulk;
    }else if(mood==='grummeln'){
      // A low rumble, reluctant nod, then a soft spring back into motion.
      const rumble=hold(t,0,.12,.43,.72),nod=beat(t,.53,.9),lift=beat(t,.86,1.37);
      a.upper=.76*rumble;a.slant=.62*rumble;a.puff+=.77*rumble;
      a.roll+=.42*wave(t*5)*rumble;a.sway+=3*wave(t*5-.2)*rumble;
      a.stretch+=-.09*rumble-.14*nod+.085*lift;a.gazeY+=5*nod;
      a.lids*=1-nod;a.lift+=8*lift;a.wink=hold(t,.98,1.07,1.2,1.38);
      a.smile=a.smile*(1-rumble)+.6*lift;a.blush+=.38*lift;
    }else if(mood==='zuversicht'){
      const shy=beat(t,0,.74),bright=hold(t,.54,.87,1.08,1.52);
      a.angle+=8*shy-3*bright;a.gazeY+=6*shy;a.gazeX-=5*shy;
      a.blush+=.62*u;a.stretch+=-.065*shy+.065*bright;
      a.lids*=1-beat(t,.48,.73);a.smile+=.72*bright;a.shine+=.58*bright;
    }else if(mood==='muffelig'){
      a.upper=.72*u;a.slant=.7*u;a.smile*=1-u;a.puff+=.43*u;
      a.gazeX-=7*u;a.stretch-=.075*u;a.angle-=5*u;
    }else if(mood==='frech'){
      a.wink=hold(t,.31,.42,.64,.78);a.happy=u;a.angle+=5*u;a.blush+=.28*u;
    }else if(mood==='staunen'){
      a.stars=u;a.stretch+=.052*u;a.eyeW+=.065*u;a.shine+=.29*u;
    }else if(mood==='stolz'){
      a.happy=u;a.lids*=1-hold(t,.18,.35,.76,.98);a.puff+=.42*u;
      a.angle-=4*u;a.stretch+=.067*u;
    }
    return a;
  }

  // A short tap releases immediately. Holding keeps the first compression,
  // then gradually displaces the dough. Release unfreezes the hop clock.
  function touch(a,contact,now){
    const age=now-contact.start;
    const held=Math.max(0,Math.min(now,contact.end)-contact.start-.095);
    const t=age-held;
    if(t>1.45)return;
    const pressure=ramp(held,0,.24)*(1-ramp(t,.095,.33));
    const s=contact.side,h=hop(clamp(t/.68)),load=beat(t,0,.19);
    const cheek=s!==0,weight=hold(t,0,.115,.47,.77);
    const affection=hold(t,.46,.74,1.08,1.45);
    a.stretch*=1+(h.stretch-1)*(cheek?.41:.76);
    a.stretch=Math.max(.65,a.stretch-(cheek?.08:.155)*pressure);
    a.lift+=h.lift*(cheek?5:15);
    a.roll+=h.roll+.28*pressure*wave(held*1.8);
    a.happy+=(1-a.happy)*weight;
    a.blush+=(1-a.blush)*Math.max(weight,affection*.76);
    a.puff+=(1-a.puff)*Math.max(pressure,load);
    a.upper*=1-weight;a.slant*=1-weight;
    a.sway+=pressure*contact.drag*13;
    if(cheek){
      a.wink+=(s-a.wink)*weight;a.angle-=s*5*weight;
      a.side=s*(.55*load+.45*pressure);a.smile+=(1-a.smile)*weight*.63;
    }else{
      a.dent=(contact.crown?.72:.3)*load+.64*pressure;
      a.lids*=1-Math.max(ramp(held,0,.24)*(1-ramp(t,.28,.46)),ease(h.lift*1.3));
      a.pinch=contact.variant===2?weight:0;
    }
    if(held>.24||contact.variant===1)a.hearts+=affection*(1-a.hearts);
    else if(!cheek&&contact.variant===0)a.stars+=affection*(1-a.stars);
    else a.smile+=affection*(1-a.smile);
  }

  // Polar samples of a soft dome. Terms are precomputed once, including the
  // falloff of a fingertip at the crown and two lobes of a travelling ripple.
  // The face rides the upper mass while the bottom stays planted.
  const vertices=288;
  const contour=Array.from({length:vertices},(_,i)=>{
    const x=Math.cos(tau*i/vertices),y=Math.sin(tau*i/vertices);
    const base=clamp(y),cap=clamp(-y);
    return [x*(97+4*y),-93+91*y+14*base*x*x,
      7*x*(1-y*y)*(.6+y),x*12*y*(1-y*y),
      .5-.5*y,22*cap**12,17*x**9,base**3,
      cap*cap, (1-y*y)**2, 5*x*(1-y*y)*(1-2*base)];
  });
  function outline(a,sy,angle){
    const stress=clamp((1-sy)*4,-.7,1),lean=Math.sin(angle)*92;
    const spread=.62*stress+.54*a.puff;
    const roll=a.roll+.64*stress,ground=lean/97/(sy*Math.sqrt(sy)),side=Math.abs(a.side);
    const rim=new Path2D();
    for(let i=0;i<contour.length;i++){
      const [x,y,cheek,ripple,weight,dimple,press,base,top,mass,flex]=contour[i];
      let xx=x+cheek*spread+ripple*roll+a.sway*weight+a.crown*top+a.flex*flex;
      if(a.side*x>0)xx-=press*side;
      const yy=y+dimple*a.dent-ground*x*base
        +mass*(a.jowl+.024*x*a.turn)+top*1.7*a.flex;
      if(i)rim.lineTo(xx,yy);else rim.moveTo(xx,yy);
    }
    rim.closePath();
    return rim;
  }
  function oval(c,x,y,rx,ry,color,angle=0){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,angle,0,tau);c.fill();
  }
  function dough(c,a,sy,angle){
    const rim=outline(a,sy,angle);
    const hx=.72*a.sway+.72*a.crown-4*a.turn,hy=5*a.dent+2.2*a.pitch;
    const g=c.createRadialGradient(-26+hx,-141+hy,9,a.sway*.3,-103,113);
    g.addColorStop(0,'#fffefa');g.addColorStop(.52,'#fffaf7');
    g.addColorStop(.72,'#f8edf1');g.addColorStop(.91,'#ded0e3');g.addColorStop(1,'#bfaccb');
    c.fillStyle=g;c.fill(rim);
    c.save();c.clip(rim);
    // Warm bounce light along the left edge, cool reflected light under the chin.
    c.lineWidth=15;c.strokeStyle='#9974ad27';c.stroke(rim);
    c.lineWidth=6;c.strokeStyle='#fff9ed76';c.stroke(rim);
    const light=c.createRadialGradient(-72,-127,0,-72,-127,79);
    light.addColorStop(0,'#ffe4b747');light.addColorStop(1,'#ffe4b700');
    c.fillStyle=light;c.fillRect(-120,-190,199,160);
    oval(c,-39+hx,-159+hy,16-1.6*a.turn,5,'#ffffffcd',-.46);
    oval(c,-59+hx,-146+hy,4,3.2,'#ffffffbf',-.6);
    c.restore();c.lineJoin='round';c.lineWidth=2.25;c.strokeStyle='#584557';c.stroke(rim);
  }
  function cheek(c,x,y,s,a){
    c.save();c.translate(x,y);c.rotate(-s*.1);c.scale(1+.26*a.puff,.6+.18*a.blush);
    const g=c.createRadialGradient(0,0,1,0,0,21);
    g.addColorStop(0,'#ff918a');g.addColorStop(.58,'#ffa099e6');g.addColorStop(1,'#ffad9d00');
    c.globalAlpha*=.71+.28*clamp(a.blush);oval(c,0,0,21,21,g);
    c.globalAlpha*=clamp(a.blush*1.35);c.strokeStyle='#e96166';c.lineWidth=1.6;c.lineCap='round';
    c.beginPath();
    for(let j=-1;j<=1;j++){c.moveTo(5*j+1,-3);c.lineTo(5*j-1.6,3);}
    c.stroke();c.restore();
  }
  function star(c,x,y,r,color){
    c.fillStyle=color;c.beginPath();c.moveTo(x,y-r);
    for(let i=1;i<10;i++){
      const d=i%2?r*.51:r;
      c.lineTo(x+Math.sin(i*tau/10)*d,y-Math.cos(i*tau/10)*d);
    }
    c.closePath();c.fill();
  }
  function heart(c,r){
    c.save();c.scale(r,r);c.beginPath();c.moveTo(0,.92);
    c.bezierCurveTo(-.25,.67,-1,.21,-1,-.38);
    c.bezierCurveTo(-1,-.98,-.31,-1.03,0,-.55);
    c.bezierCurveTo(.31,-1.03,1,-.98,1,-.38);
    c.bezierCurveTo(1,.21,.25,.67,0,.92);
    c.fillStyle='#ff8198';c.fill();
    oval(c,-.57,-.48,.21,.12,'#fff4ea',-.74);c.restore();
  }
  function eye(c,img,s,a){
    const wink=clamp(s*a.wink),small=clamp(a.small);
    const open=clamp(clamp(a.lids+s*a.skew)*(a.eyeH-s*a.asym)*(1-wink),0,1.24);
    const ink=1-ease((open-.055)/.17),half=1-.61*small;
    const w=54*a.eyeW*half*(1-.067*s*a.turn-.036*a.turn*a.turn);
    const h=54*open*half*(1-.022*s*a.turn);
    c.save();c.translate(s*(39.4-1.9*a.turn*a.turn)+.79*a.gazeX+5.9*a.turn,
      -122+.82*a.gazeY+3.8*a.pitch+12*(1-open)+4*small+.7*s*a.turn*a.pitch);
    if(ink<1){
      c.save();c.globalAlpha*=1-ink;
      c.scale(w/54,h/54);
      // A sloping upper lid reads as determination or worry. Cheek pressure
      // raises the lower lid independently. Both mask the painted iris.
      const tilt=s*a.slant*14;
      const top=-28+30*a.upper+10*Math.abs(a.slant);
      const bottom=28-17*a.smile;
      if(top>-27||bottom<27){
        c.beginPath();c.moveTo(-29,top+tilt);c.quadraticCurveTo(0,top-5,29,top-tilt);
        c.lineTo(29,bottom+5);c.quadraticCurveTo(0,bottom-9,-29,bottom+5);c.closePath();c.clip();
      }
      c.drawImage(img,-27,-27,54,54);
      // The bright reflection disappears under the lid before the last sliver
      // closes. Keep the outline readable on a small display.
      if(open<.43){
        c.save();c.globalAlpha*=1-ramp(open,.21,.43);
        oval(c,0,0,25.2,25.4,'#211927');c.restore();
      }
      if(top>-16&&open>.35){
        // Keep a small catchlight below the lid even when the main reflection disappears.
        c.strokeStyle='#211927';c.lineWidth=2.3;c.beginPath();c.moveTo(-29,top+tilt);
        c.quadraticCurveTo(0,top-5,29,top-tilt);c.stroke();
        oval(c,-10,top+5+tilt*.35,4,3.2,'#fff');
      }
      const special=clamp(Math.max(a.hearts,a.stars));
      if(special>.001||small>.001){
        c.save();c.globalAlpha*=Math.max(special,small);
        oval(c,0,0,25.2,25.4,'#19121e');
        oval(c,-13,-15,4,3.3,'#fff',-.7);c.restore();
        if(a.stars>.001)star(c,0,1,20*a.stars,'#ffdc77');
        if(a.hearts>.001)heart(c,18*a.hearts);
      }
      if(a.dew>.001){
        c.save();c.globalAlpha*=a.dew;
        oval(c,0,14,18,8,'#8dcdf5c9');
        oval(c,-6,12,8,2,'#fff');oval(c,12,10,3,2,'#fff');c.restore();
      }
      const gleam=clamp(a.shine)*(1-small)*(1-special);
      if(gleam>.02){
        oval(c,-15+2*s-3*a.turn,7-3*a.pitch,3.8*gleam,3.8*gleam,'#fff');
        oval(c,9,-14,2.7*gleam,2.7*gleam,'#fff');
      }
      c.restore();
    }
    if(a.dew>.76&&open>.43){
      const size=ramp(a.dew,.76,1);
      c.save();c.translate(s*16,17*open+6*size);c.scale(size,size);
      c.beginPath();c.moveTo(0,-5);
      c.bezierCurveTo(2,-1,5,2,5,5);c.bezierCurveTo(5,12,-5,12,-5,5);
      c.quadraticCurveTo(-5,2,0,-5);c.fillStyle='#a1def2';c.fill();
      c.strokeStyle='#6793b6';c.lineWidth=1.2;c.stroke();
      oval(c,-1.7,4,1.3,1.8,'#fff');c.restore();
    }
    if(ink>0){
      c.save();c.globalAlpha*=ink;
      const pinch=clamp(a.pinch),curve=11-30*a.happy;
      c.scale(s,1);c.strokeStyle='#211927';c.lineCap='round';c.lineJoin='round';c.lineWidth=4.8+1.6*pinch;
      c.beginPath();c.moveTo(20-2*pinch,1-13*pinch);
      c.quadraticCurveTo(10,curve*.5*(1-pinch)-10*pinch,-16*pinch,curve*.5*(1-pinch));
      c.quadraticCurveTo(-10+18*pinch,curve*.5*(1-pinch)+10*pinch,-20+38*pinch,1+11*pinch);
      c.stroke();c.restore();
    }
    c.restore();
  }
  function draw(c,a,sy,angle,assets){
    dough(c,a,sy,angle);
    c.translate(.68*a.sway-6*a.side+.21*a.crown,6*a.dent+.28*a.jowl);
    for(const s of [-1,1]){
      cheek(c,s*(61+3*a.puff-13*clamp(s*a.side)-2*a.turn*a.turn)+a.gazeX*.32+5.6*a.turn,
        -87+a.gazeY*.51+3.1*a.pitch-4*a.smile+.77*a.jowl+1.4*s*a.turn,s,a);
      eye(c,s<0?assets.left:assets.right,s,a);
    }
  }
  window.MochiMimik={fields,period,articulate,express,draw,gesture,gestures,touch,contour,moods,delivery,highlight};
})();
