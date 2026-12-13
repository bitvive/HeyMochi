// Exercise the deployed browser bridge entirely on loopback. No microphone,
// live display, real room reports, or Home Assistant credentials are needed.
const {chromium,webkit}=require('playwright');
const {createServer}=require('node:http');
const {once}=require('node:events');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(process.argv.slice(2).find(a=>!a.startsWith('--'))||path.join(__dirname,'../live/mochi_turn_display/web'));
const version=fs.readFileSync(path.join(root,'version.txt'),'utf8').trim();
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.wav':'audio/wav'};
async function main(){
  const browser=await (process.argv.includes('--webkit')?webkit:chromium).launch();
  const reports=[],errors=[],pending=new Set();
  const state={rev:0,phase:'idle',display_version:version,resume:{}};
  const notify=(phase,update={},status=200)=>{
    Object.assign(state,update,{phase,rev:state.rev+1});
    for(const res of pending)res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(state));
    pending.clear();
  };
  const host=createServer((req,res)=>{
    const u=new URL(req.url,'http://localhost');
    if(u.pathname==='/haus/ereignisse'){
      if(Number(u.searchParams.get('since'))!==state.rev)
        return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(state));
      pending.add(res);
      res.on('close',()=>pending.delete(res));
      return;
    }
    if(u.pathname==='/haus/szene'){
      let data='';
      req.on('data',s=>data+=s);
      req.on('end',()=>{reports.push(JSON.parse(data));res.writeHead(204).end();});
      return;
    }
    const file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return res.writeHead(404).end();
    const type=types[path.extname(file)]||'application/octet-stream';
    res.writeHead(200,{'Content-Type':type});
    fs.createReadStream(file).pipe(res);
  });
  host.listen(0,'127.0.0.1');
  await once(host,'listening');
  try{
    const url='http://127.0.0.1:'+host.address().port+'/?display&live&fest=an';
    const page=await browser.newPage({viewport:{width:960,height:480},reducedMotion:'no-preference'});
    page.on('pageerror',err=>errors.push(String(err)));
    await page.addInitScript(()=>{
      const Base=Date,offset=Base.parse('2026-12-13T08:30:00Z')-Base.now();
      window.Date=class extends Base{
        constructor(...args){super(...(args.length?args:[Base.now()+offset]));}
        static now(){return Base.now()+offset;}
      };
      if(location.protocol==='http:')localStorage.setItem('mochi-ton','aus');
    });
    const ready=async()=>{
      await page.evaluate(()=>Mochi.ready);
      await page.waitForFunction(()=>!!window.MochiZimmer);
    };
    const reported=async id=>{
      for(let i=0;i<200;i++){
        if(reports.at(-1)?.id===id&&pending.size===1)return reports.at(-1);
        await page.waitForTimeout(20);
      }
      throw Error('Missing report for '+id+', last '+JSON.stringify(reports.at(-1)));
    };
    const is=async id=>page.waitForFunction(id=>MochiZimmer.status().id===id,id,{timeout:6500});
    const play=async id=>page.evaluate(id=>MochiZimmer.spiele(id,{auto:true,quiet:true,instant:true,fortsetzen:2,loops:3}),id);
    await page.goto(url);await ready();
    await reported('huepfen');
    await play('lesen');
    const before=await reported('lesen');
    const turn=await page.evaluate(()=>Date.now());
    const resume={...before,turn};
    notify('listening',{resume});await is('zuhoeren');
    for(const [phase,id] of [['processing','denken'],['responding','antworten'],['listening','zuhoeren'],['responding','antworten'],['done','erledigt']]){
      await page.waitForTimeout(100);
      notify(phase);await is(id);
    }
    assert.equal(reports.at(-1).id,'lesen');
    const countBeforeReturn=reports.length;
    notify('idle');await is('lesen');
    const back=await page.evaluate(()=>MochiZimmer.status());
    assert.equal(back.room,before.room);
    assert(Math.abs(back.sekunden-before.sekunden)<.5);
    await reported('lesen');
    assert.deepEqual(reports.slice(countBeforeReturn).map(r=>r.id),['lesen'],
      'send the restored scene once, even when the idle transition itself emits a scene');
    // Browser closed by the native view and reopened after another turn.
    await play('kochen');
    const cooking=await reported('kochen');
    notify('listening',{resume:{...cooking,turn:await page.evaluate(()=>Date.now())}});
    await is('zuhoeren');
    await page.goto('about:blank');
    notify('idle');
    await page.goto(url);await ready();await is('kochen');
    const reopened=await reported('kochen');
    assert.equal(reopened.room,cooking.room);
    assert(Math.abs(reopened.sekunden-cooking.sekunden)<.5);
    // Drop a long poll. The room must keep moving, then recover by itself.
    notify('listening');await is('zuhoeren');
    await page.waitForTimeout(120);
    assert.equal(pending.size,1);
    // A replacement process may reuse the same numeric revision. Waiting
    // for a change from that revision would leave the old phase on screen.
    const previousRevision=state.rev;
    notify('idle',{},503);
    state.rev=previousRevision;
    await page.waitForTimeout(400);
    const live=await page.evaluate(()=>MochiZimmer.status());
    assert(live.id==='zuhoeren'&&live.sekunden>.25);
    await is('kochen');
    await reported('kochen');
    // Hide and restore from the page cache while the failed poll is backing
    // off. Its old timer must never start a second event stream.
    const failed=page.waitForResponse(r=>r.status()===503);
    notify('idle',{},503);
    await failed;
    await page.evaluate(()=>{
      window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}));
      window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    });
    await reported('kochen');
    await page.waitForTimeout(3300);
    assert.equal(pending.size,1,'only one poll after a cached page resumes');
    if(process.argv.includes('--stall')){
      // The server normally completes a poll within 25 seconds. Leave this
      // connection open but never answer it, as on a half-open Wi-Fi link.
      notify('listening');
      await is('zuhoeren');
      await reported('kochen');
      state.phase='idle';
      state.rev++;
      await page.waitForFunction(()=>MochiZimmer.status().id==='kochen',null,{timeout:41000});
      await reported('kochen');
    }
    // Pause a manual action, then let the native turn replace the page.
    await page.evaluate(()=>MochiZimmer.spiele('tee',{instant:true,quiet:true,fortsetzen:3.35}));
    await reported('tee');
    const pausedPost=page.waitForRequest(req=>req.url().endsWith('/haus/szene')&&req.postDataJSON().pausiert,
                                        {timeout:2500});
    await page.evaluate(()=>document.getElementById('pause').click());
    const paused=(await pausedPost).postDataJSON();
    assert.equal(paused.automatisch,false);
    notify('listening',{resume:{...paused,turn:await page.evaluate(()=>Date.now())}});
    await is('zuhoeren');
    await page.goto('about:blank');
    notify('idle');
    await page.goto(url);await ready();await is('tee');
    const restored=await page.evaluate(()=>MochiZimmer.status());
    assert.equal(restored.pausiert,true,'manual pause survives a native turn');
    assert.equal(restored.sekunden,paused.sekunden);
    await page.evaluate(()=>document.getElementById('pause').click());
    await reported('tee');
    // Simulate a newer package being announced while answering. Reload only at idle.
    const replacement=version+'-test';
    notify('responding',{display_version:replacement});await is('antworten');
    assert.equal(page.url(),url);
    await page.waitForTimeout(100);
    notify('idle');
    await page.waitForURL(u=>u.searchParams.get('mochi_version')===replacement,{timeout:6500});
    await ready();await reported('huepfen');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({version:browser.version(),handoff:back.id,reopen:reopened.id,retry:true,idleReload:true,reports:reports.length}));
  }finally{
    await browser.close();
    host.closeAllConnections();
    host.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
