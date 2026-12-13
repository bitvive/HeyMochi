// Run with Playwright/Chromium. Only the test clock/date and loop lengths are simulated.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../mochi_setup/payload/www/heymochi'));
const url=pathToFileURL(path.join(root,'index.html')).href;
const taps=[
  ['winterstube','baumschmuck',214,150],['winterstube','einpacken',237,301],
  ['kueche','zimtsterne',133,211],['kueche','kakao',588,98],
  ['bad','lichterschiff',219,269],['bad','schneeblasen',272,89],
  ['schlafzimmer','sternenlicht',289,138],['schlafzimmer','schneekugel',581,164],
  ['waschraum','stiefel',387,128],['waschraum','muetze',132,67],
  ['garage','beladen',748,105],['garage','glocken',561,290]
];
async function main(){
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:960,height:480},hasTouch:true});
    const errors=[],requests=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('request',req=>requests.push(req.url()));
    page.on('requestfailed',req=>{if(req.failure().errorText!=='net::ERR_ABORTED')errors.push(req.url());});
    await page.clock.install({time:new Date('2026-12-12T08:00:00Z')});
    const open=async query=>{
      await page.goto(url+query);
      await page.evaluate(()=>Mochi.ready);
      await page.locator('.room').evaluate(e=>e.decode());
    };
    const status=()=>page.evaluate(()=>MochiZimmer.status());
    const tour=()=>page.locator('#tour').getAttribute('aria-pressed');
    await open('?display');
    assert.equal((await status()).fest,true);
    assert.deepEqual(await page.evaluate(()=>['2026-11-28','2026-11-29','2027-01-06','2027-01-07','2027-11-28','2028-12-02','2028-12-03'].map(MochiFest.inSeason)),[false,true,true,false,true,false,true]);
    assert.deepEqual(requests.filter(s=>s.includes('-fest.webp')).map(v=>v.split('/').pop()),['winterstube-fest.webp']);
    await page.emulateMedia({reducedMotion:'reduce'});
    for(const [room,id,x,y] of taps){
      await page.evaluate(room=>MochiZimmer.spiele('ruhen',{room,instant:true}),room);
      await page.locator('.room').evaluate(e=>e.decode());
      await page.touchscreen.tap(x,y);
      const s=await status();assert.equal(s.id,id);assert.equal(s.room,room);assert.equal(s.pausiert,true);
      assert.equal(await page.locator('#festive button:not([hidden])').count(),2);
      await page.clock.runFor(3800); // Let the overlay controls hide before comparing pixels.
      const canvas=()=>page.locator('#scene').screenshot();
      const before=await canvas();
      await page.clock.runFor(250);
      assert(before.equals(await canvas()),id+' moves during reduced motion');
      await page.evaluate(()=>{
        MochiZimmer.gespraech('listening');MochiZimmer.gespraech('responding');MochiZimmer.gespraech('idle');
      });
      const back=await status();assert.equal(back.id,id);assert.equal(back.sekunden,s.sekunden);
    }
    await page.keyboard.press('Escape');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.locator('#sound').click();
    await page.setViewportSize({width:390,height:844});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(process.env.MOCHI_SCREENSHOTS)await page.screenshot({path:path.join(process.env.MOCHI_SCREENSHOTS,'mobile.png'),fullPage:true});
    await page.setViewportSize({width:1190,height:940});
    await page.evaluate(()=>MochiZimmer.spiele('baumschmuck',{instant:true,fortsetzen:5}));
    await page.locator('.room').evaluate(e=>e.decode());
    await page.clock.runFor(400);
    if(process.env.MOCHI_SCREENSHOTS)await page.screenshot({path:path.join(process.env.MOCHI_SCREENSHOTS,'desktop.png'),fullPage:true});
    await page.evaluate(()=>{
      window.seen=[];
      window.addEventListener('mochi-szene',({detail:s})=>{if(!s.unterwegs)seen.push(s.id);});
      for(const a of Object.values(Mochi.activities))if(a.group==='Alltag')a.duration=.15;
    });
    await page.locator('#tour').click();
    assert.equal(await tour(),'true');
    await page.evaluate(()=>{MochiZimmer.gespraech('listening');MochiZimmer.gespraech('idle');});
    assert.equal(await tour(),'true');
    for(let i=0;i<18;i++){
      await page.clock.runFor(4500);
      if(await page.evaluate(()=>MochiFest.ids.every(id=>seen.includes(id))))break;
    }
    assert.deepEqual(await page.evaluate(()=>MochiFest.ids.filter(id=>!seen.includes(id))),[]);
    await page.locator('#pause').click();
    const remaining=await page.locator('#tour').innerText();
    await page.clock.fastForward(2*60000);
    assert.equal(await page.locator('#tour').innerText(),remaining);
    await page.locator('#pause').click();
    await page.clock.fastForward(28*60000);assert.equal(await tour(),'true');
    await page.clock.fastForward(2*60000);assert.equal(await tour(),'false');
    assert.equal((await status()).automatisch,true);
    await open('?runde=30');
    const end=(await status()).rundeBis;
    assert.equal(await tour(),'true');
    await open('');
    await page.evaluate(rundeBis=>MochiZimmer.spiele('kakao',{room:'kueche',fortsetzen:4.2,auto:true,rundeBis}),end);
    assert.equal((await status()).rundeBis,end);
    assert.equal(await tour(),'true');
    await page.locator('#tour').click();assert.equal(await tour(),'false');
    await page.clock.setSystemTime(new Date('2026-12-12T20:59:54Z'));
    await open('?display');
    await page.touchscreen.tap(420,360);await page.locator('#tour-display').tap();
    assert.equal(await tour(),'true');
    await page.clock.runFor(6000);assert.equal(await tour(),'false');
    assert.equal((await status()).id,'schlafen');
    await page.clock.setSystemTime(new Date('2027-01-06T22:59:58Z'));
    await page.clock.runFor(3500);
    assert.equal((await status()).fest,false);
    requests.length=0;await open('?start=baumschmuck');
    assert.equal((await status()).fest,false);
    assert.equal(await page.evaluate(()=>MochiZimmer.spiele('glocken')),false);
    assert.equal(await page.locator('#christmas').isVisible(),false);
    assert(!requests.some(s=>s.includes('-fest.webp')));
    await open('?fest=an');assert.equal((await status()).fest,true);
    await page.clock.setSystemTime(new Date('2026-12-24T11:00:00Z'));
    await open('?fest=aus');assert.equal((await status()).fest,false);
    assert.deepEqual(errors,[]);
    console.log('Verified all 12 activities, touch, lazy loading, voice return, reduced motion, tour, night, calendar and overrides.');
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
