/** Nodemailer against an ephemeral TLS SMTP sink. No external recipient or account. */
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:tls';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import assert from 'node:assert/strict';
if(process.argv.includes('--worker')) {
 const { CredentialMailService }=await import('../../apps/api/dist/auth/credential-mail.service.js');
 await new CredentialMailService().send('recipient@example.invalid','123456','PASSWORD_RESET');
 process.exit(0);
}
const dir=await mkdtemp(resolve(tmpdir(),'loca-smtp189-'));
let server;const sockets=new Set();let body='';
try{
 const cert=resolve(dir,'cert.pem'),key=resolve(dir,'key.pem');
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1'],{stdio:'ignore'});
 server=createServer({key:await readFile(key),cert:await readFile(cert)},socket=>{
  sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.on('error',()=>{});
  socket.write('220 localhost isolated SMTP\r\n');let buffer='',data=false;
  socket.on('data',chunk=>{
   buffer+=chunk.toString();let end;
   while((end=buffer.indexOf('\r\n'))>=0){const line=buffer.slice(0,end);buffer=buffer.slice(end+2);
    if(data){if(line==='.') {data=false;socket.write('250 queued\r\n');}else body+=line+'\n';continue;}
    if(line.startsWith('EHLO'))socket.write('250-localhost\r\n250 AUTH PLAIN\r\n');
    else if(line.startsWith('AUTH PLAIN'))socket.write('235 authenticated\r\n');
    else if(line.startsWith('MAIL FROM:')||line.startsWith('RCPT TO:'))socket.write('250 OK\r\n');
    else if(line==='DATA'){data=true;socket.write('354 End with dot\r\n');}
    else if(line==='QUIT')socket.end('221 bye\r\n');else socket.write('250 OK\r\n');
   }
  });
 });
 await new Promise((yes,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',yes)});
 const code=await new Promise((yes,no)=>{
  const child=spawn(process.execPath,[fileURLToPath(import.meta.url),'--worker'],{env:{...process.env,NODE_ENV:'production',NODE_EXTRA_CA_CERTS:cert,SMTP_HOST:'127.0.0.1',SMTP_PORT:String(server.address().port),SMTP_SECURE:'true',SMTP_USER:'isolated-test',SMTP_PASSWORD:'isolated-test-only',SMTP_FROM:'LOCA <sender@example.invalid>'},stdio:['ignore','pipe','pipe']});
  let error='';child.stderr.on('data',chunk=>error+=chunk);child.on('error',no);child.on('exit',exit=>exit===0?yes(exit):no(new Error('Isolated SMTP worker failed: '+error)));
 });
 assert.equal(code,0);assert.match(body,/123456/);assert.match(body,/recipient@example.invalid/);
 console.log('PASS: Nodemailer delivered OTP through a verified TLS SMTP connection to the local sink only.');
}finally{
 for(const socket of sockets)socket.destroy();if(server?.listening)await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});
}
