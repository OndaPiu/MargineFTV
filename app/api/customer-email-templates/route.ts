import {z} from 'zod';
import {authorized,sameOrigin} from '../../../lib/procurement-auth';
import {procurementReadOnly} from '../../../lib/procurement-mode.mjs';
import {emailTemplateProblem} from '../../../lib/customer-email-templates';
import {customerEmailTemplates,saveCustomerEmailTemplates,EmailTemplateConflict} from '../../../lib/customer-email-template-store';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store, private','Vary':'Cookie','X-Robots-Tag':'noindex, nofollow'};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers});
const template=z.object({subject:z.string().trim().min(1).max(200),body:z.string().trim().min(1).max(10000)}).strict();
const input=z.object({revision:z.number().int().min(0),templates:z.object({firstSend:template,update:template}).strict()}).strict();
export async function GET(req:Request){
 if(!authorized(req))return json({error:'Accedi a Commesse e acquisti.'},401);
 try{return json({...await customerEmailTemplates(),canSave:!procurementReadOnly()});}
 catch{return json({error:'Testi email non disponibili. Riprova.'},503);}
}
export async function POST(req:Request){
 if(!authorized(req))return json({error:'Accedi a Commesse e acquisti.'},401);
 if(!sameOrigin(req))return json({error:'Origine della richiesta non valida.'},403);
 if(procurementReadOnly())return json({error:'Salvataggio disabilitato in anteprima.'},403);
 try{
  const text=await req.text();if(text.length>50000)return json({error:'Testo troppo lungo.'},413);
  const parsed=input.safeParse(JSON.parse(text));
  if(!parsed.success)return json({error:'Compila entrambi i modelli: oggetto fino a 200 caratteri e testo fino a 10.000 caratteri.'},400);
  for(const [name,value] of Object.entries(parsed.data.templates)){
   const problem=emailTemplateProblem(value);
   if(problem)return json({error:(name==='firstSend'?'Primo invio: ':'Aggiornamento: ')+problem},400);
  }
  return json({...await saveCustomerEmailTemplates(parsed.data.templates,parsed.data.revision),canSave:true});
 }catch(error){
  if(error instanceof EmailTemplateConflict)return json({error:'I testi sono stati modificati da un’altra sessione. Copia le tue modifiche e ricarica la pagina prima di salvare.'},409);
  return json({error:error instanceof SyntaxError?'Richiesta non valida.':'Testi non salvati. Riprova.'},error instanceof SyntaxError?400:503);
 }
}
