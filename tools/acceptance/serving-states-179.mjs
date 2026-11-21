import fs from 'node:fs/promises';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const base='http://localhost:3000',accounts=JSON.parse(await fs.readFile('/home/hieurury/.local/share/loca-acceptance-accounts/task165/accounts.json','utf8')).accounts;
const customer=accounts.find(a=>a.label==='Khách hàng'),food=accounts.find(a=>a.label==='Tiệm trái cây tươi 68'),travel=accounts.find(a=>a.label==='Xích lô chú tư');
async function request(path,{token,method='GET',body,allowError=false}={}){const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json','Idempotency-Key':randomUUID(),...(token?{Authorization:'Bearer '+token}:{}),...(path.includes('nearby')?{Accept:'application/geo+json'}:{})},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok){if(allowError)return{httpStatus:r.status};throw Error(`${method} ${path.split('?')[0]}: ${r.status}`)}return r.json()}
async function login(account){return(await request('/auth/login',{method:'POST',body:{email:account.email,password:account.password}})).accessToken}
const ct=await login(customer),ft=await login(food),tt=await login(travel),foodPath='/services/'+food.serviceId,travelPath='/services/'+travel.serviceId;
const oldFood=await request(foodPath,{token:ft}),oldTravel=await request(travelPath,{token:tt});
const set=(path,token,status)=>request(path+'/operating-status',{token,method:'PATCH',body:{status}});
const command=(token,command)=>request('/connections/commands',{token,method:'POST',body:{command}});
const map=()=>request('/services/nearby?lat=10.03&lng=105.77&radius=50&limit=100');
let id;const receipt={};
try{
 const snapshot=await request('/connections',{token:ct});const category=snapshot.requestCategories.find(c=>c.slug==='an-uong');
 const created=await command(ct,{type:'create',categoryId:category.id,pickup:{lat:Number(oldFood.latitude),lng:Number(oldFood.longitude)},requirement:'Nghiệm thu trạng thái179: quán đông, khách chờ',durationSeconds:600});id=created.id;
 await set(foodPath,ft,'PAUSED');const pausedMap=await map();assert(pausedMap.features.some(f=>f.id===food.serviceId&&f.properties.operatingStatus==='PAUSED'));
 const pausedOffer=await request('/connections/commands',{token:ft,method:'POST',body:{command:{type:'offer',requestId:id,serviceId:food.serviceId,radarKm:3}},allowError:true});assert([403,409].includes(pausedOffer.httpStatus));receipt.pausedVisibleButOfferBlocked=true;
 await set(foodPath,ft,'BUSY');const busySnapshot=await request('/connections',{token:ft});assert(busySnapshot.services.find(s=>s.id===food.serviceId).publicRequestAvailable);
 const offer=await command(ft,{type:'offer',requestId:id,serviceId:food.serviceId,radarKm:3});await command(ct,{type:'select',offerId:offer.id});receipt.crowdedFoodOfferSelected=true;
 await set(foodPath,ft,'PAUSED');await command(ct,{type:'confirm',requestId:id});await command(ft,{type:'confirm',requestId:id});
 const ended=await request('/connections',{token:ft});assert.equal(ended.requests.find(r=>r.id===id).status,'COMPLETED');assert.equal((await request(foodPath,{token:ft})).operatingStatus,'PAUSED');receipt.pausedPreservesAcceptedCompletion=true;
 await set(travelPath,tt,'BUSY');assert((await map()).features.some(f=>f.id===travel.serviceId));const busyTravel=await request('/connections',{token:tt});assert(!busyTravel.services.find(s=>s.id===travel.serviceId).publicRequestAvailable);receipt.busyTravelVisibleButNotAccepting=true;
 await set(travelPath,tt,'AVAILABLE');const readyTravel=await request('/connections',{token:tt});assert(readyTravel.services.find(s=>s.id===travel.serviceId).publicRequestAvailable);receipt.travelReadyAccepting=true;
 receipt.requestId=id;receipt.status='COMPLETED';
}finally{
 if(id){const s=await request('/connections',{token:ct});const r=s.requests.find(r=>r.id===id);if(r&&['PENDING_OFFERS','PENDING_ACCEPTANCE','ACCEPTED'].includes(r.status))await command(ct,{type:'cancel',requestId:id,expectedStatus:r.status,reason:'Kết thúc nghiệm thu179'});}
 await set(foodPath,ft,oldFood.isActive?(oldFood.operatingStatus==='OFFLINE'?'AVAILABLE':oldFood.operatingStatus):'OFFLINE');
 await set(travelPath,tt,oldTravel.isActive?(oldTravel.operatingStatus==='OFFLINE'?'AVAILABLE':oldTravel.operatingStatus):'OFFLINE');
}
receipt.checkedAt=new Date().toISOString();await fs.writeFile('docs/reviews/unified-simulator-179/states-receipt.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
