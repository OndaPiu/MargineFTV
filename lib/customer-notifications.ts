import type {InstallationView} from './customer-portal';

export type CustomerNotificationDecision={
 mode:'normal'|'silent';kind:'first'|'update'|null;
 reason:'silent'|'inactive'|'already-invited'|'unchanged'|'awaiting-first-email'|'first-activation'|'stage-change';
 changedStages:string[];
 // Policy alone never sends. The API's separate emailDelivery result records the actual attempt.
 // This decision describes this save only; it is never a backlog to send after SMTP is enabled.
 delivery:'not-configured';
};
type Context={before:InstallationView|null;after:InstallationView;wasEnabled:boolean;enabled:boolean;firstEmailSent:boolean;notifyCustomer:boolean};
export function customerNotificationDecision(context:Context):CustomerNotificationDecision{
 const {before,after,wasEnabled,enabled,firstEmailSent,notifyCustomer}=context;
 const changedStages=after.stages.filter(stage=>{
  const previous=before?.stages.find(s=>s.id===stage.id);
  return Boolean(previous&&(previous.state!==stage.state||previous.detail!==stage.detail));
 }).map(s=>s.id);
 const base={mode:notifyCustomer?'normal' as const:'silent' as const,changedStages,delivery:'not-configured' as const};
 if(!notifyCustomer)return {...base,kind:null,reason:'silent'};
 if(!enabled)return {...base,kind:null,reason:'inactive'};
 if(!wasEnabled)return firstEmailSent?{...base,kind:null,reason:'already-invited'}:{...base,kind:'first',reason:'first-activation'};
 if(!changedStages.length)return {...base,kind:null,reason:'unchanged'};
 if(!firstEmailSent)return {...base,kind:null,reason:'awaiting-first-email'};
 return {...base,kind:'update',reason:'stage-change'};
}
