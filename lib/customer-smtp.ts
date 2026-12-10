import nodemailer from 'nodemailer';
import {randomUUID} from 'node:crypto';
import {getSetting,initializeSetting,setSetting} from './store';
import {customerEmailTemplates} from './customer-email-template-store';
import {emailPreviewValues,emailTemplateProblem,renderCustomerEmail} from './customer-email-templates';
import {normalizeCustomerEmail} from './customer-email';
import {procurementReadOnly} from './procurement-mode.mjs';

export type TestTemplate='firstSend'|'update';
export type SmtpTestReceipt={requestId:string;template:TestTemplate;recipient:string;status:'sending'|'accepted'|'rejected'|'uncertain';createdAt:string;acceptedAt?:string;messageId?:string;error?:string};
type StoredReceipt=SmtpTestReceipt & {owner:string};
export class SmtpSetupError extends Error{}
export const customerAutomaticEmailsEnabled=()=>process.env.CUSTOMER_EMAILS_ENABLED?.trim().toLowerCase()==='true'&&!procurementReadOnly()&&process.env.VERCEL_ENV!=='preview';
export function customerMailbox(value:unknown){const email=normalizeCustomerEmail(value);return email&&!/[<>,;:"\\\[\]()]/.test(email)?email:'';}
function configuration(){
 const required=['SMTP_HOST','SMTP_PORT','SMTP_SECURE','SMTP_USER','SMTP_PASSWORD','SMTP_FROM'] as const;
 const missing=required.filter(key=>!process.env[key]);
 if(missing.length)throw new SmtpSetupError('Variabili mancanti: '+missing.join(', ')+'.');
 const host=process.env.SMTP_HOST!.trim(),port=Number(process.env.SMTP_PORT),secureValue=process.env.SMTP_SECURE!.trim().toLowerCase();
 if(!host||/[\s/]/.test(host)||!Number.isInteger(port)||port<1||port>65535||!['true','false'].includes(secureValue))throw new SmtpSetupError('Controlla SMTP_HOST, SMTP_PORT e SMTP_SECURE.');
 const user=customerMailbox(process.env.SMTP_USER);
 const from=process.env.SMTP_FROM!.trim(),match=from.match(/^([^<>\r\n]*)<([^<>\r\n]+)>$/);
 const fromAddress=customerMailbox(match?match[2]:from),fromName=match?match[1].trim():'';
 if(!user||!fromAddress||/[\r\n]/.test(from)||fromAddress.toLowerCase()!==user.toLowerCase())throw new SmtpSetupError('Controlla SMTP_USER e SMTP_FROM. Il mittente deve corrispondere alla casella Aruba.');
 const secure=secureValue==='true';
 if(port===465&&!secure)throw new SmtpSetupError('Con la porta 465 imposta SMTP_SECURE=true.');
 return {host,port,secure,user,password:process.env.SMTP_PASSWORD!,from:{name:fromName,address:fromAddress}};
}
export function customerSmtpStatus(){
 const automaticEmailsEnabled=customerAutomaticEmailsEnabled();
 try{const c=configuration(),testTo=customerMailbox(process.env.SMTP_TEST_TO);if(!testTo)throw new SmtpSetupError('Controlla SMTP_TEST_TO.');return {configured:true,automaticEmailsEnabled,testTo,from:c.from.address,error:null};}
 catch(error){return {configured:false,automaticEmailsEnabled,testTo:null,from:null,error:error instanceof SmtpSetupError?error.message:'Configurazione SMTP non disponibile.'};}
}
function createTransport(c:ReturnType<typeof configuration>){
 return nodemailer.createTransport({host:c.host,port:c.port,secure:c.secure,requireTLS:!c.secure,auth:{user:c.user,pass:c.password},tls:{minVersion:'TLSv1.2',servername:c.host},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:20000,disableFileAccess:true,disableUrlAccess:true,logger:false,debug:false});
}
// Prepare before reserving a delivery: invalid configuration must not consume the first invitation.
export function prepareCustomerSmtpEmail(recipient:string,content:{subject:string;body:string},eventId:string){
 const c=configuration(),to=customerMailbox(recipient);if(!to)throw new SmtpSetupError('Email cliente non valida.');
 return async()=>{
  const transport=createTransport(c);
  try{
   const info=await transport.sendMail({from:c.from,to,envelope:{from:c.from.address,to:[to]},subject:content.subject.replace(/[\r\n]+/g,' '),text:content.body,messageId:'<customer-'+eventId+'@'+c.from.address.split('@')[1]+'>'});
   if(!info.accepted.some(address=>address.toLowerCase()===to.toLowerCase())||info.rejected.length)throw new Error('Recipient not accepted');
   return {recipient:to,messageId:info.messageId};
  }finally{transport.close();}
 };
}
const receiptKey=(requestId:string)=>'customer-email-test:'+requestId;
function publicReceipt(record:StoredReceipt):SmtpTestReceipt{
 return {requestId:record.requestId,template:record.template,recipient:record.recipient,status:record.status,createdAt:record.createdAt,...(record.acceptedAt?{acceptedAt:record.acceptedAt}:{}),...(record.messageId?{messageId:record.messageId}:{}),...(record.error?{error:record.error}:{})};
}
export async function customerSmtpTestReceipt(requestId:string){
 const raw=await getSetting(receiptKey(requestId));return raw?publicReceipt(JSON.parse(raw) as StoredReceipt):null;
}
function transportProblem(error:unknown){
 const code=typeof error==='object'&&error?String((error as {code?:unknown}).code||''):'';
 if(code==='EAUTH')return 'Aruba non ha accettato le credenziali. Verifica SMTP_USER e SMTP_PASSWORD; con verifica in due passaggi serve la password per programmi di posta.';
 if(code==='EENVELOPE')return 'Aruba non ha accettato il mittente o il destinatario della prova.';
 if(code==='ETIMEDOUT')return 'Il collegamento con Aruba ha superato il tempo disponibile. Controlla la casella di prova prima di ripetere l’invio.';
 return 'Invio non confermato da Aruba. Controlla la casella di prova e la configurazione prima di ripetere l’invio.';
}
export async function sendCustomerSmtpTest(requestId:string,template:TestTemplate):Promise<SmtpTestReceipt>{
 const c=configuration(),testTo=customerMailbox(process.env.SMTP_TEST_TO),saved=await customerEmailTemplates(),source=saved.templates[template];
 if(!testTo)throw new SmtpSetupError('Controlla SMTP_TEST_TO.');
 if(emailTemplateProblem(source))throw new SmtpSetupError('Salva un modello email valido prima di inviare la prova.');
 const owner=randomUUID(),key=receiptKey(requestId);
 const record:StoredReceipt={owner,requestId,template,recipient:testTo,status:'sending',createdAt:new Date().toISOString()};
 await initializeSetting(key,JSON.stringify(record));
 const raw=await getSetting(key),winner=raw?JSON.parse(raw) as StoredReceipt:null;
 if(winner?.owner!==owner){if(!winner)throw new Error('Registro della prova non disponibile.');return publicReceipt(winner);}
 const transport=createTransport(c);
 let phase:'verify'|'send'|'record'='verify';
 try{
  await transport.verify();
  const rendered=renderCustomerEmail(source,{...emailPreviewValues,nome_cliente:'Cliente di prova'});
  phase='send';
  // The only recipient and envelope come from the server configuration, never the request.
  const info=await transport.sendMail({from:c.from,to:testTo,envelope:{from:c.from.address,to:[testTo]},subject:'[PROVA '+(template==='firstSend'?'PRIMO INVIO':'AGGIORNAMENTO')+'] '+rendered.subject,text:'EMAIL DI PROVA ONDA FTV\nI dati seguenti sono dimostrativi. Questo comando invia soltanto al destinatario di prova.\n\n'+rendered.body,messageId:'<smtp-test-'+requestId+'@'+c.from.address.split('@')[1]+'>'});
  const accepted=info.accepted.some(address=>address.toLowerCase()===testTo.toLowerCase());
  if(!accepted||info.rejected.length)throw new Error('Recipient not accepted');
  record.status='accepted';record.acceptedAt=new Date().toISOString();record.messageId=info.messageId;phase='record';
  await setSetting(key,JSON.stringify(record));
 }catch(error){
  record.status=phase==='verify'?'rejected':'uncertain';
  record.error=phase==='record'?'Aruba ha accettato la prova, ma la registrazione dell’esito non è riuscita. Controlla la casella prima di ripetere l’invio.':transportProblem(error);
  try{await setSetting(key,JSON.stringify(record));}catch{/* Keep the original reservation: an ambiguous attempt must not be sent twice. */}
 }finally{transport.close();}
 return publicReceipt(record);
}
