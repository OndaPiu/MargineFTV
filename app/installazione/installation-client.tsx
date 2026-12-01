'use client';
import {useCallback,useEffect,useState} from 'react';
import {documentationStage,type InstallationView} from '../../lib/customer-portal';
import InstallationViewPage from './installation-view';
import styles from './installation.module.css';
const demo:InstallationView={customerName:'Cliente dimostrativo',title:'La tua installazione è in corso',summary:'Segui gli avanzamenti del tuo impianto in un unico spazio. Questo è un esempio della pagina che vedrà il cliente.',plannedDate:'2026-12-03',completedDate:'',customerNote:'Il team sta preparando l’intervento. Ti contatteremo per concordare gli ultimi dettagli.',updatedAt:'',stages:[{id:'preparation',title:'Presa in carico',state:'done',detail:'La commessa è stata aperta dal nostro team.'},{id:'materials',title:'Materiali',state:'done',detail:'Tutti gli ordini registrati risultano consegnati.'},{id:'connection',title:'Procedura di connessione',state:'active',detail:'La procedura di connessione è in lavorazione.'},{id:'works',title:'Installazione in corso',state:'active',detail:'Il team sta eseguendo i lavori di installazione.'},{id:'completion',title:'Installazione completata',state:'pending',detail:'L’installazione non è ancora stata completata.'},documentationStage()]};
export default function InstallationClient({token}:{token:string}){
 const isDemo=token==='demo';
 const [installation,setInstallation]=useState<InstallationView|null>(isDemo?demo:null),[error,setError]=useState(''),[refreshing,setRefreshing]=useState(!isDemo);
 const refresh=useCallback((signal?:AbortSignal)=>{
  if(isDemo)return Promise.resolve();
  return fetch('/api/installazione/'+encodeURIComponent(token),{cache:'no-store',signal}).then(async response=>{
   const data=await response.json() as {installation:InstallationView;error?:string};
   if(!response.ok){if(response.status===404)setInstallation(null);throw new Error(data.error||'Aggiornamento non disponibile.');}
   setInstallation(data.installation);setError('');
  }).catch(e=>{if(!signal?.aborted)setError(e instanceof Error?e.message:'Pagina non disponibile.');}).finally(()=>{if(!signal?.aborted)setRefreshing(false);});
 },[token,isDemo]);
 useEffect(()=>{
  const controller=new AbortController();
  void refresh(controller.signal);
  const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh(controller.signal);},60000);
  return ()=>{controller.abort();clearInterval(timer);};
 },[refresh]);
 function manualRefresh(){setRefreshing(true);void refresh();}
 return <>{error&&<div className={styles.error} role="alert">{error}{installation&&' I dati visualizzati sono quelli dell’ultimo aggiornamento riuscito.'}<button disabled={refreshing} onClick={manualRefresh}>Riprova</button></div>}{installation?<InstallationViewPage installation={installation} demo={isDemo} refreshing={refreshing} onRefresh={isDemo?undefined:manualRefresh}/>:<div className={styles.unavailable}><h1>{error?'Pagina non disponibile':'La tua installazione'}</h1><p>{error?'Verifica il link ricevuto oppure contatta il team Onda.':'Caricamento degli avanzamenti…'}</p></div>}</>;
}
