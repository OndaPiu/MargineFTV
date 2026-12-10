'use client';
import {useEffect,useState} from 'react';
import {documentationStage,documentationStatuses,type DocumentationStatus,type InstallationView} from '../../lib/customer-portal';
import InstallationViewPage from '../installazione/installation-view';
import styles from './customer-portal-panel.module.css';
type PortalData={enabled:boolean;plannedDate:string;customerNote:string;documentationStatus:DocumentationStatus;path:string|null;preview:InstallationView;canSave:boolean;automaticEmailsEnabled?:boolean;firstEmailSent?:boolean;emailDelivery?:{message:string}};
export default function CustomerPortalPanel({jobId,canSave}:{jobId:string;canSave:boolean}){
 const [data,setData]=useState<PortalData|null>(null),[note,setNote]=useState(''),[date,setDate]=useState('');
 const [documentation,setDocumentation]=useState<DocumentationStatus>('Da inviare');
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[preview,setPreview]=useState(false);
 useEffect(()=>{
  const controller=new AbortController();
  void fetch('/api/customer-portal?jobId='+encodeURIComponent(jobId),{cache:'no-store',signal:controller.signal}).then(async response=>{
   const result=await response.json() as PortalData & {error?:string};if(!response.ok)throw new Error(result.error);
   setData(result);setNote(result.customerNote);setDate(result.plannedDate);setDocumentation(result.documentationStatus||'Da inviare');
  }).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Pagina non disponibile.');});
  return ()=>controller.abort();
 },[jobId]);
 async function save(enabled:boolean,notifyCustomer=true){
  setBusy(true);setError('');setMessage('');
  try{
   const response=await fetch('/api/customer-portal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jobId,enabled,plannedDate:date,customerNote:note,documentationStatus:documentation,notifyCustomer})});
   const result=await response.json() as PortalData & {error?:string};if(!response.ok)throw new Error(result.error);
   setData(result);setNote(result.customerNote);setDate(result.plannedDate);setDocumentation(result.documentationStatus||'Da inviare');setMessage(!notifyCustomer?'Pagina cliente salvata senza notifica. Il cliente vede i dati aggiornati sullo stesso link.':enabled?'Pagina cliente aggiornata. '+(result.emailDelivery?.message||''):'Impostazioni salvate. Il link cliente è disattivato.');
  }catch(e){setError(e instanceof Error?e.message:'Salvataggio non riuscito.');}finally{setBusy(false);}
 }
 async function copy(){
  try{if(data?.path){await navigator.clipboard.writeText(window.location.origin+data.path);setMessage('Link copiato.');}}catch{setError('Copia il link dal campo qui sotto.');}
 }
 return <section className={styles.panel} aria-label="Pagina cliente"><h3>Pagina cliente · avanzamento installazione</h3><p>Il cliente segue gli ultimi avanzamenti <b>salvati</b> della commessa con un link personale fisso. Salva prima eventuali modifiche ai lavori o agli ordini.</p><a href="/installazione/demo" target="_blank" rel="noreferrer">Apri la pagina dimostrativa ↗</a>{error&&<p role="alert" className={styles.error}>{error}</p>}{!data&&!error&&<p>Caricamento pagina cliente…</p>}{data&&<>
  <div className={styles.status}>{data.enabled?'Link cliente attivo':'Link cliente non attivo'}</div><div className={styles.fields}><label>Data prevista di installazione<input type="date" value={date} disabled={busy||!canSave||!data.canSave} onChange={e=>setDate(e.target.value)}/></label><label>Invio documentazione<select value={documentation} disabled={busy||!canSave||!data.canSave} onChange={e=>setDocumentation(e.target.value as DocumentationStatus)}>{documentationStatuses.map(status=><option key={status}>{status}</option>)}</select></label><label>Comunicazione visibile al cliente<textarea rows={3} maxLength={2000} value={note} disabled={busy||!canSave||!data.canSave} onChange={e=>setNote(e.target.value)}/></label></div>
  <p className={styles.caption}>{data.automaticEmailsEnabled?'Email automatiche attive: primo invio all’attivazione del link e aggiornamenti solo per i cambi di avanzamento.':'Email automatiche disattivate.'} Salva senza notifica aggiorna la pagina cliente senza avvisi; la correzione non viene notificata nemmeno al salvataggio successivo. Prezzi e note interne non generano email. <a href="/commesse/testi-email" target="_blank" rel="noreferrer">Personalizza i testi email comuni a tutti i clienti ↗</a></p>{data.automaticEmailsEnabled&&data.enabled&&!data.firstEmailSent&&<p className={styles.caption}>Primo invio non registrato. Dopo aver compilato Email cliente nella pratica, disattiva e riattiva il link per inviare l’invito. Le attivazioni precedenti non generano email arretrate.</p>}<div className={styles.actions}><button disabled={busy} onClick={()=>setPreview(v=>!v)}>{preview?'Chiudi anteprima':'Anteprima cliente'}</button><button disabled={busy||!canSave||!data.canSave} onClick={()=>void save(data.enabled)}>{busy?'Salvataggio…':'Salva pagina cliente'}</button><button disabled={busy||!canSave||!data.canSave} onClick={()=>void save(data.enabled,false)}>Salva senza notifica</button><button disabled={busy||!canSave||!data.canSave} onClick={()=>void save(!data.enabled)}>{data.enabled?'Disattiva link cliente':'Attiva link cliente'}</button></div>
  {data.path&&<label className={styles.link}>Link personale fisso<input readOnly value={typeof window==='undefined'?data.path:window.location.origin+data.path} onFocus={e=>e.target.select()}/><div className={styles.actions}><button onClick={()=>void copy()}>Copia link</button>{data.enabled&&<a href={data.path} target="_blank" rel="noreferrer">Apri pagina cliente ↗</a>}</div></label>}{message&&<p role="status">{message}</p>}{preview&&<div className={styles.preview}><p>ANTEPRIMA · La data, lo stato della documentazione e il messaggio qui sotto vengono pubblicati solo dopo il salvataggio.</p><InstallationViewPage installation={{...data.preview,plannedDate:date,customerNote:note,stages:data.preview.stages.map(stage=>stage.id==='documentation'?documentationStage(documentation):stage)}}/></div>}
 </>}</section>;
}
