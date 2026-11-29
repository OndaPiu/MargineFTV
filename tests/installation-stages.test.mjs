import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installationView} from '../lib/customer-portal.ts';

const config={plannedDate:'',customerNote:'',updatedAt:''};
const view=(works,connection)=>installationView({orders:[],works,connection,completedDate:'2026-11-29'},{name:'Cliente'},config,'');

test('customer stages show connection before installation and completion last',()=>{
 const stages=view('In corso','Completata').stages;
 assert.deepEqual(stages.map(s=>s.title),['Presa in carico','Materiali','Procedura di connessione','Installazione in corso','Installazione completata']);
 assert.deepEqual(stages.slice(2).map(s=>s.state),['done','active','pending']);
});

test('completion follows the work status independently of the connection',()=>{
 const completed=view('Conclusi','Da aprire');
 assert.equal(completed.stages[2].state,'pending');
 assert.equal(completed.stages[3].state,'done');
 assert.equal(completed.stages[4].state,'done');
 assert.equal(completed.completedDate,'2026-11-29');
 assert.equal(view('Da iniziare','Completata').stages[4].state,'pending');
});
