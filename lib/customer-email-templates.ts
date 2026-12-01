export type CustomerEmailTemplate={subject:string;body:string};
export type CustomerEmailTemplates={firstSend:CustomerEmailTemplate;update:CustomerEmailTemplate};
export type CustomerEmailTemplateConfig={templates:CustomerEmailTemplates;revision:number;updatedAt:string};
export const emailPlaceholders=[
 {key:'nome_cliente',label:'Nome del cliente'},
 {key:'link_installazione',label:'Link personale fisso'},
 {key:'stato',label:'Stato attuale'},
 {key:'dettaglio_stato',label:'Descrizione dello stato'},
 {key:'data_installazione',label:'Data prevista di installazione'},
 {key:'messaggio_cliente',label:'Comunicazione della commessa'},
] as const;
export type CustomerEmailValues=Record<typeof emailPlaceholders[number]['key'],string>;
export const defaultEmailTemplates:CustomerEmailTemplates={
 firstSend:{subject:'Onda FTV · Segui la tua installazione',body:'Ciao {{nome_cliente}},\n\nabbiamo attivato la tua pagina personale per seguire l’avanzamento dell’installazione.\n\nPuoi consultarla in qualsiasi momento a questo indirizzo:\n{{link_installazione}}\n\nIl link rimarrà sempre lo stesso. Nella pagina troverai gli aggiornamenti comunicati dal nostro team.\n\nA presto,\nIl team Onda FTV'},
 update:{subject:'{{stato}} · La tua installazione Onda FTV',body:'Ciao {{nome_cliente}},\n\nc’è un aggiornamento sulla tua installazione.\n\n{{stato}}\n{{dettaglio_stato}}\n\n{{messaggio_cliente}}\n\nPuoi seguire tutti gli avanzamenti nella tua pagina personale:\n{{link_installazione}}\n\nA presto,\nIl team Onda FTV'},
};
export const emailPreviewValues:CustomerEmailValues={nome_cliente:'Mario Rossi',link_installazione:'https://fotovoltaico.ondapiu.it/installazione/demo',stato:'Installazione in corso',dettaglio_stato:'Il team sta eseguendo i lavori di installazione.',data_installazione:'15/12/2026',messaggio_cliente:'Ti aggiorneremo sui prossimi avanzamenti.'};

export function emailTemplateProblem(template:CustomerEmailTemplate):string|null{
 if(!template.subject.trim()||template.subject.length>200||/[\r\n]/.test(template.subject))return 'L’oggetto deve avere da 1 a 200 caratteri, su una sola riga.';
 if(!template.body.trim()||template.body.length>10000)return 'Il testo deve avere da 1 a 10.000 caratteri.';
 for(const text of [template.subject,template.body]){
  for(const match of text.matchAll(/\{\{([^{}]*)\}\}/g))if(!emailPlaceholders.some(p=>p.key===match[1]))return 'Segnaposto non riconosciuto: '+match[0]+'. Usa quelli elencati nella pagina.';
  if(/\{\{|\}\}/.test(text.replace(/\{\{[^{}]*\}\}/g,'')))return 'Completa i segnaposto usando le doppie parentesi, per esempio {{nome_cliente}}.';
 }
 return template.body.includes('{{link_installazione}}')?null:'Inserisci {{link_installazione}} nel testo per includere il link personale del cliente.';
}
// One replacement pass: customer values are plain text and never become new placeholders.
export function renderCustomerEmail(template:CustomerEmailTemplate,values:CustomerEmailValues):CustomerEmailTemplate{
 const replace=(text:string)=>text.replace(/\{\{([^{}]*)\}\}/g,(token,key:string)=>Object.hasOwn(values,key)?values[key as keyof CustomerEmailValues]:token);
 return {subject:replace(template.subject),body:replace(template.body)};
}
