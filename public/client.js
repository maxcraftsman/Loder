import * as THREE from '/vendor/three.module.js';
import { SnapshotBuffer } from './interpolation.mjs';
import { createStairwell, visualPosition } from './stairs.js';
import { applyWorldMaterials, meterUV } from './materials.js';
import { createActor, createMonsterActor, animateActor } from './actors.js';
import { GLTFLoader } from '/vendor/loaders/GLTFLoader.js';
import { DRACOLoader } from '/vendor/loaders/DRACOLoader.js';
import { openResourceCache, cachedResource, readAssetRevision } from './resource-cache.mjs';
import { prepareSoundBank, validSoundBank, createSoundscape, createSoundDirector, acousticGain } from './soundscape.mjs';
import { createMouseLook } from './mouse-look.mjs';
import { createKeyboard } from './keyboard.mjs';
import { prefersTouch,createTouchInput,bindTouchControls,touchLook,mobileRenderScale } from './touch-controls.mjs';
import { createShortcutLock } from './shortcut-lock.mjs';
import { createOtherworldSky, updateOtherworldSky, skyBlend } from './sky.mjs';

export async function prepareGame(report=async()=>{}){
let resourcesReady=false;
await report(47,'Инициализация WebGL…');
const canvas=document.querySelector('#world');
const renderOptions=new URLSearchParams(location.search),mobile=prefersTouch(renderOptions),qualityProfiles={low:{antialias:false,shadow:512,shadowInterval:100},medium:{antialias:false,shadow:1024,shadowInterval:50},high:{antialias:true,shadow:2048,shadowInterval:33}},profileName=Object.hasOwn(qualityProfiles,renderOptions.get('graphics'))?renderOptions.get('graphics'):(mobile?'low':'medium'),graphicsProfile=qualityProfiles[profileName],shadowMapSize=Math.max(256,Math.min(4096,Number(renderOptions.get('shadow'))||graphicsProfile.shadow)),renderer=new THREE.WebGLRenderer({canvas,antialias:renderOptions.has('aa')?renderOptions.get('aa')==='1':graphicsProfile.antialias,powerPreference:'high-performance'});
renderer.setPixelRatio(1);renderer.shadowMap.enabled=renderOptions.has('shadows')?renderOptions.get('shadows')!=='0':!(mobile&&profileName==='low');renderer.shadowMap.autoUpdate=false;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;
document.body.classList.toggle('touch-mode',mobile);
document.querySelector('#touch-menu-tip').hidden=!mobile;
if(mobile)document.querySelector('#protected-play').checked=false;
await report(48,'Подготовка космического неба…');
const scene=new THREE.Scene();scene.background=new THREE.Color(0x170d21);scene.fog=new THREE.FogExp2(0x21152b,.023);
const otherworldSky=createOtherworldSky(THREE,profileName);scene.add(otherworldSky);
const camera=new THREE.PerspectiveCamera(74,1,.08,100);camera.rotation.order='YXZ';
const hemi=new THREE.HemisphereLight(0xa0b2b7,0x3b423a,.85);scene.add(hemi);
const moon=new THREE.DirectionalLight(0xa7b8c1,1.65);moon.position.set(8,24,20);moon.target.position.set(20,0,15);moon.castShadow=true;moon.shadow.mapSize.set(shadowMapSize,shadowMapSize);moon.shadow.camera.left=-24;moon.shadow.camera.right=24;moon.shadow.camera.top=24;moon.shadow.camera.bottom=-24;moon.shadow.camera.near=.1;moon.shadow.camera.far=80;moon.shadow.camera.updateProjectionMatrix();moon.shadow.bias=-.00015;moon.shadow.normalBias=.025;moon.shadow.radius=3;scene.add(moon,moon.target);
// The flashlight follows the camera every frame; its shadow camera caused temporal shadow popping.
const flashlight=new THREE.SpotLight(0xe3ebec,80,23,Math.PI/5.5,.82,1.45);flashlight.castShadow=false;scene.add(flashlight);scene.add(flashlight.target);
const indoorLight=new THREE.PointLight(0xc4d5bd,19,13,2);indoorLight.position.set(25,2.7,10);scene.add(indoorLight);
const skyIndoorHemi=new THREE.Color(0xa0b2b7),skyOutdoorHemi=new THREE.Color(0xa898c4),skyIndoorMoon=new THREE.Color(0xa7b8c1),skyOutdoorMoon=new THREE.Color(0xba9bdb),skyIndoorFog=new THREE.Color(0x151b1c),skyOutdoorFog=new THREE.Color(0x281335),skyBasementFog=new THREE.Color(0x101416);let exteriorTint=0;
const mats={grass:new THREE.MeshStandardMaterial({color:0x303e34,roughness:1}),ground:new THREE.MeshStandardMaterial({color:0x302d27,roughness:.93}),wall:new THREE.MeshStandardMaterial({color:0x5a5146,roughness:.95}),inner:new THREE.MeshStandardMaterial({color:0x45423a,roughness:.92}),ceiling:new THREE.MeshStandardMaterial({color:0x4c534e,roughness:.96}),plate:new THREE.MeshStandardMaterial({color:0x515952,roughness:.85,metalness:.45}),wood:new THREE.MeshStandardMaterial({color:0x49372a,roughness:.86}),metal:new THREE.MeshStandardMaterial({color:0x444a47,metalness:.65,roughness:.55}),board:new THREE.MeshStandardMaterial({color:0x79583a,roughness:.9}),stone:new THREE.MeshStandardMaterial({color:0x54554d,roughness:.92}),cloth:new THREE.MeshStandardMaterial({color:0x252a27,roughness:.9}),item:new THREE.MeshStandardMaterial({color:0xc4a96e,emissive:0x38230c,roughness:.5}),monster:new THREE.MeshStandardMaterial({color:0x171818,roughness:.6}),red:new THREE.MeshStandardMaterial({color:0xc63024,emissive:0x78120d,emissiveIntensity:2}),goldGlow:new THREE.MeshStandardMaterial({color:0x9b7938,emissive:0xa57925,emissiveIntensity:1.5})};
await report(49,'Проверка кэша ресурсов…');
const resourceCache=await openResourceCache();
await report(50,'Подготовка текстур…');
await applyWorldMaterials(THREE,mats,profileName,renderer.capabilities.getMaxAnisotropy(),(done,total,name,hit)=>report(50+done/total*25,(hit?'Текстуры из кэша: ':'Генерация текстур: ')+done+' / '+total),resourceCache,readAssetRevision('material'));
const zoneA=new THREE.Group(),zoneB=new THREE.Group(),zoneC=new THREE.Group(),zoneD=new THREE.Group();scene.add(zoneA,zoneB,zoneC,zoneD);const staticMeshes=new Map([[zoneA,[]],[zoneB,[]],[zoneC,[]],[zoneD,[]]]),zoneGroups={GROUND:zoneA,BASEMENT:zoneB,UPPER:zoneC,ATTIC:zoneD},ITEM_TYPES=['doll','mirror','candle','book'],raycastHits=[],aimCenter=new THREE.Vector2(0,0),boxGeometries=new Map(),cylinderGeometries=new Map(),bushGeometry=new THREE.IcosahedronGeometry(1,1),bushMaterials=[0x263a2e,0x304333,0x374435].map(color=>new THREE.MeshStandardMaterial({color,roughness:1})),cocoonWireMaterial=new THREE.MeshStandardMaterial({color:0x77766c,metalness:.7,roughness:.38});const keyboard=createKeyboard(),touchInput=createTouchInput();let touchBindings=null;let nextShadowRefresh=0,activeEnvironment=null;let gameState=null,myId=null,myRole='engineer',gameMode='solo',socket=null,locked=false,yaw=0,pitch=0,keys={},leftMouse=false,lastSend=0,aimInfo='';
const diagnosticsEnabled=renderOptions.get('debug')==='1',benchmarkMode=renderOptions.get('benchmark')==='1',diagnosticPanel=document.querySelector('#diagnostics'),frameSamples=[],syncSamples=[],messageTimes=[],gpuPendingQueries=[],gpuFrameTimes=[];let previousFrame=0,lastDiagnosticUpdate=0,raycastCount=0,lastRaycastCount=0,lastResourceScan=0,benchmarkInitialized=false,gpuTimerExtension=null,lastRaycastAt=0;
if(diagnosticsEnabled)diagnosticPanel.classList.remove('hidden');
if(renderOptions.has('aa')||renderOptions.has('shadows')||renderOptions.has('shadow')||renderOptions.has('graphics'))console.info(`[graphics] profile=${renderOptions.get('graphics')||'custom'} antialias=${renderOptions.has('aa')?renderOptions.get('aa')==='1':graphicsProfile.antialias} shadows=${renderer.shadowMap.enabled} shadowMap=${shadowMapSize} DPR=${renderer.getPixelRatio()}`);
function updateDiagnostics(now){if(!diagnosticsEnabled)return;if(previousFrame){frameSamples.push(now-previousFrame);if(frameSamples.length>120)frameSamples.shift()}previousFrame=now;if(now-lastDiagnosticUpdate<250)return;lastDiagnosticUpdate=now;const sorted=[...frameSamples].sort((a,b)=>a-b),average=frameSamples.length?frameSamples.reduce((sum,value)=>sum+value,0)/frameSamples.length:0,syncAverage=syncSamples.length?syncSamples.reduce((sum,value)=>sum+value,0)/syncSamples.length:0;syncSamples.length=0;setText('#diag-fps',`FPS ${average?Math.round(1000/average):0}`);setText('#diag-frame',`FRAME ${average.toFixed(1)} ms`);setText('#diag-p95',`P95 ${(sorted[Math.ceil(sorted.length*.95)-1]||0).toFixed(1)} ms`);setText('#diag-cpu',`SYNC ${syncAverage.toFixed(2)} ms`);setText('#diag-raycasts',`RAY ${lastRaycastAt?((raycastCount-lastRaycastCount)*1000/(now-lastRaycastAt)).toFixed(1):0}/s`);lastRaycastCount=raycastCount;lastRaycastAt=now;setText('#diag-ws',`WS ${messageTimes.filter(time=>now-time<1000).length}/s`);setText('#diag-calls',`CALLS ${renderer.info.render.calls}`);setText('#diag-triangles',`TRIS ${renderer.info.render.triangles}`);setText('#diag-geometries',`GEO ${renderer.info.memory.geometries}`);setText('#diag-textures',`TEX ${renderer.info.memory.textures}`);if(now-lastResourceScan>2000){lastResourceScan=now;const materials=new Set();scene.traverse(object=>{if(object.material)for(const material of Array.isArray(object.material)?object.material:[object.material])materials.add(material)});setText('#diag-materials',`MAT ${materials.size}`)}}
function setText(selector,value){const element=typeof selector==='string'?document.querySelector(selector):selector,text=mobile&&['#feed','#interaction','#rescue-text'].includes(selector)?String(value).replaceAll('УДЕРЖИВАЙТЕ E','УДЕРЖИВАЙТЕ ДЕЙСТВИЕ').replaceAll('удерживайте E','удерживайте действие').replaceAll('нажмите E','нажмите «ДЕЙСТВИЕ»').replaceAll('E · ВЗЯТЬ','ДЕЙСТВИЕ · ВЗЯТЬ').replaceAll('ЛКМ','ИНСТРУМЕНТ'):String(value);if(element.textContent!==text)element.textContent=text}
function startBenchmark(){if(!benchmarkMode||benchmarkInitialized)return;const fixture={room:'BENCH01',mode:'coop',playersOnline:2,status:'WAITING',elapsed:0,players:[{id:'benchmark-local',role:'engineer',x:15,z:13,yaw:.35,pitch:-.08,state:'FREE',bot:false,inventory:[],cocoonTimer:40,rescue:0,rescueProgress:0,rescueTarget:null,recorderCooldown:0,invulnerable:0,speedBoost:0},{id:'benchmark-partner',role:'scout',x:18,z:13,yaw:0,pitch:0,state:'FREE',bot:false,inventory:[],cocoonTimer:40,rescue:0,rescueProgress:0,rescueTarget:null,recorderCooldown:0,invulnerable:0,speedBoost:0}],monster:{x:8,z:9,yaw:0,state:'PATROL'},items:[{type:'doll',x:14,y:.14,z:12},{type:'mirror',x:16,y:.14,z:12},{type:'candle',x:17,y:.14,z:14},{type:'book',x:12,y:.14,z:15}],windows:[{id:'north',x:13,z:6,hp:2,repairProgress:0,breakProgress:0},{id:'east',x:32,z:10.5,hp:1,repairProgress:0,breakProgress:0},{id:'south',x:25,z:24,hp:0,repairProgress:0,breakProgress:0},{id:'west',x:8,z:19.5,hp:2,repairProgress:0,breakProgress:0}],ritual:{duration:10,state:'LOCKED',progress:0,crisis:0,slots:[]},pings:[]};myId='benchmark-local';myRole='engineer';gameMode='coop';syncState(fixture);camera.position.set(15,1.62,13);camera.rotation.set(-.08,.35,0,'YXZ');benchmarkInitialized=true;if(diagnosticsEnabled)diagnosticPanel.classList.remove('hidden');window.__benchmarkStats=()=>{let lights=0,shadowLights=0;scene.traverse(o=>{if(o.isLight){lights++;if(o.castShadow)shadowLights++}});const materialSet=new Set();scene.traverse(o=>{if(o.material)for(const material of Array.isArray(o.material)?o.material:[o.material])materialSet.add(material)});const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');window.gpuFrameTimes=gpuFrameTimes;return{width:canvas.width,height:canvas.height,dpr:renderer.getPixelRatio(),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,materials:materialSet.size,lights,shadowLights,shadowEnabled:renderer.shadowMap.enabled,antialias:renderOptions.has('aa')?renderOptions.get('aa')==='1':graphicsProfile.antialias,shadowMapSize,webgl:gl.getParameter(gl.VERSION),gpuRenderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unavailable',gpuVendor:ext?gl.getParameter(ext.UNMASKED_VENDOR_WEBGL):'unavailable',gpuTimerQuery:!!(gpuTimerExtension=gl.getExtension('EXT_disjoint_timer_query_webgl2')),jsHeap:performance.memory?.usedJSHeapSize??null}};window.dispatchEvent(new CustomEvent('benchmark-ready'))}
function belongsTo(object,group){for(let current=object;current;current=current.parent)if(current===group)return true;return false}
function box(group,x,y,z,sx,sy,sz,material,cast=true,receive=true,track=true){const architectural=material===mats.wall||material===mats.inner||material===mats.ground||material===mats.grass||material===mats.stone||material===mats.ceiling||material===mats.plate;const uvOffset=n=>((n%4)+4)%4;const ox=architectural?uvOffset(x):0,oy=architectural?uvOffset(y):0,oz=architectural?uvOffset(z):0;const key=`${sx},${sy},${sz},${ox},${oy},${oz}`;let geometry=boxGeometries.get(key);if(!geometry){geometry=meterUV(new THREE.BoxGeometry(sx,sy,sz),ox,oy,oz);boxGeometries.set(key,geometry)}const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.castShadow=cast;mesh.receiveShadow=receive;group.add(mesh);if(track)staticMeshes.get(group)?.push(mesh);return mesh}
function cylinder(group,x,y,z,r1,r2,h,material,segments=12){const key=`${r1},${r2},${h},${segments}`;let geometry=cylinderGeometries.get(key);if(!geometry){geometry=new THREE.CylinderGeometry(r1,r2,h,segments);cylinderGeometries.set(key,geometry)}const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh}
function floor(group,x,z,sx,sz,material,y=-.13){return box(group,x,y,z,sx,.25,sz,material,false,true)}
const layoutResponse=await fetch('/house-layout.json');
if(!layoutResponse.ok)throw new Error('House layout unavailable');
const houseLayout=await layoutResponse.json();
function layoutWalls(group,rects,height){for(const [x1,x2,z1,z2] of rects)box(group,(x1+x2)/2,height/2,(z1+z2)/2,x2-x1,height,z2-z1,mats.inner)}
function slabWithOpening(group,x1,x2,z1,z2,hole,y,mat){const [a,b,c,d]=hole;for(const [l,r,t,u] of [[x1,a,z1,z2],[b,x2,z1,z2],[a,b,z1,c],[a,b,d,z2]])if(r>l&&u>t)floor(group,(l+r)/2,(t+u)/2,r-l,u-t,mat,y)}
function buildWorldA(){
  // Shaft through both overlapping ground-floor surfaces, aligned with the stair flight.
  floor(zoneA,11.5,15,23,30,mats.grass);floor(zoneA,35,15,10,30,mats.grass);
  floor(zoneA,26.5,2.5,7,5,mats.grass);floor(zoneA,23.5,19.5,1,21,mats.grass);floor(zoneA,29.125,19.5,1.75,21,mats.grass);floor(zoneA,26.125,14.95,4.25,11.9,mats.grass);floor(zoneA,26.125,26.55,4.25,6.9,mats.grass);
  floor(zoneA,26.5,5.45,7,.9,mats.grass);floor(zoneA,26.5,8.55,7,.9,mats.grass);
  floor(zoneA,15.5,15,15,18,mats.ground,-.1);floor(zoneA,31,15,2,18,mats.ground,-.1);
  floor(zoneA,23.5,16.5,1,15,mats.ground,-.1);floor(zoneA,29.125,16.5,1.75,15,mats.ground,-.1);floor(zoneA,26.125,14.95,4.25,11.9,mats.ground,-.1);floor(zoneA,26.125,23.55,4.25,.9,mats.ground,-.1);
  floor(zoneA,26.5,8.55,7,.9,mats.ground,-.1);
  // Solid perimeter fence and corner posts.
  box(zoneA,20,1.5,0,40,3,.35,mats.wood);box(zoneA,20,1.5,30,40,3,.35,mats.wood);box(zoneA,0,1.5,15,.35,3,30,mats.wood);box(zoneA,40,1.5,15,.35,3,30,mats.wood);
  for(let x=0;x<=40;x+=4){box(zoneA,x,1.5,0,.18,3,.18,mats.wood);box(zoneA,x,1.5,30,.18,3,.18,mats.wood)}for(let z=0;z<=30;z+=4){box(zoneA,0,1.5,z,.18,3,.18,mats.wood);box(zoneA,40,1.5,z,.18,3,.18,mats.wood)}
  // Building floor and broken-up exterior walls leave proper windows and a front entry.
  const wallH=3.2,th=.5;
  const wallX=(x,z1,z2,mat=mats.wall)=>box(zoneA,x,wallH/2,z1+(z2-z1)/2,th,wallH,z2-z1,mat);
  const wallZ=(z,x1,x2,mat=mats.wall)=>box(zoneA,x1+(x2-x1)/2,wallH/2,z,x2-x1,wallH,th,mat);
  // west facade: opening for west window at z 18.75..20.25
  wallX(8,6,18.75);wallX(8,20.25,24);
  // east facade: east window at z 9.75..11.25
  wallX(32,6,9.75);wallX(32,11.25,24);
  // north facade: main entry and north window openings
  wallZ(6,8,12.25);wallZ(6,13.75,15.25);wallZ(6,16.75,18);wallZ(6,18,32);
  // south facade: south window opening
  wallZ(24,8,24.25);wallZ(24,25.75,32);
  // inner room walls: openings are left at doors
  wallX(18,6,9.25,mats.inner);wallX(18,10.75,18.25,mats.inner);wallX(18,19.75,24,mats.inner);
  wallZ(15,8,12.25,mats.inner);wallZ(15,13.75,24.25,mats.inner);wallZ(15,25.75,32,mats.inner);
  // Roof and doorway lintels.
  slabWithOpening(zoneA,7.8,32.2,5.8,24.2,[23.5,29.5,20.7,23.3],3.32,mats.ceiling);
  layoutWalls(zoneA,houseLayout.ground.walls,3.2);
  for(const [x,z,axis] of [[18,10,'x'],[18,19,'x'],[13,15,'z'],[25,15,'z']])box(zoneA,x,2.73,z,axis==='x'?.5:1.5,.98,axis==='x'?1.5:.5,mats.inner);
  // upper window lintels and sills; the interactive window mesh is added dynamically.
  for(const w of [{x:13,z:6,axis:'z'},{x:32,z:10.5,axis:'x'},{x:25,z:24,axis:'z'},{x:8,z:19.5,axis:'x'}]){
    if(w.axis==='z'){box(zoneA,w.x,2.65,w.z,1.55,.95,.55,mats.wall);box(zoneA,w.x,.38,w.z,1.55,.76,.55,mats.wall)}else{box(zoneA,w.x,2.65,w.z,.55,.95,1.55,mats.wall);box(zoneA,w.x,.38,w.z,.55,.76,1.55,mats.wall)}
  }
  // pump room squeaky floor plates, racks, shelves and closets.
  box(zoneA,25,.055,10.5,6,.035,3,mats.plate,false);
  for(const [x,z] of [[10,22],[30.8,17.2]]){box(zoneA,x,1.1,z,1.7,2.2,1.1,mats.wood);box(zoneA,x,2.25,z,1.8,.1,1.2,mats.metal);for(const dx of [-.43,.43]){box(zoneA,x+dx,1.12,z-.565,.81,2.04,.035,mats.board,false,true,false);box(zoneA,x+dx*.32,1.18,z-.61,.07,.23,.065,mats.metal,false,true,false)}}
  for(const [x,z] of [[11,9],[15,12],[21,8],[29,12],[11,19],[15,21],[21,18],[29,20]]){for(const dx of [-.62,.62])for(const dz of [-.36,.36]){const leg=box(zoneA,x+dx,.44,z+dz,.09,.88,.09,mats.metal);leg.userData.raycastIgnore=true}const brace=box(zoneA,x,.21,z,1.27,.065,.08,mats.wood);brace.userData.raycastIgnore=true;const tabletop=box(zoneA,x,.93,z,1.45,.08,.95,mats.wood);tabletop.userData.raycastIgnore=true}
  // Overhead utility fixtures, without changing walkable routes.
  for(const [x,z] of [[9,16],[17,23],[19,16],[31,23]])box(zoneA,x,2.87,z,.55,.10,.4,mats.metal,false,true,false);
  // 3D bushes.
  for(const [x,z] of [[4,4],[36,4],[4,26],[36,26]]){const bush=new THREE.Group();bush.position.set(x,0,z);zoneA.add(bush);const instances=bushMaterials.map((material,index)=>{const mesh=new THREE.InstancedMesh(bushGeometry,material,index===0?3:2);mesh.castShadow=true;mesh.receiveShadow=true;bush.add(mesh);return mesh}),instanceCounts=[0,0,0],dummy=new THREE.Object3D();for(let i=0;i<7;i++){const group=i%3,leafSize=.55+Math.random()*.3;dummy.position.set((Math.random()-.5)*1.2,.45+Math.random()*.55,(Math.random()-.5)*1.2);dummy.scale.setScalar(leafSize);dummy.updateMatrix();instances[group].setMatrixAt(instanceCounts[group]++,dummy.matrix)}for(const mesh of instances){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere()}}
  // exterior door frame at main entry
  box(zoneA,15.15,1.1,6,.22,2.2,.25,mats.wood);box(zoneA,16.85,1.1,6,.22,2.2,.25,mats.wood);box(zoneA,16,2.76,6,1.5,.88,.5,mats.wall);
}
function buildWorldB(){
  // The basement landing remains a continuous walking floor; the shaft is only upstairs.
  floor(zoneB,108,8,16,16,mats.stone);
  // basement perimeter walls
  box(zoneB,108,1.3,0,16,2.6,.35,mats.wall);box(zoneB,108,1.3,16,16,2.6,.35,mats.wall);box(zoneB,100,1.3,8,.35,2.6,16,mats.wall);box(zoneB,116,1.3,8,.35,2.6,16,mats.wall);
  box(zoneB,104.45,2.50,8,8.9,.18,16,mats.ceiling);box(zoneB,115.05,2.50,8,1.9,.18,16,mats.ceiling);
  box(zoneB,111.5,2.50,2.95,5.2,.18,5.9,mats.ceiling);box(zoneB,111.5,2.50,12.05,5.2,.18,7.9,mats.ceiling);
  for(const [x,z] of [[104,4],[112,4],[104,12],[112,12]])box(zoneB,x,1.3,z,1,2.6,1,mats.stone);
  layoutWalls(zoneB,houseLayout.basement.walls,2.6);
  // pentagram inlay, circle and five-point star
  const circle=new THREE.Mesh(new THREE.TorusGeometry(1.48,.045,8,80),mats.goldGlow);circle.rotation.x=Math.PI/2;circle.position.set(108,.03,11);zoneB.add(circle);
  const starPts=[];for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?0.67:1.25;starPts.push(new THREE.Vector3(108+Math.cos(a)*r,.045,11+Math.sin(a)*r))}const starGeom=new THREE.BufferGeometry().setFromPoints([...starPts,starPts[0]]);const star=new THREE.Line(starGeom,new THREE.LineBasicMaterial({color:0xc29a4c}));zoneB.add(star);
  const ritualLight=new THREE.PointLight(0xc49b6c,15,8,2);ritualLight.position.set(108,1.1,11);zoneB.add(ritualLight);
  for(let i=0;i<4;i++){const a=-Math.PI/2+i*Math.PI/2;const x=108+Math.cos(a)*1.22,z=11+Math.sin(a)*1.22;box(zoneB,x,.28,z,.5,.55,.5,mats.stone);cylinder(zoneB,x,.63,z,.22,.18,.16,mats.goldGlow,8)}
}
function buildWorldC(){
  // Upper floor: five rooms around a compact central hall. The stair opening is at x=224..229, z=21..23.
  floor(zoneC,216.375,15,16.75,18,mats.ground,-.1);
  floor(zoneC,230.5,15,3,18,mats.ground,-.1);
  floor(zoneC,226.875,13.45,4.25,14.9,mats.ground,-.1);
  floor(zoneC,226.875,23.55,4.25,.9,mats.ground,-.1);
  const wallX=(x,z1,z2,mat=mats.wall)=>box(zoneC,x,1.6,(z1+z2)/2,.5,3.2,z2-z1,mat);
  const wallZ=(z,x1,x2,mat=mats.wall)=>box(zoneC,(x1+x2)/2,1.6,z,x2-x1,3.2,.5,mat);
  wallX(208,6,24);wallX(232,6,24);wallZ(6,208,232);wallZ(24,208,232);
  wallX(220,6,9.25,mats.inner);wallX(220,10.75,18.25,mats.inner);wallX(220,19.75,24,mats.inner);
  wallZ(15,208,212,mats.inner);wallZ(15,214,220,mats.inner);wallZ(15,220,226,mats.inner);wallZ(15,228,232,mats.inner);
  wallX(226,15,18.25,mats.inner);wallX(226,19.75,24,mats.inner);
  slabWithOpening(zoneC,207.8,232.2,5.8,24.2,[223.5,229.5,11.5,14.1],3.32,mats.ceiling);
  // Master bedroom.
  box(zoneC,213, .12,10,2.8,.24,3.6,mats.wood);box(zoneC,213,.38,10,2.55,.32,3.35,mats.cloth);
  box(zoneC,212.25,.61,8.9,.75,.22,.55,mats.cloth);box(zoneC,213.75,.61,8.9,.75,.22,.55,mats.cloth);
  box(zoneC,210, .55,12.7,1.1,1.1,.65,mats.wood);box(zoneC,216,.55,12.7,1.1,1.1,.65,mats.wood);
  // Guest bedroom.
  box(zoneC,213,.12,20,2.6,.24,3.3,mats.wood);box(zoneC,213,.38,20,2.4,.32,3.05,mats.cloth);
  box(zoneC,216,.75,18.2,.85,1.5,.45,mats.wood);
  // Children's room.
  box(zoneC,226,.12,7.8,3.1,.24,2.3,mats.wood);box(zoneC,226,.38,7.8,2.9,.32,2.15,mats.cloth);
  for(const [x,z] of [[224,10],[230.5,10],[230,8.5]]){const toy=new THREE.Mesh(new THREE.SphereGeometry(.22,8,7),mats.item);toy.position.set(x,.25,z);zoneC.add(toy)}
  box(zoneC,223,.75,7.5,1.1,1.5,.5,mats.wood);
  // Bathroom and wardrobe.
  box(zoneC,221,.35,21.5,1.25,.7,2.8,mats.plate);box(zoneC,221,.72,21.5,1.05,.12,2.55,mats.inner);
  cylinder(zoneC,221.3,.22,16.3,.34,.34,.42,mats.plate,12);box(zoneC,221.3,.48,16.3,.72,.16,.78,mats.plate);
  box(zoneC,229,.9,19.5,1.25,1.8,.75,mats.wood);box(zoneC,230.5,.9,22.7,1.25,1.8,.75,mats.wood);
  // Family photographs and simple ceiling fixtures.
  for(const [x,z] of [[210,6.3],[230,6.3],[210,23.7],[230,23.7]]){box(zoneC,x,2.05,z,.7,.55,.08,mats.wood);box(zoneC,x,2.05,z-.05,.56,.41,.035,mats.goldGlow)}
  for(const [x,z] of [[214,11],[227,14],[222,21]]){box(zoneC,x,3.05,z,.5,.1,.35,mats.plate,false,true,false)}
  const light=new THREE.PointLight(0xc9d2c2,14,12,2);light.position.set(220,2.8,15);zoneC.add(light);
}
function buildWorldD(){
 slabWithOpening(zoneD,308,332,6,24,[324.75,330,11.7,13.9],-.1,mats.wood);
 layoutWalls(zoneD,houseLayout.attic.walls,2.6);
 box(zoneD,320,2.72,15,24.4,.24,18.4,mats.ceiling);
 for(const [x1,x2,z1,z2] of houseLayout.attic.furniture)box(zoneD,(x1+x2)/2,.65,(z1+z2)/2,x2-x1,1.3,z2-z1,mats.wood);
 const light=new THREE.PointLight(0xbca88e,9,10,2);light.position.set(322,2.2,15);zoneD.add(light);
}
await report(76,'Создание здания и двора…');
buildWorldA();await report(78,'Создание второго этажа…');buildWorldC();zoneC.position.set(-200,3.2,0);buildWorldD();zoneD.position.set(-300,6.4,0);await report(80,'Создание подвала и лестниц…');buildWorldB();zoneB.position.set(-85,-2.6,0);const stairMeshes=[];for(const stairwell of [createStairwell(THREE,scene,mats.stone),createStairwell(THREE,scene,mats.stone,{startX:29,startY:0,endY:3.2,z:22}),createStairwell(THREE,scene,mats.stone,{startX:29,startY:3.2,endY:6.4,z:12.8})])stairwell.traverse(o=>{if(o.isMesh)stairMeshes.push(o)});
await report(83,'Загрузка модели монстра…');
const dracoLoader=new DRACOLoader();dracoLoader.setDecoderPath('/vendor/libs/draco/');
const gltfLoader=new GLTFLoader();gltfLoader.setDRACOLoader(dracoLoader);
let monsterGLTF;
try{monsterGLTF=await gltfLoader.loadAsync('/models/output.glb')}finally{dracoLoader.dispose()}
await report(83,'Подготовка персонажей и предметов…');
const dynamic=new THREE.Group();scene.add(dynamic);const players3d=new Map(),items3d=new Map(),windowBoards=new Map(),playerSnapshots=new Map(),itemSnapshots=new Map();const monsterSnapshots=new SnapshotBuffer(),localSnapshots=new SnapshotBuffer();let localSnapPending=false,cameraInitialized=false;
const itemColors={doll:0xc69865,mirror:0x9ac5cb,candle:0xdfc772,book:0x704848};
function makePlayer(p){const g=createActor(THREE,mats,false,p.role);dynamic.add(g);return g}
function makeMonster(){const g=createMonsterActor(THREE,monsterGLTF);dynamic.add(g);return g}
await report(84,'Подготовка звукового оформления…');
const {value:soundBank,hit:soundCacheHit}=await cachedResource(resourceCache,'sound-bank',readAssetRevision('sound'),prepareSoundBank,validSoundBank);
resourceCache?.close();
if(soundCacheHit)await report(85,'Звуки восстановлены из кэша');
const soundButton=document.querySelector('#sound-btn');let soundMuted=false;
const monsterMesh=makeMonster(),soundscape=createSoundscape(soundBank,state=>{
 soundButton.textContent=({muted:'ЗВУК ВЫКЛ',ready:'ЗВУК ВКЛ',blocked:'ВКЛЮЧИТЬ ЗВУК',unsupported:'ЗВУК НЕДОСТУПЕН'})[state];
 soundButton.setAttribute('aria-pressed',String(state==='ready'));
});
const audioRay=new THREE.Raycaster(),audioPosition=new THREE.Vector3(),audioDirection=new THREE.Vector3();
function spatialSound(source,volume=1){
 if(!source)return {gain:volume};
 const listener=gameState?.players.find(p=>p.id===myId);
 if(!listener)return {gain:0};
 if(source.id&&source.id===myId)return {gain:volume,basement:floorOf(listener)==='BASEMENT'};
 const pos=worldPose(source),zone=floorOf(listener),other=floorOf(source),crossFloor=zone!==other&&zone!=='STAIRS'&&other!=='STAIRS';
 audioPosition.set(pos.x,pos.y+.65,pos.z);
 const distance=audioPosition.distanceTo(camera.position);
 let blocked=false;
 if(!crossFloor&&distance>1&&distance<32){
  audioDirection.copy(audioPosition).sub(camera.position).normalize();audioRay.set(camera.position,audioDirection);audioRay.far=Math.max(.05,distance-.5);
  const group=zoneGroups[zone]||zoneA;
  blocked=audioRay.intersectObjects(staticMeshes.get(group),false).some(hit=>hit.object.visible);
 }
 camera.worldToLocal(audioPosition);
 return {gain:volume*acousticGain(distance,blocked,crossFloor),pan:crossFloor?0:Math.max(-.88,Math.min(.88,audioPosition.x/Math.max(2,Math.hypot(audioPosition.x,audioPosition.z)))),blocked,otherFloor:crossFloor,basement:zone==='BASEMENT'};
}
const soundDirector=createSoundDirector(soundscape,spatialSound);
let nextSoundUpdate=0;
async function enableGameSound(){
 if(benchmarkMode||soundMuted)return false;
 return soundscape.unlock();
}
soundButton.onclick=async()=>{
 if(soundscape.ready&&!soundMuted){soundMuted=true;soundscape.setMuted(true);soundDirector.reset();return}
 soundMuted=false;soundscape.setMuted(false);
 if(await enableGameSound())soundscape.play('growl',{gain:.72});
};
async function menuSound(event){
 if(benchmarkMode||soundMuted||myId)return;
 if(await enableGameSound()&&!myId){soundscape.loop('menu','menu',{gain:.055});if(event.target.closest('button'))soundscape.play('ui',{gain:.23})}
}
document.querySelector('#join').addEventListener('click',menuSound);
document.addEventListener('pointerdown',e=>{if(e.target!==soundButton&&myId&&!soundscape.ready)void enableGameSound()},{capture:true});
document.addEventListener('keydown',e=>{if(e.target!==soundButton&&myId&&!soundscape.ready)void enableGameSound()},{capture:true});
function makeItem(type){const g=new THREE.Group();const mat=new THREE.MeshStandardMaterial({color:itemColors[type]||0xc5aa70,emissive:itemColors[type]||0xc5aa70,emissiveIntensity:.17,metalness:type==='mirror'?.75:.1,roughness:.35});if(type==='mirror'){const frame=new THREE.Mesh(new THREE.TorusGeometry(.22,.045,7,20),mats.goldGlow);g.add(frame);const glass=new THREE.Mesh(new THREE.CircleGeometry(.19,20),mat);glass.position.z=.01;g.add(glass)}else if(type==='candle'){cylinder(g,0,.15,0,.09,.12,.3,mat,9);const flame=new THREE.Mesh(new THREE.ConeGeometry(.055,.18,7),new THREE.MeshBasicMaterial({color:0xffbd5b}));flame.position.y=.39;g.add(flame)}else if(type==='book'){box(g,0,.1,0,.3,.22,.23,mat,true,true,false);box(g,0,.1,-.12,.32,.24,.035,mats.goldGlow,true,true,false)}else{const head=new THREE.Mesh(new THREE.SphereGeometry(.11,9,8),mat);head.position.y=.26;g.add(head);cylinder(g,0,.08,0,.14,.08,.28,mat,8)}g.userData.type=type;dynamic.add(g);return g}
function updateWindowBoards(s){for(const w of s.windows){let g=windowBoards.get(w.id);if(!g){g=new THREE.Group();g.userData.aimTarget=true;dynamic.add(g);windowBoards.set(w.id,g);const meta={north:[13,6,'z'],east:[32,10.5,'x'],south:[25,24,'z'],west:[8,19.5,'x']}[w.id],horizontal=meta[2]==='z',target=new THREE.Mesh(new THREE.BoxGeometry(horizontal?1.45:.16,1.35,horizontal?.16:1.45),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));target.position.set(meta[0],1.45,meta[1]);target.userData.raycastIgnore=true;g.add(target);for(let i=0;i<2;i++){const board=new THREE.Mesh(new THREE.BoxGeometry(horizontal?1.45:.13,.13,horizontal?.13:1.45),mats.board);board.position.set(meta[0],.95+i*.45,meta[1]);board.castShadow=true;board.visible=false;g.add(board)}}const local=gameState?.players.find(p=>p.id===myId);g.visible=floorOf(w)===(local?floorOf(local):'GROUND');g.position.x=w.x>90?-85:0;if(g.children[1].visible!==(w.hp>0)){g.children[1].visible=w.hp>0;nextShadowRefresh=0}if(g.children[2].visible!==(w.hp>1)){g.children[2].visible=w.hp>1;nextShadowRefresh=0}}}
const rescueStations=[[102,14],[114,14]],rescueModels=[];
for(const [x,z] of rescueStations){
 const group=new THREE.Group();group.position.set(x,0,z);zoneB.add(group);
 const ringGeo=new THREE.TorusGeometry(.50,.023,5,20);
 for(const y of [.12,.50,1.05,1.57,1.94]){const ring=new THREE.Mesh(ringGeo,cocoonWireMaterial);ring.rotation.x=Math.PI/2;ring.position.y=y;group.add(ring)}
 for(let i=0;i<8;i++){const a=i*Math.PI/4;const bar=cylinder(group,Math.cos(a)*.50,1.03,Math.sin(a)*.50,.019,.019,1.82,cocoonWireMaterial,5);bar.rotation.z=Math.cos(a)*.10;bar.rotation.x=-Math.sin(a)*.10}
 rescueModels.push(group);
}
const raycaster=new THREE.Raycaster();let targetInfo='',lastAimAt=0,cachedAim=null,cachedAimRoom=null,cachedAimPosition='',cachedAimYaw=NaN,cachedAimPitch=NaN,cachedAimScene='';function getAimTarget(){if(!gameState)return null;const local=gameState.players.find(p=>p.id===myId);if(!local||local.state!=='FREE'||local.location==='STAIRS')return null;const now=performance.now(),activeZone=zoneGroups[floorOf(local)]||zoneA,positionKey=`${local.x.toFixed(2)},${local.z.toFixed(2)}`,sceneKey=floorOf(local);if(now-lastAimAt<100&&cachedAimRoom===gameState.room&&cachedAimPosition===positionKey&&cachedAimYaw===yaw&&cachedAimPitch===pitch&&cachedAimScene===sceneKey)return cachedAim;lastAimAt=now;cachedAimRoom=gameState.room;cachedAimPosition=positionKey;cachedAimYaw=yaw;cachedAimPitch=pitch;cachedAimScene=sceneKey;raycastCount++;camera.updateMatrixWorld(true);raycaster.far=2;raycaster.setFromCamera(aimCenter,camera);const candidates=[];for(const [id,o] of items3d)if(o.visible)candidates.push({obj:o,kind:'item',id});for(const [id,o] of windowBoards)if(o.visible)candidates.push({obj:o,kind:'window',id});raycastHits.length=0;for(const mesh of staticMeshes.get(activeZone))if(mesh.visible)raycastHits.push(mesh);for(const candidate of candidates)raycastHits.push(candidate.obj);const hits=raycaster.intersectObjects(raycastHits,true);for(const hit of hits){let object=hit.object,ignore=false;while(object){if(object.userData?.raycastIgnore){ignore=true;break}object=object.parent}if(ignore)continue;object=hit.object;let found=null;while(object&&!found){found=candidates.find(q=>q.obj===object);object=object.parent}if(found){cachedAim=hit.distance<=2?found:null;return cachedAim}cachedAim=null;return null}cachedAim=null;return cachedAim}
let repairCacheState=null,repairCache=null;function nearestRepairWindow(){if(gameState===repairCacheState)return repairCache;repairCacheState=gameState;const player=gameState?.players.find(p=>p.id===myId);if(!player||player.role!=='engineer')return repairCache=null;return repairCache=gameState.windows.filter(w=>w.hp<2&&Math.hypot(player.x-w.x,player.z-w.z)<=1.5).sort((a,b)=>Math.hypot(player.x-a.x,player.z-a.z)-Math.hypot(player.x-b.x,player.z-b.z))[0]||null}
const worldPose=e=>({...e,...visualPosition(e)});
const floorOf=e=>e.location||(e.x>=300&&e.x<400?'ATTIC':e.x>=200&&e.x<300?'UPPER':e.x>=100&&e.x<200?'BASEMENT':'GROUND');
let monsterShouldBeVisible=false,localLife=null,eyeHeight=1.62;
function syncState(s){
 if(benchmarkMode&&benchmarkInitialized)return;
 const syncStart=diagnosticsEnabled?performance.now():0,receivedAt=performance.now();gameState=s;
 const local=s.players.find(p=>p.id===myId);if(!local)return;
 const zone=floorOf(local),basement=zone==='BASEMENT',upper=zone==='UPPER',onStairs=zone==='STAIRS';
 const renderPose=worldPose(local),previous=localSnapshots.samples[localSnapshots.samples.length-1];
 if(!previous||Math.hypot(previous.x-renderPose.x,previous.y-renderPose.y,previous.z-renderPose.z)>3)localSnapPending=true;
 localSnapshots.push(renderPose,receivedAt,local.state);
 if(!cameraInitialized){yaw=local.yaw??0;pitch=local.pitch??0;cameraInitialized=true}
 if(localLife!==local.state){if(local.state!=='FREE'){keyboard.clear();keys={};leftMouse=false;touchBindings?.clear()}localLife=local.state}
 if(mobile){document.querySelector('#touch-controls').classList.toggle('inactive',local.state!=='FREE'||['VICTORY','DEFEAT'].includes(s.status));setText('#touch-tool',local.role==='engineer'?'РЕМОНТ':'ДИКТОФОН')}
 if(activeEnvironment!==zone){
  activeEnvironment=zone;scene.fog.density=basement?.027:upper?.018:.020;
  scene.background.set(basement?0x101416:upper?0x1a1718:0x170d21);hemi.intensity=basement?.61:upper?.72:.85;
  indoorLight.position.set(basement?23:25,basement?-.65:zone==='ATTIC'?8.5:upper?5.9:2.7,basement?11:upper?15:10);nextShadowRefresh=0;
 }
 const visible=e=>onStairs||floorOf(e)==='STAIRS'||floorOf(e)===zone;
 for(const p of s.players){
  const key=p.role;if(p.id===myId){const old=players3d.get(key);if(old)old.visible=false;continue}
  let g=players3d.get(key);if(!g){g=makePlayer(p);players3d.set(key,g)}
  let track=playerSnapshots.get(key);if(!track){track=new SnapshotBuffer();playerSnapshots.set(key,track)}
  track.push(worldPose(p),receivedAt,p.state);g.visible=visible(p);
 }
 if(!benchmarkMode&&!soundMuted)soundDirector.ingest(s);
 monsterSnapshots.push(worldPose(s.monster),receivedAt,s.monster.state==='DESPAWNED'?'gone':'present');
 monsterShouldBeVisible=visible(s.monster)&&s.monster.state!=='DESPAWNED';monsterMesh.visible=monsterShouldBeVisible;
 const groundItems=new Set(s.items.map(it=>it.type));
 for(const [id,g] of items3d){g.visible=groundItems.has(id);if(!g.visible)itemSnapshots.delete(id)}
 for(const it of s.items){
  let g=items3d.get(it.type);if(!g){g=makeItem(it.type);items3d.set(it.type,g)}
  const itemZone=floorOf(it);g.visible=onStairs||itemZone===zone;
  let track=itemSnapshots.get(it.type);if(!track){track=new SnapshotBuffer();itemSnapshots.set(it.type,track)}
  track.push({...it,...visualPosition(it)},receivedAt,itemZone);
 }
 updateWindowBoards(s);renderHud();if(diagnosticsEnabled)syncSamples.push(performance.now()-syncStart);
}

