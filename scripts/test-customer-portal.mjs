// Runs the production build against an in-memory archive, never the real database.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';

const settings=new Map(),writes=[];
const job={id:'commessa:test-one',practiceId:'test-one',version:1,installments:[],connection:'Da aprire',works:'Da avviare',orders:[],notes:'INTERNAL_SECRET',materials:[{id:'material',offerId:'offer',quantity:1,snapshot:{label:'Materiale di prova',code:'CODE',brand:'Marca',description:'Descrizione',supplierId:null,supplierName:'PRIVATE_SUPPLIER',unit:'pz',unitPriceCents:999,currency:'EUR',vatIncluded:false,documentId:'document',documentName:'Documento',validUntil:null,validityStatus:'to-confirm',stockStatus:'unknown',review:[],verified:false,selectedAt:'2026-11-25T08:00:00Z'}}],extras:[]};
const practice={id:'test-one',kind:'practice',version:1,data:{name:'Cliente di prova',practiceStatus:'Vinta',state:'CONTRATTO FIRMATO',power:6,storage:10,acceptedDate:'2026-11-20',email:'private@example.invalid',nominal:123456,customerCode:'PRIVATE_CODE'}};
let updatedAt='2026-11-25T08:00:00Z';
const archive=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const id=url.searchParams.get('id')?.replace(/^eq\./,'');
 const key=url.searchParams.get('key')?.replace(/^eq\./,'');
 let result=[];
 if(req.method==='POST'){
  let text='';for await(const chunk of req)text+=chunk;
  const row=JSON.parse(text);writes.push(url.pathname);
  assert.equal(url.pathname,'/rest/v1/settings');
  if(!req.headers.prefer?.includes('ignore-duplicates')||!settings.has(row.key))settings.set(row.key,row.value);
  res.writeHead(201);res.end();return;
 }
 if(url.pathname==='/rest/v1/settings')result=settings.has(key)?[{value:settings.get(key)}]:[];
 else if(url.pathname==='/rest/v1/procurement_jobs')result=(!id||id===job.id)?[{data:job,version:job.version,updated_at:updatedAt}]:[];
 else if(url.pathname==='/rest/v1/records')result=(!id||id===job.practiceId)?[practice]:[];
 else if(url.pathname==='/rest/v1/procurement_catalog')result=[{data:{schemaVersion:1,suppliers:[],documents:[],offers:[]}}];
 else throw new Error('Unexpected archive request '+url.pathname);
 res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(result));
});
archive.listen(0,'127.0.0.1');await once(archive,'listening');
const appPort=Number(process.env.PORTAL_TEST_PORT||3327),base='http://127.0.0.1:'+appPort;
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(appPort)],{
 cwd:process.cwd(),env:{...process.env,CUSTOMER_EMAILS_ENABLED:'false',NODE_ENV:'production',SUPABASE_URL:'http://127.0.0.1:'+archive.address().port,SUPABASE_SERVICE_ROLE_KEY:'fixture-key',PROCUREMENT_ACCESS_PASSWORD:'fixture-password-123',PROCUREMENT_MODE:'',PROCUREMENT_JOBS_ENABLED:'1',PROCUREMENT_LOCAL_PREVIEW:'0'},stdio:['ignore','pipe','pipe']
});
let logs='';child.stdout.on('data',b=>{logs+=b;});child.stderr.on('data',b=>{logs+=b;});
try{
 for(let i=0;i<150;i++){
  if(child.exitCode!==null)throw new Error(logs);
  try{if((await fetch(base+'/installazione/demo')).ok)break;}catch{}
  if(i===149)throw new Error('Test server did not start: '+logs);
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 const request=async(path,options={})=>{
  const response=await fetch(base+path,options);
  return {response,data:await response.json()};
 };
 let result=await request('/api/customer-portal?jobId='+encodeURIComponent(job.id));assert.equal(result.response.status,401);
 result=await request('/api/procurement',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({action:'login',password:'fixture-password-123'})});
 assert.equal(result.response.status,200);const cookie=result.response.headers.get('set-cookie').split(';')[0];
 const adminHeaders={Origin:base,Cookie:cookie,'Content-Type':'application/json'};
 const save=async(changes={})=>request('/api/customer-portal',{method:'POST',headers:adminHeaders,body:JSON.stringify({jobId:job.id,enabled:false,plannedDate:'2026-12-03',customerNote:'Messaggio per il cliente',...changes})});
 result=await request('/api/customer-portal',{method:'POST',headers:{...adminHeaders,Origin:'https://untrusted.invalid'},body:'{}'});assert.equal(result.response.status,403);
 result=await request('/api/customer-portal?jobId='+encodeURIComponent(job.id),{headers:{Cookie:cookie}});assert.equal(result.response.status,200);assert.equal(settings.size,0);assert.equal(result.data.path,null);
 const [first,second]=await Promise.all([save(),save()]);assert.equal(first.response.status,200);assert.equal(first.data.path,second.data.path);
 const path=first.data.path,publicPath='/api'+path;
 const settingKey='customer-portal:'+job.id,legacy=JSON.parse(settings.get(settingKey));delete legacy.documentationStatus;settings.set(settingKey,JSON.stringify(legacy));
 const writesBeforeRead=writes.length;
 result=await request('/api/customer-portal?jobId='+encodeURIComponent(job.id),{headers:{Cookie:cookie}});assert.equal(result.data.documentationStatus,'Da inviare');assert.equal(result.data.path,path);assert.equal(writes.length,writesBeforeRead);
 result=await request(publicPath);assert.equal(result.response.status,404);
 result=await save({enabled:true});assert.equal(result.data.path,path);assert.equal(result.data.notification.kind,'first');assert.equal(result.data.notification.delivery,'not-configured');assert.equal(settings.has('customer-email-delivery:first:'+job.id),false);
 result=await save({enabled:true});assert.equal(result.data.notification.kind,null);assert.equal(result.data.notification.reason,'unchanged');
 result=await request(publicPath);assert.equal(result.response.status,200);assert.equal(result.data.installation.customerName,'Cliente di prova');
 assert.equal(result.data.installation.stages.find(s=>s.id==='materials').state,'pending');
 assert.equal(result.data.installation.stages.at(-1).id,'documentation');assert.equal(result.data.installation.stages.at(-1).state,'pending');
 assert.match(result.response.headers.get('cache-control'),/no-store/);
 assert.match(result.response.headers.get('x-robots-tag'),/noindex/);
 for(const secret of ['INTERNAL_SECRET','PRIVATE_SUPPLIER','PRIVATE_CODE','private@example.invalid','unitPriceCents','nominal','token','customerNotification','not-configured'])assert.ok(!JSON.stringify(result.data).includes(secret),secret+' leaked');
 const token=path.split('/').at(-1),[identifier,secret]=token.split('.');
 result=await request('/api/installazione/'+identifier+'.'+(secret[0]==='A'?'B':'A')+secret.slice(1));assert.equal(result.response.status,404);
 result=await request('/api/installazione/invalid-token');assert.equal(result.response.status,404);
 result=await save({enabled:true,plannedDate:'2026-02-31'});assert.equal(result.response.status,400);
 result=await save({enabled:true,documentationStatus:'Stato inesistente'});assert.equal(result.response.status,400);
 result=await save({enabled:true,customerNote:'<script>alert("x")</script>'});assert.equal(result.response.status,200);assert.equal(result.data.path,path);
 job.works='Conclusi';job.completedDate='2026-12-04';job.connection='Completata';job.orders=[{id:'order',supplierId:'PRIVATE_SUPPLIER',reference:'SECRET',status:'Consegnato'}];updatedAt='2026-12-04T12:00:00Z';
 result=await request(publicPath);assert.equal(result.data.installation.title,'Installazione e connessione completate');assert.equal(result.data.installation.completedDate,'2026-12-04');assert.ok(result.data.installation.stages.slice(0,-1).every(s=>s.state==='done'));assert.equal(result.data.installation.stages.at(-1).state,'pending');
 result=await save({enabled:true,documentationStatus:'In preparazione'});assert.equal(result.response.status,200);assert.equal(result.data.path,path);assert.equal(result.data.preview.stages.at(-1).state,'active');
 assert.equal(result.data.notification.kind,null);assert.equal(result.data.notification.reason,'awaiting-first-email');
 settings.set('customer-email-delivery:first:'+job.id,JSON.stringify({owner:'fixture',status:'sent',sentAt:'2026-12-01T10:00:00Z'}));
 result=await request(publicPath);assert.equal(result.data.installation.stages.at(-1).state,'active');
 result=await save({enabled:true,documentationStatus:'Inviata'});assert.equal(result.response.status,200);assert.equal(result.data.path,path);assert.equal(result.data.notification.kind,'update');
 result=await request('/api/customer-portal?jobId='+encodeURIComponent(job.id),{headers:{Cookie:cookie}});assert.equal(result.data.documentationStatus,'Inviata');
 result=await save({enabled:true,customerNote:'Aggiornamento da una pagina precedente senza nuovo campo'});assert.equal(result.data.documentationStatus,'Inviata');
 result=await request(publicPath);assert.ok(result.data.installation.stages.every(s=>s.state==='done'));
 const page=await fetch(base+path);assert.equal(page.status,200);const html=await page.text();assert.match(html,/noindex/);assert.match(html,/no-referrer/);
 result=await save({enabled:false});assert.equal(result.data.path,path);result=await request(publicPath);assert.equal(result.response.status,404);
 result=await save({enabled:true});assert.equal(result.data.path,path);result=await request(publicPath);assert.equal(result.response.status,200);
 result=await save({enabled:true,documentationStatus:'In preparazione',notifyCustomer:false});assert.equal(result.response.status,200);assert.equal(result.data.notification.kind,null);assert.equal(result.data.notification.mode,'silent');
 result=await request(publicPath);assert.equal(result.data.installation.stages.at(-1).state,'active');
 result=await save({enabled:true,documentationStatus:'In preparazione'});assert.equal(result.data.notification.kind,null);assert.equal(result.data.notification.reason,'unchanged');
 result=await save({enabled:true,documentationStatus:'Inviata'});assert.equal(result.data.notification.kind,'update');
 result=await save({enabled:false});assert.equal(result.data.notification.kind,null);
 result=await save({enabled:true});assert.equal(result.data.notification.kind,null);assert.equal(result.data.notification.reason,'already-invited');
 result=await save({enabled:true,notifyCustomer:'false'});assert.equal(result.response.status,400);
 assert.ok(writes.length>0&&writes.every(p=>p==='/rest/v1/settings'));
 console.log('PASS: access control, fixed links, activation/revocation, saved document delivery states, legacy pages and clients, safe projection, dates and no commercial data writes.');
 if(process.env.PORTAL_TEST_HOLD==='1'){
  console.log('Fixture UI available at '+base+'/commesse and '+base+path);
  await new Promise(resolve=>process.once('SIGINT',resolve));
 }
}finally{
 child.kill();archive.close();
}
