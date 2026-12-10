import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {installationView} from '../lib/customer-portal.ts';
import {customerNotificationDecision} from '../lib/customer-notifications.ts';
const config={plannedDate:'',customerNote:'',updatedAt:''};
const job={orders:[],works:'In corso',connection:'Aperta',materials:[],extras:[]};
const view=(changes={},configuration=config)=>installationView({...job,...changes},{name:'Cliente'},configuration,'');
const decide=(before,after,overrides={})=>customerNotificationDecision({before,after,wasEnabled:true,enabled:true,firstEmailSent:true,notifyCustomer:true,...overrides});

test('opening or saving internal prices, costs, notes and dates does not create an update',()=>{
 const before=view(),after=view({notes:'Nota interna',extras:[{amountCents:10000}],materials:[{snapshot:{unitPriceCents:20000}}]}, {...config,plannedDate:'2027-01-15',customerNote:'Messaggio aggiornato',updatedAt:'2026-12-10'});
 assert.equal(decide(before,after).kind,null);
 assert.equal(decide(before,after).reason,'unchanged');
});
test('only initial link activation can create the first invitation and sent invitations are never repeated',()=>{
 assert.equal(decide(null,view(),{wasEnabled:false,firstEmailSent:false}).kind,'first');
 assert.equal(decide(null,view(),{wasEnabled:false,firstEmailSent:true}).kind,null);
 assert.equal(decide(view(),view(),{firstEmailSent:false}).kind,null);
 assert.equal(decide(view(),view({works:'Conclusi'}),{firstEmailSent:false}).reason,'awaiting-first-email');
});
test('one visible advancement creates one decision including every changed stage',()=>{
 const update=decide(view(),view({works:'Conclusi'}));
 assert.equal(update.kind,'update');assert.deepEqual(update.changedStages,['works','completion']);
 assert.equal(decide(view(),view({connection:'In lavorazione'})).kind,'update');
 assert.equal(decide(view(),view({}, {...config,documentationStatus:'Inviata'})).kind,'update');
});
test('silent reopening changes the public state without a deferred email on the next normal save',()=>{
 const completed=view({works:'Conclusi'}),reopened=view();
 const silent=decide(completed,reopened,{notifyCustomer:false});assert.equal(silent.kind,null);assert.equal(silent.mode,'silent');
 assert.equal(decide(reopened,view({notes:'Modifica successiva',extras:[{amountCents:100}]})).kind,null);
 assert.equal(decide(null,view(),{wasEnabled:false,firstEmailSent:false,notifyCustomer:false}).kind,null);
});
test('disabled customer links cannot create notifications',()=>{
 assert.equal(decide(view(),view({works:'Conclusi'}),{enabled:false}).kind,null);
});

const compile=source=>'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64');
const archive=compile('export const values=new Map();export async function getSetting(k){return values.get(k)??null}export async function initializeSetting(k,v){if(!values.has(k))values.set(k,v)}export async function setSetting(k,v){values.set(k,v)}');
const {values}=await import(archive);
const deliverySource=readFileSync(new URL('../lib/customer-notification-delivery.ts',import.meta.url),'utf8').replace("from './store'",()=>"from '"+archive+"'");
const {deliverCustomerNotificationOnce,firstCustomerEmailSent}=await import(compile(deliverySource));
const first=decide(null,view(),{wasEnabled:false,firstEmailSent:false});
test('unconfigured or silent saves never send, reserve an invitation or build a backlog',async()=>{
 let sends=0;assert.equal((await deliverCustomerNotificationOnce('disabled','event',first)).status,'not-configured');
 assert.equal((await deliverCustomerNotificationOnce('silent','event',{...first,mode:'silent'},async()=>{sends++;})).status,'skipped');
 assert.equal(sends,0);assert.equal(values.size,0);
});
test('the first-delivery register permits one concurrent send and survives reactivation and process replay',async()=>{
 let sends=0;const send=async()=>{sends++;};
 const results=await Promise.all([deliverCustomerNotificationOnce('once','a',first,send),deliverCustomerNotificationOnce('once','b',first,send)]);
 assert.equal(sends,1);assert.equal(results.filter(r=>r.status==='sent').length,1);assert.equal(await firstCustomerEmailSent('once'),true);
 assert.equal((await deliverCustomerNotificationOnce('once','c',first,send)).status,'already-handled');assert.equal(sends,1);
});
test('replaying an update or an uncertain first delivery cannot send a duplicate',async()=>{
 let sends=0;const update=decide(view(),view({works:'Conclusi'}));
 await deliverCustomerNotificationOnce('updates','event-1',update,async()=>{sends++;});
 await deliverCustomerNotificationOnce('updates','event-1',update,async()=>{sends++;});assert.equal(sends,1);
 assert.equal((await deliverCustomerNotificationOnce('uncertain','a',first,async()=>{sends++;throw Error('Ambiguous delivery');})).status,'uncertain');
 assert.equal((await deliverCustomerNotificationOnce('uncertain','b',first,async()=>{sends++;})).status,'already-handled');assert.equal(sends,2);assert.equal(await firstCustomerEmailSent('uncertain'),false);
});
