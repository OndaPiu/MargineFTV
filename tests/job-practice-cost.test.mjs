import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

test('job costs update the linked practice atomically and ignore incomplete costs',async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.PROCUREMENT_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create role service_role;create table records(id text primary key,kind text,data jsonb,version int);create table procurement_jobs(id text primary key,practice_id text,data jsonb);`);
  const initial={amount:2800000,probability:100,cost:2240000,costMode:'automatic',commissionRate:8};
  const complete={materials:[{quantity:30,snapshot:{unitPriceCents:8000}},{quantity:1,snapshot:{unitPriceCents:150000}}],extras:[{amountCents:530000}]};
  await db.query('insert into records values ($1,$2,$3::jsonb,1)',['p','practice',JSON.stringify(initial)]);
  await db.query('insert into procurement_jobs values ($1,$2,$3::jsonb)',['j','p',JSON.stringify(complete)]);
  await db.exec(await readFile(new URL('../supabase/procurement-practice-cost.sql',import.meta.url),'utf8'));
  let record=(await db.query("select data,version from records where id='p'")).rows[0];
  assert.equal(record.data.cost,920000);assert.equal(record.data.costMode,'manual');assert.equal(record.data.costSource,'commessa');assert.equal(record.version,2);
  await db.query('update procurement_jobs set data=$1::jsonb where id=$2',[JSON.stringify({materials:[{quantity:1,snapshot:{unitPriceCents:null}}],extras:[]}), 'j']);
  record=(await db.query("select data,version from records where id='p'")).rows[0];assert.equal(record.data.cost,920000);assert.equal(record.version,2);
  await db.query('update procurement_jobs set data=$1::jsonb where id=$2',[JSON.stringify({materials:[],extras:[{amountCents:2026000}]}),'j']);
  record=(await db.query("select data,version from records where id='p'")).rows[0];assert.equal(record.data.cost,2026000);assert.equal(record.version,3);
  await db.query('update procurement_jobs set data=$1::jsonb where id=$2',[JSON.stringify({materials:[],extras:[]}),'j']);
  record=(await db.query("select data,version from records where id='p'")).rows[0];assert.equal(record.data.cost,2026000);assert.equal(record.version,3);
 }finally{await db.close();}
});
