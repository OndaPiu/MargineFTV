import {getSetting,initializeSetting,compareAndSetSettingRevision} from './store';
import {defaultEmailTemplates,type CustomerEmailTemplates,type CustomerEmailTemplateConfig} from './customer-email-templates';
const key='customer-email-templates:v1';
const defaults=():CustomerEmailTemplateConfig=>({revision:0,templates:structuredClone(defaultEmailTemplates),updatedAt:''});
export class EmailTemplateConflict extends Error{}
export async function customerEmailTemplates():Promise<CustomerEmailTemplateConfig>{
 const raw=await getSetting(key);
 return raw?JSON.parse(raw) as CustomerEmailTemplateConfig:defaults();
}
export async function saveCustomerEmailTemplates(templates:CustomerEmailTemplates,expectedRevision:number){
 await initializeSetting(key,JSON.stringify(defaults()));
 const raw=await getSetting(key);
 if(!raw)throw new Error('Impostazioni non disponibili.');
 const current=JSON.parse(raw) as CustomerEmailTemplateConfig;
 if(current.revision!==expectedRevision)throw new EmailTemplateConflict();
 const config={revision:current.revision+1,templates,updatedAt:new Date().toISOString()};
 if(!await compareAndSetSettingRevision(key,current.revision,JSON.stringify(config)))throw new EmailTemplateConflict();
 return config;
}
