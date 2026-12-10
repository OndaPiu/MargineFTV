import {z} from 'zod';
import {authorized,sameOrigin} from '../../../lib/procurement-auth';
import {procurementReadOnly} from '../../../lib/procurement-mode.mjs';
import {customerSmtpStatus,customerSmtpTestReceipt,sendCustomerSmtpTest,SmtpSetupError,customerAutomaticEmailsEnabled} from '../../../lib/customer-smtp';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const headers={'Cache-Control':'no-store, private','Vary':'Cookie','X-Robots-Tag':'noindex, nofollow'};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers});
const requestId=z.string().uuid();
const input=z.object({requestId,template:z.enum(['firstSend','update'])}).strict();
export async function GET(req:Request){
 if(!authorized(req))return json({error:'Accedi a Commesse e acquisti.'},401);
 const id=new URL(req.url).searchParams.get('requestId');
 if(id){const parsed=requestId.safeParse(id);if(!parsed.success)return json({error:'Identificativo prova non valido.'},400);try{return json({receipt:await customerSmtpTestReceipt(parsed.data)});}catch{return json({error:'Esito non disponibile. Controlla la casella prima di ripetere la prova.'},503);}}
 return json({...customerSmtpStatus(),canSend:!procurementReadOnly()});
}
export async function POST(req:Request){
 if(!authorized(req))return json({error:'Accedi a Commesse e acquisti.'},401);
 if(!sameOrigin(req))return json({error:'Origine della richiesta non valida.'},403);
 if(procurementReadOnly())return json({error:'Invio di prova disabilitato in anteprima.'},403);
 try{
  const text=await req.text();if(text.length>1000)return json({error:'Richiesta troppo grande.'},413);
  const parsed=input.safeParse(JSON.parse(text));if(!parsed.success)return json({error:'Richiesta di prova non valida.'},400);
  const receipt=await sendCustomerSmtpTest(parsed.data.requestId,parsed.data.template);
  return json({receipt,automaticEmailsEnabled:customerAutomaticEmailsEnabled()},receipt.status==='sending'?202:200);
 }catch(error){return json({error:error instanceof SmtpSetupError?error.message:error instanceof SyntaxError?'Richiesta non valida.':'Invio non confermato. Controlla l’esito e la casella prima di riprovare.'},error instanceof SmtpSetupError||error instanceof SyntaxError?400:503);}
}
