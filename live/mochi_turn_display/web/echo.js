// The integrated display serves this page and its phase feed from one LAN origin.
(() => {
  'use strict';
  const query=new URLSearchParams(location.search);
  if(!query.has('live') || !/^https?:$/.test(location.protocol))return;
  const room=window.MochiZimmer;
  const controller=query.has('display');
  const version=document.querySelector('meta[name="mochi-display-version"]')?.content;
  let revision=-1,phase=null,skyAt=null,stopped=false,abort,ready=false;
  let handled=0;try{handled=Number(localStorage.getItem('mochi-gespraech'))||0;}catch{}
  function publish(){
    if(!controller||!ready||phase!=='idle')return;
    const scene=room.status();
    if(!['Alltag','Reaktion'].includes(window.Mochi.activities[scene.id].group))return;
    scene.shade=Math.round((1-window.MochiHimmel.current().day)*4);
    fetch('haus/szene',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(scene),
      keepalive:true}).catch(()=>{});
  }
  async function watch(){
    while(!stopped){
      abort=new AbortController();
      try{
        const r=await fetch('haus/ereignisse?since='+revision,{signal:abort.signal,cache:'no-store'});
        if(!r.ok)throw Error();
        const value=await r.json();revision=value.rev;
        if(value.phase==='idle' && version && value.display_version && value.display_version!==version){
          const next=new URL(location.href);
          if(next.searchParams.get('mochi_version')!==value.display_version){
            next.searchParams.set('mochi_version',value.display_version);
            location.replace(next.href);
            return;
          }
        }
        if(value.sky?.at!==skyAt){room.wetter(value.sky);skyAt=value.sky?.at;}
        const back=value.resume, missed=back?.turn>handled && Date.now()-back.turn<600000;
        if(phase===null&&missed&&controller&&!query.has('start')&&back.room&&back.id){
          const asleep=['schlafen','mittagsschlaf'].includes(back.id);
          if(asleep&&value.phase==='idle')room.nachWeckruf(back.automatisch);
          else room.spiele(back.id,{auto:back.automatisch,room:back.room,target:[back.basisX,back.basisY],
            fortsetzen:back.sekunden,rundeBis:back.rundeBis,instant:true,quiet:true});
        }
        if(phase!==value.phase){phase=value.phase;room.gespraech(phase);}
        if(controller&&back?.turn&&value.phase==='idle'&&handled!==back.turn){
          handled=back.turn;try{localStorage.setItem('mochi-gespraech',String(handled));}catch{}
        }
        if(!ready||phase==='idle'){ready=true;publish();}
      }catch{
        if(stopped)return;
        // A restart drops an active turn. Recover when a fresh snapshot arrives.
        await new Promise(resolve=>setTimeout(resolve,3000));
      }
    }
  }
  window.addEventListener('mochi-szene',publish);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)publish();});
  window.addEventListener('pagehide',()=>{publish();stopped=true;abort?.abort();});
  window.addEventListener('pageshow',e=>{if(e.persisted){stopped=false;watch();}});
  watch();
})();
