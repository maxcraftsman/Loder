const test=require('node:test');const assert=require('node:assert/strict');const http=require('node:http');
test('health and static resource cache contracts',async()=>{
 const {server}=require('../server');await new Promise(resolve=>server.listening?resolve():server.once('listening',resolve));const port=server.address().port;
 const request=(url,headers={})=>new Promise((resolve,reject)=>http.get({hostname:'127.0.0.1',port,path:url,headers},res=>{let body='';res.on('data',c=>body+=c);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));}).on('error',reject));
 try{
  const health=await request('/health');assert.equal(health.status,200);assert.equal(JSON.parse(health.body).ok,true);assert.equal(health.headers['cache-control'],'no-store');
  const html=await request('/');assert.match(html.body,/name="loder-material-revision" content="[a-f0-9]{64}"/);assert.match(html.body,/name="loder-sound-revision" content="[a-f0-9]{64}"/);
  for(const url of ['/','/style.css','/client.js','/vendor/three.module.js','/vendor/loaders/GLTFLoader.js','/vendor/loaders/DRACOLoader.js','/vendor/utils/BufferGeometryUtils.js','/vendor/libs/draco/draco_decoder.js','/vendor/libs/draco/draco_wasm_wrapper.js','/vendor/libs/draco/draco_decoder.wasm']){
   const first=await request(url);assert.equal(first.status,200);assert.equal(first.headers['cache-control'],'public, no-cache');assert.ok(first.headers.etag);
   const second=await request(url,{'If-None-Match':first.headers.etag});assert.equal(second.status,304);assert.equal(second.body,'');
   const changed=await request(url,{'If-None-Match':'"old-version"'});assert.equal(changed.status,200);
  }
  const model=await request('/models/output.glb');assert.equal(model.status,200);assert.equal(model.headers['content-type'],'model/gltf-binary');assert.equal(Number(model.headers['content-length']),1633840);assert.equal(model.body.slice(0,4),'glTF');
  const draco=await request('/vendor/libs/draco/draco_decoder.wasm');assert.equal(draco.status,200);assert.equal(draco.headers['content-type'],'application/wasm');
 }finally{await new Promise(resolve=>server.close(resolve))}
});
