import {allRecords,insertEvent,upsertRecords} from '../../../../lib/store';
import {leadoraRecords} from '../../../../lib/leadora-records';
import type {Entity} from '../../../../lib/model';
export const dynamic='force-dynamic';
export async function POST(req:Request){
 try{
  const expected=process.env.LEADORA_WEBHOOK_SECRET;
  const supplied=req.headers.get('x-webhook-secret')||new URL(req.url).searchParams.get('secret');
  if(!expected||supplied!==expected)return Response.json({error:'Webhook non autorizzato.'},{status:401});
  const text=await req.text();
  if(!text.trim())return Response.json({ok:true,ignored:'Richiesta di verifica senza payload.'});
  const raw=JSON.parse(text) as Record<string,unknown>;
  const parsed=leadoraRecords(raw,await allRecords() as Entity[]);
  await upsertRecords(parsed.rows.map(row=>({...row,data:row.data as Record<string,unknown>})));
  await insertEvent('Leadora','Webhook acquisito: '+parsed.name);
  return Response.json({ok:true,contactId:parsed.contactId,practiceId:parsed.practiceId});
 }catch(e){
  console.error('Leadora webhook error',e);
  return Response.json({error:e instanceof Error?e.message:'Payload non valido.'},{status:400});
 }
}


