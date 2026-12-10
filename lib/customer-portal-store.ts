import {getSetting,initializeSetting,setSetting,getRecord} from './store';
import {getJob} from './procurement-store';
import {createPortalToken,matchesPortalToken,portalJobId} from './customer-portal-access';
import {installationView,type PortalConfig} from './customer-portal';
import {customerNotificationDecision} from './customer-notifications';
import {firstCustomerEmailSent} from './customer-notification-delivery';
import {createHash} from 'node:crypto';

const settingKey=(jobId:string)=>'customer-portal:'+jobId;
export async function portalConfig(jobId:string):Promise<PortalConfig|null>{
 const value=await getSetting(settingKey(jobId));
 if(!value)return null;
 const config=JSON.parse(value) as PortalConfig;
 if(portalJobId(config.token)!==jobId||typeof config.enabled!=='boolean')throw new Error('Configurazione pagina non valida.');
 return config;
}
async function portalContext(jobId:string){
 const stored=await getJob(jobId);
 if(!stored)return null;
 const practice=await getRecord(stored.job.practiceId);
 if(!practice||practice.kind!=='practice')return null;
 return {...stored,practice:practice.data};
}
export async function portalPreview(jobId:string,config:PortalConfig|null){
 const context=await portalContext(jobId);
 return context?installationView(context.job,context.practice,config||{plannedDate:'',customerNote:'',updatedAt:''},context.updatedAt):null;
}
export async function savePortalConfig(jobId:string,changes:Pick<PortalConfig,'enabled'|'plannedDate'|'customerNote'|'documentationStatus'>,notifyCustomer=true){
 // Ignore duplicate inserts, then read the winner: concurrent first activations keep one fixed link.
 await initializeSetting(settingKey(jobId),JSON.stringify({token:createPortalToken(jobId),enabled:false,plannedDate:'',customerNote:'',documentationStatus:'Da inviare',updatedAt:''}));
 const existing=await portalConfig(jobId);
 if(!existing)throw new Error('Pagina cliente non disponibile.');
 const context=await portalContext(jobId);
 if(!context)throw new Error('Commessa non trovata.');
 const before=installationView(context.job,context.practice,existing,context.updatedAt);
 const config={...existing,...changes,updatedAt:new Date().toISOString()};
 const after=installationView(context.job,context.practice,config,context.updatedAt);
 config.customerNotification=customerNotificationDecision({before,after,wasEnabled:existing.enabled,enabled:config.enabled,notifyCustomer,firstEmailSent:config.enabled&&notifyCustomer?await firstCustomerEmailSent(jobId):false});
 config.customerNotificationEventId=createHash('sha256').update(JSON.stringify([jobId,existing.updatedAt,context.job.version,after.stages])).digest('hex');
 await setSetting(settingKey(jobId),JSON.stringify(config));
 return config;
}
export async function publicInstallation(token:string){
 const jobId=portalJobId(token);
 if(!jobId)return null;
 const config=await portalConfig(jobId);
 if(!config?.enabled||!matchesPortalToken(token,config.token))return null;
 return portalPreview(jobId,config);
}
