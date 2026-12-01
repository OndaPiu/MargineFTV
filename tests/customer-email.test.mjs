import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {blankPractice,metrics} from '../lib/model.ts';
import {normalizeCustomerEmail,practiceContactKey,withCustomerEmails} from '../lib/customer-email.ts';

const compile=source=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const model=new URL('../lib/model.ts',import.meta.url).href;
const integrations=compile(readFileSync(new URL('../lib/integrations.ts',import.meta.url),'utf8').replace("from './model'",()=>"from '"+model+"'"));
const emails=new URL('../lib/customer-email.ts',import.meta.url).href;
const recordsSource=readFileSync(new URL('../lib/leadora-records.ts',import.meta.url),'utf8').replace("from './integrations'",()=>"from '"+integrations+"'").replace("from './customer-email'",()=>"from '"+emails+"'");
const {leadoraRecords}=await import(compile(recordsSource));
const practice=(opportunity='one',contactId='person',location='office')=>({id:`leadora:${location}:opportunity:${opportunity}`,kind:'practice',version:4,data:{...blankPractice(`leadora:${location}:opportunity:${opportunity}`),contactId,name:'Pratica esistente',amount:1200000,probability:70,cost:300000,closeDate:'2026-12-01',marginDate:'2027-01-01'}});
const contact=(email='cliente@example.it',location='office')=>({id:`leadora:${location}:contact:person`,kind:'contact',version:2,data:{email,name:'Cliente'}});
const legacy=()=>{const p=practice();delete p.data.customerEmail;return p;};
const payload={location:{id:'office'},contact_id:'person',id:'one',opportunity_name:'Pratica esistente',email:' aggiornato@example.it '};

test('resolves old practice emails using the exact location and contact without changing economics',()=>{
 const p=legacy(),c=contact(),original=structuredClone(p),result=withCustomerEmails([p,c]);
 const {customerEmail,...data}=result[0].data;assert.equal(customerEmail,'cliente@example.it');assert.deepEqual(data,p.data);
 assert.deepEqual(metrics(result[0].data),metrics(p.data));assert.deepEqual(p,original);assert.equal(result[1],c);
});
test('keeps explicit manual emails and intentional blank values',()=>{
 const p=practice(),c=contact();p.data.customerEmail='manuale@example.it';assert.equal(withCustomerEmails([p,c])[0],p);
 p.data.customerEmail='';assert.equal(withCustomerEmails([p,c])[0],p);
});
test('never infers an email from a matching name or an ambiguous contact in another location',()=>{
 const p=legacy();assert.equal(withCustomerEmails([p,contact('altro@example.it','another')])[0],p);
 p.id='excel:row:12';p.data.name='Cliente';assert.equal(withCustomerEmails([p,contact()])[0],p);
 const explicit={...practice().data,contactId:'leadora:office:contact:person'};assert.equal(practiceContactKey(explicit),'leadora:office:contact:person');
 explicit.contactId='leadora:another:contact:person';assert.equal(practiceContactKey(explicit),null);
});
test('imports a new opportunity with its customer email and preserves the existing parser rules',()=>{
 const result=leadoraRecords(payload,[]);const p=result.rows.find(r=>r.kind==='practice');
 assert.equal(p.data.customerEmail,'aggiornato@example.it');assert.equal(result.rows.find(r=>r.kind==='contact').data.email,'aggiornato@example.it');
 assert.equal(p.data.name,payload.opportunity_name);assert.equal(result.practiceId,p.id);
});
test('a contact-only webhook updates every linked practice email and preserves other fields',()=>{
 const first=practice(),second=practice('two'),foreign=practice('three','person','another');
 const existing=[first,second,foreign,contact()],result=leadoraRecords({location:{id:'office'},contact_id:'person',email:'nuovo@example.it'},existing);
 assert.equal(result.practiceId,null);assert.equal(result.rows.length,3);
 for(const p of [first,second]){
  const updated=result.rows.find(r=>r.id===p.id);const other={...updated.data},previous={...p.data};
  assert.equal(other.customerEmail,'nuovo@example.it');delete other.customerEmail;delete previous.customerEmail;assert.deepEqual(other,previous);
 }
 assert.ok(!result.rows.some(r=>r.id===foreign.id));
});
test('an email-only opportunity event keeps the practice name, dates, cost and status',()=>{
 const p=practice();const result=leadoraRecords({location:{id:'office'},contact_id:'person',id:'one',email:'nuovo@example.it'},[p,contact()]);
 const updated=result.rows.find(r=>r.id===p.id);assert.equal(updated.data.customerEmail,'nuovo@example.it');
 assert.deepEqual(updated.data,{...p.data,customerEmail:'nuovo@example.it'});
});
test('missing, blank or invalid emails do not erase a known address',()=>{
 for(const email of [undefined,'','not-an-email']){
  const p=practice();p.data.customerEmail='manuale@example.it';const result=leadoraRecords({...payload,email},[p,contact()]);
  assert.equal(result.rows.find(r=>r.kind==='contact').data.email,'cliente@example.it');
  assert.equal(result.rows.find(r=>r.kind==='practice').data.customerEmail,'manuale@example.it');
 }
});
test('a new opportunity can use an already saved contact email when the event omits it',()=>{
 const raw={...payload};delete raw.email;const result=leadoraRecords(raw,[contact()]);assert.equal(result.rows.find(r=>r.kind==='practice').data.customerEmail,'cliente@example.it');
 assert.equal(normalizeCustomerEmail(' test+cliente@example.it '),'test+cliente@example.it');assert.equal(normalizeCustomerEmail('x\ny@example.it'),'');
});
test('replaying a contact email update does not write unchanged linked practices again',()=>{
 const p=practice(),c=contact();const raw={location:{id:'office'},contact_id:'person',email:'nuovo@example.it'};
 const first=leadoraRecords(raw,[p,c]);const second=leadoraRecords(raw,first.rows);
 assert.equal(second.rows.filter(r=>r.kind==='practice').length,0);
});
