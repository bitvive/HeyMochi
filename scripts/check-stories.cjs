const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(process.argv.slice(2).find(arg=>!arg.startsWith('--'))||path.join(__dirname,'../mochi_setup/payload/www/heymochi'));
const url=pathToFileURL(path.join(root,'index.html')).href+'?fest=an';
async function main(){
  const browser=await (process.argv.includes('--webkit')?webkit:chromium).launch();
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
      const z=MochiZimmer,H=MochiHaus,{stories}=MochiGeschichten;
      const check=(ok,name)=>{if(!ok)throw Error(name+' '+JSON.stringify(z.status()));};
      const next=(test,id)=>{for(let n=0;n<370;n++){if(test(z.status()))return;step(60);}throw Error(id+' timed out '+JSON.stringify(z.status()));};
      const seen=new Set(),buttons=document.querySelectorAll('#stories button');
      check(buttons.length===11,'buttons');
      for(const [i,s] of stories.entries()){
        const visits=[0,1].map(n=>H.visit(s.room,false,false,n).map(step=>step.id));
        check(visits.some(ids=>s.ids.every(id=>ids.includes(id))),'missing visit '+s.title);
        buttons[i].click();
        for(const id of s.ids){
          next(a=>a.id===id&&!a.unterwegs&&a.sekunden>.6,id);
          check(z.status().room===s.room&&buttons[i].getAttribute('aria-pressed')==='true',id);
          const elapsed=z.status().sekunden;
          z.gespraech('listening');step(50);z.gespraech('responding');step(50);z.gespraech('idle');
          check(z.status().id===id&&Math.abs(z.status().sekunden-elapsed)<.001,'return '+id);
          seen.add(id);
        }
        next(a=>!a.automatisch,'finish '+s.title);
        check(z.status().id===(s.room==='bad'?'baden':'ruhen'),'rest');
      }
      const canvas=document.getElementById('scene'),r=canvas.getBoundingClientRect();
      for(const [x,y,id] of [[807,204,'loeten'],[437,226,'entwickeln'],[230,218,'simrig']]){
        canvas.dispatchEvent(new PointerEvent('pointerdown',{clientX:r.left+x*r.width/960,clientY:r.top+y*r.height/480}));
        check(z.status().id===id,'tap '+id);
      }
      return {rooms:Object.keys(H.rooms).length,stories:stories.length,actions:seen.size};
    });
    assert.deepEqual(result,{rooms:7,stories:11,actions:23});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.reload();await page.evaluate(()=>Mochi.ready);
    await page.evaluate(()=>{
      for(const s of MochiGeschichten.stories)for(const id of s.ids){
        MochiZimmer.spiele(id,{quiet:true});
        const a=Mochi.activities[id],status=MochiZimmer.status();
        if(!status.pausiert||Math.abs(status.sekunden/a.duration-a.peak)>.001)throw Error('reduced '+id);
      }
    });
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({version:browser.version(),...result,voiceReturn:true,taps:3,reduced:true}));
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
