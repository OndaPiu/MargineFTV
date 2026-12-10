import {z} from 'zod';
import {authorized,authConfigured,correctPassword,sessionCookie,clearSessionCookie,sameOrigin,allowLogin} from '../../../lib/procurement-auth';
import {allRecords} from '../../../lib/store';
import {allJobs,catalog,localPreview,saveJob,updateCatalogOffer,createCatalogSupplier,createCatalogOffer,CatalogUpdateError} from '../../../lib/procurement-store';
import {offerChanges,offerMutation,catalogEditingEnabled} from '../../../lib/procurement-catalog-edit';
import {eligiblePractice,validateJob,validateMaterialChanges,withCompletionDate,type OperationalInvoice,type OperationalPractice,type Job} from '../../../lib/procurement';
import {romeDate} from '../../../lib/model';
import {realPreviewEnabled,realPreviewData} from '../../../lib/procurement-preview';
import {procurementReadOnly} from '../../../lib/procurement-mode.mjs';
import {portalConfig} from '../../../lib/customer-portal-store';
import {installationView} from '../../../lib/customer-portal';
import {customerNotificationDecision} from '../../../lib/customer-notifications';
import {firstCustomerEmailSent} from '../../../lib/customer-notification-delivery';
import {sendCurrentCustomerNotification} from '../../../lib/customer-automatic-email';
export const runtime='nodejs';
export const maxDuration=60;
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store, private','Vary':'Cookie'};
const json=(data:unknown,status=200,extra:Record<string,string>={})=>Response.json(data,{status,headers:{...headers,...extra}});
const date=z.string().refine(v=>!v||(/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v));
const schema=z.object({id:z.string().min(1).max(300),practiceId:z.string().min(1).max(300),version:z.number().int().min(0),
 installments:z.array(z.object({id:z.string().max(100),kind:z.enum(['Deposito cauzionale','Acconto','Saldo']),milestone:z.string().max(100),
 amountCents:z.number().int().min(0).nullable(),dueDate:date,invoiceId:z.string().max(300).nullable(),
 manualReference:z.string().max(200),manualPaidDate:date})).min(1).max(3),
 connection:z.enum(['Da aprire','Aperta','In lavorazione','Completata']),works:z.enum(['Da avviare','In corso','Conclusi']),
 completedDate:date.optional(),
 materials:z.array(z.object({id:z.string().min(1).max(300),offerId:z.string().min(1).max(300),quantity:z.number().finite().positive('La quantità deve essere maggiore di zero.').max(1000000).refine(v=>Math.abs(v*1e6-Math.round(v*1e6))<0.001,'La quantità ammette al massimo sei decimali.'),expectedPriceCents:z.number().finite().min(0).nullable().optional(),snapshot:z.record(z.string(),z.unknown()).optional()})).max(500).default([]),
 extras:z.array(z.object({id:z.string().min(1).max(300),documentId:z.string().min(1).max(300),description:z.string().trim().min(1).max(500),amountCents:z.number().int().min(0).max(1e12).nullable(),vatIncluded:z.boolean().nullable()})).max(100).default([]),
 orders:z.array(z.object({id:z.string().max(100),supplierId:z.string().max(100),reference:z.string().max(200),status:z.enum(['Da ordinare','Ordinato','Consegnato'])})).max(100),
 notes:z.string().max(10000)});
