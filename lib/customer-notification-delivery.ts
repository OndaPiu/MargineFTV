import {randomUUID,createHash} from 'node:crypto';
import {getSetting,initializeSetting,setSetting} from './store';
import type {CustomerNotificationDecision} from './customer-notifications';
type DeliveryRecord={owner:string;status:'sending'|'sent'|'uncertain';sentAt?:string};
const firstKey=(jobId:string)=>'customer-email-delivery:first:'+jobId;
export async function firstCustomerEmailSent(jobId:string){
 const raw=await getSetting(firstKey(jobId));
 return raw?(JSON.parse(raw) as DeliveryRecord).status==='sent':false;
}
// Transport is deliberately absent in this release. The SMTP integration must use this
// guard and provide a callback only after the user enables email sending.
export async function deliverCustomerNotificationOnce(jobId:string,eventId:string,decision:CustomerNotificationDecision,send?:()=>Promise<void>){
 if(decision.mode==='silent'||!decision.kind)return {status:'skipped' as const};
 if(!send)return {status:'not-configured' as const};
 const key=decision.kind==='first'?firstKey(jobId):'customer-email-delivery:update:'+createHash('sha256').update(jobId+'\n'+eventId).digest('hex');
 const owner=randomUUID();
 await initializeSetting(key,JSON.stringify({owner,status:'sending'} satisfies DeliveryRecord));
 const raw=await getSetting(key),record=raw?JSON.parse(raw) as DeliveryRecord:null;
 if(record?.owner!==owner)return {status:'already-handled' as const};
 try{
  await send();
  await setSetting(key,JSON.stringify({owner,status:'sent',sentAt:new Date().toISOString()} satisfies DeliveryRecord));
  return {status:'sent' as const};
 }catch{
  // An SMTP timeout may occur after acceptance: never automatically repeat an uncertain delivery.
  await setSetting(key,JSON.stringify({owner,status:'uncertain'} satisfies DeliveryRecord));
  return {status:'uncertain' as const};
 }
}
