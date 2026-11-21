#!/usr/bin/env node
// Read-only visual preview from the user's sanitized account plan. Never authenticates or writes.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createControlServer} from './server.mjs';
const plan=JSON.parse(readFileSync(resolve(import.meta.dirname,'../../../docs/reviews/test-workspace-159/account-plan.json'),'utf8'));
const actors=plan.accounts.filter(a=>a.kind!=='admin').map(a=>({...a,status:'idle',speedKmh:25,position:a.waypoints[0],routeCoordinates:[],progress:0,updates:0,lastUpdated:null,error:'',dwellRemainingSeconds:0}));
const engine={apiBaseUrl:'http://127.0.0.1:3157',state:()=>({apiBaseUrl:'http://127.0.0.1:3157',readonly:true,actors}),mapConfig:async()=>{throw Error('Bản xem trước chưa nạp cấu hình bản đồ');},action:async()=>{throw Error('Bản xem trước không phát vị trí');},speed:()=>{throw Error('Bản xem trước chỉ đọc');}};
const server=createControlServer(engine,{port:5191});server.listen(5191,'127.0.0.1',()=>console.log('Read-only LOCA preview http://127.0.0.1:5191; no credentials, no position writes.'));
process.on('SIGTERM',()=>server.close());process.on('SIGINT',()=>server.close());
