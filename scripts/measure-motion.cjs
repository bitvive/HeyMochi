// Run a real-time pass over every action, or a full 30-minute visit with --tour.
// Instruments the actual visible canvas. No artificial clock or animation frame callbacks.
const {chromium,webkit}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(process.argv.slice(2).find(arg=>!arg.startsWith('--'))||path.join(__dirname,'../mochi_setup/payload/www/heymochi'));
const tour=process.argv.includes('--tour');
// Optional Chrome CPU slowdown for repeatable stress tests on a development host.
const slowdown=Number(process.argv.find(arg=>arg.startsWith('--cpu='))?.slice(6)??1);
assert(Number.isFinite(slowdown)&&slowdown>=1&&slowdown<=20,'--cpu expects a factor from 1 to 20');
assert(slowdown===1||!process.argv.includes('--webkit'),'CPU throttling needs Chromium');
async function main(){
  const browser=await (process.argv.includes('--webkit')?webkit:chromium).launch();
  try{
    const page=await browser.newPage({viewport:{width:960,height:480},reducedMotion:'no-preference'});
    if(slowdown!==1){
      const session=await page.context().newCDPSession(page);
      await session.send('Emulation.setCPUThrottlingRate',{rate:slowdown});
    }
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.addInitScript(()=>{
      // Reproducible morning lighting without speeding up time.
      const Base=Date, offset=Base.parse('2026-12-13T08:00:00Z')-Base.now();
      window.Date=class extends Base{
        constructor(...args){super(...(args.length?args:[Base.now()+offset]));}
        static now(){return Base.now()+offset;}
      };
      localStorage.setItem('mochi-ton','aus');
      let last, frames=[];
      const original=CanvasRenderingContext2D.prototype.clearRect;
      CanvasRenderingContext2D.prototype.clearRect=function(...args){
        if(this.canvas.id==='scene'){
          const now=performance.now();
          if(last!==undefined&&now-last>1)frames.push(now-last);
          last=now;
        }
        return original.apply(this,args);
      };
      window.measure=()=>{
        const values=frames.sort((a,b)=>a-b);
        frames=[];last=undefined;
        const quantile=q=>+(values[Math.floor(q*(values.length-1))]||0).toFixed(1);
        return {frames:values.length,fps:+(1000*values.length/values.reduce((a,b)=>a+b,0)).toFixed(1),
          median:quantile(.5),p95:quantile(.95),p99:quantile(.99),max:quantile(1),
          over50:values.filter(t=>t>50.5).length,over100:values.filter(t=>t>100.5).length};
      };
      window.seen=new Set();window.rooms=new Set();
      addEventListener('mochi-szene',e=>{
        if(!e.detail.unterwegs){seen.add(e.detail.id);rooms.add(e.detail.room);}
      });
    });
    await page.goto(pathToFileURL(path.join(root,'index.html')).href+'?display&fest=an'+(tour?'&runde=30':''));
    await page.evaluate(()=>Mochi.ready);
    console.log(JSON.stringify({version:browser.version(),tour,slowdown,started:new Date()}));
    if(tour){
      await page.evaluate(()=>measure());
      for(let minute=1;minute<=30;minute++){
        await page.waitForTimeout(60000);
        const stats=await page.evaluate(()=>({id:MochiZimmer.status().id,rooms:rooms.size,
          scenes:seen.size,dom:document.querySelectorAll('*').length,...measure()}));
        console.log(JSON.stringify({minute,...stats}));
        assert(stats.frames>0);
      }
      await page.waitForTimeout(1400);
      const end=await page.evaluate(()=>({seen:[...seen],rooms:[...rooms],missing:MochiFest.ids.filter(id=>!seen.has(id)),status:MochiZimmer.status()}));
      console.log(JSON.stringify(end));
      assert.equal(end.status.rundeBis,0);
      assert(end.status.automatisch);
      assert.equal(end.rooms.length,7);
      assert.deepEqual(end.missing,[]);
    }else{
      const actions=await page.evaluate(onlyStories=>Object.entries(Mochi.activities)
        .filter(([,a])=>!onlyStories||a.story).map(([id,a])=>[id,a.duration]),process.argv.includes('--stories'));
      for(const [id,duration] of actions){
        await page.evaluate(id=>{MochiZimmer.spiele(id,{instant:true,quiet:true});measure();},id);
        await page.waitForTimeout(duration*1000);
        const metrics=await page.evaluate(()=>measure());
        console.log(JSON.stringify({id,...metrics}));
        assert(metrics.frames>0,id);
      }
      await page.evaluate(()=>{document.getElementById('pause').click();measure();});
      await page.waitForTimeout(1100);
      assert.equal((await page.evaluate(()=>measure())).frames,0);
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
