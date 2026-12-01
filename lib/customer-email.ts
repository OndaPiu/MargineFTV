import type {Entity,Practice} from './model';

export function normalizeCustomerEmail(value:unknown):string{
 if(typeof value!=='string')return '';
 const email=value.trim();
 return email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:'';
}

export function practiceContactKey(practice:Pick<Practice,'id'|'contactId'>):string|null{
 const contactId=practice.contactId?.trim();
 if(!contactId)return null;
 const location=practice.id.match(/^leadora:([^:]+):opportunity:/)?.[1];
 if(/^leadora:[^:]+:contact:[^:]+$/.test(contactId)){
  return !location||contactId.startsWith('leadora:'+location+':contact:')?contactId:null;
 }
 return location?'leadora:'+location+':contact:'+contactId:null;
}

// Old practices are enriched by their exact contact ID. Explicit manual values, including blanks, are preserved.
export function withCustomerEmails(entities:Entity[]):Entity[]{
 const contacts=new Map(entities.filter(e=>e.kind==='contact').map(e=>[e.id,normalizeCustomerEmail((e.data as Record<string,unknown>).email)]));
 return entities.map(row=>{
  if(row.kind!=='practice'||Object.hasOwn(row.data,'customerEmail'))return row;
  const practice={...row.data,id:row.id} as Practice;
  const key=practiceContactKey(practice),email=key?contacts.get(key):'';
  return email?{...row,data:{...row.data,customerEmail:email}}:row;
 });
}
