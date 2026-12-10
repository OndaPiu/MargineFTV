// Production HTTP flow against an isolated in-memory settings archive. Never sends email.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const settings=new Map(),writes=[];
const archive=createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 // Match the real PostgREST scalar eq/like grammar: wrapping quotes are literal.
 const filter=name=>url.searchParams.get(name)?.replace(/^(eq|like)\./,'');
 const key=filter('key');
 if(url.pathname!=='/rest/v1/settings'){
  assert.equal(req.method,'GET');assert.ok(['/rest/v1/records','/rest/v1/procurement_jobs','/rest/v1/procurement_catalog'].includes(url.pathname));
  res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(url.pathname.endsWith('procurement_catalog')?[{data:{schemaVersion:1,suppliers:[],documents:[],offers:[]}}]:[]));return;
 }
 assert.equal(url.pathname,'/rest/v1/settings');
 let result=[];
 if(req.method==='POST'||req.method==='PATCH'){
  let text='';for await(const chunk of req)text+=chunk;const row=JSON.parse(text);writes.push({method:req.method,key:key||row.key});
  if(req.method==='POST'){
   if(!req.headers.prefer?.includes('ignore-duplicates')||!settings.has(row.key))settings.set(row.key,row.value);
   res.writeHead(201);res.end();return;
  }
  assert.ok(url.searchParams.get('value').startsWith('like.{'));assert.ok(req.url.length<500);
  const pattern=filter('value');assert.ok(pattern.endsWith('*'));
  if(settings.get(key)?.startsWith(pattern.slice(0,-1))){settings.set(key,row.value);result=[{value:row.value}];}
 }else result=settings.has(key)?[{value:settings.get(key)}]:[];
 res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(result));
});
archive.listen(0,'127.0.0.1');await once(archive,'listening');
const port=Number(process.env.EMAIL_TEMPLATES_TEST_PORT||3343),base='http://127.0.0.1:'+port,children=[];
async function start(appPort,readOnly=false){
 const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(appPort)],{cwd:process.cwd(),env:{...process.env,CUSTOMER_EMAILS_ENABLED:'false',NODE_ENV:'production',SUPABASE_URL:'http://127.0.0.1:'+archive.address().port,SUPABASE_SERVICE_ROLE_KEY:'fixture-only',PROCUREMENT_ACCESS_PASSWORD:'fixture-password-123',PROCUREMENT_MODE:readOnly?'read-only':'',PROCUREMENT_JOBS_ENABLED:readOnly?'0':'1',PROCUREMENT_LOCAL_PREVIEW:'0'},stdio:['ignore','pipe','pipe']});
 children.push(child);let logs='';child.stdout.on('data',b=>{logs+=b;});child.stderr.on('data',b=>{logs+=b;});
 for(let i=0;i<150;i++){
  if(child.exitCode!==null)throw new Error(logs);
  try{if((await fetch('http://127.0.0.1:'+appPort+'/api/customer-email-templates')).status===401)return;}catch{}
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 throw new Error('Test app did not start: '+logs);
}
const request=async(path,options={},origin=base)=>{
 const response=await fetch(origin+path,options);return {response,data:await response.json()};
};
const login=async(origin=base)=>{
 const result=await request('/api/procurement',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({action:'login',password:'fixture-password-123'})},origin);
 assert.equal(result.response.status,200);return result.response.headers.get('set-cookie').split(';')[0];
};
try{
 await start(port);
 const path='/api/customer-email-templates';
 let result=await request(path);assert.equal(result.response.status,401);
 result=await request(path,{method:'POST',body:'{}'});assert.equal(result.response.status,401);
 const denied=await fetch(base+'/commesse/testi-email',{redirect:'manual'});assert.equal(denied.status,307);assert.equal(new URL(denied.headers.get('location'),base).pathname,'/commesse');
 const cookie=await login(),headers={Cookie:cookie,Origin:base,'Content-Type':'application/json'};
 result=await request(path,{headers});assert.equal(result.response.status,200);assert.equal(result.data.revision,0);assert.equal(settings.size,0);assert.equal(result.data.canSave,true);
 assert.match(result.response.headers.get('cache-control'),/no-store/);assert.match(result.response.headers.get('vary'),/Cookie/);
 const initial=result.data,save=body=>request(path,{method:'POST',headers,body:JSON.stringify(body)});
 result=await request(path,{method:'POST',headers:{...headers,Origin:'https://untrusted.invalid'},body:JSON.stringify(initial)});assert.equal(result.response.status,403);
 for(const change of [{subject:''},{subject:'Wrong\r\nBcc: extra'},{body:'Test senza link'},{body:'{{sconosciuto}} {{link_installazione}}'},{body:'{{nome_cliente} {{link_installazione}}'},{body:'a'.repeat(10001)}]){
  result=await save({revision:0,templates:{...initial.templates,firstSend:{...initial.templates.firstSend,...change}}});assert.equal(result.response.status,400);
 }
 result=await request(path,{method:'POST',headers,body:'{'});assert.equal(result.response.status,400);
 result=await request(path,{method:'POST',headers,body:' '.repeat(50001)});assert.equal(result.response.status,413);assert.equal(writes.length,0);
 const templates=structuredClone(initial.templates);templates.firstSend.subject='Benvenuto {{nome_cliente}} · € à è';templates.firstSend.body='Ciao {{nome_cliente}},\n\nLa tua pagina: {{link_installazione}}\n<em>Testo semplice</em>';templates.update.subject='Nuovo stato: {{stato}}';
 result=await save({revision:0,templates});assert.equal(result.response.status,200);assert.equal(result.data.revision,1);assert.deepEqual(result.data.templates,templates);
 const secondCookie=await login();result=await request(path,{headers:{Cookie:secondCookie}});assert.deepEqual(result.data.templates,templates);
 const html=await (await fetch(base+'/commesse/testi-email',{headers})).text();assert.match(html,/Testi email ai clienti/);assert.match(html,/noindex/);assert.ok(!html.includes('fixture-password'));
 result=await save({revision:0,templates:initial.templates});assert.equal(result.response.status,409);
 const a=structuredClone(templates),b=structuredClone(templates);a.update.subject='Versione A';b.update.subject='Versione B';
 const concurrent=await Promise.all([save({revision:1,templates:a}),save({revision:1,templates:b})]);assert.deepEqual(concurrent.map(r=>r.response.status).sort(),[200,409]);
 result=await request(path,{headers});assert.equal(result.data.revision,2);assert.ok(['Versione A','Versione B'].includes(result.data.templates.update.subject));
 const large=structuredClone(templates);large.firstSend.body='à'.repeat(9950)+'\n{{link_installazione}}';
 result=await save({revision:2,templates:large});assert.equal(result.response.status,200);assert.equal(result.data.templates.firstSend.body,large.firstSend.body);
 result=await save({revision:3,templates});assert.equal(result.response.status,200);
 const readBase='http://127.0.0.1:'+(port+1);await start(port+1,true);const readCookie=await login(readBase);
 const before=writes.length;result=await request(path,{headers:{Cookie:readCookie}},readBase);assert.equal(result.data.canSave,false);
 result=await request(path,{method:'POST',headers:{Origin:readBase,Cookie:readCookie,'Content-Type':'application/json'},body:JSON.stringify({revision:4,templates})},readBase);assert.equal(result.response.status,403);assert.equal(writes.length,before);
 assert.ok(writes.every(w=>w.key==='customer-email-templates:v1'));
 console.log('PASS: protected page and API, shared persistent templates, validation, safe preview data, atomic concurrent saves, read-only mode and no practice/job/email writes.');
 if(process.env.EMAIL_TEMPLATES_TEST_HOLD==='1'){
  console.log('UI fixture: '+base+'/commesse/testi-email; login via /commesse with fixture-password-123.');
  await new Promise(resolve=>process.once('SIGINT',resolve));
 }
}finally{for(const child of children)child.kill();archive.close();}
