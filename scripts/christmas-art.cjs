// Run with Node + Playwright/Chromium. Render only original transparent ornaments.
// No backgrounds or character bitmaps are included in these layers.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const web=path.resolve(process.argv[2]||path.join(__dirname,'../mochi_setup/payload/www/heymochi'));
async function main(){
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage();
    await page.goto(require('node:url').pathToFileURL(path.join(web,'index.html')).href);
    for(const room of await page.evaluate(()=>Object.keys(MochiHaus.rooms))){
      const layers=await page.evaluate(illustrate,room);
      for(const [suffix,data] of Object.entries(layers)){
        fs.writeFileSync(path.join(web,'assets/haus/'+room+suffix+'.webp'),Buffer.from(data.split(',')[1],'base64'));
      }
    }
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});

function illustrate(room){
  const {at,path,oval,box,ramp,glow,star,flake,bauble,bow,gift,stocking,cookie,candle,cream,ink,gold,red,pine}=MochiFest.art;
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d');
  canvas.width=1920;canvas.height=960;c.scale(2,2);
  c.lineCap=c.lineJoin='round';
  let seed=8127;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const pi=Math.PI,sin=Math.sin,cos=Math.cos;
  function line(x,y,a,b,col,w){
    c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke();
  }
  function shade(x,y,rx,ry){
    at(c,x,y,1,0,()=>{
      c.scale(rx,ry);
      const g=c.createRadialGradient(0,0,.12,0,0,1);
      g.addColorStop(0,'#2e1014bf');g.addColorStop(1,'#2e101400');oval(c,0,0,1,1,g);
    });
  }
  function bulb(x,y,r=2.3){
    glow(c,x,y,r*6,.68);oval(c,x,y,r,r*1.1,'#fff6b8','#ef9734',.8);
    oval(c,x-.5,y-.6,r*.56,r*.62,'#fffce2');
  }
  function sprig(x,y,length,angle,w,light){
    const hues=light?['#294639','#36604a','#568059','#909759','#b6ad61']:['#162e2c','#1d3b33','#285342','#426244','#70834b'];
    at(c,x,y,1,angle,()=>{
      line(0,0,length,0,hues[0],w*.45);
      for(let j=0;j<length*1.65;j++){
        const f=rnd(),h=w*(.4+rnd()*.65)*(1-f*.56),sy=j%2?1:-1;
        const col=hues[Math.min(4,Math.floor(rnd()*3)+(sy<0?1:0)+(rnd()<.09?1:0))];
        line(length*f,0,length*f+h*(.4+rnd()),sy*h,col,.6+rnd()*1.25);
      }
    });
  }
  function berries(x,y){
    for(const [a,b] of [[-4,-1],[3,-3],[1,3]]){
      oval(c,x+a,y+b,3.8,3.6,'#a12424','#602227',.6);oval(c,x+a-1,y+b-1,1.8,1.6,'#f46b45');
    }
  }
  function swag(x,y,x2,y2,drop,thick=1){
    const len=Math.hypot(x2-x,y2-y);
    const point=u=>[x+(x2-x)*u,y+(y2-y)*u+4*u*(1-u)*drop];
    for(let i=0;i<2;i++)for(let j=0;j<len;j+=3.8){
      const u=j/len,[a,b]=point(u);
      sprig(a,b+2-rnd()*5,thick*(12+12*rnd()),(u>.5?pi:0)+rnd()*1.7-.85,thick*7,i);
    }
    const n=Math.floor(len/24);
    for(let i=0;i<=n;i++){
      const [a,b]=point(i/n);
      if(i%4===0)berries(a,b);
      else if(i%4===2)bauble(c,a,b+6,5.6,i%8===2?gold:red);
      bulb(a+7,b+2+rnd()*4,2);
    }
  }
  function wreath(x,y,r,citrus=false){
    at(c,x,y,r/44,0,()=>{
      oval(c,0,2,34,34,null,'#24151d70',22);
      oval(c,0,0,34,34,null,'#193d33',18);
      for(let i=0;i<120;i++){
        c.rotate(pi/60);sprig(33+rnd()*4,0,14+rnd()*12,pi*.65+rnd()-.5,8,i%3);
      }
      for(let i=0;i<12;i++){
        c.rotate(pi/6);if(i%2)berries(34,0);
        else if(citrus)orange(35,0,8);else bauble(c,35,0,5,gold);
        bulb(37,8,1.9);
      }
      bow(c,0,-34,1.08);
    });
  }
  function lantern(x,y,r,rot=0){
    glow(c,x,y,r*2.7,.58);
    at(c,x,y,r/30,rot,()=>{
      for(let i=0;i<7;i++){
        c.rotate(2*pi/7);
        path(c,'M0 0L-6 -12L0 -30L6 -12Z',ramp(c,-30,30,'#dc7a33','#ffda7c','#fffacf'),'#b96334',.72);
        path(c,'M0 0L0 -30L6 -12Z','#af4a2233');
        for(let j=0;j<4;j++)oval(c,-1,-10-j*3,1,1,'#fffde3');
      }
      glow(c,0,0,19,.93);star(c,0,0,6,'#fffad3',null);
    });
  }
  function tree(){
    const x=214,y=54;
    shade(212,303,143,23);
    box(c,201,246,26,54,3,'#562d21',ink);
    for(let n=0;n<3;n++)oval(c,214,287+n*7,33-n*2,8,'#94522e',ink);
    // Downturned layered branches and individual needles, lit from the left.
    for(let row=8;row>=0;row--){
      const w=17+row*9.5,top=y+row*22,bottom=top+30+row*1.3;
      c.beginPath();c.moveTo(x,top-12);
      for(let i=-1;i<=1.01;i+=.04)c.lineTo(x+i*w,bottom+5*cos(i*pi)+rnd()*6);
      c.closePath();c.fillStyle=ramp(c,top,bottom-top,'#48664a','#1a352f');c.fill();
      for(let layer=0;layer<3;layer++){
        for(let i=0;i<26;i++){
          const side=i%2?1:-1,u=rnd(),dx=side*w*u,dy=(bottom-top)*(1-.14*layer)-5*u+4*rnd();
          const len=15+11*rnd()+w*.096;
          const ang=pi*.5-side*(u*1.23+rnd()*.35);
          sprig(x+dx-len*cos(ang),top+dy-len*sin(ang),len,ang,8,layer===2&&rnd()>.22);
        }
      }
    }
    for(let i=0;i<5;i++){
      const w=22+16*i,b=88+i*38;
      for(let j=0;j<=10+i*3;j++){
        const u=j/(10+i*3)*2-1;
        const xx=x+w*u,yy=b+17*(1-u*u)+u*(i%2?11:-11);
        if(j%3===0)bulb(xx,yy,2.4);else oval(c,xx,yy,1.7,1.7,gold,ink,.45);
      }
    }
    for(const [i,[a,b]] of [[-11,39],[15,63],[-27,81],[3,91],[39,106],[-8,122],[-46,118],[25,137],
      [56,151],[-29,153],[1,163],[-65,165],[37,184],[-39,192],[77,193],[-5,205],[-78,199]].entries()){
      if(i%5===3)cookie(c,x+a,y+b,10,1,.25);
      else if(i%5===1)bow(c,x+a,y+b,.47);
      else bauble(c,x+a,y+b,i<4?7:9,i%3?red:gold);
    }
    glow(c,x,y,60,.75);
    star(c,x,y,26,ramp(c,y-25,48,'#fffbc1','#ffc744','#c87122'),'#8c502c');
    for(let i=0;i<5;i++)at(c,x,y,1,i*pi*.4,()=>{
      path(c,'M0 0V-25L7 -10Z','#ffffb58f');path(c,'M0 0V-25L-7 -10Z','#9f4b1f40');
    });
    glow(c,x,y,16,.9);
    for(const [a,b,s,col,tie] of [[138,306,1.12,red,gold],[273,305,1.26,pine,gold],[237,321,.86,gold,red],[166,321,.77,'#39616b',cream],[301,319,.65,red,cream]]){
      shade(a,b,47*s,9*s);gift(c,a,b,s,col,tie);
    }
  }
  function orange(x,y,r){
    oval(c,x,y,r,r,'#e47827','#924022',1.2);oval(c,x,y,r*.79,r*.79,'#ee9239','#ffe0a2',1.6);
    for(let i=0;i<8;i++)line(x,y,x+cos(i*pi/4)*r*.77,y+sin(i*pi/4)*r*.77,'#ffe0a2',1);
  }
  function bakery(){
    shade(140,249,70,10);
    at(c,136,246,1,0,()=>{
      path(c,'M-40 1V-45L-10 -81L22 -48V0Z','#bd632f',ink,2);
      path(c,'M22 0V-45L49 -49V-5Z','#8b432a',ink,1.5);
      box(c,16,-91,14,32,1,'#a34f2c',cream,2);
      box(c,13,-93,20,7,3,cream,ink);
      path(c,'M-10 -81L21 -84L60 -46L23 -42Z','#9a472b',ink,2);
      for(let i=0;i<4;i++)path(c,`M${-8+9*i} ${-80+10*i}q6 8 12 0q6 7 15 -2`,null,cream,3);
      path(c,'M-47 -40L-10 -82L25 -42L59 -46M-9 -82L21 -85L60 -46',null,cream,7);
      box(c,-36,-37,53,35,3,null,cream,2);
      box(c,-19,-25,19,25,8,'#7c3d28',cream,2);
      oval(c,-5,-11,2,2,gold);
      for(const x of [-29,8,35]){
        box(c,x-5,-31,11,14,1,'#ffc752',cream,1.6);
        line(x,-31,x,-18,ink,1);line(x-5,-24,x+6,-24,ink,1);glow(c,x,-24,16,.46);
      }
      cookie(c,-10,-52,12);
      for(let i=0;i<9;i++)oval(c,-46+i*9,-42-10*Math.min(i,8-i),3.7,3.7,i%2?red:pine,cream,.8);
      path(c,'M-46 0Q-24 -6 -15 0T26 -3L52 -5',null,cream,5);
    });
  }
  switch(room){
    case 'winterstube':
      swag(303,43,497,28,21,.85);swag(497,28,701,41,20,.85);
      bow(c,496,24,.88);wreath(838,122,46);tree();break;
    case 'kueche':
      bakery();swag(220,43,394,30,17,.75);swag(609,29,781,46,16,.75);
      for(const [x,y,i] of [[257,103,0],[335,116,1],[420,97,0],[588,97,1],[680,129,0],[747,107,1]]){
        line(x,52,x,y,ink,1.4);
        if(i)orange(x,y,15);else cookie(c,x,y,22,1,.14);
        bow(c,x,y-17,.41);
      }
      wreath(837,91,36);shade(261,197,47,5);
      oval(c,262,193,35,5,'#c39674',ink);
      for(let j=0;j<3;j++)cookie(c,243+j*18,179-j%2*4,15,1,j*.3);
      break;
    case 'bad':
      swag(364,34,560,26,23,.72);swag(560,26,754,34,23,.72);
      wreath(273,89,50,true);
      for(const [x,y,r] of [[411,119,15],[468,91,10],[670,99,10],[718,123,15]]){
        line(x,45,x,y,'#f2c594',1);orange(x,y,r);bow(c,x,y-r,.35);
      }
      shade(210,282,46,6);oval(c,210,280,35,6,'#b76a31',ink);
      candle(c,195,278,.86);candle(c,216,278,1.2);candle(c,229,280,.65);
      sprig(192,281,34,0,5,1);berries(212,280);break;
    case 'schlafzimmer':
      swag(8,21,153,29,17,.76);swag(155,29,419,25,24,.75);
      for(const [x,y,r] of [[208,103,24],[289,138,39],[366,94,20]]){
        line(x,45,x,y,ink,1);lantern(x,y,r,.05);
      }
      line(471,45,754,151,ink,1.6);
      for(let i=0;i<11;i++)bulb(473+i*28,47+i*10.45,2.7);
      shade(580,202,45,6);
      oval(c,580,164,34,34,'#a1cece55','#ffefd9',1.5);
      oval(c,580,187,24,7,cream);
      for(const [x,y,r] of [[572,174,11],[572,160,8]]){
        oval(c,x,y,r,r,cream,ink);oval(c,x-3,y-2,1.45,1.45,ink);oval(c,x+3,y-2,1.45,1.45,ink);
      }
      box(c,563,165,18,4,2,red);box(c,566,147,12,8,1,pine);box(c,562,153,20,3,1,pine);
      for(let i=0;i<3;i++)sprig(594,185-i*8,13,-1.57,9-i,1);
      oval(c,560,148,4,6,'#ffffffaa');box(c,552,190,56,13,4,red,ink);box(c,549,198,62,5,2,gold,ink);
      bow(c,581,193,.47);
      stocking(c,887,215,.94,-.12,red);break;
    case 'waschraum':
      swag(284,34,466,28,17,.75);swag(466,28,651,34,17,.75);
      path(c,'M264 63Q470 133 670 63',null,ink,2.8);
      for(let i=0;i<5;i++){
        const x=310+i*79,y=108-21*((i-2)/2)**2;
        stocking(c,x,y,1.06,i%2?-.15:.12,[red,pine,red,'#416676',red][i]);
        box(c,x-6,y-15,5,16,1,'#dca55f',ink,.8);
      }
      wreath(811,112,42);bow(c,129,66,.85);break;
    case 'garage':
      swag(42,43,226,76,19,.86);swag(226,76,381,99,17,.86);
      bow(c,224,74,.86);
      for(const [x,y] of [[106,130],[274,159],[348,139]]){
        line(x,y-57,x,y,ink,1.3);lantern(x,y,17,.25);
      }
      wreath(562,293,39);shade(732,141,105,6);
      gift(c,697,138,.92,red,gold);gift(c,758,138,1.12,pine,gold);gift(c,801,141,.76,gold,red);
      bow(c,894,84,1.1);break;
  }
  const out=document.createElement('canvas');out.width=960;out.height=480;
  const brush=out.getContext('2d');brush.imageSmoothingQuality='high';brush.drawImage(canvas,0,0,960,480);
  // A subtle grain keeps the illustrated layers close to the wooden rooms.
  const pixels=brush.getImageData(0,0,960,480);
  for(let n=0;n<pixels.data.length;n+=4)if(pixels.data[n+3]>100){
    const value=(rnd()-.5)*17;
    for(let k=0;k<3;k++)pixels.data[n+k]+=value;
  }
  brush.putImageData(pixels,0,0);
  const thumb=document.createElement('canvas');thumb.width=200;thumb.height=100;
  const mini=thumb.getContext('2d');mini.imageSmoothingQuality='high';mini.drawImage(canvas,0,0,200,100);
  return {'-fest':out.toDataURL('image/webp',.94),'-fest-klein':thumb.toDataURL('image/webp',.85)};
}
