const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
// Pass two extracted display web directories. Compare A to itself as well
// as A to B, since rasterization need not be bit-exact across canvases.
const [baseline,candidate]=process.argv.slice(2);
assert(baseline&&candidate,'Usage: node measure-pixels.cjs <old web> <new web>');
async function compare(engine){
  const browser=await engine.launch();
  try{
    const page=await browser.newPage({viewport:{width:960,height:480},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',err=>errors.push(String(err)));
    page.on('requestfailed',r=>errors.push(r.url()));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.hostname!=='mochi.test')return route.abort();
      if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:
        ['first','second','third'].map(k=>'<iframe width="960" height="480" src="/'+k+'/index.html?display&fest=an"></iframe>').join('')});
      const [,id,...parts]=url.pathname.split('/');
      const root=path.resolve(id==='third'?candidate:baseline);
      const file=path.resolve(root,...parts);
      if(!file.startsWith(root+path.sep))return route.abort();
      return route.fulfill({path:file});
    });
    await page.clock.setFixedTime(new Date('2026-12-13T08:30:00Z'));
    await page.addInitScript(()=>{Math.random=()=>.31;localStorage.setItem('mochi-ton','aus');});
    await page.goto('https://mochi.test/');
    const results=await page.evaluate(async()=>{
      const rooms=Array.from(document.querySelectorAll('iframe'),f=>f.contentWindow);
      await Promise.all(rooms.map(w=>w.Mochi.ready));
      for(const id of ['kochen','baden','strecken','waesche','polieren','lesen']){
        for(const w of rooms)w.MochiZimmer.spiele(id,{instant:true,quiet:true});
        await Promise.all(rooms.map(w=>w.document.querySelector('.room').decode()));
        await new Promise(resolve=>setTimeout(resolve,150));
      }
      // Each page gets its own fresh buffer, including the first readback.
      const contexts=rooms.map(()=>{
        const c=document.createElement('canvas');c.width=960;c.height=480;
        return c.getContext('2d',{willReadFrequently:true});
      });
      const samples=[];
      for(const [id,a] of Object.entries(rooms[0].Mochi.activities)){
        const all=rooms[0].MochiHaus.rooms;
        const dest=a.room||Object.keys(all).find(r=>all[r].actions.includes(id))||'winterstube';
        for(const q of [.1,.48,.83]){
          for(const w of rooms)if(!w.MochiZimmer.spiele(id,{room:dest,instant:true,quiet:true,fortsetzen:a.duration*q}))throw Error(id);
          await Promise.all(rooms.map(w=>w.document.querySelector('.room').decode()));
          // All three background images must have completed their load handler before sampling.
          for(const w of rooms)w.MochiZimmer.spiele(id,{room:dest,instant:true,quiet:true,fortsetzen:a.duration*q});
          const images=rooms.map((w,index)=>{
            const ctx=contexts[index];
            ctx.drawImage(w.document.querySelector('.room'),0,0);
            ctx.drawImage(w.document.querySelector('#scene'),0,0);
            return new Uint32Array(ctx.getImageData(0,0,960,480).data.buffer);
          });
          let repeat=0,changed=0;
          for(let j=0;j<images[0].length;j++){
            if(images[0][j]!==images[1][j])repeat++;
            if(images[0][j]!==images[2][j])changed++;
          }
          samples.push({id,q,repeat,changed});
        }
      }
      return samples;
    });
    const data={version:browser.version(),poses:results.length};
    for(const key of ['repeat','changed']){
      const counts=results.map(r=>r[key]).sort((a,b)=>a-b);
      data[key]={equal:counts.filter(x=>!x).length,median:counts[59],max:counts.at(-1),sum:counts.reduce((s,n)=>s+n,0)};
    }
    console.log(JSON.stringify(data));
    assert.deepEqual(errors,[]);
    assert.equal(results.length,120);
  }finally{await browser.close();}
}
(async()=>{for(const engine of [chromium,webkit])await compare(engine)})().catch(err=>{console.error(err);process.exitCode=1;});
