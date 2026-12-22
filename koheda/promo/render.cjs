// node render.cjs <outdir> all | node render.cjs <outdir> 0.2,1.5,...   Draws frames of promo.html (needs Playwright).
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const [,,dir,what]=process.argv,FPS=30,N=FPS*30,root=path.join(__dirname,'..');
(async()=>{fs.mkdirSync(dir,{recursive:true});
const srv=http.createServer((q,r)=>{const f=path.join(root,path.normalize(decodeURI(q.url.split('?')[0])));if(!f.startsWith(root)||!/\.(html|svg)$/.test(f)||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':f.endsWith('svg')?'image/svg+xml':'text/html'});r.end(fs.readFileSync(f))}).listen(0,'127.0.0.1');await new Promise(r=>srv.on('listening',r));
const list=what==='all'?[...Array(N).keys()].map(i=>[i/FPS,String(i).padStart(4,'0')]):what.split(',').map(t=>[+t,'t'+(+t).toFixed(2).padStart(5,'0')]);
const b=await chromium.launch();let next=0;const t0=Date.now();
await Promise.all(Array.from({length:Math.min(4,list.length)},async()=>{const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));await p.goto(`http://127.0.0.1:${srv.address().port}/promo/promo.html`);const n=await p.evaluate(()=>window.ready);if(!n)throw Error('fonts did not load');
while(next<list.length){const[t,name]=list[next++];await p.evaluate(t=>seek(t),t);await p.screenshot({path:`${dir}/${name}.jpg`,type:'jpeg',quality:94})}}));
console.log(list.length,'frames',(Date.now()-t0)/1000+'s');await b.close();srv.close()})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
