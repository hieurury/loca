/** Disposable Nest/Socket.IO acceptance. No .env, DB writes or account credentials. */
import {createRequire} from 'node:module';import {resolve} from 'node:path';import {randomBytes} from 'node:crypto';import assert from 'node:assert/strict';import {writeFileSync} from 'node:fs';
const root=resolve(import.meta.dirname,'../..'),require=createRequire(resolve(root,'apps/api/package.json'));require('reflect-metadata');
const {Module}=require('@nestjs/common'),{NestFactory}=require('@nestjs/core'),{JwtService}=require('@nestjs/jwt'),{DataSource}=require('typeorm');
const {io}=createRequire(resolve(root,'apps/web/package.json'))('socket.io-client');
const {ConnectionUpdatesGateway}=await import(resolve(root,'apps/api/dist/connections/connection-updates.gateway.js'));
const {JwtStrategy}=await import(resolve(root,'apps/api/dist/auth/strategies/jwt.strategy.js'));
const jwt=new JwtService({secret:randomBytes(32).toString('hex')});
class Harness{};Module({providers:[ConnectionUpdatesGateway,{provide:JwtService,useValue:jwt},{provide:JwtStrategy,useValue:{validate:async payload=>{if(payload.sub==='revoked')throw Error();return{id:payload.sub}}}},{provide:DataSource,useValue:{query:async()=>[{customer_id:'customer',provider_id:'provider'}]}}]})(Harness);
let app,clients=[];try{
 app=await NestFactory.create(Harness,{logger:false});await app.listen(0,'127.0.0.1');const base=await app.getUrl();
 const connect=(actor)=>new Promise((resolve,reject)=>{const socket=io(`${base}/service-connections`,{auth:{token:jwt.sign({sub:actor},{expiresIn:'30s'})},transports:['websocket'],reconnection:false,timeout:2000});clients.push(socket);socket.once('connect',()=>resolve(socket));socket.once('connect_error',reject)});
 const [customer,provider,outsider]=await Promise.all(['customer','provider','outsider'].map(connect));
 // Wait for the server-side credential validation/room join, not just transport handshake.
 const namespace=app.get(ConnectionUpdatesGateway).server;
 for(let i=0;i<100;i++){if(['customer','provider','outsider'].every(actor=>namespace.adapter.rooms.has(`actor:${actor}`)))break;await new Promise(r=>setTimeout(r,10));}
 let leaked=false;outsider.on('service-connections:changed',()=>leaked=true);
 const receive=s=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('No participant invalidation')),2000);s.once('service-connections:changed',body=>{clearTimeout(timer);resolve(body)})});
 const a=receive(customer),b=receive(provider);await app.get(ConnectionUpdatesGateway).changed('session193');assert.deepEqual(await a,{sessionId:'session193'});assert.deepEqual(await b,{sessionId:'session193'});await new Promise(r=>setTimeout(r,75));assert.equal(leaked,false);
 const revoked=await new Promise(resolve=>{const s=io(`${base}/service-connections`,{auth:{token:jwt.sign({sub:'revoked'},{expiresIn:'30s'})},transports:['websocket'],reconnection:false,timeout:2000});clients.push(s);s.on('disconnect',()=>resolve(true));s.on('connect_error',()=>resolve(true));setTimeout(()=>resolve(false),2200).unref()});assert(revoked);
 writeFileSync(resolve(root,'docs/reviews/chat-193/realtime-acceptance.json'),JSON.stringify({scope:'isolated-socket-193',participantInvalidation:true,outsiderExcluded:true,revokedCredentialRejected:true,bodyContainsOnlySessionId:true,realNestAndSocketIO:true,noDatabaseWrites:true},null,2));
 console.log('PASS isolated realtime: participant delivery, outsider isolation, revoked credentials, metadata-only events');
}finally{clients.forEach(s=>s.disconnect());if(app)await app.close()}
