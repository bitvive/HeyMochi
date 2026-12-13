(() => {
  'use strict';
  const {ease}=window.Mochi, tau=2*Math.PI;
  const section=(p,a,b)=>ease((p-a)/(b-a));
  function oval(c,x,y,rx,ry,fill){
    c.fillStyle=fill; c.beginPath(); c.ellipse(x,y,rx,ry,0,0,tau); c.fill();
  }
  function leaf(c,x,y){
    oval(c,x-3,y,4,2,'#67854d'); oval(c,x+1,y-2,2,4,'#486f49');
  }
  function vegetable(c,x,y,angle){
    c.save(); c.translate(x,y); c.rotate(angle); c.fillStyle='#dd8848'; c.strokeStyle='#99542f';
    c.beginPath(); c.moveTo(-5,-6); c.quadraticCurveTo(-3,-10,5,-6); c.quadraticCurveTo(5,0,0,11);
    c.quadraticCurveTo(-3,6,-5,-6); c.fill(); c.stroke(); leaf(c,0,-8); c.restore();
  }
  const pantry=new Image();
  function prepareKitchen(repaint){
    if(!pantry.src||(repaint&&pantry.complete&&!pantry.naturalWidth&&!pantry.onload))
      window.Mochi.loadAsset(pantry,'kuehlschrank',repaint);
  }
  function fridge(c,p,img){
    prepareKitchen();
    const open=section(p,.015,.11)*(1-section(p,.20,.28));
    if(open>.001 && img.complete && img.naturalWidth){
      c.save(); c.beginPath(); c.roundRect(217,202,97,117,6); c.clip();
      if(pantry.complete&&pantry.naturalWidth)c.drawImage(pantry,217,202,97,117);
      else {c.fillStyle='#b9b29b';c.fillRect(217,202,97,117);}
      c.drawImage(img,216,201,101,120,216,201,101*(1-.91*open),120);
      c.restore();
    }
  }
  function kitchen(c,p){
    const take=section(p,.12,.19), carry=section(p,.26,.44);
    const x=296+51*take+195*carry,y=245-10*take-16*Math.sin(carry*Math.PI);
    if(p>.12 && p<.58){
      c.save();c.globalAlpha*=section(p,.12,.14)*(1-section(p,.55,.58));
      vegetable(c,x,y,-.6+carry*2.1);c.restore();
    }
    const chop=section(p,.44,.49)*(1-section(p,.60,.65));
    if(chop>0){
      c.save();c.globalAlpha*=chop;c.translate(550,227-11*Math.abs(Math.sin(tau*p*21))*chop);c.rotate(-.16);
      c.fillStyle='#c9d1c7'; c.strokeStyle='#756f62'; c.beginPath();c.roundRect(-13,-3,25,8,2);c.fill();c.stroke();
      c.fillStyle='#6b4833';c.fillRect(12,-2,11,4);c.restore();
    }
    for(let i=0;i<5;i++){
      const start=.49+i*.019, toss=section(p,.63+i*.025,.72+i*.025);
      if(p<start||toss>=1)continue;
      const xx=536+i*5+(697-536-i*5)*toss, yy=235-38*toss-57*Math.sin(Math.PI*toss);
      c.save();c.globalAlpha*=section(p,start,start+.006)*(1-section(toss,.94,1));
      oval(c,xx,yy,4.7,3.8,i%2?'#e49550':'#84a465'); oval(c,xx-1,yy-1,2.1,1.3,'#e1c491');c.restore();
    }
    if(p>.78&&p<.90){
      c.save();c.globalAlpha*=section(p,.78,.79)*(1-section(p,.89,.90));
      stir(c,(p-.78)/.12);c.restore();
    }
  }
  function stir(c,p){
    const a=tau*p*2,x=697+13*Math.cos(a),y=195+2*Math.sin(a);
    c.save();c.strokeStyle='#634732';c.lineWidth=5;c.lineCap='round';
    c.beginPath();c.moveTo(x,y);c.lineTo(x-9-5*Math.sin(a),y-23);c.stroke();
    c.strokeStyle='#bc8b5a';c.lineWidth=2;c.stroke();c.restore();
    for(let i=0;i<2;i++){
      const u=(p*2+i/2)%1;c.save();c.globalAlpha*=.6*Math.sin(Math.PI*u);
      c.strokeStyle='#fff3d8';c.lineWidth=2;c.beginPath();c.moveTo(682+14*i,189-18*u);
      c.quadraticCurveTo(673+14*i,181-18*u,681+14*i,173-18*u);c.stroke();c.restore();
    }
  }
  function plane(c,p){
    const fold=section(p,.09,.43), fly=section(p,.50,.96);
    c.save();c.translate(553+196*fly,394-111*Math.sin(Math.PI*fly)-4*fly);
    c.globalAlpha*=section(p,0,.045)*(1-section(p,.91,1));c.rotate(-.15-.45*Math.sin(fly*tau));
    c.strokeStyle='#90775f';c.lineWidth=1.1;c.fillStyle='#f9e4bd';c.beginPath();
    c.moveTo(-20,-13+13*fold);c.lineTo(22,-12*fold);c.lineTo(12-24*fold,17);c.lineTo(-22,12-16*fold);c.closePath();c.fill();c.stroke();
    c.beginPath();c.moveTo(-16,6);c.lineTo(20,-12*fold);c.lineTo(-7,12);c.stroke();c.restore();
  }
  function socks(c,p){
    for(let i=0;i<2;i++){
      const u=section(p,.05+i*.38,.41+i*.38);
      c.save();c.globalAlpha*=section(p,0,.05)*(1-section(p,.91,1));
      c.translate(685-64*u+i*12,307+54*u-48*Math.sin(Math.PI*u));c.rotate(-.30+.7*Math.sin(Math.PI*u));
      c.fillStyle=i?'#b56b58':'#c37a62';c.strokeStyle='#714d47';c.lineWidth=1.4;
      c.beginPath();c.moveTo(-6,-12);c.lineTo(6,-12);c.lineTo(6,5);c.quadraticCurveTo(5,13,-11,11);c.quadraticCurveTo(-18,8,-7,4);c.closePath();c.fill();c.stroke();
      c.fillStyle='#edcfaa';c.fillRect(-6,-10,12,4);c.restore();
    }
  }
  function fruit(c,p){
    const x=704+13*Math.sin(tau*p),y=263+2*Math.cos(tau*p*2);
    oval(c,x,y,9,7,'#dca73e');oval(c,x-2,y-2,5,3,'#f1ce67');leaf(c,x+1,y-7);
  }
  function star(c,p){
    const u=section(p,.29,.63);
    if(u<=0||u>=1)return;
    const x=193+154*u,y=70+63*u;
    c.save();c.globalAlpha*=Math.sin(Math.PI*u);c.strokeStyle='#f7e9bc';c.lineWidth=1.6;
    c.beginPath();c.moveTo(x-16,y-7);c.lineTo(x,y);c.stroke();oval(c,x,y,2,2,'#fff5ce');c.restore();
  }
  window.MochiDinge={prepareKitchen,fridge,kochen:kitchen,ruehren:stir,origami:plane,socken:socks,yuzu:fruit,sterne:star};
})();
