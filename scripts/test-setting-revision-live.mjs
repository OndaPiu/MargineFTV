// Explicit opt-in integration check of the real PostgREST filter contract.
// Uses only one random QA settings key, removes it on exit, never touches client templates.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {initializeSetting,getSetting,compareAndSetSettingRevision} from '../lib/store.ts';
if(!process.argv.includes('--live'))throw new Error('Pass --live to test a temporary QA setting.');
const name='qa:customer-email-template-revision:'+randomUUID();
const root=process.env.SUPABASE_URL?.replace(/\/$/,'');
const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
assert.ok(root&&secret,'Configure the archive environment.');
const record=revision=>JSON.stringify({revision,templates:{firstSend:{subject:'Solo prova · € à è',body:'Prova con virgola, parentesi (), "virgolette", \\percorso e {{link_installazione}}'},update:{subject:'Stato',body:'Testo fittizio '+'à'.repeat(9950)}},updatedAt:'2026-12-01T00:00:00.000Z'});
let ownsSetting=false;
try{
 const initial=record(0);await initializeSetting(name,initial);assert.equal(await getSetting(name),initial);ownsSetting=true;
 assert.equal(await compareAndSetSettingRevision(name,0,record(1)),true);
 assert.equal(await getSetting(name),record(1));
 assert.equal(await compareAndSetSettingRevision(name,0,record(2)),false);
 assert.equal(await getSetting(name),record(1));
 const concurrent=await Promise.all([compareAndSetSettingRevision(name,1,record(2)),compareAndSetSettingRevision(name,1,record(3))]);
 assert.equal(concurrent.filter(Boolean).length,1);
 assert.ok([record(2),record(3)].includes(await getSetting(name)));
 console.log('PASS: real archive accepted first save, retained long accented texts, rejected a stale revision and allowed only one concurrent save.');
}finally{
 if(ownsSetting){
  assert.ok(name.startsWith('qa:customer-email-template-revision:'));
  const response=await fetch(root+'/rest/v1/settings?key=eq.'+encodeURIComponent(name),{method:'DELETE',headers:{apikey:secret,Authorization:'Bearer '+secret}});
  assert.ok(response.ok,'Temporary QA setting cleanup failed.');assert.equal(await getSetting(name),null);
  console.log('Temporary QA setting removed; customer templates were not modified.');
 }
}
