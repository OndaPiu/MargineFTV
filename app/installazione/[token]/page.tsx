import type {Metadata} from 'next';
import InstallationClient from '../installation-client';
export const metadata:Metadata={title:'La tua installazione | Onda FTV',description:'Segui lo stato della tua installazione con Onda.',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function InstallationPage({params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 return <InstallationClient token={token}/>;
}
