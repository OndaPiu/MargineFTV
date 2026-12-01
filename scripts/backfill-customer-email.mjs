// node --experimental-strip-types --env-file=.env.local scripts/backfill-customer-email.mjs [--apply]
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {withCustomerEmails} from '../lib/customer-email.ts';

const apply=process.argv.includes('--apply');
const base=process.env.SUPABASE_URL?.replace(/\/$/,''),key=process.env.SUPABASE_SERVICE_ROLE_KEY;
assert.ok(base&&key,'Configura l’archivio tramite le variabili del server.');
async function request(resource,init={}){
 const response=await fetch(base+'/rest/v1/'+resource,{...init,signal:AbortSignal.timeout(30000),headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',...init.headers},cache:'no-store'});
 if(!response.ok)throw new Error('Archivio: HTTP '+response.status);
 const text=await response.text();return text?JSON.parse(text):[];
}
async function allRecords(){
 const result=[];
 for(let offset=0;;offset+=500){const rows=await request('records?select=id,kind,data,version&order=id.asc&limit=500&offset='+offset);result.push(...rows);if(rows.length<500)return result;}
}
const records=await allRecords(),enriched=withCustomerEmails(records);
const changes=enriched.map((row,index)=>({before:records[index],after:row})).filter(pair=>pair.before!==pair.after);
const summary={practices:records.filter(r=>r.kind==='practice').length,contacts:records.filter(r=>r.kind==='contact').length,emailsToPopulate:changes.length,mode:apply?'apply':'dry-run'};
if(!apply||!changes.length)console.log(JSON.stringify(summary));
else{
 const folder='private/customer-email-backfill/'+new Date().toISOString().replace(/[:.]/g,'-');
 await mkdir(folder,{recursive:true});await writeFile(folder+'/before.json',JSON.stringify(changes.map(pair=>pair.before),null,2));
 let saved=0,concurrent=0;
 for(const {before,after} of changes){
  assert.equal(before.kind,'practice');assert.ok(!Object.hasOwn(before.data,'customerEmail'));
  const {customerEmail,...unchanged}=after.data;assert.deepEqual(unchanged,before.data);
  const query=new URLSearchParams({id:'eq.'+before.id,version:'eq.'+before.version,'data->>customerEmail':'is.null'});
  const rows=await request('records?'+query.toString(),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({data:after.data,version:before.version+1})});
  if(rows.length===0){concurrent++;continue;}
  assert.equal(rows.length,1);const {customerEmail:actual,...other}=rows[0].data;
  assert.equal(actual,customerEmail);assert.deepEqual(other,before.data);saved++;
  if(saved%50===0)console.log(JSON.stringify({saved,total:changes.length}));
 }
 const after=await allRecords(),remaining=withCustomerEmails(after).filter((row,index)=>row!==after[index]).length;
 const receipt={...summary,saved,concurrent,remaining,otherPracticeFieldsUnchanged:true,completedAt:new Date().toISOString()};
 await writeFile(folder+'/receipt.json',JSON.stringify(receipt,null,2));console.log(JSON.stringify(receipt));
 if(remaining>0)process.exitCode=2;
}
