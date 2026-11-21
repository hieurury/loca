#!/usr/bin/env node
/** Retired compatibility surface. No independent simulator mutation or credential loading. */
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
export function createControlServer(_engine,{port=5190}={}) {
  const hosts=new Set([`127.0.0.1:${port}`,`localhost:${port}`]);
  return createServer((request,response)=>{
    response.writeHead(hosts.has(request.headers.host)?410:403,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    response.end(JSON.stringify({error:'Bộ giả lập độc lập đã ngừng. Đăng nhập ADMIN trong ứng dụng quản trị và mở /simulation.',adminPath:'/simulation'}));
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.error('Dùng ứng dụng Admin → Giả lập thực tế (/simulation). Cần đăng nhập ADMIN; không dùng credential owner.');process.exitCode=1;
}
