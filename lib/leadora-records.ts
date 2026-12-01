import type {Entity,Practice} from './model';
import {parseLeadora} from './integrations';
import {normalizeCustomerEmail,practiceContactKey} from './customer-email';

// Shared by the real webhook and the manual webhook importer.
export function leadoraRecords(raw:Record<string,unknown>,existing:Entity[]):{rows:Entity[];contactId:string;practiceId:string|null;name:string}{
 const location=(raw.location as {id?:unknown}|undefined)?.id;
 const opportunityId=raw.id?'leadora:'+String(location)+':opportunity:'+String(raw.id):'';
 const previous=existing.find(e=>e.kind==='practice'&&e.id===opportunityId);
 const parsed=parseLeadora(raw,previous?.data as Practice|undefined);
 const oldContact=existing.find(e=>e.kind==='contact'&&e.id===parsed.contact.id);
 const incomingEmail=normalizeCustomerEmail(raw.email);
 const contact={...parsed.contact,email:incomingEmail||normalizeCustomerEmail((oldContact?.data as Record<string,unknown>|undefined)?.email)};
 const rows:Entity[]=[{id:contact.id,kind:'contact',data:contact,version:1}];
 if(parsed.practice){
  const practice={...parsed.practice};
  if(incomingEmail)practice.customerEmail=incomingEmail;
  else if(!previous||!Object.hasOwn(previous.data,'customerEmail'))practice.customerEmail=contact.email;
  rows.push({id:practice.id,kind:'practice',data:practice,version:1});
 }
 // Contact-only messages must also refresh the email of already linked opportunities.
 for(const row of existing){
  if(row.kind!=='practice'||row.id===parsed.practice?.id)continue;
  if(practiceContactKey({...row.data,id:row.id} as Practice)!==contact.id)continue;
  const email=incomingEmail||(!Object.hasOwn(row.data,'customerEmail')?contact.email:'');
  if(email&&(row.data as Practice).customerEmail!==email)rows.push({...row,data:{...row.data,customerEmail:email},version:row.version+1});
 }
 return {rows,contactId:contact.id,practiceId:parsed.practice?.id||null,name:parsed.practice?.name||contact.name||'contatto'};
}
