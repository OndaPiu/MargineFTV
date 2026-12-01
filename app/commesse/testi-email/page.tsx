import type {Metadata} from 'next';
import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {authorized} from '../../../lib/procurement-auth';
import EmailTemplatesEditor from './templates-editor';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Testi email ai clienti | Onda FTV',robots:{index:false,follow:false}};
export default async function Page(){
 if(!authorized(new Request('https://localhost',{headers:await headers()})))redirect('/commesse');
 return <EmailTemplatesEditor/>;
}
