import {getSetting,initializeSetting,setSetting,getRecord} from './store';
import {getJob} from './procurement-store';
import {createPortalToken,matchesPortalToken,portalJobId} from './customer-portal-access';
import {installationView,type PortalConfig} from './customer-portal';

const settingKey=(jobId:string)=>'customer-portal:'+jobId;
export async function portalConfig(jobId:string):Promise<PortalConfig|null>{
 const value=await getSetting(settingKey(jobId));
 if(!value)return null;
 const config=JSON.parse(value) as PortalConfig;
 if(portalJobId(config.token)!==jobId||typeof config.enabled!=='boolean')throw new Error('Configurazione pagina non valida.');
 return config;
}
export async function portalPreview(jobId:string,config:PortalConfig|null){
 const stored=await getJob(jobId);
 if(!stored)return null;
 const practice=await getRecord(stored.job.practiceId);
 if(!practice||practice.kind!=='practice')return null;
 return installationView(stored.job,practice.data,config||{plannedDate:'',customerNote:'',updatedAt:''},stored.updatedAt);
}
export async function savePortalConfig(jobId:string,changes:Pick<PortalConfig,'enabled'|'plannedDate'|'customerNote'|'documentationStatus'>){
 // Ignore duplicate inserts, then read the winner: concurrent first activations keep one fixed link.
 await initializeSetting(settingKey(jobId),JSON.stringify({token:createPortalToken(jobId),enabled:false,plannedDate:'',customerNote:'',documentationStatus:'Da inviare',updatedAt:''}));
 const existing=await portalConfig(jobId);
 if(!existing)throw new Error('Pagina cliente non disponibile.');
 const config={...existing,...changes,updatedAt:new Date().toISOString()};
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
