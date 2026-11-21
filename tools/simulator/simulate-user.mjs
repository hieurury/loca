#!/usr/bin/env node
// External location publisher. Never creates, accepts or finishes a booking.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

export async function publishUserPosition(api, token, point) {
  const headers = {Authorization:`Bearer ${token}`, 'Content-Type':'application/json'};
  const response = await fetch(`${api}/connections`, {headers, signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Object.assign(new Error(`Không đọc được kết nối (${response.status})`), {status:response.status});
  const snapshot = await response.json();
  const requests = snapshot.requests.filter(r=>r.status==='ACCEPTED');
  if (requests.length && !snapshot.simulationEnabled) throw new Error('Server không cho phép vị trí mô phỏng');
  for (const request of requests) {
    const sent = await fetch(`${api}/connections/commands`, {
      method:'POST', headers:{...headers,'Idempotency-Key':randomUUID()},
      body:JSON.stringify({command:{type:'position',requestId:request.id,point,source:'simulation'}}),
      signal:AbortSignal.timeout(10000),
    });
    if (!sent.ok) throw Object.assign(new Error(`Không gửi được vị trí (${sent.status})`), {status:sent.status});
  }
  return requests.length;
}

async function main() {
  console.error('Dùng Giả lập thực tế trong Admin /simulation; không đăng nhập giả danh người dùng.');process.exitCode=1;return;

  const file = process.env.LOCA_SIMULATOR_ACCOUNT_FILE;
  if (!file) throw new Error('Cần LOCA_SIMULATOR_ACCOUNT_FILE ngoài Git');
  const accounts = JSON.parse(await readFile(file,'utf8'));
  const account = accounts.find(a=>a.id===(process.env.LOCA_SIMULATOR_ACTOR || 'customer'));
  if (!account) throw new Error('Không tìm thấy tài khoản được chọn');
  const point = {lat:Number(process.env.LOCA_SIMULATOR_LAT),lng:Number(process.env.LOCA_SIMULATOR_LNG)};
  if (!Number.isFinite(point.lat)||!Number.isFinite(point.lng)||Math.abs(point.lat)>90||Math.abs(point.lng)>180)
    throw new Error('Cần LOCA_SIMULATOR_LAT/LNG hợp lệ');
  const api = process.env.API_BASE || 'http://localhost:3000';
  let token, refreshToken;
  let stopping=false;
  process.on('SIGINT',()=>{stopping=true;});process.on('SIGTERM',()=>{stopping=true;});
  while (!stopping) {
    try {
      if (!token) {
        const login=await fetch(`${api}/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:account.email,password:account.password}),signal:AbortSignal.timeout(10000)});
        if (!login.ok) throw new Error(`Đăng nhập thất bại (${login.status})`);
        const data=await login.json();token=data.accessToken || data.token;refreshToken=data.refreshToken;
      }
      await publishUserPosition(api,token,point);
    } catch(error) {
      if (error.status===401) {
        const refresh=refreshToken && await fetch(`${api}/auth/refresh`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refreshToken}),signal:AbortSignal.timeout(10000)}).catch(()=>null);
        if (!refreshToken || refresh?.status===401) throw new Error('Phiên mô phỏng đã hết hiệu lực. Dừng phát vị trí.');
        if (refresh?.ok) { const data=await refresh.json();token=data.accessToken;refreshToken=data.refreshToken; }
      } else {
        console.error('Chưa phát được vị trí; sẽ thử lại.');
      }
    }
    await new Promise(resolve=>setTimeout(resolve,2500));
  }
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  main().catch(e=>{console.error(e.message);process.exitCode=1;});
