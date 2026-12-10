// Real TLS SMTP protocol + production Next API, synthetic credentials and an isolated archive.
import assert from 'node:assert/strict';
import {createServer as createHttp} from 'node:http';
import {createServer as createTls} from 'node:tls';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,mkdtemp,readFile,writeFile,unlink,rmdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {randomUUID} from 'node:crypto';
const root=resolve('private/smtp-qa');await mkdir(root,{recursive:true});const temp=await mkdtemp(join(root,'tls-'));
const cert=join(temp,'cert.pem'),key=join(temp,'key.pem'),config=join(temp,'openssl.cnf');
await writeFile(config,'[req]\ndistinguished_name=dn\nx509_extensions=ext\nprompt=no\n[dn]\nCN=localhost\n[ext]\nsubjectAltName=DNS:localhost\nbasicConstraints=critical,CA:TRUE\nkeyUsage=critical,digitalSignature,keyEncipherment,keyCertSign\n');
const openssl=process.env.SMTP_TEST_OPENSSL||'C:/Program Files/OpenVPN/bin/openssl.exe';
const generated=spawnSync(openssl,['req','-config',config,'-x509','-newkey','rsa:2048','-sha256','-nodes','-keyout',key,'-out',cert,'-days','1'],{encoding:'utf8',windowsHide:true});
assert.equal(generated.status,0,'TLS fixture certificate generation failed: '+(generated.error?.message||generated.stderr));
const messages=[],settings=new Map(),children=[];
settings.set('customer-email-templates:v1',JSON.stringify({revision:2,updatedAt:'',templates:{firstSend:{subject:'Hello {{nome_cliente}}',body:'Prova € à è\n{{link_installazione}}'},update:{subject:'Stato {{stato}}',body:'{{dettaglio_stato}}\n{{link_installazione}}'}}}));
const smtp=createTls({cert:await readFile(cert),key:await readFile(key)},socket=>{
 let buffer='',dataMode=false,lines=[],envelope=[],sender='',authenticated=false;
 socket.setEncoding('utf8');socket.write('220 localhost QA SMTP\r\n');socket.on('error',()=>{});
 socket.on('data',chunk=>{buffer+=chunk;for(;;){const end=buffer.indexOf('\r\n');if(end<0)break;const line=buffer.slice(0,end);buffer=buffer.slice(end+2);
  if(dataMode){if(line==='.'){messages.push({sender,recipients:[...envelope],content:lines.join('\r\n')});dataMode=false;socket.write('250 Accepted QA message\r\n');}else lines.push(line.replace(/^\.\./,'.'));continue;}
  if(/^EHLO|^HELO/i.test(line))socket.write('250-localhost\r\n250-AUTH PLAIN\r\n250 SIZE 500000\r\n');
  else if(/^AUTH PLAIN /i.test(line)){const parts=Buffer.from(line.slice(11),'base64').toString('utf8').split('\0');authenticated=parts.at(-2)==='qa-sender@example.test'&&parts.at(-1)==='synthetic-smtp-password';socket.write(authenticated?'235 Authentication successful\r\n':'535 Authentication failed\r\n');}
  else if(/^QUIT/i.test(line)){socket.end('221 Bye\r\n');}
  else if(!authenticated)socket.write('530 Authentication required\r\n');
  else if(/^MAIL FROM:/i.test(line)){sender=line;envelope=[];socket.write('250 Sender OK\r\n');}
  else if(/^RCPT TO:/i.test(line)){envelope.push(line);socket.write('250 Recipient OK\r\n');}
  else if(/^DATA$/i.test(line)){dataMode=true;lines=[];socket.write('354 End with dot\r\n');}
  else if(/^RSET|^NOOP/i.test(line))socket.write('250 OK\r\n');else socket.write('502 Unknown command\r\n');
 }});
});
smtp.listen(0);await once(smtp,'listening');
const archive=createHttp(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');assert.equal(url.pathname,'/rest/v1/settings');let result=[];
 if(req.method==='POST'){let text='';for await(const chunk of req)text+=chunk;const row=JSON.parse(text);if(!req.headers.prefer?.includes('ignore-duplicates')||!settings.has(row.key))settings.set(row.key,row.value);res.writeHead(201);res.end();return;}
 const k=url.searchParams.get('key')?.replace(/^eq\./,'');if(settings.has(k))result=[{value:settings.get(k)}];res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(result));
});
archive.listen(0,'127.0.0.1');await once(archive,'listening');
async function start(port,overrides={}){
 const env={...process.env,NODE_ENV:'production',NODE_EXTRA_CA_CERTS:cert,SUPABASE_URL:'http://127.0.0.1:'+archive.address().port,SUPABASE_SERVICE_ROLE_KEY:'fixture-key',PROCUREMENT_ACCESS_PASSWORD:'fixture-password-123',PROCUREMENT_MODE:'',PROCUREMENT_JOBS_ENABLED:'1',PROCUREMENT_LOCAL_PREVIEW:'0',SMTP_HOST:'localhost',SMTP_PORT:String(smtp.address().port),SMTP_SECURE:'true',SMTP_USER:'qa-sender@example.test',SMTP_PASSWORD:'synthetic-smtp-password',SMTP_FROM:'Onda FTV <qa-sender@example.test>',SMTP_TEST_TO:'qa-recipient@example.test',CUSTOMER_EMAILS_ENABLED:'false',...overrides};
 const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env,stdio:['ignore','pipe','pipe']});children.push(child);let logs='';child.stdout.on('data',b=>{logs+=b;});child.stderr.on('data',b=>{logs+=b;});const base='http://127.0.0.1:'+port;
 for(let i=0;i<150;i++){if(child.exitCode!==null)throw Error(logs);try{if((await fetch(base+'/api/customer-email-test')).status===401)break;}catch{}await new Promise(r=>setTimeout(r,100));if(i===149)throw Error(logs);}
 const response=await fetch(base+'/api/procurement',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({action:'login',password:'fixture-password-123'})});assert.equal(response.status,200);const cookie=response.headers.get('set-cookie').split(';')[0];
 const request=async(method='GET',body,origin=base)=>{const r=await fetch(base+'/api/customer-email-test',{method,headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
 return {base,request,cookie,getLogs:()=>logs};
}
try{
 const app=await start(3353);let result=await app.request();assert.equal(result.data.configured,true);assert.equal(result.data.automaticEmailsEnabled,false);assert.equal(result.data.testTo,'qa-recipient@example.test');assert.ok(!JSON.stringify(result.data).includes('synthetic-smtp-password'));
 const first={requestId:randomUUID(),template:'firstSend'};
 result=await app.request('POST',first,'https://untrusted.invalid');assert.equal(result.status,403);
 result=await app.request('POST',{...first,to:'other@example.test'});assert.equal(result.status,400);assert.equal(messages.length,0);
 result=await app.request('POST',first);assert.equal(result.status,200);assert.equal(result.data.receipt.status,'accepted');assert.equal(messages.length,1);assert.deepEqual(messages[0].recipients,['RCPT TO:<qa-recipient@example.test>']);assert.match(messages[0].content,/Subject: \[PROVA PRIMO INVIO\] Hello Cliente di prova/);assert.match(messages[0].content,/installazione\/demo/);
 result=await app.request('POST',first);assert.equal(result.data.receipt.status,'accepted');assert.equal(messages.length,1);
 const update={requestId:randomUUID(),template:'update'};const concurrent=await Promise.all([app.request('POST',update),app.request('POST',update)]);assert.ok(concurrent.some(r=>r.data.receipt.status==='accepted'));assert.equal(messages.length,2);
 const receipt=await (await fetch(app.base+'/api/customer-email-test?requestId='+first.requestId,{headers:{Cookie:app.cookie}})).json();assert.equal(receipt.receipt.status,'accepted');assert.ok(!Object.hasOwn(receipt.receipt,'owner'));
 const enabled=await start(3354,{CUSTOMER_EMAILS_ENABLED:'true'});result=await enabled.request();assert.equal(result.data.configured,false);result=await enabled.request('POST',{requestId:randomUUID(),template:'firstSend'});assert.equal(result.status,400);assert.equal(messages.length,2);
 const invalidAuth=await start(3355,{SMTP_PASSWORD:'wrong-synthetic-password'});result=await invalidAuth.request('POST',{requestId:randomUUID(),template:'firstSend'});assert.equal(result.data.receipt.status,'rejected');assert.match(result.data.receipt.error,/credenziali/);assert.ok(!JSON.stringify(result.data).includes('wrong-synthetic-password'));assert.equal(messages.length,2);
 assert.ok([...settings.keys()].every(k=>k==='customer-email-templates:v1'||k.startsWith('customer-email-test:')));
 assert.ok(!app.getLogs().includes('synthetic-smtp-password'));
 console.log('PASS: real TLS SMTP, authentication, saved templates, forced test recipient, protected API, duplicate/concurrent request guard, sanitized errors and no customer delivery records.');
}finally{
 for(const child of children){child.kill();await once(child,'exit').catch(()=>{});}archive.close();smtp.close();await unlink(cert);await unlink(key);await unlink(config);await rmdir(temp);
}