let resultAudioPlayed=false;
function renderHud(){if(!gameState)return;const s=gameState,repair=nearestRepairWindow();if(s.status==='VICTORY'||s.status==='DEFEAT'){if(!resultAudioPlayed){resultAudioPlayed=true;allowLeave();if(!benchmarkMode&&!soundMuted)soundscape.play(s.status==='VICTORY'?'victory':'defeat',{gain:.85})}document.querySelector('#match-result').classList.remove('hidden');setText('#result-title',s.status==='VICTORY'?'РИТУАЛ ЗАВЕРШЁН':'ВАС ПОЙМАЛИ');setText('#result-copy',s.status==='VICTORY'?'Стежок изгнан.':'Команда не смогла завершить ритуал.');keyboard.clear();keys={};leftMouse=false;if(document.pointerLockElement===canvas)document.exitPointerLock();}setText('#online',s.mode==='solo'?'ОДИНОЧНАЯ · БОТ В КОМАНДЕ':s.playersOnline===2?'2 ИГРОКА В СЕССИИ':'1 ИГРОК · БОТ ВМЕСТО НАПАРНИКА');setText('#ritual-label',({LOCKED:'ЗАКРЫТ',READY:'ГОТОВ',ACTIVE:'ЧТЕНИЕ',PAUSED_ROLLBACK:'ОТКАТ',FROZEN_EMERGENCY:'КРИЗИС'})[s.ritual.state]||s.ritual.state);const ritualWidth=`${Math.min(100,s.ritual.progress/(s.ritual.duration||10)*100)}%`;if(document.querySelector('#ritual-meter').style.width!==ritualWidth)document.querySelector('#ritual-meter').style.width=ritualWidth;document.querySelector('#ritual-label').title=s.ritual.state==='FROZEN_EMERGENCY'?`Кризис: ${Math.ceil(s.ritual.crisis||0)} сек`:'';const slots=document.querySelector('#slots');for(let i=0;i<4;i++){const e=slots.children[i],item=s.ritual.slots[i];e.classList.toggle('filled',!!item);e.title=item||'Пустой слот';e.textContent=item?({doll:'♟',mirror:'◈',candle:'♨',book:'▤'})[item]:'·'}setText('#monster-state',`СТЕЖОК · ${s.monster.state}`);setText('#window-state','ОКНА: '+s.windows.map(w=>w.hp===2?'▰':w.hp===1?'▱':'□').join(' '));const p=s.players.find(x=>x.id===myId);if(p){const rescuePanel=document.querySelector('#rescue-progress');if(rescuePanel){const beingRescued=p.state==='COCOONED'&&p.rescuing,show=p.state==='FREE'&&p.rescueAvailable||beingRescued;rescuePanel.classList.toggle('hidden',!show);if(show){const seconds=Math.min(3,beingRescued?(p.receivedRescueProgress||0):(p.rescueProgress||0));document.querySelector('#rescue-meter').style.width=`${seconds/3*100}%`;setText('#rescue-text',beingRescued?`ВАС СПАСАЮТ · ${seconds.toFixed(1)}/3 СЕК`:`УДЕРЖИВАЙТЕ E · ${seconds.toFixed(1)}/3 СЕК`)}}if(repair&&p.role==='engineer'){const rw=s.windows.find(w=>w.id===repair.id);setText('#interaction',`УДЕРЖИВАЙТЕ ЛКМ · РЕМОНТ ${repair.id.toUpperCase()} · ${(rw?.repairProgress||0).toFixed(1)}/2.5 СЕК`)}setText('#inv','ИНВЕНТАРЬ: '+(p.inventory.length?p.inventory.map(x=>({doll:'КУКЛА',mirror:'ЗЕРКАЛО',candle:'СВЕЧА',book:'КНИГА'})[x]).join(' · '):'—'));setText('#feed',p.state==='COCOONED'?`ВЫ В КОКОНЕ · ${Math.ceil(p.cocoonTimer)} СЕК${p.rescuing?' · ВАС СПАСАЮТ':''}`:p.state==='CARRIED'?'СТЕЖОК НЕСЁТ ВАС В ПОДВАЛ':s.status==='VICTORY'?'РИТУАЛ ЗАВЕРШЁН · ПОБЕДА':s.status==='DEFEAT'?'КОМАНДА ПОТЕРПЕЛА ПОРАЖЕНИЕ':s.ritual.state==='FROZEN_EMERGENCY'?`НАПАРНИК СХВАЧЕН · СБРОС ЧЕРЕЗ ${Math.ceil(s.ritual.crisis)} СЕК`:p.state==='FREE'&&p.x>100&&s.ritual.slots.length===4?'СПАСАЙТЕ НАПАРНИКА ИЛИ УДЕРЖИВАЙТЕ E ДЛЯ РИТУАЛА':s.ritual.slots.length<4?'Наведитесь на предмет и нажмите E':'Спуститесь в подвал и удерживайте E в пентаграмме');}}
const graphicsSelect=document.querySelector('#graphics-profile');graphicsSelect.value=profileName;graphicsSelect.closest('.graphics-control').hidden=benchmarkMode;graphicsSelect.addEventListener('change',()=>{const params=new URLSearchParams(location.search);params.set('graphics',graphicsSelect.value);params.delete('aa');params.delete('shadow');location.search=params.toString()});document.querySelector('#solo-btn').onclick=()=>selectMode('solo');document.querySelector('#coop-btn').onclick=()=>selectMode('coop');function selectMode(mode){gameMode=mode;document.querySelector('#solo-btn').classList.toggle('active',mode==='solo');document.querySelector('#coop-btn').classList.toggle('active',mode==='coop');document.querySelector('#room').disabled=mode==='solo';document.querySelector('#mode-tip').textContent=mode==='solo'?'Бот поможет собирать предметы и запустить ритуал.':'Поделитесь кодом комнаты со вторым игроком.'}function join(){if(!resourcesReady)return;if(socket&&(socket.readyState===0||socket.readyState===1))return;if(!benchmarkMode){soundscape.loop('menu','menu',{gain:0});void enableGameSound();}if(!mobile&&!benchmarkMode&&document.querySelector('#protected-play').checked)void shortcutLock.enable();document.querySelector('#join-btn').disabled=true;setText('#mode-tip','Подключение…');const code=document.querySelector('#room').value.trim().toUpperCase();const params=new URLSearchParams({mode:gameMode});if(code&&gameMode==='coop')params.set('room',code);socket=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}/ws?${params}`);socket.onmessage=e=>{if(diagnosticsEnabled){messageTimes.push(performance.now());while(messageTimes.length&&messageTimes[0]<performance.now()-2000)messageTimes.shift()}const m=JSON.parse(e.data);if(m.type==='welcome'){soundscape.loop('menu','menu',{gain:0});myId=m.id;protectMatch();myRole=m.role;gameMode=m.mode||gameMode;document.querySelector('#join').classList.add('hidden');document.querySelector('#game').classList.remove('hidden');document.querySelector('#room-code').textContent=m.room;const urlParams=new URLSearchParams(location.search);urlParams.set('mode',gameMode);if(gameMode==='coop')urlParams.set('room',m.room);else urlParams.delete('room');history.replaceState({},'','?'+urlParams.toString());document.querySelector('#role-name').textContent=myRole==='engineer'?'ИНЖЕНЕР':'РАЗВЕДЧИК';document.querySelector('#role-icon').textContent=myRole==='engineer'?'⚒':'◉';document.querySelector('#role-desc').textContent=myRole==='engineer'?'Ремонт · 2 предмета':'Приманка · 1 предмет';resize();if(benchmarkMode)startBenchmark();}else if(m.type==='state')syncState(m.state)};socket.onclose=e=>{allowLeave();keyboard.clear();keys={};leftMouse=false;document.querySelector('#join-btn').disabled=false;if(document.pointerLockElement===canvas)document.exitPointerLock();if(!gameState){setText('#mode-tip',e.code===1013?'Комната заполнена или соединение недоступно.':'Соединение прервано. Попробуйте снова.');return}if(!['VICTORY','DEFEAT'].includes(gameState.status)){document.querySelector('#match-result').classList.remove('hidden');setText('#result-title','СОЕДИНЕНИЕ ПРЕРВАНО');setText('#result-copy','Вернитесь в меню, чтобы подключиться снова.')}};socket.onerror=()=>{setText('#mode-tip','Не удалось подключиться.');document.querySelector('#join-btn').disabled=false}}
function returnToMenu(newMatch=false){allowLeave();const p=new URLSearchParams(location.search);if(newMatch)p.delete('room');p.delete('benchmark');if(socket)socket.close();location.assign(location.pathname+'?'+p.toString())}
document.querySelector('#return-btn').onclick=()=>returnToMenu(false);document.querySelector('#new-match-btn').onclick=()=>returnToMenu(true);document.querySelector('#leave-btn').onclick=()=>returnToMenu(false);
document.querySelector('#join-btn').onclick=join;document.querySelector('#room').addEventListener('keydown',e=>{if(e.key==='Enter')join()});const query=new URLSearchParams(location.search);if(query.has('mode'))selectMode(query.get('mode')==='coop'?'coop':'solo');if(query.has('room')){selectMode('coop');document.querySelector('#room').value=query.get('room').toUpperCase();}
function toast(t){const el=document.querySelector('#feed');el.textContent=t;setTimeout(()=>{if(gameState)renderHud()},2500)}
const mouseLook=createMouseLook();
if(mobile)touchBindings=bindTouchControls({root:document.querySelector('#touch-controls'),canvas,input:touchInput,active:()=>matchActive()&&!document.hidden&&gameState?.players.find(p=>p.id===myId)?.state==='FREE',onLook:(dx,dy)=>{const v=touchLook(yaw,pitch,dx,dy);yaw=v.yaw;pitch=v.pitch},onChange:()=>{if(matchActive())sendInput()}});
function clearTouch(){if(!mobile)return;touchBindings?.clear();if(matchActive())sendInput()}
window.addEventListener('pagehide',clearTouch);
window.addEventListener('blur',clearTouch);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearTouch()});
function syncMouseLock(){
 locked=document.pointerLockElement===canvas;
 const active=locked&&!document.hidden&&document.hasFocus();
 mouseLook.setActive(active);
 if(!active){keyboard.clear();keys={};leftMouse=false}
}
async function acquireMouseLock(){
 if(mobile)return;
 if(!benchmarkMode)void enableGameSound();
 if(!gameState||locked||!canvas.requestPointerLock||['VICTORY','DEFEAT'].includes(gameState.status))return;
 try{await canvas.requestPointerLock({unadjustedMovement:true})}
 catch(error){
  if(error?.name!=='NotSupportedError')return;
  try{await canvas.requestPointerLock()}catch{/* browser denied pointer lock */}
 }
}
canvas.addEventListener('click',acquireMouseLock);
document.addEventListener('pointerlockchange',syncMouseLock);
document.addEventListener('pointerlockerror',syncMouseLock);
window.addEventListener('focus',syncMouseLock);
window.addEventListener('blur',()=>{mouseLook.setActive(false);keyboard.clear();keys={};leftMouse=false});
document.addEventListener('visibilitychange',syncMouseLock);
document.addEventListener('mousemove',e=>{
 if(document.pointerLockElement!==canvas||document.hidden||!document.hasFocus())return;
 const next=mouseLook.update(yaw,pitch,e.movementX,e.movementY);
 if(next){yaw=next.yaw;pitch=next.pitch}
});
function matchActive(){return !benchmarkMode&&socket?.readyState===1&&!!myId&&!['VICTORY','DEFEAT'].includes(gameState?.status)}
window.addEventListener('keydown',e=>{
 if(mobile)return;
 const playing=matchActive(),captured=locked&&document.pointerLockElement===canvas&&document.hasFocus()&&!document.hidden;
 if(keyboard.down(e,{playing,locked:captured})&&e.cancelable)e.preventDefault();
 keys=keyboard.snapshot();
 if(e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||e.code==='Escape')leftMouse=false;
},{capture:true});
window.addEventListener('keyup',e=>{keyboard.up(e);keys=keyboard.snapshot()},{capture:true});
document.querySelector('.crosshair').style.pointerEvents='none';
canvas.addEventListener('mousedown',e=>{if(e.button===0&&matchActive()&&locked&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey)leftMouse=true});
window.addEventListener('mouseup',e=>{if(e.button===0)leftMouse=false});
canvas.addEventListener('contextmenu',e=>{if(matchActive()&&locked)e.preventDefault()});
canvas.addEventListener('auxclick',e=>{if(matchActive()&&locked&&e.cancelable)e.preventDefault()});
window.addEventListener('resize',resize);
function warnBeforeLeave(e){if(matchActive()){e.preventDefault();e.returnValue='';}}
function protectMatch(){if(!benchmarkMode)window.addEventListener('beforeunload',warnBeforeLeave)}
function allowLeave(){
 touchBindings?.clear();
 soundscape.stop();soundDirector.reset();
 window.removeEventListener('beforeunload',warnBeforeLeave);
 shortcutLock.release();
 if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});
}
const shortcutButton=document.querySelector('#shortcut-lock-btn');
const shortcutStatus=document.querySelector('#shortcut-lock-status');
const shortcutLock=createShortcutLock(document,navigator.keyboard,state=>{
 shortcutButton.textContent=state==='on'?'ВЫЙТИ ИЗ ПОЛНОГО ЭКРАНА':'ЗАЩИЩЁННЫЙ РЕЖИМ';
 shortcutStatus.textContent=state==='on'?'ГОРЯЧИЕ КЛАВИШИ ПЕРЕХВАЧЕНЫ · ESC — ВЫХОД':state==='unsupported'?'ЗАЩИТА НЕДОСТУПНА В ЭТОМ БРАУЗЕРЕ':state==='unavailable'?'РАЗРЕШИТЕ ЗАХВАТ КЛАВИАТУРЫ':'CTRL+W МОЖЕТ ЗАКРЫТЬ ВКЛАДКУ';
});
document.addEventListener('fullscreenchange',()=>{shortcutLock.fullscreenChanged();keyboard.clear();keys={};leftMouse=false;resize()});
shortcutButton.addEventListener('click',async()=>{
 if(!matchActive())return;
 if(shortcutLock.enabled){shortcutLock.release();if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});return}
 await shortcutLock.enable();
});


function resize(){const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;if(mobile)renderer.setPixelRatio(mobileRenderScale(r.width,r.height,profileName));renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.fov=mobile&&r.height>r.width?84:74;camera.updateProjectionMatrix()}
function sendInput(){if(benchmarkMode||!socket||socket.readyState!==1||['VICTORY','DEFEAT'].includes(gameState?.status))return;const input=mobile?touchInput.snapshot(performance.now()):keys;const hit=getAimTarget(),repair=nearestRepairWindow(),aimWindow=repair?.id||(hit?.kind==='window'?hit.id:undefined);aimInfo=hit?.kind==='window'?`ОКНО ${hit.id.toUpperCase()} · `:'';const local=gameState?.players.find(p=>p.id===myId),trapped=gameState?.players.find(p=>p.id!==myId&&p.state==='COCOONED');targetInfo=local?.state==='FREE'&&local.rescueAvailable?'УДЕРЖИВАЙТЕ E · ОСВОБОДИТЬ НАПАРНИКА':local?.state==='FREE'&&trapped?`НАПАРНИК В ПОДВАЛЕ · ${Math.ceil(trapped.cocoonTimer)} СЕК · ПОДОЙДИТЕ К КОКОНУ`:hit?.kind==='item'?`E · ВЗЯТЬ: ${hit.id}`:repair?`ЛКМ · ЧИНИТЬ ОКНО ${repair.id.toUpperCase()}`:aimInfo?`${aimInfo}ЛКМ · РЕМОНТ`:'';setText('#interaction',targetInfo);socket.send(JSON.stringify({type:'input',input:{up:!!input.w,down:!!input.s,left:!!input.a,right:!!input.d,run:!!input.run,crouch:!!input.crouch,interact:!!input.e,tool:mobile?!!input.tool:leftMouse,drop:!!input.q,aimItem:hit?.kind==='item'?hit.id:undefined,aimWindow,yaw,pitch}}))}
let previousRenderTime=performance.now();
const cameraRay=new THREE.Raycaster(),carryOrigin=new THREE.Vector3(),carryDirection=new THREE.Vector3(),carryBest=new THREE.Vector3();
const cameraTarget=new THREE.Vector3(),lightDirection=new THREE.Vector3(),socketPosition=new THREE.Vector3();
function carriedCamera(monster,local){
 const zone=floorOf(local);
 carryOrigin.set(monster.x,monster.y+1.46,monster.z);
 const blockers=[...(zoneGroups[zone]?staticMeshes.get(zoneGroups[zone]):[]),...stairMeshes];
 if(zone==='STAIRS'){for(const floor of [local.stairsFrom,local.stairsTo])if(zoneGroups[floor])blockers.push(...staticMeshes.get(zoneGroups[floor]))}
 let best=-1;
 for(const angle of [0,Math.PI/2,-Math.PI/2,Math.PI]){
  const a=monster.yaw+angle;carryDirection.set(Math.sin(a),.08,Math.cos(a)).normalize();
  cameraRay.set(carryOrigin,carryDirection);cameraRay.far=1.18;
  const hit=cameraRay.intersectObjects(blockers,false)[0],distance=hit?Math.max(0,hit.distance-.13):1.18;
  if(distance>best){best=distance;carryBest.copy(carryOrigin).addScaledVector(carryDirection,distance)}
 }
 cameraTarget.copy(carryBest);
 monsterMesh.visible=monsterShouldBeVisible&&best>=.65;
}
function updateVisuals(now,dt){
 if(!gameState)return;const local=gameState.players.find(p=>p.id===myId);if(!local)return;
 const localPose=localSnapshots.sample(now-50)||worldPose(local),monster=monsterSnapshots.sample(now-100)||worldPose(gameState.monster);
 monsterMesh.position.set(monster.x,monster.y,monster.z);monsterMesh.rotation.y=monster.yaw;monsterMesh.visible=monsterShouldBeVisible;
 animateActor(monsterMesh,monster,dt);
 for(const [key,g] of players3d){
  const p=playerSnapshots.get(key)?.sample(now-100);if(!p||!g.visible)continue;
  if(p.state==='CARRIED'){monsterMesh.updateMatrixWorld(true);monsterMesh.userData.actor.socket.getWorldPosition(socketPosition);g.position.set(socketPosition.x,socketPosition.y-.70,socketPosition.z);g.rotation.y=monster.yaw+Math.PI/2}
  else{g.position.set(p.x,p.y,p.z);g.rotation.y=p.yaw}
  animateActor(g,p,dt);
 }
 const height=local.state==='COCOONED'?.95:(mobile?touchInput.snapshot(now).crouch:keys.crouch)?.9:1.62;
 eyeHeight+=(height-eyeHeight)*(1-Math.exp(-15*dt));
 if(local.state==='CARRIED')carriedCamera(monster,local);
 else cameraTarget.set(localPose.x,localPose.y+eyeHeight,localPose.z);
 camera.position.copy(cameraTarget);localSnapPending=false;
 camera.rotation.set(pitch,yaw,0,'YXZ');camera.updateMatrixWorld(true);
 const skyZone=floorOf(local);updateOtherworldSky(otherworldSky,camera,now*.001,skyZone);
 exteriorTint+=(skyBlend(localPose.x,localPose.z,skyZone)-exteriorTint)*(1-Math.exp(-4*dt));
 hemi.color.copy(skyIndoorHemi).lerp(skyOutdoorHemi,exteriorTint);moon.color.copy(skyIndoorMoon).lerp(skyOutdoorMoon,exteriorTint);
 hemi.intensity=skyZone==='BASEMENT'?.61:.85+exteriorTint*.14;
 scene.fog.color.copy(skyZone==='BASEMENT'?skyBasementFog:skyIndoorFog).lerp(skyOutdoorFog,skyZone==='BASEMENT'?0:exteriorTint);
 if(!benchmarkMode&&!soundMuted&&now>=nextSoundUpdate&&!['VICTORY','DEFEAT'].includes(gameState.status)){
  nextSoundUpdate=now+100;soundDirector.update(gameState,local,now);
 }
 flashlight.position.copy(camera.position);lightDirection.set(0,0,-1).applyQuaternion(camera.quaternion);
 flashlight.target.position.copy(camera.position).addScaledVector(lightDirection,8);
 for(const [id,g] of items3d){const item=itemSnapshots.get(id)?.sample(now-100);if(item){g.position.set(item.x,item.y+Math.sin(now*.002+item.x)*.025,item.z);g.rotation.y=now*.0007}}
}

function loop(){requestAnimationFrame(loop);const now=performance.now(),dt=Math.min(.1,Math.max(0,(now-previousRenderTime)/1000));previousRenderTime=now;if(!gameState)return;updateVisuals(now,dt);if(now-lastSend>50){lastSend=now;sendInput()}if(renderer.shadowMap.enabled&&now>=nextShadowRefresh){renderer.shadowMap.needsUpdate=true;nextShadowRefresh=now- now%graphicsProfile.shadowInterval+graphicsProfile.shadowInterval}if(benchmarkMode&&gpuTimerExtension){if(gpuPendingQueries.length>120){const expired=gpuPendingQueries.shift();renderer.getContext().deleteQuery(expired)}for(let i=gpuPendingQueries.length-1;i>=0;i--){const query=gpuPendingQueries[i];if(renderer.getContext().getQueryParameter(query,renderer.getContext().QUERY_RESULT_AVAILABLE)){if(!renderer.getContext().getParameter(gpuTimerExtension.GPU_DISJOINT_EXT))gpuFrameTimes.push(renderer.getContext().getQueryParameter(query,renderer.getContext().QUERY_RESULT)/1e6);renderer.getContext().deleteQuery(query);gpuPendingQueries.splice(i,1)}}const query=renderer.getContext().createQuery();renderer.getContext().beginQuery(gpuTimerExtension.TIME_ELAPSED_EXT,query);renderer.render(scene,camera);renderer.getContext().endQuery(gpuTimerExtension.TIME_ELAPSED_EXT);gpuPendingQueries.push(query)}else renderer.render(scene,camera);updateDiagnostics(now)}
// Allocate every currently used dynamic model before joining a match.
for(const role of ['engineer','scout']){const model=makePlayer({role});players3d.set(role,model)}
for(const type of ITEM_TYPES)items3d.set(type,makeItem(type));
updateWindowBoards({windows:[
 {id:'north',x:13,hp:2},{id:'east',x:32,hp:2},{id:'south',x:25,hp:2},{id:'west',x:8,hp:2}
]});
// No network connection and no visible game frame during the warm-up.
await report(86,'Загрузка текстур в видеопамять…');
const textures=new Set();scene.traverse(object=>{
 const materials=Array.isArray(object.material)?object.material:[object.material];
 for(const material of materials)if(material){
  for(const value of Object.values(material))if(value?.isTexture)textures.add(value);
  for(const uniform of Object.values(material.uniforms||{}))if(uniform.value?.isTexture)textures.add(uniform.value);
 }
});
let uploaded=0;
for(const texture of textures){
 renderer.initTexture(texture);
 if(++uploaded%4===0||uploaded===textures.size)await report(86+uploaded/textures.size*5,'Видеопамять: '+uploaded+' / '+textures.size);
}
await report(92,'Компиляция шейдеров и прогрев сцены…');
const warmTarget=new THREE.WebGLRenderTarget(64,64),previousTarget=renderer.getRenderTarget();
const savedPosition=camera.position.clone(),savedRotation=camera.rotation.clone(),savedAspect=camera.aspect;
const previousShaderError=renderer.debug.onShaderError;let shaderError=null;
renderer.debug.onShaderError=(gl,program,vertex,fragment)=>{
 shaderError=new Error('Ошибка компиляции графики: '+gl.getProgramInfoLog(program));
 if(previousShaderError)previousShaderError(gl,program,vertex,fragment);
};
const cullState=new Map();
scene.traverse(o=>{if(o.isMesh){cullState.set(o,o.frustumCulled);o.frustumCulled=false}});
try{
 camera.aspect=1;camera.updateProjectionMatrix();renderer.setRenderTarget(warmTarget);
 for(const level of ['GROUND','UPPER','ATTIC','BASEMENT']){
  zoneA.visible=level==='GROUND';zoneB.visible=level==='BASEMENT';zoneC.visible=level==='UPPER';zoneD.visible=level==='ATTIC';otherworldSky.visible=level!=='BASEMENT';
  camera.position.set(level==='BASEMENT'?23:level==='UPPER'?20:15,level==='BASEMENT'?-.98:level==='ATTIC'?8.02:level==='UPPER'?4.82:1.62,level==='BASEMENT'?11:level==='UPPER'?15:13);
  camera.rotation.set(0,0,0,'YXZ');otherworldSky.position.copy(camera.position);
  camera.updateMatrixWorld(true);
  if(renderer.compileAsync)await renderer.compileAsync(scene,camera);
  else renderer.compile(scene,camera);
  renderer.shadowMap.needsUpdate=true;renderer.render(scene,camera);
  renderer.setRenderTarget(null);renderer.render(scene,camera);renderer.setRenderTarget(warmTarget);
  if(shaderError)throw shaderError;
  await report(level==='BASEMENT'?98:level==='ATTIC'?97.5:level==='UPPER'?97:95,level==='BASEMENT'?'Подвал готов':level==='ATTIC'?'Чердак готов':level==='UPPER'?'Второй этаж готов':'Здание и двор готовы');
 }
}finally{
 renderer.debug.onShaderError=previousShaderError;
 for(const [object,value] of cullState)object.frustumCulled=value;
 renderer.setRenderTarget(previousTarget);warmTarget.dispose();
 camera.position.copy(savedPosition);camera.rotation.copy(savedRotation);camera.aspect=savedAspect;camera.updateProjectionMatrix();
 // Keep both floors rendered: the basement must be visible through the stairwell opening.
 zoneA.visible=true;zoneB.visible=true;zoneC.visible=true;zoneD.visible=true;otherworldSky.visible=true;
 for(const model of players3d.values())model.visible=false;
 for(const model of items3d.values())model.visible=false;
 monsterMesh.visible=false;nextShadowRefresh=0;
}
await report(99,'Завершение подготовки…');
return ()=>{
 resourcesReady=true;document.querySelector('#join-btn').disabled=false;
 previousRenderTime=performance.now();
 if(benchmarkMode)join();
 loop();
};
}
