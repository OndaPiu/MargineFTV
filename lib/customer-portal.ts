import type {Job} from './procurement';
import type {CustomerNotificationDecision} from './customer-notifications';

export const documentationStatuses=['Da inviare','In preparazione','Inviata'] as const;
export type DocumentationStatus=typeof documentationStatuses[number];
export type PortalConfig={token:string;enabled:boolean;plannedDate:string;customerNote:string;documentationStatus?:DocumentationStatus;updatedAt:string;customerNotification?:CustomerNotificationDecision;customerNotificationEventId?:string};
export type InstallationStage={id:string;title:string;state:'done'|'active'|'pending';detail:string};
export type InstallationView={customerName:string;title:string;summary:string;plannedDate:string;completedDate:string;customerNote:string;updatedAt:string;stages:InstallationStage[]};
export function documentationStage(status:DocumentationStatus='Da inviare'):InstallationStage{
 return {id:'documentation',title:'Invio documentazione',state:status==='Inviata'?'done':status==='In preparazione'?'active':'pending',detail:status==='Inviata'?'La documentazione è stata inviata al cliente.':status==='In preparazione'?'Il team sta preparando la documentazione da inviare.':'La documentazione deve ancora essere inviata.'};
}

// This explicit projection is the only information exposed to the customer.
export function installationView(job:Job,practice:{name?:unknown},config:Pick<PortalConfig,'plannedDate'|'customerNote'|'updatedAt'|'documentationStatus'>,jobUpdatedAt:string):InstallationView{
 const delivered=job.orders.length>0&&job.orders.every(o=>o.status==='Consegnato');
 const ordered=job.orders.some(o=>o.status!=='Da ordinare');
 const worksDone=job.works==='Conclusi',connectionDone=job.connection==='Completata';
 return {
  customerName:typeof practice.name==='string'?practice.name:'La tua installazione',
  title:worksDone&&connectionDone?'Installazione e connessione completate':worksDone?'Installazione completata':job.works==='In corso'?'La tua installazione è in corso':'Prepariamo la tua installazione',
  summary:worksDone&&connectionDone?'Le attività di installazione e la procedura di connessione risultano completate.':worksDone?'L’installazione è conclusa. Puoi seguire qui anche lo stato della procedura di connessione.':'In questa pagina trovi gli avanzamenti comunicati dal team Onda. Il link rimane sempre lo stesso.',
  plannedDate:config.plannedDate,completedDate:worksDone?job.completedDate||'':'',customerNote:config.customerNote,
  updatedAt:[config.updatedAt,jobUpdatedAt].filter(Boolean).sort().at(-1)||'',
  stages:[
   {id:'preparation',title:'Presa in carico',state:'done',detail:'La commessa è stata aperta dal nostro team.'},
   {id:'materials',title:'Materiali',state:delivered?'done':ordered?'active':'pending',detail:delivered?'Tutti gli ordini registrati risultano consegnati.':ordered?'L’approvvigionamento dei materiali è in corso.':'L’approvvigionamento dei materiali deve essere avviato.'},
   {id:'connection',title:'Procedura di connessione',state:connectionDone?'done':job.connection==='Da aprire'?'pending':'active',detail:connectionDone?'La procedura di connessione risulta completata.':job.connection==='Da aprire'?'La procedura di connessione deve essere aperta.':job.connection==='Aperta'?'La procedura di connessione è stata aperta.':'La procedura di connessione è in lavorazione.'},
   {id:'works',title:'Installazione in corso',state:worksDone?'done':job.works==='In corso'?'active':'pending',detail:worksDone?'I lavori di installazione risultano conclusi.':job.works==='In corso'?'Il team sta eseguendo i lavori di installazione.':'I lavori di installazione devono ancora iniziare.'},
   {id:'completion',title:'Installazione completata',state:worksDone?'done':'pending',detail:worksDone?'L’installazione è stata completata.':'L’installazione non è ancora stata completata.'},
   documentationStage(config.documentationStatus),
  ],
 };
}
