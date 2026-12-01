'use client';
import {useEffect,useState,useMemo,useCallback,useRef} from 'react';
import {Sun,LayoutDashboard,UsersRound,ChartNoAxesCombined,PlugZap,Search,Plus,ArrowUpRight,ArrowDownToLine,TriangleAlert,FileText,RefreshCw,ChevronRight,CheckCircle2} from 'lucide-react';
import {blankPractice,calculatedSecondMarginPercent,inactivePracticeStatus,latestInvoiceDate,money,metrics,missing,obsoletePractice,practiceStatus,reportEntries,revenueReportEntries,type Practice,type Invoice,type Entity,type Snapshot} from '../lib/model';
import {reference} from '../lib/reference';
import Editor from './editor';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '../components/ui/dialog';
type View='Panoramica'|'Pratiche'|'Report'|'Fatture'|'Collegamenti';
const practiceColumns=[
 {key:'name',label:'Cliente / pratica'},
 {key:'measure',label:'Misura'},
 {key:'agent',label:'Agente'},
 {key:'practiceStatus',label:'Stato pratica'},
 {key:'state',label:'Fase commerciale'},
 {key:'amount',label:'Importo nominale',numeric:true},
 {key:'probability',label:'Probabilità',numeric:true},
 {key:'billed',label:'Totale fatturato',numeric:true},
] as const;
type PracticeColumn=typeof practiceColumns[number];
const practiceCollator=new Intl.Collator('it',{numeric:true,sensitivity:'base'});
type ReportColumn={key:string;label:string};
const navItems=[['Panoramica',LayoutDashboard],['Pratiche',UsersRound],['Report',ChartNoAxesCombined],['Fatture',FileText],['Collegamenti',PlugZap]] as const;
const months=['Gen','Feb','Mar','Apr','Mag','Giu','Lug','Ago','Set','Ott','Nov','Dic'];
const sum=(arr:{amount:number}[])=>arr.reduce((a,x)=>a+x.amount,0);
const shortMoney=(c:number)=>new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(c/100);
function download(name:string,rows:unknown[][]){
 const quote=(value:unknown)=>{
  const text=typeof value==='number'&&Number.isFinite(value)
   ?value.toLocaleString('it-IT',{useGrouping:true,maximumFractionDigits:2})
   :String(value??'').replace(/^[=+@-]/,"'$&");
  return '"'+text.replaceAll('"','""')+'"';
 };
 const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(quote).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(blob);
 const link=document.createElement('a');
 link.href=url;
 link.download=name;
 link.click();
 URL.revokeObjectURL(url);
}
type ApiResult={message?:string;error?:string;entities?:Snapshot['entities'];events?:Snapshot['events'];seedAvailable?:boolean;linksAccess?:boolean};
async function readApi(r:Response):Promise<ApiResult>{const text=await r.text();if(!text.trim())return {};try{return JSON.parse(text) as ApiResult}catch{throw new Error(`Risposta API non valida (HTTP ${r.status})`)}}
async function post(body:unknown):Promise<ApiResult>{const r=await fetch('/api/workspace',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await readApi(r);if(!r.ok)throw new Error(j.error||'Operazione non riuscita');return j;}
export default function Workspace(){
 const [view,setView]=useState<View>('Panoramica'),[data,setData]=useState<Snapshot>({entities:[],events:[],seedAvailable:false}),[loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[linksAccess,setLinksAccess]=useState(false),[linksPassword,setLinksPassword]=useState('');
 const [query,setQuery]=useState(''),[invoiceQuery,setInvoiceQuery]=useState(''),[measure,setMeasure]=useState(''),[agent,setAgent]=useState(''),[kind,setKind]=useState(''),[onlyMissing,setOnlyMissing]=useState(false),[onlyObsolete,setOnlyObsolete]=useState(false),[editor,setEditor]=useState<{practice:Practice;version:number}|null>(null),[manualInvoice,setManualInvoice]=useState(false),[manualInvoiceFields,setManualInvoiceFields]=useState({number:'',customerName:'',customerCode:'',date:'',total:'',net:'',tax:'',dueDate:''});
 const [practiceList,setPracticeList]=useState<'active'|'archived'>('active');
 const [practiceSort,setPracticeSort]=useState<{key:PracticeColumn['key'];direction:'ascending'|'descending'}|null>(null);
 const [reportMode,setReportMode]=useState<'contract'|'revenue'|'margin'|'secondMargin'|'ricavi'>('contract'),[includeObsoleteReports,setIncludeObsoleteReports]=useState(true),[reportSource,setReportSource]=useState('current'),[year,setYear]=useState('2026'),[payload,setPayload]=useState(''),[source,setSource]=useState('Leadora'),[drill,setDrill]=useState(''),[reportGroup,setReportGroup]=useState<'measure'|'agent'>('measure');
 const [selectedReportCell,setSelectedReportCell]=useState<{group:string;column:ReportColumn}|null>(null);
 const reportCellTrigger=useRef<HTMLButtonElement|null>(null);
 const load=useCallback(async()=>{setLoading(true);setError('');try{const r=await fetch('/api/workspace',{cache:'no-store'});const j=await readApi(r);if(!r.ok){throw new Error(j.error)}setData({entities:j.entities??[],events:j.events??[],seedAvailable:j.seedAvailable??false});setLinksAccess(j.linksAccess===true)}catch(e){setError(e instanceof Error?e.message:'Archivio non disponibile')}finally{setLoading(false)}},[]);
 useEffect(()=>{void load()},[load]);
 useEffect(()=>{const c=(document as any).modelContext;if(!c?.registerTool)return;const ctl=new AbortController();try{Promise.resolve(c.registerTool({name:'show_ftv_practices',description:'Apri le pratiche e applica una ricerca per nome, codice o agente.',inputSchema:{type:'object',properties:{query:{type:'string',maxLength:200}},required:['query'],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:true},async execute(input:unknown){if(!input||typeof input!=='object'||typeof (input as any).query!=='string'||(input as any).query.length>200)throw new Error('Ricerca non valida');setQuery((input as any).query);setView('Pratiche');await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {view:'Pratiche',query:(input as any).query};}},{signal:ctl.signal})).catch(()=>{})}catch{}return ()=>ctl.abort()},[]);
 const practices=useMemo(()=>data.entities.filter(e=>e.kind==='practice').map(e=>e.data as Practice),[data.entities]);
 const invoices=useMemo(()=>data.entities.filter(e=>e.kind==='invoice').map(e=>e.data as Invoice),[data.entities]);
 const obsoletePractices=useMemo(()=>practices.filter(p=>obsoletePractice(p)),[practices]);
 const filteredInvoices=useMemo(()=>invoices.filter(i=>[i.number,i.customerName,i.customerCode,i.contractCode].join(' ').toLowerCase().includes(invoiceQuery.toLowerCase())),[invoices,invoiceQuery]);
 const billedByPractice=useMemo(()=>{const totals=new Map<string,number>();for(const i of invoices)if(i.practiceId)totals.set(i.practiceId,(totals.get(i.practiceId)||0)+i.total);return totals},[invoices]);
 const exportPracticeRows=(rows:Practice[])=>{const headers=['Nome cliente / pratica','Email cliente','Agente','Stato pratica','Fase commerciale','Data preventivo accettato','Stima / Reale','Codice cliente','Codice contratto ENERP','Descrizione commessa','Tipologia cliente','Partner tecnico','Misura','Listino','Numero impianti','Potenza impianto kW','Accumulo kWh','Pannelli','Batteria','Importo nominale EUR','Probabilità %','Data contrattualizzazione / prevista','Costo EUR','Provvigione %','Provvigioni EUR','Imponibile EUR','% II margine','Data I Margine','Primo margine EUR','Secondo margine EUR','Importo fatturato EUR','Date fatture ENERP','Numeri fatture ENERP','Importo fatturato previsto EUR','Data fatturato previsto'];const rowsOut=rows.map(p=>{const linked=invoices.filter(i=>i.practiceId===p.id);const forecast=(p.revenues||[]).filter(r=>!r.number);const m=metrics(p);return [p.name,p.customerEmail||'',p.agent,practiceStatus(p.practiceStatus),p.state,p.acceptedDate||'',p.kind==='R'?'Reale':'Stimata',p.customerCode,p.contractCode,p.description,p.customerType,p.partner,p.measure,p.list,p.quantity,p.power,p.storage,p.panel,p.battery,p.amount==null?'':p.amount/100,p.probability,p.closeDate,p.cost==null?'':p.cost/100,p.commissionRate,m.commission==null?'':m.commission/100,p.taxable==null?'':p.taxable/100,calculatedSecondMarginPercent(p)??p.secondMarginPercent,latestInvoiceDate(linked)||p.marginDate,m.margin==null?'':m.margin/100,m.secondMargin==null?'':m.secondMargin/100,linked.length?linked.reduce((a,i)=>a+i.total,0)/100:'',linked.map(i=>i.date).filter(Boolean).join(' | '),linked.map(i=>i.number).filter(Boolean).join(' | '),forecast.length?forecast.reduce((a,r)=>a+r.amount,0)/100:'',forecast.map(r=>r.date).filter(Boolean).join(' | ')]});return [headers,...rowsOut]};
 const exportRicavi=()=>{const rows:unknown[][]=[['Pratica','Agente','Codice cliente','Misura','Valore pratica EUR','Totale fatture EUR','Data saldo','Numero fattura saldo']];for(const p of practices){if(p.amount==null)continue;const linked=invoices.filter(i=>i.practiceId===p.id).sort((a,b)=>a.date.localeCompare(b.date));const total=linked.reduce((sum,invoice)=>sum+invoice.total,0),saldo=linked.length?linked[linked.length-1]:null;if(saldo&&total>=p.amount)rows.push([p.name,p.agent,p.customerCode,p.measure,p.amount/100,total/100,saldo.date,saldo.number])}download('ricavi.csv',rows)};
 const archivedPracticeCount=useMemo(()=>practices.filter(p=>inactivePracticeStatus(p.practiceStatus)).length,[practices]);
 const filtered=useMemo(()=>{
  const archived=practiceList==='archived';
  const search=query.toLowerCase();
  return practices.filter(p=>
   inactivePracticeStatus(p.practiceStatus)===archived
   &&(!search||[p.name,p.agent,p.customerCode,p.contractCode].join(' ').toLowerCase().includes(search))
   &&(!measure||p.measure===measure)&&(!agent||p.agent===agent)&&(!kind||p.kind===kind)
   &&(!onlyMissing||missing(p).length>0)
   &&(archived||!onlyObsolete||obsoletePractice(p))
  );
 },[practices,practiceList,query,measure,agent,kind,onlyMissing,onlyObsolete]);
 const sortedPractices=useMemo(()=>{
  if(!practiceSort)return filtered;
  const {key,direction}=practiceSort;
  const value=(p:Practice)=>{
   if(key==='billed')return billedByPractice.get(p.id)??0;
   if(key==='practiceStatus')return practiceStatus(p.practiceStatus);
   const field=p[key];
   return typeof field==='string'?field.trim()||null:field;
  };
  return [...filtered].sort((a,b)=>{
   const left=value(a),right=value(b);
   if(left==null)return right==null?0:1;
   if(right==null)return -1;
   const comparison=typeof left==='number'&&typeof right==='number'
    ?left-right
    :practiceCollator.compare(String(left),String(right));
   return direction==='ascending'?comparison:-comparison;
  });
 },[filtered,practiceSort,billedByPractice]);
 const reportPractices=useMemo(()=>practices.filter(p=>includeObsoleteReports||!obsoletePractice(p)),[practices,includeObsoleteReports]);
 const open=(p:Practice)=>setEditor({practice:p,version:data.entities.find(e=>e.id===p.id)?.version||0});
 const save=async(p:Practice,v:number)=>{const result=await post({action:'save',id:p.id.startsWith('new:')?undefined:p.id,version:v,fields:p});await load();setMessage(result.message??'Pratica salvata.')};const remove=async(p:Practice)=>{const result=await post({action:'delete',id:p.id});await load();setMessage(result.message??'Pratica eliminata.')};const relink=async(i:Invoice,practiceId:string)=>{await action({action:'relink-invoice',invoiceId:i.id,practiceId:practiceId||null})};
 const saveManualInvoice=async(e:any)=>{e.preventDefault();const result=await post({action:'manual-invoice',fields:manualInvoiceFields});if(result.error)throw new Error(result.error);await load();setManualInvoice(false);setManualInvoiceFields({number:'',customerName:'',customerCode:'',date:'',total:'',net:'',tax:'',dueDate:''});setMessage(result.message??'Fattura inserita.')};
 const action=async(body:unknown)=>{setBusy(true);setMessage('');try{const r=await post(body);setMessage(r.message??'Operazione completata.');await load()}catch(e){setError(e instanceof Error?e.message:'Operazione non riuscita')}finally{setBusy(false)}};
 const unlockLinks=async()=>{setBusy(true);setError('');try{const r=await post({action:'links-auth',password:linksPassword});setLinksAccess(true);setLinksPassword('');setMessage(r.message??'Sezione Collegamenti sbloccata.')}catch(e){setError(e instanceof Error?e.message:'Password non valida')}finally{setBusy(false)}};
 const ricaviEntries=reportPractices.flatMap(p=>{if(p.amount==null)return [];const linked=invoices.filter(i=>i.practiceId===p.id).sort((a,b)=>a.date.localeCompare(b.date));const total=linked.reduce((sum,i)=>sum+i.total,0),last=linked[linked.length-1];return last&&total>=p.amount?[{practiceId:p.id,measure:p.measure||'Da classificare',kind:p.kind,date:last.date,amount:p.amount}]:[]});
 const filteredReportPractices=reportPractices.filter(p=>(!measure||p.measure===measure)&&(!agent||p.agent===agent)&&(!kind||p.kind===kind));
 const archiveRevenue=useMemo(()=>revenueReportEntries(practices,invoices),[practices,invoices]);
 const reportPracticeIds=new Set(filteredReportPractices.map(p=>p.id));
 const revenueEntries=reportSource==='reference'
  ?reference.filter(e=>e.mode==='revenue')
  :archiveRevenue.filter(e=>reportPracticeIds.has(e.practiceId));
 const entries=reportMode==='ricavi'?ricaviEntries
  :reportMode==='revenue'?revenueEntries
  :reportSource==='reference'?reference.filter(e=>e.mode===reportMode)
  :reportEntries(filteredReportPractices,reportMode,invoices);
 const currentYear=String(new Date().getFullYear()),nextYear=String(new Date().getFullYear()+1),selectedEntries=entries.filter(e=>year==='all'||(year==='biennium'?(e.date.startsWith(currentYear)||e.date.startsWith(nextYear)):e.date.startsWith(year)));
 const reportRevenueTotal=sum(revenueEntries.filter(e=>year==='all'||(year==='biennium'?(e.date.startsWith(currentYear)||e.date.startsWith(nextYear)):e.date.startsWith(year)))),reportMarginPercent=reportRevenueTotal?`${(sum(selectedEntries)/reportRevenueTotal*100).toLocaleString('it-IT',{maximumFractionDigits:2})}%`:'';
 const periods=year==='all'?['2026','2027',...Array.from(new Set(entries.map(e=>e.date.slice(0,4)).filter(x=>x&&!['2026','2027'].includes(x))))].sort():year==='biennium'?Array.from({length:24},(_,i)=>{const y=Number(currentYear)+Math.floor(i/12),m=i%12+1;return `${y}-${String(m).padStart(2,'0')}`}):year==='2027'&&reportSource==='reference'?['2027']:Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0'));
 if(entries.some(e=>!e.date)&&year==='all')periods.push('Senza data');
 const agentByPractice=new Map(reportPractices.map(p=>[p.id,p.agent]));
 const reportRowGroup=(entry:typeof selectedEntries[number])=>{
  if(reportGroup==='measure')return entry.measure;
  const agent='practiceId' in entry?agentByPractice.get(entry.practiceId):undefined;
  return reportMode==='revenue'?agent||'Senza agente':agent;
 };
 const rowNames=[...new Set(reportGroup==='agent'
  ?reportMode==='revenue'&&reportSource==='current'
   ?selectedEntries.flatMap(e=>'practiceId' in e?[reportRowGroup(e)||'Senza agente']:[])
   :reportPractices.map(p=>p.agent).filter(Boolean)
  :selectedEntries.map(e=>e.measure))].sort();
 const drillPracticeIds=new Set(drill?selectedEntries.flatMap(entry=>
  'practiceId' in entry&&reportRowGroup(entry)===drill?[entry.practiceId]:[]
 ):[]);
 const entriesForPeriod=(group:string,period:string)=>selectedEntries.filter(entry=>
  (!group||reportRowGroup(entry)===group)&&(period==='Senza data'?!entry.date:entry.date.startsWith(period))
 );
 const cell=(group:string,period:string)=>sum(entriesForPeriod(group,period));
 const exportReport=()=>{
  if(reportMode==='revenue'){
   const amounts=(group:string)=>periods.map(period=>cell(group,period));
   const row=(group:string,label=group)=>{
    const values=amounts(group);
    return [label,...values.map(value=>value/100),values.reduce((total,value)=>total+value,0)/100];
   };
   download('report-ftv.csv',[
    [reportGroup==='agent'?'Agente':'Misura',...periods,'Totale EUR'],
    ...rowNames.map(group=>row(group)),
    row('','Totale complessivo')
   ]);
   return;
  }
  download('report-ftv.csv',[['Misura',...periods,'Totale EUR'],...rowNames.map(m=>[m,...periods.map(p=>cell(m,p)/100),sum(selectedEntries.filter(e=>e.measure===m))/100])]);
 };
 const todayKey=new Date().toISOString().slice(0,10),currentMonthKey=todayKey.slice(0,7);
 const reportColumns=reportMode==='contract'?periods.flatMap(period=>period===currentMonthKey?[{key:period+'-mtd',label:(months[Number(period.slice(5))-1]||period)+' MTD',tone:'final'},{key:period+'-forecast',label:(months[Number(period.slice(5))-1]||period)+' Forecast',tone:'forecast'}]:[{key:period,label:period.length===7?months[Number(period.slice(5))-1]:period,tone:period<currentMonthKey?'final':'forecast'}]):periods.map(period=>({key:period,label:period.length===7?months[Number(period.slice(5))-1]:period,tone:'normal'}));
 const entriesForColumn=(group:string,column:ReportColumn)=>{
  if(reportMode==='contract'){
   const part=column.key.slice(8);
   if(part==='mtd'||part==='forecast'){
    return entriesForPeriod(group,column.key.slice(0,7)).filter(entry=>
     part==='mtd'?entry.date<=todayKey:entry.date>todayKey
    );
   }
  }
  return entriesForPeriod(group,column.key);
 };
 const cellForColumn=(group:string,column:ReportColumn)=>sum(entriesForColumn(group,column));
 const columnLabel=(column:ReportColumn)=>/^\d{4}-\d{2}/.test(column.key)
  ?column.label+' '+column.key.slice(0,4)
  :column.label;
 const periodAmount=(group:string,column:ReportColumn,showZero=false)=>{
  const movements=entriesForColumn(group,column);
  const amount=sum(movements);
  if(!movements.some(entry=>'practiceId' in entry))return amount||showZero?money(amount):'—';
  const label=[group||'Totale complessivo',columnLabel(column),money(amount)].join(' · ');
  return <button type="button" className="report-amount-link" aria-label={label} onClick={event=>{
   reportCellTrigger.current=event.currentTarget;
   setSelectedReportCell({group,column});
  }}>{money(amount)}</button>;
 };
 const periodAmountsByPractice=new Map<string,number>();
 if(selectedReportCell){
  for(const entry of entriesForColumn(selectedReportCell.group,selectedReportCell.column)){
   if('practiceId' in entry){
    periodAmountsByPractice.set(entry.practiceId,(periodAmountsByPractice.get(entry.practiceId)??0)+entry.amount);
   }
  }
 }
 const periodPractices=practices.filter(p=>periodAmountsByPractice.has(p.id));
 const periodDetail=selectedReportCell&&<Dialog open onOpenChange={open=>{if(!open)setSelectedReportCell(null)}}>
  <DialogContent className="editor-modal" onCloseAutoFocus={event=>{
   event.preventDefault();
   reportCellTrigger.current?.focus();
  }}>
   <DialogHeader>
    <DialogTitle>Dettaglio · {columnLabel(selectedReportCell.column)}</DialogTitle>
    <DialogDescription>{selectedReportCell.group||'Totale complessivo'} · {periodPractices.length} {periodPractices.length===1?'pratica':'pratiche'}</DialogDescription>
   </DialogHeader>
   <div className="table-scroll">
    <table>
     <thead><tr><th>Pratica</th><th>Misura</th><th>Agente</th><th className="num">Importo nel periodo</th></tr></thead>
     <tbody>{periodPractices.map(p=><tr key={p.id}>
      <td><button type="button" className="name-link" onClick={()=>{setSelectedReportCell(null);open(p)}}>{p.name||'Senza nome'}</button></td>
      <td>{p.measure||'Da classificare'}</td>
      <td>{p.agent||'—'}</td>
      <td className="num">{money(periodAmountsByPractice.get(p.id))}</td>
     </tr>)}</tbody>
     <tfoot><tr><th colSpan={3}>Totale</th><th className="num">{money(cellForColumn(selectedReportCell.group,selectedReportCell.column))}</th></tr></tfoot>
    </table>
   </div>
  </DialogContent>
 </Dialog>;
 const reportChart=<div className="report-chart panel"><div className="panel-head"><div><h2>Andamento {reportMode==='contract'?'contrattualizzato':reportMode==='revenue'?'fatturato':reportMode==='margin'?'primo margine':reportMode==='secondMargin'?'secondo margine':'ricavi'}</h2><p className="caption">Totali per periodo selezionato</p></div></div><div className="report-bars">{periods.map((period,index)=>{const value=cell('',period);const max=Math.max(...periods.map(x=>Math.abs(cell('',x))),1);return <div className="report-bar-column" key={period}><span className="report-bar-value">{value?shortMoney(value):''}</span><div className={'report-bar '+(index%2?'orange':'blue')} style={{height:Math.max(value?6:2,Math.abs(value)/max*150)}} title={money(value)}/><span>{period.length===7?months[Number(period.slice(5))-1]:period}</span></div>})}</div></div>;
 const totals=practices.length?(['contract','revenue','margin'] as const).map(k=>sum(k==='revenue'?archiveRevenue:reportEntries(practices,k,invoices))):(['contract','revenue','margin'] as const).map(k=>sum(reference.filter(e=>e.mode===k)));
 const incomplete=practices.filter(p=>missing(p).length>0).length;
 const filters=<div className="filters"><div className="search"><Search size={18}/><input aria-label="Cerca pratica" placeholder="Cerca cliente, agente o codice…" value={query} onChange={e=>setQuery(e.target.value)}/></div><select aria-label="Filtra misura" value={measure} onChange={e=>setMeasure(e.target.value)}><option value="">Tutte le misure</option>{[...new Set(practices.map(p=>p.measure))].filter(Boolean).sort().map(m=><option key={m}>{m}</option>)}</select><select aria-label="Filtra agente" value={agent} onChange={e=>setAgent(e.target.value)}><option value="">Tutti gli agenti</option>{[...new Set(practices.map(p=>p.agent))].filter(Boolean).sort().map(m=><option key={m}>{m}</option>)}</select><select aria-label="Filtra classificazione" value={kind} onChange={e=>setKind(e.target.value)}><option value="">Reali e stimate</option><option value="R">R · Classificate reali</option><option value="S">S · Stimate</option></select></div>;
 const practiceHeader=(column:PracticeColumn,sortable:boolean)=>{
  const active=sortable&&practiceSort?.key===column.key?practiceSort.direction:undefined;
  return <th key={column.key} scope="col" className={'numeric' in column?'num':undefined} aria-sort={active}>
   {sortable?<button type="button" className="practice-sort-button" onClick={()=>setPracticeSort(previous=>({
    key:column.key,
    direction:previous?.key===column.key&&previous.direction==='ascending'?'descending':'ascending'
   }))}>{column.label}<span aria-hidden="true">{active==='ascending'?'↑':active==='descending'?'↓':'↕'}</span></button>:column.label}
  </th>;
 };
 const table=(rows:Practice[],sortable=false)=>rows.length?<div className="table-scroll"><table className="practice-table"><thead><tr>{practiceColumns.map(column=>practiceHeader(column,sortable))}<th/></tr></thead><tbody>{rows.map(p=><tr key={p.id}><td><button className="name-link" onClick={()=>open(p)}>{p.name||'Senza nome'}</button><small>{p.customerCode||'Codice da completare'} · {p.source}</small></td><td>{p.measure||<span className="muted">Da completare</span>}</td><td>{p.agent||'—'}</td><td><span className={'status '+(p.practiceStatus==='Vinta'?'real':'')}>{practiceStatus(p.practiceStatus)}</span></td><td><span className={'status '+(p.kind==='R'?'real':'')}>{p.state||'Da completare'}</span></td><td className="num">{money(p.amount)}</td><td className="num">{p.probability==null?'—':p.probability+'%'}</td><td className="num">{money(billedByPractice.get(p.id)||0)}</td><td><button className="icon-button" aria-label={'Apri '+p.name} onClick={()=>open(p)}><ChevronRight size={18}/></button></td></tr>)}</tbody></table></div>:<div className="empty"><UsersRound size={32}/><h3>{practices.length?'Nessuna pratica corrisponde ai filtri':'Il tuo archivio è pronto'}</h3><p>{practices.length?'Modifica i filtri per trovare altre pratiche.':'Crea la prima pratica o importa lo storico Excel, quando disponibile.'}</p>{!practices.length&&<button className="primary" onClick={()=>setEditor({practice:blankPractice('new:'+crypto.randomUUID()),version:0})}>Crea una pratica</button>}</div>;
 return <div className="workspace"><aside className="sidebar"><div className="brand"><Sun/><span>onda<span className="brand-accent">ftv</span></span></div><div className="workspace-name">GESTIONE FOTOVOLTAICO</div><nav>{navItems.map(([v,Icon])=><button key={v} className={view===v?'active':''} onClick={()=>{setView(v);setDrill('')}}><Icon/>{v}{v==='Pratiche'&&practices.length>0&&<span className="nav-count">{practices.length}</span>}</button>)}<a href="/commesse" style={{display:"block",padding:"13px 14px",color:"#fff",fontSize:15}}>Commesse e acquisti ↗</a></nav><div className="sidebar-foot">Onda Più<span>Area di lavoro riservata</span><span>Prima versione · collegamenti manuali</span></div></aside><main><header><span>Area commerciale <span className="breadcrumb">/ {view}</span></span><div className="header-actions"><button className="icon-button" title="Aggiorna dati" aria-label="Aggiorna dati" onClick={load}><RefreshCw size={17}/></button><span className="avatar">OP</span></div></header><section className="content">{data.readOnly&&<div className="notice">Anteprima sui dati reali · Sola lettura. Le modifiche effettuate durante la prova non possono essere salvate.</div>}
 {error&&<div role="alert" className="error banner">{error} <button onClick={load}>Riprova</button></div>}{message&&<div role="status" className="success banner"><CheckCircle2 size={18}/>{message}<button aria-label="Chiudi notifica" onClick={()=>setMessage('')}>×</button></div>}
 <div className="title-row"><div><p className="eyebrow">{view==='Panoramica'?'IL TUO PORTAFOGLIO': 'ONDA FTV / '+view.toUpperCase()}</p><h1>{view==='Panoramica'?'Ogni pratica, sotto controllo.':view==='Report'?'I numeri, misura per misura.':view==='Collegamenti'?'Dati con una fonte precisa.':view==='Fatture'?'Fatturazione':'Le tue pratiche'}</h1><p>{view==='Panoramica'?'Vendite, fatturazione e margini in un unico spazio.':view==='Report'?'Contrattualizzato, fatturato e primo margine.':view==='Collegamenti'?'Prova i messaggi ricevuti prima di attivare la sincronizzazione.':view==='Fatture'?'Documenti importati, stato del pagamento e riferimenti.':'Trova una pratica e completa le informazioni mancanti.'}</p></div>{['Pratiche','Panoramica'].includes(view)&&<button className="primary" disabled={loading} onClick={()=>setEditor({practice:blankPractice('new:'+crypto.randomUUID()),version:0})}><Plus size={17}/>Nuova pratica</button>}</div>
 {loading&&<p role="status" className="loading">Caricamento archivio…</p>}
 {view==='Panoramica'&&<><div className="metrics">{[[practices.length?'Pratiche in archivio':'Pratiche nel file analizzato',String(practices.length||88)],['Contrattualizzato + previsto',shortMoney(totals[0])],['Fatturato + previsto',shortMoney(totals[1])],['Primo margine + previsto',shortMoney(totals[2])]].map(([k,v],i)=><article className="metric" key={k}><span>{k}</span><strong>{v}</strong><small>{practices.length?'Archivio applicazione · tutti gli anni':'Riferimento Excel · non ancora importato'}{i===3?' · ante provvigioni':''}</small></article>)}</div><div className="overview-grid"><div className="panel"><div className="panel-head"><div><h2>Il 2026, mese per mese</h2><p className="caption">Riferimento Excel · contrattualizzato e previsto</p></div><button className="text-button" onClick={()=>setView('Report')}>Apri report <ArrowUpRight size={16}/></button></div><div className="bar-chart">{months.map((m,i)=>{const v=sum(reference.filter(e=>e.mode==='contract'&&e.date==='2026-'+String(i+1).padStart(2,'0')));return <div className="bar-column" key={m}><span className="bar-value">{v?Math.round(v/100000)+'k':''}</span><div className="bar" style={{height:Math.max(2,v/19750400*135)}} title={money(v)}/><span>{m}</span></div>})}</div></div><div className="panel attention"><span className="attention-icon"><TriangleAlert size={23}/></span><h2>Da completare</h2><strong>{practices.length?incomplete:'—'}</strong><p>{practices.length?'Pratiche con informazioni mancanti o da verificare.':'Importa le pratiche per controllare la completezza dei dati.'}</p><button className="text-button" onClick={()=>{setOnlyMissing(true);setView('Pratiche')}}>Controlla le pratiche <ArrowUpRight size={16}/></button></div></div><div className="panel table-panel"><div className="panel-head"><h2>Pratiche in evidenza</h2><button className="text-button" onClick={()=>setView('Pratiche')}>Vedi tutte <ArrowUpRight size={16}/></button></div>{table(practices.slice(0,6))}</div><div className="notice">Le viste economiche comprendono previsioni ponderate. Le fatture Enerp importate restano separate dallo storico finché non viene verificato il collegamento alla pratica.</div></>}
 {view==='Pratiche'&&<div className="panel table-panel">
  <div className="tabs" role="group" aria-label="Vista pratiche">
   <button type="button" className={practiceList==='active'?'selected':''} aria-pressed={practiceList==='active'} onClick={()=>setPracticeList('active')}>In evidenza ({practices.length-archivedPracticeCount})</button>
   <button type="button" className={practiceList==='archived'?'selected':''} aria-pressed={practiceList==='archived'} onClick={()=>setPracticeList('archived')}>Archiviate ({archivedPracticeCount})</button>
  </div>
  {filters}
  <div className="list-toolbar">
   <span>{filtered.length} {filtered.length===1?'pratica':'pratiche'}</span>
   <label><input type="checkbox" checked={onlyMissing} onChange={e=>setOnlyMissing(e.target.checked)}/> Solo da completare</label>
   {practiceList==='active'&&<label><input type="checkbox" checked={onlyObsolete} onChange={e=>setOnlyObsolete(e.target.checked)}/> Solo obsolete</label>}
   <button className="text-button" onClick={()=>download('pratiche-ftv.csv',exportPracticeRows(sortedPractices))}><ArrowDownToLine size={16}/>Esporta elenco</button>
  </div>
  {practiceList==='archived'&&!archivedPracticeCount
   ?<div className="empty"><h3>Nessuna pratica archiviata</h3><p>Le pratiche perse e abbandonate compariranno qui.</p></div>
   :table(sortedPractices,true)}
 </div>}
 {view==='Report'&&<>{obsoletePractices.length>0&&<div className="notice">{obsoletePractices.length} pratiche obsolete sono ancora aperte con data contrattualizzazione entro il mese corrente. <button className="text-button" onClick={()=>{setOnlyObsolete(true);setPracticeList('active');setView('Pratiche')}}>Vedi pratiche</button></div>}<div className="report-controls"><div className="tabs">{([['contract','Contrattualizzato'],['revenue','Fatturato'],['margin','Primo margine'],['secondMargin','Secondo margine'],['ricavi','Ricavi']] as const).map(([k,t])=><button key={k} className={reportMode===k?'selected':''} onClick={()=>{setReportMode(k);setDrill('')}}>{t}</button>)}</div><div className="filters"><select aria-label="Fonte report" value={reportSource} onChange={e=>{setReportSource(e.target.value);setDrill('')}}><option value="current">Archivio importato</option></select><select aria-label="Anno report" value={year} onChange={e=>setYear(e.target.value)}><option value="all">Tutti gli anni</option><option value="biennium">Biennio 2026-2027</option>{[...new Set(['2026','2027',...entries.map(e=>e.date.slice(0,4)).filter(Boolean)])].sort().map(y=><option key={y}>{y}</option>)}</select><select aria-label="Visualizza report per" value={reportGroup} onChange={e=>{setReportGroup(e.target.value as 'measure'|'agent');setDrill('')}}><option value="measure">Vista per misura</option><option value="agent">Vista per agente</option></select><label><input type="checkbox" checked={includeObsoleteReports} onChange={e=>setIncludeObsoleteReports(e.target.checked)}/> Includi obsolete</label><button className="secondary" onClick={exportReport}><ArrowDownToLine size={16}/>Esporta</button></div></div><div className="report-summary"><div><span>Totale {year==='all'?'complessivo':year==='biennium'?'biennio':year}</span><strong>{money(sum(selectedEntries))}</strong>{(reportMode==='margin'||reportMode==='secondMargin')&&reportMarginPercent&&<span className="report-total-percent">{reportMarginPercent} del fatturato</span>}</div><p>{reportSource==='reference'?'Valori salvati nelle tre pivot del file originale. Comprendono dati classificati R e S.':reportMode==='revenue'?'Fatture emesse per data di emissione e residuo previsto a 35 giorni dalla data di contrattualizzazione.':'Calcolato sulle pratiche salvate. Le previsioni senza importo o probabilità non sono valorizzate.'}</p></div>{reportSource==='current'&&filters}<div className="panel table-panel"><div className="table-scroll"><table className="report-table"><thead><tr><th>{reportGroup==='agent'?'Agente':'Misura'}</th>{reportColumns.map(column=><th className={'num report-'+column.tone} key={column.key}>{column.label}</th>)}<th className="num">Totale</th></tr></thead><tbody>{rowNames.map(m=><tr key={m}><td><button className="name-link" onClick={()=>setDrill(m)}>{m}</button></td>{reportColumns.map(column=><td className={'num report-'+column.tone} key={column.key}>{periodAmount(m,column)}</td>)}<td className="num total">{money(reportColumns.reduce((total,column)=>total+cellForColumn(m,column),0))}</td></tr>)}</tbody><tfoot><tr><th>Totale complessivo</th>{reportColumns.map(column=><th className={'num report-'+column.tone} key={column.key}>{periodAmount('',column,true)}</th>)}<th className="num">{money(sum(selectedEntries))}</th></tr></tfoot></table></div>{!rowNames.length&&<div className="empty">Nessun importo disponibile per questi filtri.</div>}</div>{periodDetail}{reportChart}{drill&&<div className="panel"><div className="panel-head"><h2>{drill}</h2><button className="text-button" onClick={()=>setDrill('')}>Chiudi</button></div>{reportSource==='reference'?<p>Il riferimento conserva gli aggregati verificati. Per aprire le singole pratiche usa l’archivio dopo l’importazione dello storico.</p>:table(practices.filter(p=>drillPracticeIds.has(p.id)))}</div>}{reportSource==='reference'&&year==='2027'&&<p className="caption">Il 2027 è disponibile come totale annuale nelle pivot analizzate.</p>}<div className="notice">Il primo margine è antecedente alle provvigioni. Il secondo margine è al netto delle provvigioni.</div></>}
 {view==='Fatture'&&<><div className="notice">Gestione fatture importate automaticamente da ENERP.</div><div className="panel"><div className="panel-head"><h2>Inserimento manuale</h2><button className="secondary" onClick={()=>setManualInvoice(v=>!v)}>{manualInvoice?'Annulla':'Nuova fattura'}</button></div>{manualInvoice&&<form className="manual-invoice-form" onSubmit={saveManualInvoice}><input required placeholder="Numero fattura" value={manualInvoiceFields.number} onChange={e=>setManualInvoiceFields({...manualInvoiceFields,number:e.target.value})}/><input required placeholder="Cliente" value={manualInvoiceFields.customerName} onChange={e=>setManualInvoiceFields({...manualInvoiceFields,customerName:e.target.value})}/><input required placeholder="Codice cliente" value={manualInvoiceFields.customerCode} onChange={e=>setManualInvoiceFields({...manualInvoiceFields,customerCode:e.target.value})}/><input required type="date" value={manualInvoiceFields.date} onChange={e=>setManualInvoiceFields({...manualInvoiceFields,date:e.target.value})}/><input required type="number" step="0.01" placeholder="Totale" value={manualInvoiceFields.total} onChange={e=>setManualInvoiceFields({...manualInvoiceFields,total:e.target.value})}/><input type="number" step="0.01" placeholder="Imponibile" value={manualInvoiceFields.net} onChange={e=>setManualInvoiceFields({...manualInvoiceFields,net:e.target.value})}/><input type="number" step="0.01" placeholder="IVA" value={manualInvoiceFields.tax} onChange={e=>setManualInvoiceFields({...manualInvoiceFields,tax:e.target.value})}/><button className="primary">Salva fattura</button></form>}</div><div className="panel table-panel"><div className="panel-head"><h2>{filteredInvoices.length} di {invoices.length} documenti</h2><button className="text-button" onClick={()=>setView('Collegamenti')}>Importa da Enerp <ArrowUpRight size={16}/></button><button className="secondary" onClick={exportRicavi}>Esporta RICAVI</button><button className="secondary" disabled={busy} onClick={()=>{if(confirm('Eliminare tutte le fatture Excel e le fatture ENERP precedenti al 2026?'))void action({action:'cleanup-invoices'})}}>Pulisci storico precedente al 2026</button></div><div className="search invoice-search"><Search size={18}/><input aria-label="Cerca fattura" placeholder="Cerca numero, cliente o codice…" value={invoiceQuery} onChange={e=>setInvoiceQuery(e.target.value)}/></div><div className="table-scroll"><table><thead><tr><th>Documento</th><th>Cliente</th><th>Emissione</th><th className="num">Totale</th><th>Pagamento</th><th>Collegamento</th></tr></thead><tbody>{filteredInvoices.map(i=><tr key={i.id}><td><b>{i.number}</b><small>{i.source}</small></td><td>{i.customerName}<small>{i.customerCode}</small></td><td>{i.date}</td><td className="num">{money(i.total)}</td><td><span className={'status '+(i.paid?'real':'')}>{i.paid===true?'Pagata':i.paid===false?'Da pagare':'Sconosciuto'}</span></td><td><select value={i.practiceId||''} onChange={e=>void relink(i,e.target.value)} disabled={busy}><option value="">Da collegare</option>{practices.map(p=><option key={p.id} value={p.id}>{p.name||p.id}</option>)}</select><small>{i.contractCode}</small>{i.source==='Manuale'&&<button className="icon-button" title="Elimina fattura manuale" onClick={()=>{if(confirm('Eliminare questa fattura manuale?'))void action({action:'delete-manual-invoice',invoiceId:i.id})}}>×</button>}</td></tr>)}</tbody></table></div>{!invoices.length&&<div className="empty">Nessuna fattura importata. Puoi provare una risposta Enerp nella sezione Collegamenti.</div>}{invoices.length&&!filteredInvoices.length&&<div className="empty">Nessuna fattura corrisponde alla ricerca.</div>}</div></>}
 {view==='Collegamenti'&&!linksAccess&&<div className="panel access-panel"><h2>Accesso richiesto</h2><p>Inserisci la password per aprire la sezione Collegamenti.</p><form onSubmit={e=>{e.preventDefault();void unlockLinks()}}><label className="field">Password<input type="password" value={linksPassword} onChange={e=>setLinksPassword(e.target.value)} autoFocus/></label><button className="primary" disabled={busy||!linksPassword}>Accedi</button></form></div>}{view==='Collegamenti'&&linksAccess&&<><div className="integration-cards"><div className="panel"><div className="panel-head"><h2>Leadora</h2><span className="pill pending">Da collegare</span></div><p>Contatti e opportunità. Agente e descrizione hanno origine commerciale.</p><span className="caption">Acquisizione manuale di prova disponibile</span></div><div className="panel"><div className="panel-head"><h2>Enerp</h2><span className="pill pending">Da collegare</span></div><p>Fatture 300-, importi, contratto e indicatore di pagamento.</p><button className="secondary" disabled={busy} onClick={()=>action({action:'enerp-sync'})}>{busy?'Sincronizzazione…':'Sincronizza ENERP'}</button><span className="caption">Recupera le fatture per i codici cliente presenti nell’archivio.</span></div></div><div className="panel"><div className="panel-head"><h2>Storico Excel</h2><span className="pill">{data.seedAvailable?'Pronto per l’importazione':'File da acquisire'}</span></div><p>{data.seedAvailable?'Importa le 88 pratiche e i movimenti preservando i valori delle pivot. I collegamenti ricostruiti per posizione saranno segnalati.':'Il file originale risulta bloccato. I tre report di riferimento sono già disponibili; le singole pratiche verranno aggiunte quando sarà possibile leggere il file.'}</p><button className="secondary" disabled={busy||!data.seedAvailable} onClick={()=>action({action:'seed'})}>Importa storico Excel</button></div><div className="panel"><h2>Prova un messaggio ricevuto</h2><p>Questa operazione salva i dati nell’archivio dell’app. Non modifica Leadora o Enerp. Ripetere lo stesso documento aggiorna il record senza duplicarlo.</p><label className="field">Origine<select value={source} onChange={e=>setSource(e.target.value)}><option>Leadora</option><option>Enerp</option></select></label><label className="field payload-label">Messaggio JSON<textarea className="payload" placeholder={'{ "contact_id": "...", ... }'} rows={7} value={payload} onChange={e=>setPayload(e.target.value)}/></label><button className="primary" disabled={busy||!payload.trim()} onClick={()=>{try{const parsed=JSON.parse(payload);void action({action:'import',source,payload:parsed})}catch{setError('Il testo non è JSON valido. Incolla il messaggio originale, senza caratteri di formattazione.')}}}>{busy?'Importazione…':'Verifica e importa'}</button><p className="caption">Il collegamento pubblico per ricevere i webhook non è attivo. Questa versione è riservata al proprietario.</p></div><div className="panel"><h2>Ultime operazioni</h2>{data.events.length?<div className="activity">{data.events.map(e=><div key={e.id}><span className="activity-dot"/><div><b>{e.source}</b><p>{e.summary}</p></div><time>{new Date(e.createdAt).toLocaleString('it-IT')}</time></div>)}</div>:<p>Le importazioni e i salvataggi verranno registrati qui.</p>}</div></>}
 </section></main>{editor&&<Editor key={editor.practice.id} practice={editor.practice} version={editor.version} invoices={invoices.filter(i=>i.practiceId===editor.practice.id)} onClose={()=>setEditor(null)} onSave={save} onDelete={remove}/>}</div>
}



































