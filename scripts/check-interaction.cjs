// Real vsync and actual pointer events. Measure dispatch to the first changed
// actor submission, excluding network, display scan-out and hardware latency.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(process.argv.slice(2).find(arg=>!arg.startsWith('--'))||path.join(__dirname,'../mochi_setup/payload/www/heymochi'));
const url=pathToFileURL(path.join(root,'index.html')).href+'?display&live&fest=an';
async function main(){
  const browser=await (process.argv.includes('--webkit')?webkit:chromium).launch();
  try{
    const page=await browser.newPage({viewport:{width:960,height:480},hasTouch:true});
    const errors=[];
    page.on('pageerror',err=>errors.push(String(err)));
    await page.addInitScript(()=>localStorage.setItem('mochi-ton','aus'));
    await page.goto(url);
    await page.evaluate(()=>Mochi.ready);
    await page.evaluate(()=>{
      const draw=Mochi.actor;
      let prior=0,start=null,initial;
      window.latencies=[];
      const canvas=document.getElementById('scene');
      canvas.addEventListener('pointerdown',()=>{
        start=performance.now();initial=prior;
      },true);
      Mochi.actor=(ctx,id,t,move,a)=>{
        const value=a.stretch;
        draw(ctx,id,t,move,a);
        if(start!==null&&Math.abs(value-initial)>.0005){
          latencies.push(performance.now()-start);start=null;
        }
        prior=value;
      };
    });
    for(let i=0;i<30;i++){
      await page.evaluate(()=>MochiZimmer.spiele('ruhen',{room:'winterstube',instant:true,quiet:true,fortsetzen:1}));
      await page.touchscreen.tap(480,309);
      await page.waitForFunction(count=>latencies.length===count,i+1,{timeout:3500});
      await page.waitForTimeout(95);
    }
    const latency=await page.evaluate(()=>latencies.sort((a,b)=>a-b));
    console.log(JSON.stringify({version:browser.version(),events:latency.length,median:latency[14],p95:latency[28],max:latency[29]}));
    await page.evaluate(()=>{
      const z=MochiZimmer;
      for(let i=0;i<36;i++)z.spiele(['kochen','baden','muetze','sternenlicht','polieren','tee'][i%6],{quiet:true});
    });
    await page.waitForTimeout(900);
    const room=await page.evaluate(()=>({
      scene:MochiZimmer.status().room,img:document.querySelector('.room').naturalWidth,
      covers:document.querySelectorAll('.previous-room').length,visible:getComputedStyle(document.getElementById('scene')).visibility
    }));
    assert.deepEqual(room,{scene:'winterstube',img:960,covers:0,visible:'visible'});
    await page.evaluate(()=>{
      const z=MochiZimmer;
      z.spiele('kochen',{instant:true,quiet:true,fortsetzen:7.25});
      document.querySelector('#assist button').click();
      document.getElementById('pause').click();
    });
    await page.waitForTimeout(1800);
    const paused=await page.evaluate(()=>MochiZimmer.status());
    assert(paused.pausiert&&paused.id==='kochen'&&paused.sekunden===7.25);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
