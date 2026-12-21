// Station coordinates and effects share the painted rooms' 960 × 480 coordinate system.
(() => {
  'use strict';
  const rooms = {
    winterstube: {
      label:'Wohnzimmer', alt:'Warme Winterstube mit Papierlaterne und Blick auf verschneite Berge',
      hint:'Tippe auf Teetisch, Buch, Kissen oder Fenster.', entry:'huepfen',
      actions:['ruhen','huepfen','schnee','tee','lesen','origami','schlafen'],
      window:[308,83,387,161], floor:318,
      stations:[['tee',807,394,66,51],['lesen',263,405,60,30],['schlafen',139,362,76,30],
        ['schnee',502,164,193,81,'rect']]
    },
    bad: {
      label:'Badezimmer', alt:'Ofuro aus hellem Zedernholz mit warmem Wasser, Holzeimer und Schneefenster',
      hint:'Tippe auf die Holzwanne, damit Mochi ins warme Wasser hüpft.', entry:'baden',
      actions:['baden','yuzu','ruhen'], window:[377,68,368,113], floor:378, stations:[['baden',683,293,225,69]]
    },
    schlafzimmer: {
      label:'Schlafzimmer', alt:'Futon mit indigoblauer Steppdecke auf Tatami unter einem Holzdach',
      hint:'Tippe aufs Kopfkissen zum Schlummern oder auf die Decke zum Strecken.', entry:'strecken',
      actions:['strecken','sterne','schlafen','mittagsschlaf','ruhen'], window:[169,44,225,201], floor:375,
      stations:[['schlafen',481,308,90,35],['strecken',711,305,196,63]]
    },
    waschraum: {
      label:'Waschraum', alt:'Wäschekorb und cremefarbene Waschmaschine neben einem steinernen Waschbecken',
      hint:'Tippe auf Wäschekorb oder Waschmaschine, damit Mochi ihr Tuch faltet.', entry:'waesche',
      actions:['waesche','socken','ruhen'], window:[299,68,339,54], floor:375,
      stations:[['waesche',698,326,59,48],['waesche',806,263,78,87,'rect']]
    },
    kueche: {
      label:'Küche', alt:'Kleine Winterküche mit grünem Kühlschrank, Schneidebrett und goldenem Suppentopf',
      hint:'Tippe auf Kühlschrank oder Brett zum Kochen, auf den Topf zum Umrühren.', entry:'kochen',
      actions:['kochen','ruehren','ruhen'], window:[312,82,379,117], floor:340,
      stations:[['kochen',266,261,53,62,'rect'],['kochen',547,235,65,21,'rect'],['ruehren',695,213,50,26]]
    },
    simulator: {
      label:'Simulator', alt:'Simrig mit Rennsitz, Entwicklerplatz mit silbernem Laptop und eine Lötecke',
      hint:'Tippe auf die Lötecke, den Schreibtisch oder das Simrig.', entry:'simrig',
      actions:['ruhen'], window:[429,83,234,48],floor:340,
      stations:[['simrig',228,220,140,105,'rect'],['entwickeln',541,200,163,58,'rect'],['loeten',836,187,115,67,'rect']]
    },
    garage: {
      label:'Garage', alt:'Mintgrüner kleiner Kei-Wagen in einer Holzgarage mit Blick ins verschneite Tal',
      hint:'Tippe auf das kleine Auto. Mochi poliert den Scheinwerfer, bis er glänzt.', entry:'polieren',
      actions:['polieren','ruhen'], window:[38,63,367,118,367,294,104,311,104,254,38,254], floor:379,
      stations:[['polieren',685,264,191,119]]
    }
  };

  const tau=Math.PI*2;
  const {ease}=window.Mochi;
  function suds(c,x,y,r,alpha) {
    c.save(); c.globalAlpha*=alpha;
    c.beginPath(); c.arc(x,y,r,0,tau);
    c.fillStyle='rgba(190,229,226,.36)'; c.fill();
    c.strokeStyle='#e4f6ed'; c.lineWidth=1.2; c.stroke();
    c.beginPath(); c.arc(x-.1*r,y-.1*r,r*.55,3.55,4.95); c.stroke();
    c.restore();
  }

  function bath(c,t) {
    for(let i=0;i<3;i++){
      const u=(t/3.5+i/3)%1;
      c.save(); c.globalAlpha=.42*Math.sin(Math.PI*u);
      c.lineWidth=2; c.strokeStyle='#fff4db'; c.lineCap='round';
      const x=573+i*94+5*Math.sin(u*tau), y=247-u*34;
      c.beginPath(); c.moveTo(x,y); c.bezierCurveTo(x-9,y-9,x+9,y-14,x+1,y-26); c.stroke(); c.restore();
    }
  }
  function ripples(c,t,water=1) {
    for(let i=0;i<2;i++){
      const u=(t/2.5+i/2)%1;
      c.save(); c.globalAlpha=.63*water*Math.sin(Math.PI*u); c.lineWidth=1.5; c.strokeStyle='#d2e6df';
      c.beginPath(); c.ellipse(649,268,46+31*u,4+4*u,0,.07,Math.PI-.07); c.stroke(); c.restore();
    }
    const u=(t/3)%1;
    suds(c,697+7*Math.sin(t),264-29*u,3.5+2*u,water*Math.sin(Math.PI*u));
  }
  function clipBath(c,water=1) {
    const drop=230*(1-water);
    c.translate(0,drop);
    c.beginPath(); c.moveTo(0,0); c.lineTo(960,0); c.lineTo(960,250);
    c.lineTo(903,252); c.bezierCurveTo(871,285,537,290,475,258);
    c.lineTo(0,258); c.closePath();c.translate(0,-drop);c.clip();
  }
  function laundry(c,p) {
    // Lift the cloth out of the basket, fold it across, then set it back down.
    const lift=ease(p/.25)*(1-ease((p-.64)/.27));
    const fold=ease((p-.28)/.31)*(1-ease((p-.84)/.16));
    c.save(); c.translate(686-53*lift,303-38*lift); c.rotate(-.08-.14*lift);
    const width=39-17*fold, hang=23-9*fold;
    c.fillStyle='#414f70'; c.strokeStyle='#30384c'; c.lineWidth=1.5;
    c.beginPath(); c.moveTo(-width,-5); c.quadraticCurveTo(0,-11,width,-4);
    c.lineTo(width-4,hang); c.quadraticCurveTo(0,hang-5,-width-2,hang+2); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle='#d4c6a9'; c.lineWidth=1; c.setLineDash([2.4,2.4]);
    for(let i=-1;i<=1;i++){
      c.beginPath(); c.moveTo(i*width*.6-5,2); c.lineTo(i*width*.6+5,hang-4);
      c.moveTo(i*width*.6+5,2); c.lineTo(i*width*.6-5,hang-4); c.stroke();
    }
    c.restore();
    c.save(); c.translate(810,257); c.rotate(p*tau*2);
    c.strokeStyle='rgba(185,196,201,.40)'; c.lineCap='round'; c.lineWidth=2;
    for(let i=0;i<3;i++){
      c.beginPath(); c.arc(0,0,20+i,0,.78); c.stroke(); c.rotate(tau/3);
    }
    c.restore();
  }
  function polish(c,p) {
    const rub=ease(p/.12)*(1-ease((p-.64)/.12));
    const x=504+9*rub*Math.cos(tau*p*5), y=283-18*rub+6*rub*Math.sin(tau*p*5);
    c.save(); c.translate(x,y); c.rotate(-.28+.28*rub*Math.sin(tau*p*5));
    c.fillStyle='#d7a24f'; c.strokeStyle='#896641'; c.lineWidth=1.5;
    c.beginPath(); c.roundRect(-13,-6,26,15,5); c.fill(); c.stroke();
    c.fillStyle='#f8d78a'; c.beginPath(); c.roundRect(-13,-7,26,10,5); c.fill(); c.stroke();
    c.fillStyle='#c3934e'; c.fillRect(-7,-3,2,2); c.fillRect(2,-4,3,2); c.restore();
    for(let i=0;i<5;i++){
      const u=(p*4+i/5)%1;
      suds(c,x+3+i*3+4*Math.sin(u*tau+i),y-6-27*u,2.5+(i%3),rub*Math.sin(Math.PI*u));
    }
    const shine=Math.sin(Math.PI*ease((p-.72)/.25));
    if(shine>.01){
      c.save(); c.translate(510,259); c.scale(shine,shine); c.fillStyle='#fff5cf';
      c.beginPath(); c.moveTo(0,-12); c.quadraticCurveTo(1,-2,9,0);
      c.quadraticCurveTo(1,1,0,12); c.quadraticCurveTo(-1,1,-9,0);
      c.quadraticCurveTo(-1,-2,0,-12); c.fill(); c.restore();
    }
  }
  // Count complete gestures. Most actions (a jump, a sip, a finished dish) happen once.
  const cycles={
    lesen:[8,13], schnee:[4,7], sterne:[5,9], baden:[3,5],
    waesche:[2,4], socken:[2,3], ruehren:[2,3], polieren:[1,2], ruhen:[2,3]
  };
  const between=(low,high)=>low+Math.floor(Math.random()*(high-low+1));
  function repetitions(id){return cycles[id]?between(...cycles[id]):1;}

  // A visit stays in one room. Rest where the preceding gesture finished.
  function visit(room,festive,tour,variant){
    const pause=()=>({id:'ruhen',loops:between(1,2)});
    const linger=()=>({id:'ruhen',loops:between(3,5)});
    const extra=festive?rooms[room].actions.filter(id=>window.Mochi.activities[id].fest):[];
    const include=id=>tour||extra[variant]===id;
    const part=id=>include(id)?[id,pause()]:[];
    let steps;
    switch(room){
      case 'winterstube':
        steps=[...part('baumschmuck'),'tee',pause(),variant?'schnee':'lesen',
          ...(variant?['origami',pause()]:['tee',pause()]),...part('einpacken'),variant?'lesen':'schnee'];
        break;
      case 'kueche':
        steps=['kochen',pause(),'ruehren',linger(),...part('zimtsterne'),...part('kakao')];
        break;
      case 'bad':
        // Stay in the water between activities. A floor pose would pop out of the tub.
        steps=['baden',...(include('lichterschiff')?['lichterschiff']:[]),'yuzu','baden',
          ...(include('schneeblasen')?['schneeblasen']:[])];
        break;
      case 'schlafzimmer':
        steps=['strecken',pause(),...part('schneekugel'),...part('sternenlicht'),'sterne'];
        break;
      case 'waschraum':
        steps=[...part('muetze'),...(variant?['socken',pause(),'waesche']:['waesche',pause(),'socken']),
          pause(),...part('stiefel')];
        break;
      case 'simulator':
        steps=[];
        break;
      case 'garage':
        steps=['polieren',linger(),{id:'polieren',loops:1},pause(),...part('beladen'),...part('glocken')];
        break;
    }
    if(!tour||room==='simulator'){
      const options=window.MochiGeschichten.byRoom[room];
      const story=options[variant%options.length];
      if(room==='simulator')steps.push(story.ids[0],pause(),story.ids[1],pause(),story.ids[2]);
      else steps.push(...story.ids);
    }
    if(room!=='bad'){
      if(steps.at(-1).id==='ruhen')steps.pop();
      steps.push(linger());
    }
    return steps.map(step=>typeof step==='string'?{id:step,loops:repetitions(step)}:step);
  }
  function itinerary(current,first,previous){
    const order=Object.keys(rooms);
    for(let i=order.length-1;i>0;i--){
      const j=between(0,i);[order[i],order[j]]=[order[j],order[i]];
    }
    const index=first?order.indexOf(first):order.findIndex(room=>room!==current&&room!==previous);
    order.unshift(...order.splice(index,1));
    if(order[1]===current)order.push(order.splice(1,1)[0]);
    return order;
  }
  window.MochiHaus={rooms,bath,ripples,clipBath,laundry,polish,visit,itinerary,repetitions};
})();
