import{test}from'node:test';import assert from'node:assert/strict';import{createControlServer}from'./server.mjs';
test('retired controller never exposes actor state or accepts independent mutations',async()=>{
 const port=24000+Math.floor(Math.random()*10000),server=createControlServer(null,{port});await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));
 try{const base='http://127.0.0.1:'+port;
  for(const method of ['GET','POST'])for(const path of ['/api/state','/api/actors/actor-02/position','/api/report']){
   const r=await fetch(base+path,{method,headers:{Origin:base,'Content-Type':'application/json'},...(method==='POST'?{body:'{"lat":10,"lng":105}'}:{})});assert.equal(r.status,410);const d=await r.json();assert.equal(d.adminPath,'/simulation');assert.equal(d.actors,undefined);
  }
 }finally{await new Promise(resolve=>server.close(resolve));}
});
