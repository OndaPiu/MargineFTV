// Production HTTP flow against an in-memory archive. No real data or outgoing mail is used.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {blankPractice} from '../lib/model.ts';

const practiceId='leadora:office:opportunity:one',contactId='leadora:office:contact:person';
const makePractice=(id,name)=>{const data={...blankPractice(id),name,source:'Leadora',contactId:'person',closeDate:'2026-12-01'};delete data.customerEmail;return {id,kind:'practice',version:1,data};};
const rows=new Map([[practiceId,makePractice(practiceId,'Cliente di prova')],[contactId,{id:contactId,kind:'contact',version:1,data:{name:'Cliente',email:'cliente@example.test'}}]]);
let concurrentId='';
const archive=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'),id=url.searchParams.get('id')?.replace(/^eq\./,'');
  let body='';for await(const chunk of req)body+=chunk;
  const send=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
  if(url.pathname==='/rest/v1/events')return send([]);
  assert.equal(url.pathname,'/rest/v1/records');
  if(req.method==='POST'){for(const row of JSON.parse(body))rows.set(row.id,row);return send([],201);}
  if(req.method==='PATCH'){
   const current=rows.get(id);
   if(id===concurrentId){current.version++;current.data.customerEmail='concurrent@example.test';concurrentId='';}
   const version=Number(url.searchParams.get('version')?.replace(/^eq\./,''));
   if(!current||current.version!==version||Object.hasOwn(current.data,'customerEmail'))return send([]);
   const change=JSON.parse(body);rows.set(id,{...current,...change});return send([rows.get(id)]);
  }
  const all=[...rows.values()].filter(r=>!id||r.id===id).sort((a,b)=>a.id.localeCompare(b.id));
  const offset=Number(url.searchParams.get('offset')||0),limit=Number(url.searchParams.get('limit')||1000);return send(all.slice(offset,offset+limit));
 }catch(error){res.writeHead(500);res.end(String(error));}
});
archive.listen(0,'127.0.0.1');await once(archive,'listening');
const port=Number(process.env.EMAIL_TEST_PORT||3341),base='http://127.0.0.1:'+port;
const environment={...process.env,NODE_ENV:'production',SUPABASE_URL:'http://127.0.0.1:'+archive.address().port,SUPABASE_SERVICE_ROLE_KEY:'fixture-key',LEADORA_WEBHOOK_SECRET:'fixture-secret',PROCUREMENT_REAL_PREVIEW:'0',PROCUREMENT_LOCAL_PREVIEW:'0'};
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{cwd:process.cwd(),env:environment,stdio:['ignore','pipe','pipe']});
let logs='';child.stdout.on('data',b=>{logs+=b;});child.stderr.on('data',b=>{logs+=b;});
const request=async(path,body)=>{const response=await fetch(base+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});return {status:response.status,data:await response.json()};};
try{
 for(let i=0;i<150;i++){if(child.exitCode!==null)throw new Error(logs);try{if((await fetch(base+'/api/workspace')).ok)break;}catch{}if(i===149)throw new Error(logs);await new Promise(r=>setTimeout(r,200));}
 let result=await request('/api/workspace');assert.equal(result.status,200);assert.equal(result.data.entities.find(r=>r.id===practiceId).data.customerEmail,'cliente@example.test');assert.ok(!Object.hasOwn(rows.get(practiceId).data,'customerEmail'));
 result=await request('/api/workspace',{action:'save',id:practiceId,version:1,fields:{...rows.get(practiceId).data,customerEmail:'manuale@example.test'}});assert.equal(result.status,200);assert.equal(rows.get(practiceId).data.customerEmail,'manuale@example.test');
 result=await request('/api/workspace',{action:'save',id:practiceId,version:rows.get(practiceId).version,fields:{...rows.get(practiceId).data,customerEmail:'invalid-email'}});assert.equal(result.status,400);assert.equal(rows.get(practiceId).data.customerEmail,'manuale@example.test');
 result=await request('/api/workspace',{action:'save',id:practiceId,version:rows.get(practiceId).version,fields:{...rows.get(practiceId).data,customerEmail:''}});assert.equal(result.status,200);result=await request('/api/workspace');assert.equal(result.data.entities.find(r=>r.id===practiceId).data.customerEmail,'');
 const before=structuredClone(rows.get(practiceId).data);
 result=await request('/api/webhooks/leadora?secret=wrong',{location:{id:'office'},contact_id:'person',email:'webhook@example.test'});assert.equal(result.status,401);
 result=await request('/api/webhooks/leadora?secret=fixture-secret',{location:{id:'office'},contact_id:'person',email:'webhook@example.test'});assert.equal(result.status,200);assert.deepEqual(rows.get(practiceId).data,{...before,customerEmail:'webhook@example.test'});
 result=await request('/api/webhooks/leadora?secret=fixture-secret',{location:{id:'office'},contact_id:'person',id:'one',email:'opportunity@example.test'});assert.equal(result.status,200);assert.deepEqual(rows.get(practiceId).data,{...before,customerEmail:'opportunity@example.test'});
 result=await request('/api/webhooks/leadora?secret=fixture-secret',{location:{id:'office'},contact_id:'person',id:'one'});assert.equal(result.status,200);assert.equal(rows.get(contactId).data.email,'opportunity@example.test');assert.equal(rows.get(practiceId).data.customerEmail,'opportunity@example.test');
 result=await request('/api/workspace',{action:'import',source:'Leadora',payload:{location:{id:'office'},contact_id:'person',email:'import@example.test'}});assert.equal(result.status,200);assert.deepEqual(rows.get(practiceId).data,{...before,customerEmail:'import@example.test'});
 const a='leadora:office:opportunity:backfill-a',b='leadora:office:opportunity:backfill-b';rows.set(a,makePractice(a,'Recupero A'));rows.set(b,makePractice(b,'Recupero B'));concurrentId=a;
 const backfill=spawn(process.execPath,['--experimental-strip-types','scripts/backfill-customer-email.mjs','--apply'],{cwd:process.cwd(),env:environment,stdio:['ignore','pipe','pipe']});
 let output='';backfill.stdout.on('data',x=>{output+=x;});backfill.stderr.on('data',x=>{output+=x;});const [code]=await once(backfill,'exit');assert.equal(code,0,output);
 assert.equal(rows.get(a).data.customerEmail,'concurrent@example.test');assert.equal(rows.get(b).data.customerEmail,'import@example.test');assert.match(output,/'concurrent':1|"concurrent":1/);
 console.log('PASS: existing-email display, manual save and clear, validation, real and manual webhook routes, missing fields, guarded backfill and concurrent changes.');
 if(process.env.EMAIL_TEST_HOLD==='1'){console.log('Fixture UI: '+base);await new Promise(resolve=>process.once('SIGINT',resolve));}
}finally{child.kill();archive.close();}
