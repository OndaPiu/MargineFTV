'use client';
import {useEffect,useRef,useState} from 'react';
import type {SmtpTestReceipt,TestTemplate} from '../../../lib/customer-smtp';
import styles from './templates.module.css';
type Status={configured:boolean;automaticEmailsEnabled:boolean;testTo:string|null;from:string|null;error:string|null;canSend:boolean};
export default function SmtpTestPanel({canSend,onMode}:{canSend:boolean;onMode?:(enabled:boolean)=>void}){
 const [status,setStatus]=useState<Status|null>(null),[template,setTemplate]=useState<TestTemplate>('firstSend'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[receipt,setReceipt]=useState<SmtpTestReceipt|null>(null);
 const [pendingId,setPendingId]=useState<string|null>(null);
 const attempt=useRef<string|null>(null),blocked=receipt?.status==='sending'||receipt?.status==='uncertain';
 useEffect(()=>{
  const controller=new AbortController();
  void fetch('/api/customer-email-test',{cache:'no-store',signal:controller.signal}).then(async response=>{const data=await response.json() as Status;if(!response.ok)throw Error(data.error||'Configurazione non disponibile.');setStatus(data);onMode?.(data.automaticEmailsEnabled);}).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Configurazione non disponibile.');});
  return ()=>controller.abort();
 },[onMode]);
 async function send(){
  if(busy||!status?.configured||!status.canSend||!canSend||blocked)return;
  setBusy(true);setError('');setReceipt(null);attempt.current??=crypto.randomUUID();setPendingId(attempt.current);
  try{
   const response=await fetch('/api/customer-email-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId:attempt.current,template})});
   const data=await response.json() as {receipt?:SmtpTestReceipt;error?:string};if(!response.ok||!data.receipt)throw Error(data.error||'Esito non disponibile.');
   setReceipt(data.receipt);
   if(data.receipt.status==='accepted'||data.receipt.status==='rejected'){attempt.current=null;setPendingId(null);}
  }catch(e){setError(e instanceof Error?e.message:'Invio non confermato.');}finally{setBusy(false);}
 }
 async function check(){
  if(!attempt.current)return;setBusy(true);setError('');
  try{const response=await fetch('/api/customer-email-test?requestId='+attempt.current,{cache:'no-store'});const data=await response.json() as {receipt:SmtpTestReceipt|null;error?:string};if(!response.ok)throw Error(data.error);setReceipt(data.receipt);if(data.receipt?.status==='accepted'||data.receipt?.status==='rejected'){attempt.current=null;setPendingId(null);}if(!data.receipt)setError('Nessun invio registrato. Puoi riprovare mantenendo la stessa richiesta.');}
  catch{setError('Esito non disponibile. Controlla la casella prima di ripetere la prova.');}finally{setBusy(false);}
 }
 return <section className={styles.testPanel} aria-label="Prova invio email"><h2>Prova di invio con Aruba</h2><p><b>{status?status.automaticEmailsEnabled?'Email automatiche ai clienti attive.':'Email automatiche ai clienti disattivate.':'Verifica stato email…'}</b> Questa prova invia solo al destinatario indicato e usa i testi salvati e dati dimostrativi, senza modificare commesse o registrare il primo invio a un cliente.</p>
  {!status&&!error&&<p>Verifica configurazione…</p>}{status&&<><p>Mittente: <b>{status.from||'Da configurare'}</b><br/>Destinatario di prova: <b>{status.testTo||'Da configurare'}</b></p>{status.error&&<p role="alert" className={styles.error}>{status.error}</p>}<div className={styles.testActions}><label>Modello da provare<select value={template} disabled={busy||Boolean(pendingId)} onChange={e=>setTemplate(e.target.value as TestTemplate)}><option value="firstSend">Primo invio</option><option value="update">Aggiornamento dello stato</option></select></label><button type="button" className={styles.primary} disabled={busy||!status.configured||!status.canSend||!canSend||blocked} onClick={()=>void send()}>{busy?'Operazione in corso…':'Invia email di prova'}</button>{pendingId&&<button type="button" disabled={busy} onClick={()=>void check()}>Verifica esito della prova</button>}</div>{!canSend&&<p>Salva prima eventuali modifiche ai testi per abilitare la prova.</p>}</>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}{receipt&&<div role="status" className={receipt.status==='accepted'?styles.success:styles.info}>{receipt.status==='accepted'?<>Aruba ha accettato la prova verso <b>{receipt.recipient}</b>. Controlla la posta in arrivo e la cartella spam.</>:receipt.status==='sending'?'Prova in elaborazione. Verifica l’esito prima di ripetere l’invio.':receipt.error||'Invio non confermato. Controlla la casella prima di riprovare.'}</div>}
 </section>;
}
