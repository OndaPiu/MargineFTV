import {randomUUID,createHash} from 'node:crypto';
import {getSetting,initializeSetting,setSetting} from './store';
import type {CustomerNotificationDecision} from './customer-notifications';
type DeliveryRecord={owner:string;status:'sending'|'sent'|'uncertain';sentAt?:string;recipient?:string;messageId?:string};
const firstKey=(jobId:string)=>'customer-email-delivery:first:'+jobId;
export async function firstCustomerEmailSent(jobId:string){
 const raw=await getSetting(firstKey(jobId));
 return raw?(JSON.parse(raw) as DeliveryRecord).status==='sent':false;
}
// A callback is supplied only for the current authorized save, with automatic emails enabled.
export async function deliverCustomerNotificationOnce(jobId:string,eventId:string,decision:CustomerNotificationDecision,send?:()=>Promise<void|{recipient:string;messageId:string}>){
 if(decision.mode==='silent'||!decision.kind)return {status:'skipped' as const};
 if(!send)return {status:'not-configured' as const};
 const key=decision.kind==='first'?firstKey(jobId):'customer-email-delivery:update:'+createHash('sha256').update(jobId+'\n'+eventId).digest('hex');
 const owner=randomUUID();
 await initializeSetting(key,JSON.stringify({owner,status:'sending'} satisfies DeliveryRecord));
 const raw=await getSetting(key),record=raw?JSON.parse(raw) as DeliveryRecord:null;
 if(record?.owner!==owner){if(!record)throw new Error('Registro invio non disponibile.');return {status:record.status==='sent'?'already-handled' as const:record.status};}
 try{
  const metadata=await send();
  await setSetting(key,JSON.stringify({owner,status:'sent',sentAt:new Date().toISOString(),...metadata} satisfies DeliveryRecord));
  return {status:'sent' as const};
 }catch{
  // An SMTP timeout may occur after acceptance: never automatically repeat an uncertain delivery.
  await setSetting(key,JSON.stringify({owner,status:'uncertain'} satisfies DeliveryRecord));
  return {status:'uncertain' as const};
 }
}
