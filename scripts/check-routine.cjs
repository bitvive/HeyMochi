// Chromium regression test for the actual scheduler. Advance its clock in 100 ms
// steps between paints. The animation definitions and real trip lengths stay intact.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
// Pass an older web directory and --report for a baseline without the new assertions.
const root=path.resolve(process.argv.slice(2).find(arg=>arg!=='--report')||path.join(__dirname,'../mochi_setup/payload/www/heymochi'));
const runs=Number(process.env.MOCHI_TEST_RUNS||10);
assert(Number.isSafeInteger(runs)&&runs>0);
const url=pathToFileURL(path.join(root,'index.html')).href;
const source=fs.readFileSync(path.join(root,'zimmer.js'),'utf8');
const report=process.argv.includes('--report');
const fixture=`
  window.run=seconds=>{
    for(let i=0;i<Math.round(seconds*10);i++){
      window.now+=100;
      if(!state.paused)advance(.1);
      if(window.now%1000===0)checkTime();
    }
  };
`;
async function main(){
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:960,height:480}});
    const errors=[];
    page.on('pageerror',err=>errors.push(String(err)));
    await page.route('**/zimmer.js*',r=>r.fulfill({contentType:'text/javascript',
      body:source.replace('setInterval(checkTime,1000);',fixture)}));
    await page.addInitScript(()=>{
      let seed=Number(new URLSearchParams(location.search).get('seed'));
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      const DateBase=Date;
      window.now=Date.parse('2026-12-12T08:00:00Z');
      window.Date=class extends DateBase{
        constructor(...args){super(...(args.length?args:[window.now]));}
        static now(){return window.now;}
      };
      window.requestAnimationFrame=()=>1;
      window.tones=[];window.events=[];
      window.Audio=class{
        constructor(src){this.src=src;}
        async play(){tones.push({at:now,src:this.src,volume:this.volume});}
        pause(){}
      };
      window.addEventListener('mochi-szene',({detail:s})=>{
        if(events.at(-1)?.id!==s.id||events.at(-1)?.room!==s.room)events.push({at:now,...s});
      });
    });
    async function open(query,seed=1209){
      await page.goto(url+'?'+query+'&seed='+seed);
      await page.evaluate(()=>Mochi.ready);
    }
    for(const mode of ['fest=an','fest=aus','fest=an&runde=30']){
      const counts=[];
      for(let seed=1209;seed<1209+runs;seed++){
        await open(mode,seed);
        const data=await page.evaluate(()=>{
          run(1799.9);
          const trace={events:events.slice(),tones,fest:MochiFest.ids};
          run(.1);
          return {...trace,end:MochiZimmer.status()};
        });
        const {events,tones,fest,end}=data;
        const rooms=events.filter((e,i)=>events[i-1]?.room!==e.room);
        counts.push([rooms.length-1,tones.length]);
        if(report)continue;
        assert(rooms.length>=13&&rooms.length<=28);
        for(let i=0;i<rooms.length;i+=7){
          const circuit=rooms.slice(i,i+7);
          assert.equal(new Set(circuit.map(e=>e.room)).size,circuit.length);
        }
        for(const [i,e] of rooms.entries()){
          if(i)assert(e.at-rooms[i-1].at>=40000,e.room);
          if(i>=2)assert.notEqual(e.room,rooms[i-2].room);
        }
        for(const [i,e] of events.entries()){
          if(e.id==='ruehren')assert.equal(events[i-2].id,'kochen');
          if(e.id==='ruhen')assert(!e.unterwegs&&e.room!=='bad');
          if(e.id==='yuzu')assert(['baden','lichterschiff'].includes(events[i-1].id));
          if(e.id==='lesen'&&events[i+1]){
            const duration=events[i+1].at-e.at;
            assert(duration>=44800&&duration<77000);
          }
          if(e.id==='kochen'&&events[i+1])assert(events[i+1].at-e.at<18000);
        }
        for(const [i,t] of tones.entries()){
          if(i)assert(t.at-tones[i-1].at>=120000);
          assert(t.volume<.3);
          if(!mode.includes('runde'))assert(!t.src.includes('glocke'));
        }
        for(const id of fest)assert.equal(events.some(e=>e.id===id),mode!=='fest=aus',id);
        assert.equal(end.rundeBis,0);
        assert(end.automatisch);
      }
      const mean=i=>counts.reduce((sum,c)=>sum+c[i],0)/counts.length;
      console.log(mode,counts.length,'runs, mean room changes',mean(0),'mean audio cues',mean(1));
    }
    await open('fest=an&runde=30');
    const updates=await page.evaluate(()=>{
      const observer=new MutationObserver(()=>{});
      const watch=()=>observer.observe(document.body,{attributes:true,childList:true,subtree:true,
        attributeFilter:['aria-pressed','hidden','disabled','title']});
      const pause=document.getElementById('pause');
      pause.click();
      watch();run(15);
      const frozen=observer.takeRecords().length;
      pause.click();
      observer.takeRecords();
      run(60); // The fixed seed puts Mochi in the middle of reading.
      const start=observer.takeRecords().length;
      run(5);
      const steady=observer.takeRecords().length;
      run(1734);
      const tour=start+steady+observer.takeRecords().length;
      observer.disconnect();
      return {frozen,steady,tour,label:document.getElementById('tour').textContent};
    });
    console.log('Control mutations',JSON.stringify(updates));
    if(!report){
      assert.equal(updates.frozen,0,'a frozen clock must leave the controls untouched');
      assert.equal(updates.steady,0,'no control updates while the labels and activity stay the same');
      assert.match(updates.label,/\b1 Min\./);
      await open('fest=an&runde=30');
      const saved=await page.evaluate(()=>{
        run(60);
        const s=MochiZimmer.liveStatus(), turn=now;
        MochiZimmer.gespraech('listening');run(3);
        MochiZimmer.gespraech('responding');run(5);
        MochiZimmer.gespraech('idle');
        const restored=MochiZimmer.status(), interrupted=now-turn;
        run(80);
        return {s,restored,turn,
          tail:events.filter(e=>e.at>turn+interrupted).map(e=>[e.id,e.at-interrupted])};
      });
      assert.equal(saved.s.id,'lesen');
      assert.deepEqual(saved.restored,saved.s);
      await open('fest=an',91);
      const replay=await page.evaluate(({s,turn})=>{
        window.now=turn;
        MochiZimmer.returnToVisit({...s,turn});
        const restored=MochiZimmer.status();run(80);
        return {restored,tail:events.filter(e=>e.at>turn).map(e=>[e.id,e.at])};
      },saved);
      assert.deepEqual(replay.restored,saved.s);
      assert(saved.tail.length>1);
      assert.deepEqual(replay.tail,saved.tail);
      await open('fest=an&runde=30');
      const manual=await page.evaluate(()=>{
        run(7);
        MochiZimmer.spiele('glocken',{instant:true});run(8);
        return tones.map(t=>t.volume);
      });
      assert.deepEqual(manual,[.24*.6,.24,.24,.24]);
      await open('fest=an');
      const evening=await page.evaluate(()=>{
        window.now=Date.parse('2026-12-12T19:59:58Z');run(3);
        document.getElementById('tour').click();
        run(1500);
        const automatic=tones.length;
        MochiZimmer.spiele('glocken',{instant:true});run(8);
        const manual=tones.length;
        document.getElementById('auto').click();
        window.now=Date.parse('2026-12-12T20:59:58Z');run(3);
        return {automatic,manual,night:MochiZimmer.status().id};
      });
      assert.deepEqual(evening,{automatic:0,manual:3,night:'schlafen'});
      await open('fest=an&runde=30');
      const paused=await page.evaluate(()=>{
        run(60);
        const pause=document.getElementById('pause');
        pause.click();
        const before=MochiZimmer.status();
        MochiZimmer.gespraech('listening');run(8);MochiZimmer.gespraech('idle');run(15);
        const after=MochiZimmer.status();
        pause.click();
        return {before,after,extension:MochiZimmer.status().rundeBis-before.rundeBis};
      });
      assert.deepEqual(paused.before,paused.after);
      assert.equal(paused.extension,23000);
      // The Echo can close the browser during a paused visit. The original
      // deadline may pass while the native conversation is on screen.
      await open('fest=an&runde=30');
      const frozen=await page.evaluate(()=>{
        run(1770);
        document.getElementById('pause').click();
        run(20);
        return {...MochiZimmer.liveStatus(),turn:now};
      });
      await open('fest=an');
      const remaining=await page.evaluate(saved=>{
        window.now=saved.turn+45000;
        MochiZimmer.returnToVisit(saved);
        const restored=MochiZimmer.status();
        run(8);
        document.getElementById('pause').click();
        const left=MochiZimmer.status().rundeBis-now;
        run(30);
        return {paused:restored.pausiert,id:restored.id,left,ended:!MochiZimmer.status().rundeBis};
      },frozen);
      assert.deepEqual(remaining,{paused:true,id:frozen.id,left:30000,ended:true});
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
