import {publicInstallation} from '../../../../lib/customer-portal-store';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(_req:Request,{params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 const headers={'Cache-Control':'no-store, private','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
 try{
  const installation=await publicInstallation(token);
  return Response.json(installation?{installation}:{error:'Questo link non è attivo. Contatta il team Onda.'},{status:installation?200:404,headers});
 }catch{return Response.json({error:'Aggiornamento momentaneamente non disponibile. Riprova tra poco.'},{status:503,headers});}
}
