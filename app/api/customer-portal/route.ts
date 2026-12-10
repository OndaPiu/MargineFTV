import {z} from 'zod';
import {authorized,sameOrigin} from '../../../lib/procurement-auth';
import {procurementReadOnly} from '../../../lib/procurement-mode.mjs';
import {portalConfig,portalPreview,savePortalConfig} from '../../../lib/customer-portal-store';
import {documentationStatuses} from '../../../lib/customer-portal';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store, private','Vary':'Cookie','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers});
const jobIdSchema=z.string().min(1).max(300);
const inputSchema=z.object({jobId:jobIdSchema,enabled:z.boolean(),plannedDate:z.string().refine(v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v)),customerNote:z.string().trim().max(2000),documentationStatus:z.enum(documentationStatuses).optional(),notifyCustomer:z.boolean().default(true)});
function result(config:Awaited<ReturnType<typeof portalConfig>>,preview:Awaited<ReturnType<typeof portalPreview>>){
 return {enabled:config?.enabled??false,plannedDate:config?.plannedDate??'',customerNote:config?.customerNote??'',documentationStatus:config?.documentationStatus??'Da inviare',path:config?'/installazione/'+config.token:null,preview,canSave:!procurementReadOnly()};
}
export async function GET(req:Request){
 if(!authorized(req))return json({error:'Accedi a Commesse e acquisti.'},401);
 const parsed=jobIdSchema.safeParse(new URL(req.url).searchParams.get('jobId'));
 if(!parsed.success)return json({error:'Commessa non valida.'},400);
 try{
  const config=await portalConfig(parsed.data),preview=await portalPreview(parsed.data,config);
  return preview?json(result(config,preview)):json({error:'Salva prima la commessa.'},404);
 }catch{return json({error:'Pagina cliente non disponibile. Riprova.'},503);}
}
export async function POST(req:Request){
 if(!authorized(req))return json({error:'Accedi a Commesse e acquisti.'},401);
 if(!sameOrigin(req))return json({error:'Origine della richiesta non valida.'},403);
 if(procurementReadOnly())return json({error:'Salvataggio disabilitato in anteprima.'},403);
 try{
  const text=await req.text();
  if(text.length>6000)return json({error:'Testo troppo lungo.'},413);
  const parsed=inputSchema.safeParse(JSON.parse(text));
  if(!parsed.success)return json({error:'Controlla la data, lo stato della documentazione e la comunicazione (massimo 2000 caratteri).'},400);
  const {jobId,notifyCustomer,...changes}=parsed.data;
  if(!await portalPreview(jobId,null))return json({error:'Commessa non trovata.'},404);
  const config=await savePortalConfig(jobId,changes,notifyCustomer);
  return json({...result(config,await portalPreview(jobId,config)),notification:config.customerNotification});
 }catch(error){return json({error:error instanceof SyntaxError?'Richiesta non valida.':'Modifica non salvata. Riprova.'},error instanceof SyntaxError?400:503);}
}
