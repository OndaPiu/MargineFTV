import {isAcceptedStage} from './commercial-stage.mjs';
export type Practice = {
 id:string; name:string; agent:string; state:string; practiceStatus:string; measure:string; kind:'R'|'S'; source:'Excel'|'Leadora'|'Manuale';
 acceptedDate?:string; acceptedAt?:string; acceptedDateSource?:'automatic'|'manual';
 customerCode:string; contractCode:string; contactId:string; customerEmail?:string; description:string; customerType:string; partner:string; list:string;
 power:number|null; storage:number|null; panel:string; battery:string; quantity:number|null;
 amount:number|null; probability:number|null; commission:number|null; closeDate:string; marginDate:string; cost:number|null; commissionRate:number|null; taxable:number|null; secondMarginPercent:number|null;
 historical:null|{contract:number; cost:number; margin:number; commission:number; secondMargin:number|null};
 recalculateExcelContract?:boolean;
 costMode?:'automatic'|'manual';
 costSource?:'commessa';
 revenues:{date:string;amount:number;number:string;sourceRow:number}[]; row:number|null; review:string[];
};
export type Invoice={id:string;number:string;date:string;dueDate:string;customerCode:string;customerName:string;contractCode:string;total:number;net:number;tax:number;balance:number|null;paid:boolean|null;practiceId:string|null;source:'Excel'|'Enerp'|'Manuale';review:string[]};
export type Entity={id:string;kind:'practice'|'invoice'|'contact';data:Practice|Invoice|Record<string,unknown>;version:number};
export type Snapshot={entities:Entity[];events:{id:string;source:string;summary:string;createdAt:string}[];seedAvailable:boolean;readOnly?:boolean};
export const money=(cents:number|null|undefined)=>{if(cents==null)return '—';const value=(cents/100).toFixed(2);const [whole,dec]=value.split('.');const grouped=whole.replace(/\B(?=(\d{3})+(?!\d))/g,'.');return `${grouped},${dec} €`;};
export const euro=(value:unknown):number|null=>{
 if(value==null||value==='')return null;
 let s=String(value).trim(); if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');
 if(!/^-?\d+(\.\d{1,2})?$/.test(s))throw new Error('Importo non valido: '+s);
 const neg=s.startsWith('-'); const [whole,dec='']=s.replace('-','').split('.');
 const cents=Number(whole)*100+Number(dec.padEnd(2,'0'));if(!Number.isSafeInteger(cents))throw new Error('Importo troppo grande');return neg?-cents:cents;
};
export function isoDate(value:unknown):string{if(value==null||value==='')return '';let s=String(value);if(/^\d{2}\/\d{2}\/\d{4}$/.test(s)){const [d,m,y]=s.split('/');s=`${y}-${m}-${d}`;}if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s)throw new Error('Data non valida');return s;}
export function romeDate(now=new Date()):string{
 return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
export function acceptedStage(value:string):boolean{
 return isAcceptedStage(value);
}
type AcceptanceFields={state:string;acceptedDate?:string;acceptedAt?:string;acceptedDateSource?:'automatic'|'manual'};
export function withAcceptanceDate<T extends AcceptanceFields>(previous:AcceptanceFields|undefined,updated:T,explicitDate?:string,now=new Date()):T{
 if(explicitDate!==undefined&&explicitDate!==(previous?.acceptedDate||'')){
  return {...updated,acceptedDate:isoDate(explicitDate),acceptedDateSource:explicitDate?'manual':undefined,acceptedAt:previous?.acceptedAt};
 }
 if(previous?.acceptedDate)return {...updated,acceptedDate:previous.acceptedDate,acceptedDateSource:previous.acceptedDateSource,acceptedAt:previous.acceptedAt};
 // A first import already accepted is not evidence of the historical transition date.
 if(previous&&!acceptedStage(previous.state)&&acceptedStage(updated.state)){
  return {...updated,acceptedDate:romeDate(now),acceptedAt:now.toISOString(),acceptedDateSource:'automatic'};
 }
 return updated;
}
export function practiceStatus(value:unknown):string{const raw=String(value??'').trim();const key=raw.toLowerCase();return (({open:'Aperta',won:'Vinta',lost:'Persa',abandoned:'Abbandonata',aperta:'Aperta',vinta:'Vinta',persa:'Persa',abbandonata:'Abbandonata'} as Record<string,string>)[key]??raw)||'Aperta';}
export function inactivePracticeStatus(value:unknown):boolean{return ['Persa','Abbandonata'].includes(practiceStatus(value));}
export function applyPracticeStatusRules<T extends {practiceStatus?:string|null;probability:number|null;kind:'R'|'S'}>(p:T):T{const normalized=practiceStatus(p.practiceStatus);return {...p,practiceStatus:normalized,probability:inactivePracticeStatus(normalized)?0:p.probability,kind:inactivePracticeStatus(normalized)?'S':p.kind} as T;}
const validDateKey=(value:unknown)=>{const s=String(value??'').trim();if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return '';const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s?s:'';};
export function obsoletePractice(p:Practice,today=new Date()){const closeKey=validDateKey(p.closeDate);if(!closeKey)return false;const end=new Date(today.getFullYear(),today.getMonth(),0);const endKey=`${end.getFullYear()}-${String(end.getMonth()+1).padStart(2,'0')}-${String(end.getDate()).padStart(2,'0')}`;return practiceStatus(p.practiceStatus)==='Aperta'&&closeKey<=endKey;}
export const blankPractice=(id:string):Practice=>({id,name:'',agent:'',state:'IN TRATTATIVA',practiceStatus:'Aperta',measure:'',kind:'S',source:'Manuale',customerCode:'',contractCode:'',contactId:'',customerEmail:'',description:'',customerType:'',partner:'',list:'',power:null,storage:null,panel:'',battery:'',quantity:1,amount:null,probability:null,commission:null,closeDate:'',marginDate:'',cost:null,commissionRate:8,taxable:null,secondMarginPercent:null,historical:null,revenues:[],row:null,review:[]});
export function weighted(p:Practice){return p.amount==null||p.probability==null?null:Math.round(p.amount*p.probability/100);}
export function forecastDate(p:Practice){if(!p.closeDate)return '';const d=new Date(p.closeDate+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+35);return d.toISOString().slice(0,10);}
export function withUpdatedExcelContract(previous:Practice,updated:Practice):Practice{
 if(previous.source==='Excel'&&previous.historical&&previous.probability!==updated.probability){
  return {...updated,recalculateExcelContract:true};
 }
 return updated;
}

export function usesAutomaticCost(p:Practice):boolean{
 if(p.historical)return false;
 if(p.costMode)return p.costMode==='automatic';
 const contract=weighted(p);
 return p.cost==null
  ||(contract!=null&&p.cost===Math.round(contract*.8))
  ||(p.amount!=null&&p.cost===Math.round(p.amount*.8));
}

export function withUpdatedCost(previous:Practice,updated:Practice):Practice{
 if(updated.historical)return updated;
 const automatic=updated.costMode
  ?updated.costMode==='automatic'
  :updated.cost==null||(previous.cost===updated.cost&&usesAutomaticCost(previous));
 const contract=weighted(updated);
 const estimatedCost=contract==null?null:Math.round(contract*.8);
 return {...updated,costMode:automatic?'automatic':'manual',cost:automatic?estimatedCost:updated.cost};
}

export function metrics(p:Practice){
 const contract=weighted(p);
 if(p.historical){
  // Earlier saves could update the Excel inputs without enabling recalculation.
  const hasUpdatedContract=contract!=null&&contract!==p.historical.contract;
  const historical=p.source==='Excel'&&(p.recalculateExcelContract||hasUpdatedContract)
   ?{...p.historical,contract}
   :p.historical;
  if(p.costSource==='commessa'&&p.cost!=null&&historical.contract!=null){
   const margin=historical.contract-p.cost;
   return {...historical,cost:p.cost,margin,secondMargin:historical.commission==null?null:margin-historical.commission};
  }
  return historical;
 }
 const cost=contract==null?null:(usesAutomaticCost(p)?Math.round(contract*.8):p.cost);
 const margin=contract==null||cost==null?null:contract-cost;
 const commission=p.commission??(contract==null||p.commissionRate==null?null:Math.round(contract*p.commissionRate/100));
 return {contract,cost,margin,commission,secondMargin:margin==null||commission==null?null:margin-commission};
}
export function calculatedSecondMarginPercent(p:Practice){const m=metrics(p);return p.taxable&&m.secondMargin!=null?Number((m.secondMargin/p.taxable*100).toFixed(4)):null;}
export function missing(p:Practice){return [!p.agent&&'Agente',!p.measure&&'Misura',p.probability==null&&'Probabilità',!p.description&&'Descrizione',!p.contractCode&&'Riferimento Enerp',...p.review].filter(Boolean) as string[];}
const reportEntryBase=(p:Practice)=>({practiceId:p.id,measure:p.measure||'Da classificare',kind:p.kind});

export function latestInvoiceDate(invoices:Invoice[]){return invoices.filter(i=>i.total>0).map(i=>validDateKey(i.date)).filter(Boolean).sort().at(-1)||'';}
export function reportEntries(practices:Practice[],mode:'contract'|'margin'|'secondMargin',invoices:Invoice[]=[]){
 return practices.flatMap(p=>{
  const amount=metrics(p)[mode];
  if(amount==null)return [];
  const date=mode==='contract'?p.closeDate:latestInvoiceDate(invoices.filter(i=>i.practiceId===p.id))||p.marginDate||forecastDate(p);
  return [{...reportEntryBase(p),date,amount}];
 });
}

const invoiceKey=(number:string,date:string)=>date.slice(0,4)+':'+number.trim().toUpperCase();

export function revenueReportEntries(practices:Practice[],invoices:Invoice[]){
 const invoicesByPractice=new Map<string,Invoice[]>();
 for(const invoice of invoices){
  if(!invoice.practiceId)continue;
  const linked=invoicesByPractice.get(invoice.practiceId);
  if(linked)linked.push(invoice);
  else invoicesByPractice.set(invoice.practiceId,[invoice]);
 }

 return practices.flatMap(p=>{
  const base=reportEntryBase(p);
  const linked=invoicesByPractice.get(p.id)??[];
  const enerpKeys=new Set(linked.filter(i=>i.source==='Enerp').map(i=>invoiceKey(i.number,i.date)));
  const current=linked.filter(i=>i.source!=='Excel'||!enerpKeys.has(invoiceKey(i.number,i.date)));
  const linkedKeys=new Set(current.map(i=>invoiceKey(i.number,i.date)));
  const actual=current.map(i=>({...base,date:i.date,amount:i.total}));

  // Preserve historical invoices that have not been replaced by a linked document.
  for(const row of p.historical?(p.revenues??[]):[]){
   if(row.number?.trim()&&!linkedKeys.has(invoiceKey(row.number,row.date))){
    actual.push({...base,date:row.date,amount:row.amount});
   }
  }

  const contract=metrics(p).contract;
  const billed=actual.reduce((total,row)=>total+row.amount,0);
  if(contract!=null&&contract>billed){
   const latest=actual.filter(row=>row.amount>0).map(row=>validDateKey(row.date)).filter(Boolean).sort().at(-1);
   const next=latest?new Date(latest+'T00:00:00Z'):null;
   if(next){next.setUTCDate(1);next.setUTCMonth(next.getUTCMonth()+1);}
   actual.push({...base,date:next?next.toISOString().slice(0,10):forecastDate(p),amount:contract-billed});
  }
  return actual;
 });
}


