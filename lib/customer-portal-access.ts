import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';

export function createPortalToken(jobId:string){
 return Buffer.from(jobId).toString('base64url')+'.'+randomBytes(32).toString('base64url');
}
export function portalJobId(token:string):string|null{
 if(token.length>500)return null;
 const parts=token.split('.');
 if(parts.length!==2||!/^[-\w]+$/.test(parts[0])||!/^[-\w]{43}$/.test(parts[1]))return null;
 const id=Buffer.from(parts[0],'base64url').toString('utf8');
 return id.length>0&&id.length<=300&&Buffer.from(id).toString('base64url')===parts[0]?id:null;
}
export function matchesPortalToken(candidate:string,stored:string){
 return timingSafeEqual(createHash('sha256').update(candidate).digest(),createHash('sha256').update(stored).digest());
}
