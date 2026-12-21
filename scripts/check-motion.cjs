// Browser regression checks for motion continuity. Drive the real scheduler with
// deterministic vsync timestamps, without modifying production timing or code.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(process.argv.slice(2).find(arg=>!arg.startsWith('--'))||path.join(__dirname,'../mochi_setup/payload/www/heymochi'));
const url=pathToFileURL(path.join(root,'index.html')).href+'?fest=an&display';
async function main(){
  const browser=process.argv.includes('--webkit')?await webkit.launch({headless:true}):
    await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
  try{
    const page=await browser.newPage({viewport:{width:960,height:480},hasTouch:true});
    const errors=[];
    page.on('pageerror',err=>errors.push(String(err)));
    await page.addInitScript(()=>{
      localStorage.setItem('mochi-ton','aus');
      const Base=Date;
      window.Date=class extends Base{
        constructor(...args){super(...(args.length?args:[Base.parse('2026-12-13T08:00:00Z')]));}
        static now(){return +new window.Date();}
      };
      const pending=new Map();
      let count=0,time=0;
      window.requestAnimationFrame=fn=>{pending.set(++count,fn);return count;};
      window.cancelAnimationFrame=key=>pending.delete(key);
      window.step=(dt=1000/60)=>{
        const list=[...pending.values()];
        if(list.length>1)throw Error('multiple frames queued');
        pending.clear();time+=dt;
        for(const fn of list)fn(time);
        return list.length;
      };
    });
    await page.goto(url);
    await page.evaluate(()=>Mochi.ready);
    const result=await page.evaluate(()=>{
      const require=(ok,label)=>{if(!ok)throw Error(label);};
      const M=Mochi,z=MochiZimmer;
      require(MochiMimik.contour.length===288,"mesh density");
      const fields=['dx','lift','stretch','angle','gazeX','gazeY','lids','eyeH','eyeW','asym','cup','sparkle','signal',...MochiMimik.fields];
      const calls=[],actor=M.actor;
      M.actor=(ctx,id,t,move,a)=>{
        const {e:x,f:y,a:s}=ctx.getTransform();
        calls.push({id,t,...a,x:x+a.dx*s,y:y-(a.lift+(move.padding||0))*s,s});
        return actor(ctx,id,t,move,a);
      };
      const act=(id,t=0,room)=>z.spiele(id,{instant:true,quiet:true,fortsetzen:t,room});
      const last=()=>calls.at(-1);
      const near=(a,b,label,epsilon=.0001)=>require(Math.abs(a-b)<epsilon,label+' '+a+' vs '+b);
      const same=(a,b,label)=>{
        for(const field of ['x','y','stretch','angle','gazeX','gazeY','lids','eyeH','eyeW','asym','water',...MochiMimik.fields]){
          near(a[field],b[field],label+' '+field,.001);
        }
      };
      let samples=0,interruptions=0;
      for(const [id,activity] of Object.entries(M.activities)){
        const end=MochiMimik.period(id);
        if(id!=='aufwachen'){
          const from=M.pose(id,end-.000001),to=M.pose(id,0);
          for(const field of fields)near(from[field],to[field],id+' seam '+field,.001);
        }
        for(let i=0;i<Math.ceil(end*120);i++){
          const a=M.pose(id,i/120);
          require(fields.every(key=>Number.isFinite(a[key]))&&a.stretch>.65&&a.stretch<1.4&&a.lids>=0&&a.lids<=1,id+' finite pose');
          samples++;
        }
        const room=activity.room||Object.keys(MochiHaus.rooms).find(r=>MochiHaus.rooms[r].actions.includes(id))||'winterstube';
        act(id,end*.46,room);
        if(id==='schlafen'||id==='mittagsschlaf'||activity.group!=='Alltag')continue;
        const before=last();
        z.gespraech('listening');
        same(before,last(),id+' into voice');
        for(const phase of ['processing','responding','listening','responding','done','idle']){
          for(let i=0;i<9;i++)step();
          const prior=last();
          z.gespraech(phase);
          same(prior,last(),id+' '+phase);
          interruptions++;
        }
        near(z.status().sekunden,end*.46,id+' resume time');
        require(z.status().id===id,id+' restored');
        for(let i=0;i<17;i++)step();
      }
      act('ruhen',1,'winterstube');
      const tap=(x,y)=>document.getElementById('scene').dispatchEvent(new PointerEvent('pointerdown',{clientX:x,clientY:y,pointerType:'touch'}));
      const first=last();tap(492,309);step();
      require(last().stretch<first.stretch,'first frame touch reaction');
      step();tap(492,309);
      for(let i=0;i<14;i++)step();
      require(last().lift>10&&last().lids<.1,'happy hop');
      for(let i=0;i<40;i++)step();
      near(last().lift,0,'tap returns to ground');
      tap(825,449);
      for(let i=0;i<11;i++)step();
      require(last().lift>20,'mid-air');
      const airborne=last();
      tap(150,442);
      same(airborne,last(),'redirect mid-air');
      for(let i=0;i<13;i++)step();
      const away=last();
      z.gespraech('listening');same(away,last(),'voice in flight');
      for(let i=0;i<15;i++)step();
      z.gespraech('idle');
      for(let i=0;i<150;i++)step();
      require(z.status().x===150&&!z.status().unterwegs,'retarget reached');
      const start=z.status().sekunden;
      step(750);
      const stall=z.status().sekunden-start;
      require(stall>0&&stall<=.066,'bounded stall');
      const panel={};
      for(const hz of [30,60,90,120,144]){
        const count=calls.length;
        const before=last().t;
        for(let i=0;i<hz*2;i++)step(1000/hz);
        panel[hz]=calls.length-count;
        near(last().t-before,2,'elapsed at '+hz,.035);
        require(Math.abs(panel[hz]-2*Math.min(hz,60))<=2,'cadence '+hz+' '+panel[hz]);
      }
      document.getElementById('pause').click(); // clear any outstanding room crossfade
      act('schlafen',1,'winterstube');step();step();
      require(step()===0,'sleeper throttled');
      z.wecken();require(step()===1,'wake timer cancelled');
      document.getElementById('pause').click();
      require(step()===0,'pause cancels frame');
      return {activities:Object.keys(M.activities).length,samples,interruptions,panel,stall};
    });
    console.log(JSON.stringify(result));
    // A newly created query can reflect the override in WebKit before
    // existing MediaQueryList instances have received their change event.
    await page.evaluate(()=>{
      const mq=matchMedia('(prefers-reduced-motion: reduce)');
      window.reducedChanged=mq.matches;
      mq.addEventListener('change',ev=>{window.reducedChanged=ev.matches;});
    });
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForFunction(()=>window.reducedChanged,null,{polling:50,timeout:3000});
    const paused=await page.evaluate(()=>{
      MochiZimmer.spiele('schneekugel');return {s:MochiZimmer.status(),frames:step()};
    });
    assert(paused.s.pausiert&&!paused.s.unterwegs&&!paused.frames,JSON.stringify(paused));
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