async function commercialData(){
 if(realPreviewEnabled())return realPreviewData();
 if(localPreview())return {practices:[] as OperationalPractice[],invoices:[] as OperationalInvoice[]};
 const records=await allRecords();
 return {practices:records.filter(r=>r.kind==='practice').map(r=>({...r.data,id:r.id})) as OperationalPractice[],
 invoices:records.filter(r=>r.kind==='invoice').map(r=>({...r.data,id:r.id})) as OperationalInvoice[]};
}
export async function GET(req:Request){
 if(!authorized(req))return json({authenticated:false,configured:authConfigured()},401);
 try{
  const [data,jobs,commercial]=await Promise.all([catalog(),allJobs(),commercialData()]);
  return json({authenticated:true,localPreview:localPreview(),readOnly:procurementReadOnly(),catalogEditable:catalogEditingEnabled(),liveData:realPreviewEnabled()||!localPreview(),catalog:data,jobs,...commercial});
 }catch{return json({error:'Dati non disponibili. Configura archivio, migrazione e catalogo.'},503);}
}
export async function POST(req:Request){
 if(!sameOrigin(req))return json({error:'Origine della richiesta non valida.'},403);
 try{
  const text=await req.text();if(text.length>100000)return json({error:'Richiesta troppo grande.'},413);
  const body=JSON.parse(text);
  if(body.action==='login'){
   if(!authConfigured())return json({error:'Configura una password riservata di almeno 6 caratteri.'},503);
   if(!allowLogin(req))return json({error:'Troppi tentativi. Riprova tra 15 minuti.'},429);
   if(typeof body.password!=='string'||!correctPassword(body.password))return json({error:'Password non valida.'},401);
   return json({ok:true},200,{'Set-Cookie':sessionCookie()});
  }
  if(!authorized(req))return json({error:'Accesso richiesto.'},401);
  if(body.action==='logout')return json({ok:true},200,{'Set-Cookie':clearSessionCookie()});
  if(body.action==='update-offer'){
   if(!catalogEditingEnabled())return json({error:'I salvataggi del catalogo non sono ancora abilitati.'},403);
   const input=offerMutation.parse(body.mutation);
   return json({offer:await updateCatalogOffer(input.id,input.expected,input.changes)});
  }
  if(body.action==='create-supplier'){
   if(!catalogEditingEnabled())return json({error:'I salvataggi del catalogo non sono ancora abilitati.'},403);
   const name=z.string().trim().min(1).max(200).parse(body.name);
   return json({supplier:await createCatalogSupplier('supplier:manual:'+crypto.randomUUID(),name)});
  }
  if(body.action==='create-offer'){
   if(!catalogEditingEnabled())return json({error:'I salvataggi del catalogo non sono ancora abilitati.'},403);
   const input=offerChanges.parse(body.offer);
   if(!input.supplierId)throw new Error('Seleziona un fornitore.');
   return json({offer:await createCatalogOffer({...input,id:'offer:manual:'+crypto.randomUUID()})});
  }
  if(body.action==='save-job'){
   if(procurementReadOnly())return json({error:'Sezione in lavorazione: le prove non vengono salvate.'},403);
   const job=schema.parse(body.job) as Job;
   const notifyCustomer=z.boolean().default(true).parse(body.notifyCustomer);
   const [{practices,invoices},jobs]=await Promise.all([commercialData(),allJobs()]);
   const practice=practices.find(p=>p.id===job.practiceId);
   const existing=jobs.find(j=>j.id===job.id);
   if(existing&&existing.practiceId!==job.practiceId)throw new Error('La pratica della commessa non può cambiare.');
   if(!practice||(!existing&&!eligiblePractice(practice)))throw new Error('È richiesto lo stato pratica Vinta.');
   if(!existing&&jobs.some(j=>j.practiceId===job.practiceId))throw new Error('Commessa già avviata per questa pratica.');
   if(existing&&existing.installments.length!==job.installments.length)throw new Error('Il piano rate già avviato richiede una revisione dedicata.');
   const dated=withCompletionDate(existing,job,romeDate());
   if(dated.completedDate&&dated.completedDate>romeDate())throw new Error('La data effettiva di fine lavori non può essere futura.');
   validateJob(dated,invoices);
   validateMaterialChanges(existing,dated);
   const portal=await portalConfig(job.id);
   const config=portal||{plannedDate:'',customerNote:'',updatedAt:''};
   const notification=customerNotificationDecision({before:existing?installationView(existing,practice,config,''):null,after:installationView(dated,practice,config,''),wasEnabled:portal?.enabled??false,enabled:portal?.enabled??false,notifyCustomer,firstEmailSent:portal?.enabled&&notifyCustomer?await firstCustomerEmailSent(job.id):false});
   const saved=await saveJob({...dated,customerNotification:notification});
   const emailDelivery=await sendCurrentCustomerNotification({jobId:job.id,eventId:'job:'+saved.version,decision:notification,portal,view:installationView(saved,practice,config,''),customerEmail:practice.customerEmail});
   return json({job:saved,notification,emailDelivery});
  }
  return json({error:'Azione non disponibile.'},400);
 }catch(e){return json({error:e instanceof z.ZodError?'Controlla i campi inseriti: '+e.issues[0]?.message:e instanceof SyntaxError?'Richiesta non valida.':e instanceof Error?e.message:'Operazione non riuscita.'},e instanceof CatalogUpdateError?e.status:400);}
}
