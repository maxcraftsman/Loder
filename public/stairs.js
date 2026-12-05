import * as THREE from '/vendor/three.module.js';
import { meterUV } from './materials.js';

export function createStairwell(_THREE,scene,material,{startX=29,startY=0,endY=-2.6,z=7}={}){
 const group=new THREE.Group();group.name='stairwell';
 const addBox=(x,y,z,sx,sy,sz,mat)=>{
  const mesh=new THREE.Mesh(meterUV(new THREE.BoxGeometry(sx,sy,sz),x,y,z),mat);
  mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
 };
 const wall=material.clone();wall.color.set(0xc1c7c0);
 const tread=material.clone();tread.color.set(0xadb4ae);
 const count=13,run=5,rise=Math.abs(endY-startY),direction=Math.sign(endY-startY)||-1,step=rise/count;
 for(let i=0;i<count;i++){
  const x=startX-(i+.5)*run/count,y=startY+direction*(i+.5)*step;
  addBox(x,y,z,run/count+.01,step,2.05,tread);
 }
 if(endY<startY)addBox(startX-run/2,endY-.05,z,5.1,.1,2.1,wall);
 addBox(startX+.5,startY-.12,z,1,.24,2.1,tread);
 addBox(startX-run-.4,endY-.12,z,.8,.24,2.1,tread);
 const rail=new THREE.MeshStandardMaterial({color:0x61564c,roughness:.55,metalness:.55});
 const railAngle=Math.atan2(startY-endY,run),railCenter=(startY+endY)/2+.95;
 for(const railZ of [z-1.08,z+1.08]){
  const beam=addBox(startX-run/2,railCenter,railZ,Math.hypot(run,rise),.09,.09,rail);beam.rotation.z=railAngle;
  for(let i=0;i<=5;i++){const t=i/5,x=startX-run*t,y=startY+(endY-startY)*t+.48;addBox(x,y,railZ,.075,.96,.075,rail)}
  const trim=addBox(startX-run/2,(startY+endY)/2-.07,railZ,Math.hypot(run,rise),.14,.12,wall);trim.rotation.z=railAngle;
 }
 scene.add(group);return group;
}
export function stairVisualPosition(entity){
 const t=Math.max(0,Math.min(1,entity.stairsProgress??0));
 const offsets=x=>x>=300?300:x>=200?200:x>=100?85:0;
 const rawStart=entity.stairsStartX??29,rawEnd=entity.stairsEndX??24,startX=rawStart-offsets(rawStart),endX=rawEnd-offsets(rawEnd),startY=entity.stairsStartY??0,endY=entity.stairsEndY??-2.6;
 return{x:startX+(endX-startX)*t,y:startY+(endY-startY)*t,z:Number.isFinite(entity.stairsZ)?entity.stairsZ:7,yaw:entity.yaw??0};
}
export function visualPosition(entity){
 if(entity.location==='STAIRS')return stairVisualPosition(entity);
 const x=entity.x,location=entity.location||(x>=300&&x<400?'ATTIC':x>=200&&x<300?'UPPER':x>=100&&x<200?'BASEMENT':'GROUND');
 const floors={GROUND:{offset:0,y:0},BASEMENT:{offset:85,y:-2.6},UPPER:{offset:200,y:3.2},ATTIC:{offset:300,y:6.4}};
 const floor=floors[location]||floors.GROUND;
 return{x:x-floor.offset,y:floor.y,z:entity.z,yaw:entity.yaw??0};
}
