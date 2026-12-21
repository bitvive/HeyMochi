// Exercise actual buttons, pressure, release and interruption with deterministic display timing.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
async function main(){
  const browser=await (process.argv.includes('--webkit')?webkit:chromium).launch();
  try{
    const page=await browser.newPage({viewport:{width:960,height:480},hasTouch:true,reducedMotion:'no-preference'});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.addInitScript(()=>{
      const Base=Date;
      window.Date=class extends Base{
        constructor(...args){super(...(args.length?args:[Date.now()]));}
        static now(){return Base.parse('2026-12-13T08:30:00Z');}
      };
      localStorage.setItem('mochi-ton','aus');
      let n=0,time=0;
      const jobs=new Map();
      window.requestAnimationFrame=f=>{jobs.set(++n,f);return n;};
      window.cancelAnimationFrame=i=>jobs.delete(i);
      window.step=(count=1)=>{
        for(let i=0;i<count;i++){
          time+=1000/60;
          const batch=[...jobs.values()];jobs.clear();
          batch.forEach(fn=>fn(time));
        }
      };
    });
    const root=path.resolve(__dirname,'../live/mochi_turn_display/web/index.html');
    await page.goto(pathToFileURL(root).href+'?display&start=ruhen&fest=an');
    const result=await page.evaluate(async()=>{
      await Mochi.ready;
      if(document.querySelector('#gestures canvas'))throw Error('thumbnails allocated in display mode');
      const original=Mochi.actor;
      Mochi.actor=(ctx,id,t,move,a)=>{
        if(ctx.canvas.id==='scene')window.pose={...a};
        return original(ctx,id,t,move,a);
      };
      const unique=new Set();
      let min=2,max=0;
      for(const [id,p] of Object.entries(MochiMimik.highlight)){
        if(!MochiZimmer.mimik(id))throw Error(id);
        step(1);
        for(let i=0;i<151;i++){
          step();
          for(const k of [...MochiMimik.fields,'eyeH','eyeW','lids','stretch']){
            if(!Number.isFinite(pose[k]))throw Error(id+' '+k);
          }
          min=Math.min(min,pose.stretch);max=Math.max(max,pose.stretch);
          if(i===Math.round(p*150))unique.add(MochiMimik.fields.map(k=>pose[k].toFixed(2)).join());
        }
        if(document.querySelector('#gestures [aria-pressed=true]'))throw Error('stuck gesture '+id+JSON.stringify(MochiZimmer.status()));
      }
      window.resetMochi=()=>{MochiZimmer.spiele('ruhen',{instant:true,quiet:true,fortsetzen:.1});step(2);};
      resetMochi();
      return {unique:unique.size,min,max};
    });
    assert.equal(result.unique,16);
    assert(result.min>.65&&result.min<.74&&result.max>1.13&&result.max<1.3);
    const step=n=>page.evaluate(n=>{step(n);return window.pose;},n);
    const reset=()=>page.evaluate(()=>resetMochi());
    for(const s of [-1,1]){
      await reset();
      await page.touchscreen.tap(480+s*55,320);
      const wink=await step(12);
      assert(wink.wink*s>.9,'wrong eye');
      assert.equal((await step(100)).wink,0);
    }
    await reset();
    if(!process.argv.includes('--webkit')){
      const session=await page.context().newCDPSession(page);
      const touch=(type,x)=>session.send('Input.dispatchTouchEvent',{
        type,touchPoints:x?[{x,y:269,id:7}]:[]
      });
      await touch('touchStart',480);await step(33);
      await touch('touchMove',545);await touch('touchMove',555);
      const moved=await step(9);
      assert(moved.dent>.95&&moved.sway>9,'lost touch during drag');
      await touch('touchEnd');
      assert((await step(12)).lift>10);
      await reset();
    }
    await page.mouse.move(480,269);await page.mouse.down();
    const hold=await step(36);
    assert(hold.dent>.95&&hold.stretch<.78&&hold.lids<.1,JSON.stringify(hold));
    await page.mouse.move(550,270);
    assert((await step(6)).sway>9);
    await page.mouse.up();
    assert((await step(12)).lift>10);
    assert((await step(34)).hearts>.8);
    assert.equal((await step(65)).dent,0);
    await reset();
    await page.mouse.move(480,269);await page.mouse.down();await step(33);
    const [before,after]=await page.evaluate(()=>{
      const pre=window.pose;MochiZimmer.gespraech('listening');return [pre,window.pose];
    });
    for(const k of ['stretch','angle','dent','puff','roll','sway','lids'])assert.equal(before[k],after[k],k);
    await page.mouse.up();
    assert.equal((await step(16)).dent,0);
    await page.evaluate(()=>{MochiZimmer.gespraech('idle');document.getElementById('back').click();});
    assert.equal(await page.locator('#gestures canvas').count(),16);
    for(const width of [320,390,660,768,960,1280]){
      await page.setViewportSize({width,height:820});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout '+width);
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForTimeout(100);
    await page.evaluate(()=>document.querySelector('#gestures button').click());
    const still=await step(1);
    assert(await page.evaluate(()=>MochiZimmer.status().pausiert));
    assert.deepEqual(await step(25),still);
    for(const width of [320,960]){
      await page.setViewportSize({width,height:width===320?640:480});
      const results=await page.evaluate(()=>{
        const click=id=>document.getElementById(id).click();
        const option=i=>document.querySelectorAll('#answers button')[i].click();
        const line=()=>document.getElementById('question').textContent;
        const answers=['Sieben','Winzige Wassertropfen','Von der Sonne','Vier','Eis','Viermal','Kreis'];
        const result=[];
        MochiZimmer.spiele('ruhen',{room:'winterstube',instant:true,quiet:true});
        click('riddle');
        for(const word of answers){
          const q=line(),opts=[...document.querySelectorAll('#answers button')];
          const which=opts.findIndex(b=>b.textContent===word);
          if(which<0)throw Error(q+' '+word);
          option((which+1)%3);
          if(!line().startsWith(q)||line()===q||document.documentElement.scrollWidth>innerWidth)throw Error('hint');
          option(which);
          if(!line().startsWith('Genau!'))throw Error(line());
          result.push(MochiZimmer.status().room);
          option(0);
        }
        option(3);option(3);
        if(!line().startsWith('Nach sechs'))throw Error('solution');
        click('end-riddle');
        if(!document.getElementById('puzzle').hidden)throw Error('exit');
        click('riddle');MochiZimmer.gespraech('listening');
        if(!document.getElementById('puzzle').hidden)throw Error('interruption');
        MochiZimmer.gespraech('idle');
        return result;
      });
      assert.equal(new Set(results).size,7);
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({version:browser.version(),...result,pressure:true,winks:2,layouts:6,reduced:true,riddles:7}));
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
