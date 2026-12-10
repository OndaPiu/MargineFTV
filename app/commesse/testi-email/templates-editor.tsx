'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {defaultEmailTemplates,emailPlaceholders,emailPreviewValues,emailTemplateProblem,renderCustomerEmail,type CustomerEmailTemplate,type CustomerEmailTemplates,type CustomerEmailTemplateConfig} from '../../../lib/customer-email-templates';
import styles from './templates.module.css';
import SmtpTestPanel from './smtp-test-panel';
type Data=CustomerEmailTemplateConfig & {canSave:boolean};
function TemplateEditor({id,title,description,value,onChange,disabled}:{id:string;title:string;description:string;value:CustomerEmailTemplate;onChange:(value:CustomerEmailTemplate)=>void;disabled:boolean}){
 const subject=useRef<HTMLInputElement>(null),body=useRef<HTMLTextAreaElement>(null),active=useRef<'subject'|'body'>('body');
 const preview=renderCustomerEmail(value,emailPreviewValues),problem=emailTemplateProblem(value);
 function insert(key:string){
  const field=active.current,element=field==='subject'?subject.current:body.current;
  const start=element?.selectionStart??value[field].length,end=element?.selectionEnd??start,token='{{'+key+'}}';
  onChange({...value,[field]:value[field].slice(0,start)+token+value[field].slice(end)});
  requestAnimationFrame(()=>{element?.focus();element?.setSelectionRange(start+token.length,start+token.length);});
 }
 return <section className={styles.card} aria-labelledby={id+'-title'}>
  <div className={styles.cardHeader}><h2 id={id+'-title'}>{title}</h2><p>{description}</p></div>
  <div className={styles.columns}><fieldset disabled={disabled} className={styles.editor}>
   <legend className={styles.srOnly}>{title}</legend>
   <label htmlFor={id+'-subject'}>Oggetto email<input ref={subject} id={id+'-subject'} maxLength={200} required value={value.subject} onFocus={()=>{active.current='subject';}} onChange={e=>onChange({...value,subject:e.target.value})}/></label>
   <label htmlFor={id+'-body'}>Testo email<textarea ref={body} id={id+'-body'} rows={13} maxLength={10000} required value={value.body} onFocus={()=>{active.current='body';}} onChange={e=>onChange({...value,body:e.target.value})}/></label>
   <div className={styles.insert}><span>Inserisci nel punto in cui stai scrivendo:</span><div>{emailPlaceholders.map(p=><button type="button" key={p.key} onMouseDown={e=>e.preventDefault()} onClick={()=>insert(p.key)} title={'Inserisci {{'+p.key+'}}'}>{p.label}</button>)}</div></div>
   {problem&&<p className={styles.error} role="status">{problem}</p>}
  </fieldset><aside className={styles.preview} aria-label={'Anteprima '+title}><p className={styles.previewLabel}>ANTEPRIMA · DATI DI ESEMPIO</p><p className={styles.recipient}>A: Mario Rossi · cliente di esempio</p><h3>{preview.subject||'Oggetto email'}</h3><div className={styles.message}>{preview.body||'Scrivi il testo per vedere l’anteprima.'}</div></aside></div>
 </section>;
}
export default function EmailTemplatesEditor(){
 const [saved,setSaved]=useState<Data|null>(null),[draft,setDraft]=useState<CustomerEmailTemplates|null>(null);
 const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const [automaticEmailsEnabled,setAutomaticEmailsEnabled]=useState<boolean|null>(null);
 useEffect(()=>{
  const controller=new AbortController();
  void fetch('/api/customer-email-templates',{cache:'no-store',signal:controller.signal}).then(async response=>{
   const data=await response.json() as Data & {error?:string};if(!response.ok)throw new Error(data.error||'Accesso non disponibile.');
   setSaved(data);setDraft(data.templates);
  }).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Testi non disponibili.');});
  return ()=>controller.abort();
 },[]);
 const dirty=Boolean(saved&&draft&&JSON.stringify(saved.templates)!==JSON.stringify(draft));
 const valid=Boolean(draft&&!emailTemplateProblem(draft.firstSend)&&!emailTemplateProblem(draft.update));
 async function save(event:FormEvent){
  event.preventDefault();if(!draft||!saved||busy||!saved.canSave||!valid)return;
  setBusy(true);setError('');setNotice('');
  try{
   const response=await fetch('/api/customer-email-templates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({templates:draft,revision:saved.revision})});
   const result=await response.json() as Data & {error?:string};if(!response.ok)throw new Error(result.error||'Testi non salvati.');
   setSaved(result);setDraft(result.templates);setNotice('Testi salvati. Questi modelli sono comuni a tutti i clienti.');
  }catch(e){setError(e instanceof Error?e.message:'Testi non salvati.');}finally{setBusy(false);}
 }
 function change(key:keyof CustomerEmailTemplates,value:CustomerEmailTemplate){setDraft(current=>current?{...current,[key]:value}:current);setNotice('');}
 return <div className={styles.page}>
  <header className={styles.header}><Link href="/" className={styles.brand}>onda<span>ftv</span></Link><span>Area riservata · Commesse e acquisti</span></header>
  <main className={styles.main}><a href="/commesse" className={styles.back}>← Torna a Commesse e acquisti</a><p className={styles.kicker}>COMUNICAZIONI AI CLIENTI</p><h1>Testi email ai clienti</h1><p className={styles.intro}>Personalizza il primo invio e gli aggiornamenti dell’installazione. Un unico modello per ogni tipo di email, valido per tutti i clienti.</p>
   <div className={styles.info}><b>Testi comuni e prova di invio</b><p>Qui salvi i modelli. {automaticEmailsEnabled===null?'Verifica stato invii in corso.':automaticEmailsEnabled?'Email automatiche attive per le nuove attivazioni e i cambi di avanzamento, secondo le regole della commessa.':'Le email automatiche ai clienti sono disattivate.'} Il salvataggio dei testi non invia email e non attiva i link cliente.</p></div>
   <p className={styles.help}>I segnaposto vengono sostituiti con i dati della singola commessa. Mantieni <code>{'{{link_installazione}}'}</code> nel testo: ogni cliente riceverà il proprio link, sempre uguale nel tempo. Puoi usare i pulsanti sotto il testo per inserire i segnaposto. Scrivi in testo semplice.</p>
   {error&&<p role="alert" className={styles.error}>{error}</p>}{notice&&<p role="status" className={styles.success}>{notice}</p>}
   <SmtpTestPanel canSend={Boolean(saved?.canSave&&draft&&valid&&!dirty&&!busy)} onMode={setAutomaticEmailsEnabled}/>
   {!draft&&!error&&<p role="status">Caricamento testi…</p>}
   {draft&&saved&&<form onSubmit={save}>
    {!saved.canSave&&<p className={styles.info}>Modalità anteprima: puoi consultare i testi. Il salvataggio è disabilitato.</p>}
    <TemplateEditor id="first-send" title="Primo invio" description="Il messaggio iniziale con cui presenti al cliente la sua pagina personale." value={draft.firstSend} onChange={value=>change('firstSend',value)} disabled={busy||!saved.canSave}/>
    <TemplateEditor id="update" title="Aggiornamento dello stato" description="Il messaggio per comunicare un avanzamento. Stato e dettagli cambiano in base alla commessa." value={draft.update} onChange={value=>change('update',value)} disabled={busy||!saved.canSave}/>
    <div className={styles.savebar}><div><b>{dirty?'Modifiche da salvare':saved.updatedAt?'Tutti i testi sono salvati':'Testi proposti · ancora da salvare'}</b><p>{saved.updatedAt?'Ultimo salvataggio: '+new Date(saved.updatedAt).toLocaleString('it-IT',{timeZone:'Europe/Rome'}):'Puoi personalizzare i testi proposti e salvarli per tutti i clienti.'}</p></div><div className={styles.buttons}>
     <button type="button" disabled={busy||!saved.canSave} onClick={()=>{setDraft(structuredClone(defaultEmailTemplates));setNotice('Testi proposti caricati. Salva per confermare.');}}>Usa testi proposti</button>
     <button type="button" disabled={busy||!dirty} onClick={()=>{setDraft(saved.templates);setNotice('');setError('');}}>Annulla modifiche</button>
     <button type="submit" className={styles.primary} disabled={busy||!saved.canSave||!valid||(!dirty&&saved.revision>0)}>{busy?'Salvataggio…':'Salva testi per tutti'}</button>
    </div></div>
   </form>}
  </main>
 </div>;
}
