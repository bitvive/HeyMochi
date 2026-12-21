// Bake just the joint positions for the display app. No browser, pixels or
// network are needed on the server. Keep one sample at the exact loop endpoint.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const digest=require('node:crypto').createHash('sha256');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../mochi_setup/payload/www/heymochi'));
const context=vm.createContext({window:{},Image:class {}});
for(const name of ['mochi.js','mimik.js','haus.js','weihnachten.js','geschichten.js']){
  const code=fs.readFileSync(path.join(root,name),'utf8');
  digest.update(code);
  vm.runInContext(code,context,{filename:name});
}
const M=context.window.Mochi, fps=40;
const fields=['dx','lift','stretch','angle','gazeX','gazeY','eyeH','eyeW','asym','lids','happy','sparkle','syllable',...context.window.MochiMimik.fields];
const E=context.window.MochiMimik;
const poses={};
function encode(pose){
  return fields.map(k=>Math.round(Number(pose[k]??0)*1000)/1000);
}
for(const [id,activity] of Object.entries(M.activities)){
  if(!['Alltag','Reaktion'].includes(activity.group)&&!['zuhoeren','denken','antworten','erledigt'].includes(id))continue;
  const duration=E.period(id),count=Math.round(duration*fps);
  const samples=[];
  for(let i=0;i<=count;i++){
    const pose=M.pose(id,i===count?duration-1e-8:i/fps);
    const values=encode(pose);
    if(!values.every(Number.isFinite))throw Error('Non-finite pose for '+id);
    samples.push(values);
  }
  poses[id]=samples;
}
for(const mood of E.moods){
  const n=Math.round((['sanft','sachlich'].includes(mood)?E.period('antworten'):1.65)*fps);
  poses['reply_'+mood]=Array.from({length:n+1},(_,i)=>{
    const t=i/fps;
    return encode(E.delivery(M.pose('antworten',t),mood,t));
  });
}
process.stdout.write(JSON.stringify({source:digest.digest('hex'),fps,fields,contour:context.window.MochiMimik.contour,poses}).replaceAll(']],"',']],\n"')+'\n');
