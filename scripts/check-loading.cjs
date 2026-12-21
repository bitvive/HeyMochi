// Drop image requests without a real network. Exercise first load, lazy room
// layers and a change of destination during the retry delay.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const root=path.resolve(process.argv.slice(2).find(arg=>!arg.startsWith('--'))||
  path.join(__dirname,'../mochi_setup/payload/www/heymochi'));
async function main(){
  const browser=await (process.argv.includes('--webkit')?webkit:chromium).launch();
  try{
    const page=await browser.newPage({viewport:{width:960,height:480},reducedMotion:'reduce'});
    const errors=[],attempts=new Map();
    const failures={'winterstube.webp':1,'kueche.webp':2,'kueche-fest.webp':1,
      'kuehlschrank.webp':2,'garage.webp':1,'bad.webp':Infinity};
    page.on('pageerror',e=>errors.push(String(e)));
    await page.route('**/*',async r=>{
      const url=new URL(r.request().url()),name=path.basename(url.pathname);
      const file=path.resolve(root,'.'+url.pathname);
      if(url.hostname!=='mochi.test'||!file.startsWith(root+path.sep))return r.abort();
      const n=(attempts.get(name)||0)+1;
      attempts.set(name,n);
      if(n<=failures[name])return r.fulfill({status:503,body:''});
      return r.fulfill({path:file});
    });
    await page.addInitScript(()=>{
      window.painted=new Set();
      const draw=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(image,...rest){
        if(image.src)painted.add(new URL(image.src).pathname.split('/').pop());
        return draw.call(this,image,...rest);
      };
      localStorage.setItem('mochi-ton','aus');
    });
    await page.clock.setFixedTime(new Date('2026-12-13T08:30:00Z'));
    await page.goto('http://mochi.test/index.html?display&start=ruhen&fest=an');
    await page.evaluate(()=>Mochi.ready);
    const room=()=>page.locator('.room').evaluate(img=>({
      name:new URL(img.src).pathname.split('/').pop(),width:img.naturalWidth
    }));
    const play=id=>page.evaluate(id=>MochiZimmer.spiele(id,{instant:true,quiet:true,fortsetzen:1.75}),id);
    await page.waitForTimeout(1400);
    const initial=await room();
    assert.equal(attempts.has('kueche.webp'),false);
    await play('kochen');
    await page.waitForTimeout(1600);
    const kitchen=await room();
    const drawn=await page.evaluate(()=>[...painted]);
    const dropped=page.waitForResponse(r=>r.url().endsWith('/garage.webp')&&r.status()===503);
    await play('polieren');await dropped;
    await play('waesche');
    await page.waitForTimeout(1200);
    const latest=await room();
    await play('baden');
    await page.waitForTimeout(1800);
    const result={initial,kitchen,latest,decor:drawn.includes('kueche-fest.webp'),
      pantry:drawn.includes('kuehlschrank.webp'),bad:attempts.get('bad.webp'),
      actor:drawn.includes('auge-links.webp')&&drawn.includes('auge-rechts.webp')};
    console.log(JSON.stringify({version:browser.version(),...result}));
    assert.deepEqual(result,{
      initial:{name:'winterstube.webp',width:960},kitchen:{name:'kueche.webp',width:960},
      latest:{name:'waschraum.webp',width:960},decor:true,pantry:true,bad:3,actor:true
    });
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
