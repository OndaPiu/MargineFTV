import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';

test('supplier and offer creation preserve existing catalog and reject duplicate or mismatched data',async()=>{
 const {PGlite}=createRequire(import.meta.url)(process.env.PROCUREMENT_PGLITE_MODULE);
 const db=await PGlite.create();
 try{
  await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create table records(id text primary key,kind text,data jsonb);");
  await db.exec(await readFile(new URL('../supabase/procurement.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../supabase/procurement-catalog-edit.sql',import.meta.url),'utf8'));
  await db.exec(await readFile(new URL('../supabase/procurement-catalog-create.sql',import.meta.url),'utf8'));
  const old={id:'old',supplierId:'s1',supplierName:'Esistente',brand:'Marca',code:'x',label:'Prodotto',description:'',category:'',section:'',unit:'pz',currency:'EUR',documentId:'d1',documentDate:'2026-01-01',page:1,listPriceCents:100,purchasePriceCents:100,discountPercent:0,priceBasis:'net',vatIncluded:false,validUntil:null,validityStatus:'to-confirm',stockStatus:'unknown',review:[],verified:false};
  await db.query('select import_procurement_catalog($1::jsonb)',[JSON.stringify({schemaVersion:1,suppliers:[{id:'s1',name:'Esistente',brands:[]}],documents:[{id:'d1',name:'Listino',date:'2026-01-01',supplierId:'s1',pages:2}],offers:[old]})]);
  await db.query('select update_procurement_offer($1,$2::jsonb,$3::jsonb)',['old',JSON.stringify(old),JSON.stringify({label:'Correzione manuale'})]);
  const id='supplier:manual:11111111-1111-4111-8111-111111111111';
  await db.query('select create_procurement_supplier($1,$2)',[id,'Nuovo']);
  await assert.rejects(()=>db.query('select create_procurement_supplier($1,$2)',['supplier:manual:22222222-2222-4222-8222-222222222222','NUOVO']));
  const offer={...old,id:'offer:manual:33333333-3333-4333-8333-333333333333',supplierId:id,documentId:'manual-catalog:'+id,label:'Nuovo materiale',purchasePriceCents:2500,listPriceCents:2500};
  await assert.rejects(()=>db.query('select create_procurement_offer($1::jsonb)',[JSON.stringify({...offer,documentId:'d1'})]));
  await db.query('select create_procurement_offer($1::jsonb)',[JSON.stringify(offer)]);
  await assert.rejects(()=>db.query('select create_procurement_offer($1::jsonb)',[JSON.stringify(offer)]));
  const c=(await db.query('select data from procurement_catalog')).rows[0].data;
  assert.equal(c.suppliers.length,2);assert.equal(c.documents.length,2);assert.equal(c.offers.length,2);
  assert.equal(c.offers.find(o=>o.id==='old').label,'Correzione manuale');
  assert.equal(c.offers.find(o=>o.id==='old').manualRevision,1);
  assert.equal(c.offers.find(o=>o.id===offer.id).supplierName,'Nuovo');
  assert.equal((await db.query('select count(*)::int as n from procurement_offer_history')).rows[0].n,3);
 }finally{await db.close();}
});
