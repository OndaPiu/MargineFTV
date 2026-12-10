import {createHash} from 'node:crypto';
import type {CustomerNotificationDecision} from './customer-notifications';
import type {InstallationView,PortalConfig} from './customer-portal';
import {customerAutomaticEmailsEnabled,customerMailbox,prepareCustomerSmtpEmail} from './customer-smtp';
import {customerEmailTemplates} from './customer-email-template-store';
import {emailTemplateProblem,renderCustomerEmail} from './customer-email-templates';
import {deliverCustomerNotificationOnce,firstCustomerEmailSent} from './customer-notification-delivery';
import {getSetting} from './store';

export async function sendCurrentCustomerNotification(input:{jobId:string;eventId:string;decision:CustomerNotificationDecision;portal:PortalConfig|null;view:InstallationView;customerEmail:unknown}){
 const {jobId,eventId,decision,portal,view}=input;
 if(decision.mode==='silent')return {status:'skipped',message:'Salvato senza notifica al cliente.'};
 if(!decision.kind)return {status:'skipped',message:decision.reason==='awaiting-first-email'?'Primo invio non registrato: per inviare l’invito disattiva e riattiva il link cliente.':'Nessun nuovo avanzamento da notificare.'};
 if(!customerAutomaticEmailsEnabled())return {status:'disabled',message:'Email automatiche disattivate. Nessun invio accodato.'};
 const recipient=customerMailbox(input.customerEmail);
 if(!recipient)return {status:'missing-email',message:'Dati salvati, email non inviata: compila Email cliente nella pratica.'};
 try{
  // Recheck the link immediately before sending, independently from client input.
  const raw=await getSetting('customer-portal:'+jobId),current=raw?JSON.parse(raw) as PortalConfig:null;
  if(!portal?.enabled||!current?.enabled||current.token!==portal.token)return {status:'skipped',message:'Link cliente disattivato: nessuna email inviata.'};
  if(decision.kind==='update'&&!await firstCustomerEmailSent(jobId))return {status:'skipped',message:'Primo invio non registrato: nessuna email di aggiornamento inviata.'};
  const saved=await customerEmailTemplates(),template=saved.templates[decision.kind==='first'?'firstSend':'update'];
  if(emailTemplateProblem(template))return {status:'not-configured',message:'Dati salvati, email non inviata: controlla i testi email.'};
  const stages=view.stages.filter(s=>decision.changedStages.includes(s.id)&&!(s.id==='works'&&view.stages.some(stage=>stage.id==='completion'&&stage.state==='done'&&decision.changedStages.includes(stage.id))));
  const content=renderCustomerEmail(template,{nome_cliente:view.customerName,link_installazione:'https://fotovoltaico.ondapiu.it/installazione/'+portal.token,stato:decision.kind==='first'?view.title:stages.map(s=>s.title).join(' · '),dettaglio_stato:decision.kind==='first'?view.summary:stages.map(s=>s.detail).join('\n'),data_installazione:view.plannedDate?view.plannedDate.split('-').reverse().join('/'):'Da definire',messaggio_cliente:view.customerNote});
  const id=createHash('sha256').update(jobId+'\n'+(decision.kind==='first'?'first':eventId)).digest('hex');
  const send=prepareCustomerSmtpEmail(recipient,content,id);
  const result=await deliverCustomerNotificationOnce(jobId,eventId,decision,send);
  return {...result,message:result.status==='sent'?'Email affidata ad Aruba per l’invio al cliente.':result.status==='already-handled'?'Email già gestita: nessun nuovo invio.':result.status==='sending'?'Email in elaborazione. Non ripetere l’invio.':'Dati salvati, esito email non confermato. Controlla prima di ripetere l’invio.'};
 }catch{
  // Email failures must never turn a completed commercial save into a reported failure.
  return {status:'error',message:'Dati salvati, invio email non confermato. Controlla la configurazione e l’esito prima di riprovare.'};
 }
}
