// Original lightweight articulated model with a walking cycle and carry pose.
export function createActor(THREE,mats,monster=false,role='engineer'){
 const root=new THREE.Group(),rig=new THREE.Group();root.add(rig);
 const skin=new THREE.MeshStandardMaterial({color:monster?0x928e80:0xb3a08b,roughness:.9});
 const dark=new THREE.MeshStandardMaterial({color:monster?0x302724:0x303739,roughness:.86});
 const cloth=monster?mats.monster:new THREE.MeshStandardMaterial({color:role==='engineer'?0x8e7353:0x638587,roughness:.9,map:mats.cloth.map});
 const trim=new THREE.MeshStandardMaterial({color:monster?0x9a8467:0x7b8887,roughness:.65,metalness:.18});
 const sphereGeo=new THREE.SphereGeometry(1,10,8),boxGeo=new THREE.BoxGeometry(1,1,1);
 const part=(p,geo,mat,x,y,z,sx=1,sy=1,sz=1)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;p.add(m);return m};
 const sph=(p,m,x,y,z,sx,sy,sz)=>part(p,sphereGeo,m,x,y,z,sx,sy,sz);
 const box=(p,m,x,y,z,sx,sy,sz)=>part(p,boxGeo,m,x,y,z,sx,sy,sz);
 const taper=(p,m,x,y,z,a,b,h)=>part(p,new THREE.CylinderGeometry(a,b,h,8),m,x,y,z);
 const hip=monster?1.01:.80,shoulder=monster?1.73:1.33,arms=[],legs=[];
 const torso=new THREE.Group();torso.position.y=hip;rig.add(torso);
 const outline=monster?[[.17,0],[.20,.12],[.18,.35],[.33,.58],[.26,.71],[.13,.76]]:[[.17,0],[.22,.10],[.21,.3],[.25,.47],[.19,.54],[.12,.58]];
 part(torso,new THREE.LatheGeometry(outline.map(([r,h])=>new THREE.Vector2(r,h)),12),cloth,0,0,0,1,1,.7);
 if(monster){box(torso,dark,0,.23,-.176,.30,.45,.055);for(let i=0;i<7;i++)box(torso,trim,Math.sin(i*2)*.04,.12+i*.075,-.208,.11,.014,.014)}
 else{box(torso,dark,0,.2,.17,.29,.35,.11);box(torso,trim,0,.12,-.17,.36,.055,.025)}
 const head=new THREE.Group();head.position.set(0,monster?1.92:1.51,monster?-.10:0);rig.add(head);
 taper(head,skin,0,-.12,0,.075,.08,.20);
 sph(head,skin,0,.06,0,monster?.205:.15,monster?.29:.20,monster?.19:.14);
 if(monster){
  // No eyeballs or emissive surfaces: the eye area is sealed skin with dark sutures.
  const scar=new THREE.MeshStandardMaterial({color:0x43332e,roughness:.98});
  const lid=new THREE.MeshStandardMaterial({color:0x746a60,roughness:.96});
  const thread=new THREE.MeshStandardMaterial({color:0x242521,roughness:.91});
  const flesh=new THREE.MeshStandardMaterial({color:0x777167,roughness:.94});
  const stitch=(p0,p1,mat,r=.0035)=>{
   const start=new THREE.Vector3(...p0),end=new THREE.Vector3(...p1),delta=end.clone().sub(start);
   const mesh=part(head,new THREE.CylinderGeometry(r,r,delta.length(),5),mat,0,0,0);
   mesh.position.copy(start).addScaledVector(delta,.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  };
  for(const side of [-1,1]){
   const x=side*.086;
   sph(head,lid,x,.121,-.163,.077,.031,.033);
   sph(head,scar,x,.120,-.194,.061,.009,.008);
   for(let i=0;i<6;i++){
    const sx=x+(i-2.5)*.019,sz=-.203+Math.abs(i-2.5)*.002;
    stitch([sx-.008,.099,sz],[sx+.007,.141,sz],thread,.004);
   }
   sph(head,flesh,side*.123,-.034,-.131,.055,.105,.041);
   sph(head,flesh,side*.197,.043,0,.032,.067,.045);
  }
  sph(head,flesh,0,.043,-.188,.041,.069,.044);
  sph(head,scar,0,-.082,-.161,.071,.035,.025);
  sph(head,dark,0,-.085,-.184,.046,.018,.011);
  for(let i=0;i<4;i++){const x=(i-1.5)*.026;stitch([x,-.108,-.184],[x+.006,-.063,-.194],thread,.003)}
  head.rotation.z=.13;
 }else{sph(head,dark,0,.17,.006,.17,.09,.155);box(head,dark,0,.14,-.13,.29,.035,.12);for(const side of [-1,1])sph(head,dark,side*.054,.07,-.132,.018,.012,.01)}
 for(const side of [-1,1]){
  const arm=new THREE.Group();arm.position.set(side*(monster?.35:.25),shoulder,0);rig.add(arm);
  const upper=monster?.45:.28,lower=monster?.46:.29;
  sph(arm,cloth,0,-.025,0,monster?.14:.105,.13,.13);
  taper(arm,cloth,0,-upper/2,0,monster?.13:.095,.077,upper);
  const elbow=new THREE.Group();elbow.position.y=-upper;arm.add(elbow);
  sph(elbow,dark,0,0,0,.079,.08,.08);taper(elbow,monster?skin:cloth,0,-lower/2,0,.08,.06,lower);
  sph(elbow,skin,0,-lower-.04,0,monster?.11:.064,monster?.12:.08,.07);
  if(monster)for(let i=0;i<3;i++)taper(elbow,skin,(i-1)*.043,-lower-.14,-.025,.025,.012,.14);
  arms.push({arm,elbow,side});
  const leg=new THREE.Group();leg.position.set(side*(monster?.14:.115),hip,0);rig.add(leg);
  const thigh=monster?.48:.38,shin=monster?.44:.34;
  taper(leg,cloth,0,-thigh/2,0,monster?.15:.12,.09,thigh);
  const knee=new THREE.Group();knee.position.y=-thigh;leg.add(knee);
  taper(knee,dark,0,-shin/2,0,.09,.072,shin);box(knee,dark,0,-shin+.015,-.06,monster?.21:.17,.13,monster?.31:.25);
  legs.push({leg,knee,side});
 }
 const socket=new THREE.Object3D();socket.name='carry_socket';socket.position.set(.42,1.24,.25);rig.add(socket);
 root.userData.actor={rig,head,arms,legs,socket,phase:0,last:null,state:'',age:0,monster};return root;
}
export function createMonsterActor(THREE,gltf){
 const root=new THREE.Group(),model=gltf.scene,skinnedMeshes=[];
 model.traverse(object=>{
  if(object.isSkinnedMesh)skinnedMeshes.push(object);
 });
 // The GLB contains LOD0 body/hair followed by five alternate LOD meshes.
 for(const mesh of skinnedMeshes.slice(2)){mesh.parent?.remove(mesh);mesh.geometry?.dispose()}
 model.traverse(object=>{
  if(object.isMesh){
   object.castShadow=!(object.material?.alphaTest>0); // Alpha-masked hair should not inject noisy shadow silhouettes.
   object.receiveShadow=true;
  }
  // Animated bounds are not updated reliably by the source GLB; prevent frustum popping.
  if(object.isSkinnedMesh)object.frustumCulled=false;
 });
 // The source model faces +Z; the game actor convention faces -Z.
 model.rotation.y=Math.PI;
 root.add(model);
 const socket=new THREE.Object3D();socket.name='carry_socket';socket.position.set(.42,1.24,.25);root.add(socket);
 const mixer=new THREE.AnimationMixer(model);
 const findClip=suffix=>gltf.animations.find(clip=>clip.name.toLowerCase().endsWith(suffix.toLowerCase()));
 const actions={};
 for(const [name,suffix] of [['idle','Idle1'],['walk','walk'],['run','run_all']]){
  const clip=findClip(suffix);if(clip)actions[name]=mixer.clipAction(clip);
 }
 root.userData.actor={monster:true,mixer,actions,currentAction:null,currentMode:null,pendingMode:null,pendingTime:0,filteredSpeed:0,moving:false,last:null,socket};
 return root;
}
export function animateActor(actor,pose,dt){
 const a=actor.userData.actor;if(!a)return;
 if(a.monster){
  const frameTime=Math.max(0,dt),dist=a.last?Math.hypot(pose.x-a.last.x,pose.z-a.last.z):0;
  a.last={x:pose.x,z:pose.z};
  const rawSpeed=frameTime>0?Math.min(3.5,dist/frameTime):0;
  a.filteredSpeed+=(rawSpeed-a.filteredSpeed)*(1-Math.exp(-18*frameTime));
  a.moving=a.moving?a.filteredSpeed>.08:a.filteredSpeed>.22;
  const aggressive=['HUNT','RITUAL_RAGE','CARRY_TO_COCOON'].includes(pose.state);
  const mode=a.moving?(aggressive?'run':'walk'):'idle';
  if(mode!==a.currentMode){
   if(a.pendingMode!==mode){a.pendingMode=mode;a.pendingTime=0}
   a.pendingTime+=frameTime;
   if(!a.currentAction||a.pendingTime>=.16){
    const next=a.actions[mode]||a.actions.idle||a.actions.walk||a.actions.run;
    if(next&&next!==a.currentAction){a.currentAction?.fadeOut(.18);next.reset().fadeIn(.18).play();a.currentAction=next}
    a.currentMode=mode;a.pendingMode=null;a.pendingTime=0;
   }
  }else{a.pendingMode=null;a.pendingTime=0}
  a.mixer.update(frameTime);
  return;
 }
 const dist=a.last?Math.hypot(pose.x-a.last.x,pose.z-a.last.z):0,speed=dt>0&&dist<.8?Math.min(5,dist/dt):0;
 a.last={x:pose.x,z:pose.z};if(a.state!==pose.state){a.state=pose.state;a.age=0}else a.age+=dt;
 const mix=1-Math.exp(-12*dt),carry=pose.state==='CARRY_TO_COCOON',amount=speed>.12?Math.min(.85,speed*.22):0;
 a.phase=(a.phase+dist*(a.monster?7:9))%(Math.PI*2);
 a.rig.scale.y+=((!a.monster&&pose.crouching?.76:1)-a.rig.scale.y)*mix;
 a.rig.position.y+=(Math.abs(Math.sin(a.phase))*amount*.04-a.rig.position.y)*mix;
 for(const {leg,knee,side} of a.legs){const swing=Math.sin(a.phase)*side*amount;leg.rotation.x+=(swing-leg.rotation.x)*mix;knee.rotation.x+=(Math.max(0,-swing)*.75-knee.rotation.x)*mix}
 for(const {arm,elbow,side} of a.arms){const target=carry?(a.age<.32?-1.35:-.78):-Math.sin(a.phase)*side*amount;arm.rotation.x+=(target-arm.rotation.x)*mix;arm.rotation.z+=(side*(a.monster?.12:.06)-arm.rotation.z)*mix;elbow.rotation.x+=((carry?-1.1:-.1)-elbow.rotation.x)*mix}
 if(a.monster){
  const listening=pose.state==='INVESTIGATE',hunting=pose.state==='HUNT';
  a.head.rotation.x+=((carry?-.12:listening?-.17:.13)-a.head.rotation.x)*mix;
  a.head.rotation.z+=((listening?.30+Math.sin(a.age*5)*.07:hunting?.09:.13)-a.head.rotation.z)*mix;
  a.head.rotation.y+=((listening?Math.sin(a.age*4)*.20:0)-a.head.rotation.y)*mix;
 }
}
