import {Check,Clock3,Sun,RefreshCw,CalendarDays,MessageSquare,ShieldCheck} from 'lucide-react';
import type {InstallationView} from '../../lib/customer-portal';
import styles from './installation.module.css';
const date=(value:string)=>new Intl.DateTimeFormat('it-IT',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Rome'}).format(new Date(value.length===10?value+'T12:00:00Z':value));
export default function InstallationViewPage({installation,demo=false,refreshing=false,onRefresh}:{installation:InstallationView;demo?:boolean;refreshing?:boolean;onRefresh?:()=>void}){
 return <div className={styles.portal}>
  <header className={styles.header}><div className={styles.brand}><Sun aria-hidden="true"/><span>onda<b>ftv</b></span></div><span className={styles.headerLabel}>LA TUA INSTALLAZIONE</span></header>
  <main className={styles.main}>
   {demo&&<div className={styles.demo}>ANTEPRIMA DI PROVA · Dati dimostrativi</div>}
   <section className={styles.hero}><div className={styles.eyebrow}>IL TUO PERCORSO CON ONDA</div><p className={styles.customer}>{installation.customerName}</p><h1>{installation.title}</h1><p>{installation.summary}</p><div className={styles.heroFooter}><span><ShieldCheck size={17}/>Il tuo link personale rimane sempre valido</span>{onRefresh&&<button onClick={onRefresh} disabled={refreshing}><RefreshCw size={15} className={refreshing?styles.spinning:undefined}/>{refreshing?'Aggiornamento…':'Aggiorna'}</button>}</div></section>
   <div className={styles.columns}><section className={styles.timeline}><h2>Stato di avanzamento</h2><p className={styles.caption}>Installazione e connessione possono procedere in parallelo.</p><ol>{installation.stages.map((stage,index)=><li key={stage.id} className={styles[stage.state]}><div className={styles.stepIcon}>{stage.state==='done'?<Check size={19}/>:stage.state==='active'?<Clock3 size={19}/>:<span>{index+1}</span>}</div><div className={styles.stepBody}><div className={styles.stepHeading}><h3>{stage.title}</h3><span className={styles.badge}>{stage.state==='done'?'Completato':stage.state==='active'?'In corso':'Da avviare'}</span></div><p>{stage.detail}</p></div></li>)}</ol></section>
    <aside className={styles.aside}><section className={styles.card}><CalendarDays size={21}/><h2>Le prossime date</h2><dl><dt>Installazione prevista</dt><dd>{installation.plannedDate?date(installation.plannedDate):'Da concordare'}</dd>{installation.completedDate&&<><dt>Fine lavori</dt><dd>{date(installation.completedDate)}</dd></>}</dl><p className={styles.caption}>Le date previste possono cambiare. Troverai qui gli aggiornamenti del team.</p></section><section className={styles.card}><MessageSquare size={21}/><h2>Comunicazioni per te</h2><p className={styles.note}>{installation.customerNote||'Al momento non ci sono nuove comunicazioni.'}</p></section></aside>
   </div><footer className={styles.footer}><span>Onda FTV · Al tuo fianco, fino alla fine dei lavori.</span><span>{installation.updatedAt?'Dati aggiornati al '+date(installation.updatedAt):'Stato aggiornato dal team Onda'}</span></footer>
  </main>
 </div>;
}
