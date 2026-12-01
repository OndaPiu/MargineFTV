import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installationView,documentationStage} from '../lib/customer-portal.ts';

const config={plannedDate:'',customerNote:'',updatedAt:''};
const view=(works,connection)=>installationView({orders:[],works,connection,completedDate:'2026-11-29'},{name:'Cliente'},config,'');

test('customer stages show document delivery immediately after installation completion',()=>{
 const stages=view('In corso','Completata').stages;
 assert.deepEqual(stages.map(s=>s.title),['Presa in carico','Materiali','Procedura di connessione','Installazione in corso','Installazione completata','Invio documentazione']);
 assert.deepEqual(stages.slice(2).map(s=>s.state),['done','active','pending','pending']);
});

test('completion follows the work status independently of the connection',()=>{
 const completed=view('Conclusi','Da aprire');
 assert.equal(completed.stages[2].state,'pending');
 assert.equal(completed.stages[3].state,'done');
 assert.equal(completed.stages[4].state,'done');
 assert.equal(completed.completedDate,'2026-11-29');
 assert.equal(view('Da iniziare','Completata').stages[4].state,'pending');
});

test('existing pages keep document delivery pending even when all installation work is complete',()=>{
 const completed=view('Conclusi','Completata');
 assert.equal(completed.stages.at(-1).state,'pending');
 assert.equal(completed.stages.at(-1).id,'documentation');
 assert.equal(documentationStage('In preparazione').state,'active');
 assert.equal(documentationStage('Inviata').state,'done');
});

test('document status does not alter installation or connection states or expose private configuration',()=>{
 const job={orders:[],works:'Conclusi',connection:'Da aprire',completedDate:'2026-11-29'};
 const pending=installationView(job,{name:'Cliente'},config,''),sent=installationView(job,{name:'Cliente'},{...config,documentationStatus:'Inviata'},'');
 assert.deepEqual(sent.stages.slice(0,-1),pending.stages.slice(0,-1));
 assert.equal(sent.completedDate,pending.completedDate);
 assert.equal(sent.stages.at(-1).state,'done');
 assert.equal(Object.hasOwn(sent,'documentationStatus'),false);
});
