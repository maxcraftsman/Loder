const RITUAL_DURATION=10;
const ITEMS=['doll','mirror','candle','book'];
const SPAWNS=[[11,9],[15,12],[21,8],[29,12],[11,19],[15,21],[21,18],[29,20]];
const WINDOWS=[{id:'north',x:13,z:6},{id:'east',x:32,z:10.5},{id:'south',x:25,z:24},{id:'west',x:8,z:19.5}];
const WAYPOINTS=[[4,3],[13,5],[33,10.5],[25,25],[7,19.5],[13,10],[25,10],[25,19]];
const PATROL_WINDOWS={1:'north',2:'east',3:'south',4:'west'};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),point=(x,z)=>({x,z});
function createGame(room,mode='coop'){
 const chosen=[...SPAWNS].sort(()=>Math.random()-.5).slice(0,4);const items=ITEMS.map((type,i)=>({id:type,type,x:chosen[i][0],y:.98,z:chosen[i][1],state:'ground'}));
 const game={room,mode,elapsed:0,status:'WAITING',players:[],monster:{x:27,z:18,yaw:0,state:'PATROL',target:null,waypoint:0,carryId:null,attackTimer:0,breakProgress:0,taunt:0,tauntTarget:null,investigate:0,noise:null,reactionId:0,lastReactionAt:-10,patrolExit:0,colliderRadius:.6},items,windows:WINDOWS.map(w=>({...w,hp:2,breakProgress:0,repairProgress:0})),ritual:{state:'LOCKED',progress:0,slots:[],crisis:0,emergencyExpired:false},pings:[],started:false};
 game._navigation=createNavigation({defaultRadius:PLAYER_RADIUS,bounds:{main:{minX:0,minZ:0,width:80,height:60},basement:{minX:100,minZ:0,width:32,height:32},upper:{minX:200,minZ:0,width:80,height:60},attic:{minX:300,minZ:0,width:80,height:60}},isFree:(g,x,z,r)=>positionFree(x,z,g,r),segmentFree:(g,a,b,r)=>!lineBlocked(a,b,g,false,r),signature:(g,r)=>`${r.toFixed(3)}|${g.windows.map(w=>`${w.id}:${w.hp}`).join(',')}|${g.items.filter(item=>item.state==='ground').map(item=>item.id).join(',')}`});return game;
}
function makePlayer(i){return{id:null,role:i===0?'engineer':'scout',x:i?15:12,z:i?13.3:12,yaw:0,pitch:0,location:GROUND,stairsProgress:null,stairsZ:null,stairsFrom:null,stairsGateArmed:true,state:'FREE',inventory:[],rescue:0,cocoonTimer:40,invulnerable:0,speedBoost:0,recorderCooldown:0,transitionCooldown:0,stepNoiseCooldown:0,rescueTarget:null,prevInteract:false,interactPressed:false,prevDrop:false,dropPressed:false,prevTool:false,toolPressed:false,rescuing:false,repairWindow:null,toolActive:false,input:{},bot:i===1,botThink:0,colliderRadius:PLAYER_RADIUS,lastFreePosition:null}}
function ensurePlayers(g){while(g.players.length<2)g.players.push(makePlayer(g.players.length))}
function attachHuman(g,id,role){ensurePlayers(g);let p=g.players.find(q=>q.id===id);if(!p)p=g.players.find(q=>q.id===null&&q.role===role);if(!p)return null;p.id=id;p.bot=false;return p}
function detachHuman(g,id){const p=g.players.find(q=>q.id===id);if(!p)return false;p.id=null;p.bot=true;p.input={};p.toolActive=false;p.prevInteract=false;p.prevDrop=false;p.prevTool=false;p.repairWindow=null;p.botThink=0;p.botGoal=null;return true}
function applyInput(g,id,role,input={}){const p=attachHuman(g,id,role);if(!p)return;p.input=input;p.toolActive=!!input.tool;if(Number.isFinite(input.yaw))p.yaw=input.yaw;if(Number.isFinite(input.pitch))p.pitch=Math.max(-1.45,Math.min(1.45,input.pitch))}
const PLAYER_RADIUS=.32;
const {nextWaypoint,createNavigation}=require('./navigation');
const {GROUND,STAIRS,BASEMENT,UPPER,ATTIC,GROUND_ENTRY,BASEMENT_ENTRY,STAIR_LINKS,floorForX,locationFor,beginTransition,advanceTransition,publicLocation,nextStairLink}=require('./stairs');
const TABLE_RECTS=[];
for(const [tx,tz] of [[11,9],[15,12],[21,8],[29,12],[11,19],[15,21],[21,18],[29,20]])TABLE_RECTS.push([tx-.72,tx+.72,tz-.45,tz+.45]);
// Match the stairwell side walls and guardrails in public/stairs.js.
const STAIR_WALL_RECTS=[[23.6,29.4,5.74,6.01],[23.6,29.4,7.99,8.26],[108.6,114.4,5.74,6.01],[108.6,114.4,7.99,8.26],[23.6,29.4,20.74,21.01],[23.6,29.4,22.99,23.26],[223.6,229.4,20.74,21.01],[223.6,229.4,22.99,23.26],[223.6,229.4,11.54,11.81],[223.6,229.4,13.79,14.06],[323.6,329.4,11.54,11.81],[323.6,329.4,13.79,14.06]];
// The entrance is separate from the north window so the whole map remains connected.
const DOORFRAME_RECTS=[[15.15-.11,15.15+.11,6-.125,6+.125],[16.85-.11,16.85+.11,6-.125,6+.125]];
const COCOON_RECTS=[[101.35,102.65,13.35,14.65],[113.35,114.65,13.35,14.65]];
const UPPER_WALL_RECTS=[[207.75,208.25,6,24],[231.75,232.25,6,24],[208,232,5.75,6.25],[208,232,23.75,24.25],[219.75,220.25,6,9.25],[219.75,220.25,10.75,18.25],[219.75,220.25,19.75,24],[208,212,14.75,15.25],[214,220,14.75,15.25],[220,226,14.75,15.25],[228,232,14.75,15.25],[225.75,226.25,15,18.25],[225.75,226.25,19.75,24]];
const HOUSE_LAYOUT=require('../public/house-layout.json');
const UPPER_FURNITURE_RECTS=HOUSE_LAYOUT.upper.furniture;
const UPPER_SHAFT_RECTS=[[23,28.25,20.9,23.1],[224.75,230,20.9,23.1],[223,228.25,11.7,13.9],[324.75,330,11.7,13.9]];
const SOLID_RECTS=[
 // Building facade walls and room partitions, matching the 3D wall segments.
 [7.75,8.25,6,18.75],[7.75,8.25,20.25,24],[31.75,32.25,6,9.75],[31.75,32.25,11.25,24],
 [17.75,18.25,6,9.25],[17.75,18.25,10.75,18.25],[17.75,18.25,19.75,24],
 [8,12.25,5.75,6.25],[13.75,15.25,5.75,6.25],[16.75,18,5.75,6.25],[18,32,5.75,6.25],
 [8,24.25,23.75,24.25],[25.75,32,23.75,24.25],
 [8,12.25,14.75,15.25],[13.75,24.25,14.75,15.25],[25.75,32,14.75,15.25],
 // Yard fence and basement enclosure.
 [0,.25,0,30],[39.75,40,0,30],[0,40,0,.25],[0,40,29.75,30],
 [99.75,100.25,0,16],[115.75,116.25,0,16],[100,116,0,.25],[100,116,15.75,16],
 // Storage cabinets, fixed work tables/racks, stair treads and door-frame posts.
 [9.15,10.85,21.45,22.55],[29.95,31.65,21.55,22.65],
 // The upper shaft is a void, not a walkable flat surface. The entrance at x=29 remains clear.
 [23,28.25,5.9,8.1],
 ...TABLE_RECTS,...STAIR_WALL_RECTS,...DOORFRAME_RECTS,
 // Basement support columns, wire cocoons and low ritual pedestals.
 [103.5,104.5,3.5,4.5],[111.5,112.5,3.5,4.5],[103.5,104.5,11.5,12.5],[111.5,112.5,11.5,12.5],
 ...COCOON_RECTS,
 [106.53,107.03,9.53,10.03],[108.97,109.47,9.53,10.03],[106.53,107.03,11.97,12.47],[108.97,109.47,11.97,12.47],...UPPER_WALL_RECTS,...UPPER_FURNITURE_RECTS,...UPPER_SHAFT_RECTS,...HOUSE_LAYOUT.ground.walls,...HOUSE_LAYOUT.basement.walls,...HOUSE_LAYOUT.attic.walls,...HOUSE_LAYOUT.attic.furniture
];
function overlapsRect(x,z,rect,r=PLAYER_RADIUS){const epsilon=1e-7;return x+r>rect[0]+epsilon&&x-r<rect[1]-epsilon&&z+r>rect[2]+epsilon&&z-r<rect[3]-epsilon}
function insideWorld(x,z,r=PLAYER_RADIUS){return x>=r&&x<=40-r&&z>=r&&z<=30-r||x>=100+r&&x<=116-r&&z>=r&&z<=16-r||x>=208.25+r&&x<=231.75-r&&z>=6.25+r&&z<=23.75-r||x>=308.25+r&&x<=331.75-r&&z>=6.25+r&&z<=23.75-r}
function collisionRects(g){const rects=[...SOLID_RECTS];for(const w of g?.windows||[]){if(w.hp<=0)continue;if(w.id==='north')rects.push([w.x-.75,w.x+.75,5.7,6.3]);else if(w.id==='south')rects.push([w.x-.75,w.x+.75,23.7,24.3]);else if(w.id==='east')rects.push([31.7,32.3,w.z-.75,w.z+.75]);else if(w.id==='west')rects.push([7.7,8.3,w.z-.75,w.z+.75])}return rects}
function entityRadius(entity){return Number.isFinite(entity?.colliderRadius)?entity.colliderRadius:PLAYER_RADIUS}
function positionFree(x,z,g,r=PLAYER_RADIUS){return insideWorld(x,z,r)&&!collisionRects(g).some(rect=>overlapsRect(x,z,rect,r))}
function interactionPoint(entity,target,g,maxDistance=1.5){const candidates=[];for(let radius=.4;radius<=maxDistance+.001;radius+=.2)for(let i=0;i<16;i++){const a=i*Math.PI/8,candidate={x:target.x+Math.cos(a)*radius,z:target.z+Math.sin(a)*radius};if(positionFree(candidate.x,candidate.z,g,entityRadius(entity)))candidates.push(candidate)}candidates.sort((a,b)=>distance(entity,a)-distance(entity,b));return candidates.find(candidate=>nextWaypoint(g,entity,candidate))||null}
function recoverPosition(p,g){
 const radius=entityRadius(p),originZone=floorForX(p.x).toLowerCase();
 if(positionFree(p.x,p.z,g,radius)){p.lastFreePosition={x:p.x,z:p.z,zone:originZone};return}
 for(let pass=0;pass<8;pass++){let changed=false;for(const rect of collisionRects(g)){if(!overlapsRect(p.x,p.z,rect,radius))continue;const choices=[{x:rect[0]-radius-.02,z:p.z},{x:rect[1]+radius+.02,z:p.z},{x:p.x,z:rect[2]-radius-.02},{x:p.x,z:rect[3]+radius+.02}].filter(q=>floorForX(q.x).toLowerCase()===originZone&&insideWorld(q.x,q.z,radius)&&!collisionRects(g).some(other=>other!==rect&&overlapsRect(q.x,q.z,other,radius))).sort((a,b)=>distance(p,a)-distance(p,b));if(choices.length){p.x=choices[0].x;p.z=choices[0].z;changed=true}}if(!changed)break}
 if(!positionFree(p.x,p.z,g,radius)){const last=p.lastFreePosition;if(last&&last.zone===originZone&&positionFree(last.x,last.z,g,radius)){p.x=last.x;p.z=last.z}else{const step=.25,limit=24;let best=null;for(let ring=1;ring<=limit&&!best;ring++){for(let dx=-ring;dx<=ring&&!best;dx++)for(const dz of [-ring,ring]){const q={x:p.x+dx*step,z:p.z+dz*step};if(floorForX(q.x).toLowerCase()===originZone&&positionFree(q.x,q.z,g,radius)){best=q;break}}for(let dz=-ring+1;dz<ring&&!best;dz++)for(const dx of [-ring,ring]){const q={x:p.x+dx*step,z:p.z+dz*step};if(floorForX(q.x).toLowerCase()===originZone&&positionFree(q.x,q.z,g,radius)){best=q;break}}}if(best){p.x=best.x;p.z=best.z}}}
 if(positionFree(p.x,p.z,g,radius))p.lastFreePosition={x:p.x,z:p.z,zone:originZone};
}
function lineBlocked(a,b,g,ignoreFurniture=false,r=PLAYER_RADIUS){const steps=Math.max(1,Math.ceil(distance(a,b)/.04)),rects=collisionRects(g).filter(rect=>!ignoreFurniture||!TABLE_RECTS.includes(rect));for(let i=1;i<=steps;i++){const t=i/steps,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;if(!insideWorld(x,z,r)||rects.some(rect=>overlapsRect(x,z,rect,r)))return true}return false}
function moveEntity(p,nx,nz,g){const radius=entityRadius(p);recoverPosition(p,g);const dx=nx-p.x,dz=nz-p.z,steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/Math.min(.04,Math.max(.01,radius*.1))));for(let i=1;i<=steps;i++){const tx=p.x+dx/steps,tz=p.z+dz/steps;if(!lineBlocked(p,{x:tx,z:p.z},g,false,radius))p.x=tx;if(!lineBlocked(p,{x:p.x,z:tz},g,false,radius))p.z=tz}if(positionFree(p.x,p.z,g,radius))p.lastFreePosition={x:p.x,z:p.z,zone:floorForX(p.x).toLowerCase()}}
function movePlayer(p,nx,nz,g){moveEntity(p,nx,nz,g)}
function dropItem(g,p,item,index=0){const yaw=p.yaw+index*.65;let target={x:p.x,z:p.z};for(const range of [.7,.5,.25]){const q={x:p.x-Math.sin(yaw)*range,z:p.z-Math.cos(yaw)*range};if(positionFree(q.x,q.z,g,.08)&&!lineBlocked(p,q,g,false,.08)){target=q;break}}item.state='ground';item.x=target.x;item.z=target.z;item.y=.14}

function physicalDistance(a,b){const la=locationFor(a),lb=locationFor(b);if(la===STAIRS&&lb===STAIRS){if(a.stairsLinkId!==b.stairsLinkId)return Infinity;return Math.hypot(((a.stairsProgress||0)-(b.stairsProgress||0))*Math.hypot(5,(STAIR_LINKS[a.stairsLinkId]||STAIR_LINKS.basement).heightTo-(STAIR_LINKS[a.stairsLinkId]||STAIR_LINKS.basement).heightFrom),(a.stairsZ??a.z)-(b.stairsZ??b.z))}if(la!==lb)return Infinity;return distance(a,b)}
function moveToward(e,t,speed,dt,g){if(!t||!g)return;const targetLink=STAIR_LINKS[t.stairsLinkId]||STAIR_LINKS.basement,targetZone=t.location===STAIRS?(t.stairsProgress>=.5?targetLink.to:targetLink.from):(t.location||floorForX(t.x)),here=locationFor(e);if(here===STAIRS){const link=STAIR_LINKS[e.stairsLinkId]||STAIR_LINKS.basement;const direction=targetZone===link.to||nextStairLink(link.from,targetZone)===link?1:-1;e.yaw=direction>0?Math.PI/2:-Math.PI/2;advanceTransition(e,direction,speed,dt);return}if(targetZone!==here){const link=nextStairLink(here,targetZone);if(!link)return;const fromSide=link.from===here,entry=fromSide?link.entryFrom:link.entryTo,direction=fromSide?1:-1;if(distance(e,entry)<.42){e.yaw=direction>0?Math.PI/2:-Math.PI/2;if(beginTransition(e,direction,link.id))advanceTransition(e,direction,speed,dt);return}t=entry;}const waypoint=nextWaypoint(g,e,t);if(!waypoint)return;const dx=waypoint.x-e.x,dz=waypoint.z-e.z,d=Math.hypot(dx,dz);if(d<.025)return;e.yaw=Math.atan2(-dx,-dz);const step=Math.min(d,speed*dt);moveEntity(e,e.x+dx/d*step,e.z+dz/d*step,g)}

function reactToSound(g){const m=g.monster;if(g.elapsed-m.lastReactionAt<2.8)return;m.lastReactionAt=g.elapsed;m.reactionId++;}
function noise(g,x,z,radius,kind,sourceId=null){const m=g.monster;if(floorForX(x)!==floorForX(m.x)||Math.hypot(m.x-x,m.z-z)>radius)return;m.noise={x,z,radius,kind,sourceId};m.investigate=6}
function repairTarget(player,g){if(player.role!=='engineer'||!player.input?.tool)return null;return g.windows.filter(w=>w.hp<2&&distance(player,w)<=2).sort((a,b)=>distance(player,a)-distance(player,b))[0]||null}
function cocoonInteractionPoint(cocoon){const left=cocoon.cocoonSide?cocoon.cocoonSide==='left':cocoon.x<108;return point(left?103.05:112.95,14)}
function cocoonForPosition(player){return player.x<108?point(102,14):point(114,14)}
// Reach the occupied cage from any accessible side, not a hidden service point.
// Ignore only that cage for the interaction ray; walls, columns and other cages still block it.
function availableRescueTarget(player,g){
 if(player.state!=='FREE'||locationFor(player)!==BASEMENT)return null;
 return g.players.find(victim=>{
  if(victim===player||victim.state!=='COCOONED'||locationFor(victim)!==BASEMENT||distance(player,victim)>1.5)return false;
  const cage=COCOON_RECTS[victim.x<108?0:1],rects=collisionRects(g).filter(rect=>rect!==cage);
  const steps=Math.max(1,Math.ceil(distance(player,victim)/.04));
  for(let i=1;i<=steps;i++){
   const t=i/steps,x=player.x+(victim.x-player.x)*t,z=player.z+(victim.z-player.z)*t;
   if(!insideWorld(x,z,.02)||rects.some(rect=>overlapsRect(x,z,rect,.02)))return false;
  }
  return true;
 })||null;
}
function rescueTarget(player,g){return player.input?.interact?availableRescueTarget(player,g):null}
// The companion takes one action at a time. A full inventory always takes priority over another pickup.
function updateBot(g,bot,dt){
 if(!bot.bot||bot.id!==null||bot.state!=='FREE')return;
 bot.botThink-=dt;if(bot.botThink>0){if(bot.botGoal)moveToward(bot,bot.botGoal,2.6,dt,g);return}bot.botThink=.25;
 const rest=()=>{bot.input={yaw:bot.yaw};bot.botGoal=null};
 const move=target=>{rest();bot.botGoal=target;moveToward(bot,target,2.6,dt,g)};
 const trapped=g.players.find(p=>p!==bot&&p.state==='COCOONED');
 if(trapped){
  if(availableRescueTarget(bot,g)===trapped){rest();bot.input={interact:true,yaw:bot.yaw};return}
  move(cocoonInteractionPoint(trapped));return;
 }
 const cap=bot.role==='engineer'?2:1,ground=g.items.filter(i=>i.state==='ground');
 const pent={...point(108,11),location:BASEMENT};
 if(bot.inventory.length&&(bot.inventory.length>=cap||!ground.length||locationFor(bot)===BASEMENT)){
  if(locationFor(bot)!==BASEMENT||distance(bot,pent)>1.3){move(pent);return}
  while(bot.inventory.length&&g.ritual.slots.length<4){const item=bot.inventory.shift();item.state='placed';if(!g.ritual.slots.includes(item.type))g.ritual.slots.push(item.type)}
  if(g.ritual.slots.length===4&&g.ritual.state==='LOCKED')g.ritual.state='READY';
  rest();bot.input={interact:true,yaw:bot.yaw};return;
 }
 if(ground.length&&bot.inventory.length<cap){
  const candidates=ground.slice().sort((a,b)=>distance(bot,a)-distance(bot,b));
  for(const item of candidates){
   const zone=floorForX(item.x);
   if(locationFor(bot)!==zone){move({...item,location:zone});return}
   if(distance(bot,item)<=2&&!lineBlocked(bot,item,g,true)){
    item.state='carried';bot.inventory.push(item);rest();return;
   }
   const approach=interactionPoint(bot,item,g,1.2);
   if(approach){move(approach);return}
  }
 }
 if(bot.inventory.length||g.ritual.slots.length===4){if(locationFor(bot)!==BASEMENT||distance(bot,pent)>1.3){move(pent);return}rest();bot.input={interact:true,yaw:bot.yaw};return}
 rest();
}
function tick(g,dt){if(g.status==='VICTORY'||g.status==='DEFEAT')return;if(g.mode==='solo'){ensurePlayers(g);if(!g.players.some(p=>!p.bot&&p.id))return}else if(g.players.filter(p=>p.id).length<1)return;g.started=true;g.elapsed+=dt;g.monster.windowConflictWindow=null;for(const p of g.players){p.invulnerable=Math.max(0,p.invulnerable-dt);p.speedBoost=Math.max(0,p.speedBoost-dt);p.recorderCooldown=Math.max(0,p.recorderCooldown-dt);p.stepNoiseCooldown=Math.max(0,p.stepNoiseCooldown-dt);p.transitionCooldown=Math.max(0,p.transitionCooldown-dt);updateBot(g,p,dt);p.interactPressed=!!p.input?.interact&&(!p.prevInteract||p.bot);p.dropPressed=!!p.input?.drop&&!p.prevDrop;p.prevInteract=!!p.input?.interact;p.prevDrop=!!p.input?.drop;p.toolPressed=!!p.input?.tool&&!p.prevTool;p.prevTool=!!p.input?.tool;p.rescuing=false;p.rescuePausedThisTick=false}const m=g.monster;for(const w of g.windows){const repairer=g.players.find(p=>p.state==='FREE'&&p.role==='engineer'&&p.input?.tool&&distance(p,w)<=2);if(repairer&&m.state==='PATROL'&&distance(m,w)<1.2)m.windowConflictWindow=w.id}
 for(const p of g.players){if(p.state!=='FREE'||p.bot)continue;if(locationFor(p)!==STAIRS)recoverPosition(p,g);const i=p.input||{},forward=(i.up?1:0)-(i.down?1:0),strafe=(i.right?1:0)-(i.left?1:0),len=Math.hypot(forward,strafe)||1;let nx=p.x,nz=p.z;const speed=(i.run?4.2:2.6)*(i.crouch?.58:1)*(p.role==='scout'&&i.run?1.1:1)*(p.speedBoost>0?1.2:1);const vx=(-Math.sin(p.yaw)*forward+Math.cos(p.yaw)*strafe)/len,vz=(-Math.cos(p.yaw)*forward-Math.sin(p.yaw)*strafe)/len;if(locationFor(p)===STAIRS){advanceTransition(p,-vx,speed,dt,vz);}else{p.location=locationFor(p);nx=p.x+vx*speed*dt;nz=p.z+vz*speed*dt;let entered=false;for(const link of Object.values(STAIR_LINKS)){const direction=link.from===p.location?1:link.to===p.location?-1:0;if(!direction)continue;const entry=direction===1?link.entryFrom:link.entryTo;const enters=direction*(-vx)>.15&&Math.abs(nz-entry.z)<.58&&(direction===1?nx<=entry.x+.02&&p.x>=entry.x-.25:nx>=entry.x-.02&&p.x<=entry.x+.25);if(enters&&p.transitionCooldown>0){entered=true;break}if(enters&&beginTransition(p,direction,link.id)){advanceTransition(p,direction*Math.abs(vx),speed,dt,vz);entered=true;break}}if(!entered)movePlayer(p,nx,nz,g);} if(i.run&&!i.crouch&&(forward||strafe)&&p.stepNoiseCooldown<=0){noise(g,p.x,p.z,4,'footstep',p.id);p.stepNoiseCooldown=.38}if(Math.abs(nx-p.x)+Math.abs(nz-p.z)>0&&p.x>=22&&p.x<=28&&p.z>=9&&p.z<=12)noise(g,p.x,p.z,7,'squeaky_floor',p.id);if(p.dropPressed&&locationFor(p)!==STAIRS){const item=p.inventory.pop();if(item)dropItem(g,p,item)}if(p.toolPressed&&p.role==='scout'&&p.recorderCooldown<=0){const dxm=m.x-p.x,dzm=m.z-p.z,d=Math.max(.001,Math.hypot(dxm,dzm)),tx=p.x+dxm/d*5,tz=p.z+dzm/d*5;noise(g,tx,tz,12,'recorder',p.id);p.recorderCooldown=18;if(g.ritual.progress>0&&g.ritual.state!=='FROZEN_EMERGENCY'&&distance(m,point(tx,tz))<=12){m.taunt=8;m.tauntTarget=point(tx,tz)}}if(p.role==='engineer'&&p.input?.tool){const w=repairTarget(p,g);if(w){if(p.repairWindow!==w.id){p.repairWindow=w.id;w.repairProgress=0}if(m.windowConflictWindow!==w.id){w.repairProgress+=dt;if(w.repairProgress>=2.5-1e-9){w.hp++;w.repairProgress=0;noise(g,p.x,p.z,14,'hammer',p.id)}}}else p.repairWindow=null}}
  for(const p of g.players){if(p.state!=='FREE'||locationFor(p)===STAIRS)continue;const pent=point(108,11),trapped=rescueTarget(p,g);if(trapped){p.rescuing=true;const targetRole=trapped.role;if(p.rescueRole!==targetRole)p.rescue=0;p.rescueRole=targetRole;p.rescueTarget=trapped.id||'cocoon';p.rescue+=dt;trapped.rescuing=true;trapped.rescuePausedThisTick=true;if(p.rescue>=3-1e-9){trapped.state='FREE';trapped.location=BASEMENT;trapped.stairsProgress=null;trapped.stairsZ=null;trapped.stairsFrom=null;const exit=cocoonInteractionPoint(trapped);trapped.x=exit.x;trapped.z=exit.z;recoverPosition(trapped,g);trapped.cocoonTimer=40;trapped.invulnerable=2;trapped.speedBoost=3;p.rescue=0;p.rescueTarget=null;p.rescueRole=null;trapped.rescuing=false}}else{p.rescue=0;p.rescueTarget=null;p.rescueRole=null;}
 if(p.interactPressed&&g.ritual.slots.length<4&&distance(p,pent)<=1.5){while(p.inventory.length&&g.ritual.slots.length<4){const item=p.inventory.shift();g.ritual.slots.push(item.type);item.state='placed'}if(g.ritual.slots.length===4&&g.ritual.state==='LOCKED')g.ritual.state='READY';continue}
 if(p.interactPressed&&p.input?.aimItem){const item=g.items.find(q=>q.id===p.input.aimItem&&q.state==='ground'&&distance(p,q)<=2&&!lineBlocked(p,q,g,true)),cap=p.role==='engineer'?2:1;if(item&&p.inventory.length<cap){item.state='carried';p.inventory.push(item)}continue}
 }
 const reader=g.players.find(p=>p.state==='FREE'&&locationFor(p)===BASEMENT&&p.input?.interact&&distance(p,point(108,11))<=1.5);
 const emergency=g.players.some(p=>p.state==='CARRIED'||p.state==='COCOONED');
 if(g.ritual.slots.length===4){
  if(emergency){
   if(g.ritual.progress>0&&!g.ritual.emergencyExpired){
    if(g.ritual.state!=='FROZEN_EMERGENCY'){g.ritual.state='FROZEN_EMERGENCY';g.ritual.crisis=15}
    else g.ritual.crisis=Math.max(0,g.ritual.crisis-dt);
    if(g.ritual.crisis<=0){g.ritual.progress=0;g.ritual.state='READY';g.ritual.emergencyExpired=true}
   }else if(g.ritual.progress===0){g.ritual.state='READY';g.ritual.crisis=0}
  }else{
   g.ritual.emergencyExpired=false;g.ritual.crisis=0;
   if(reader){g.ritual.state='ACTIVE';g.ritual.progress=Math.min(RITUAL_DURATION,g.ritual.progress+dt)}
   else if(g.ritual.progress>0){g.ritual.state='PAUSED_ROLLBACK';g.ritual.progress=Math.max(0,g.ritual.progress-5*dt);if(g.ritual.progress<=0)g.ritual.state='READY'}
   else g.ritual.state='READY';
  }
 }
 if(g.ritual.progress>=RITUAL_DURATION-1e-9){g.ritual.progress=RITUAL_DURATION;g.status='VICTORY';m.state='DESPAWNED';return}
 const captured=g.players.filter(p=>['CARRIED','COCOONED'].includes(p.state));if(captured.length===g.players.length){g.status='DEFEAT';return}const carried=g.players.find(p=>p.state==='CARRIED');if(carried){m.state='CARRY_TO_COCOON';const cocoon=m.cocoonTarget||(m.cocoonTarget=cocoonForPosition(locationFor(m)===BASEMENT?m:BASEMENT_ENTRY));const cocoonPoint={...point(cocoon.x<108?103.55:112.45,cocoon.z),location:BASEMENT};moveToward(m,cocoonPoint,2.8*.85,dt,g);carried.x=m.x;carried.z=m.z;carried.location=locationFor(m);carried.stairsProgress=m.stairsProgress??null;carried.stairsZ=m.stairsZ??null;carried.stairsFrom=m.stairsFrom||null;carried.stairsTo=m.stairsTo||null;carried.stairsLinkId=m.stairsLinkId||null;if(locationFor(m)===BASEMENT&&distance(m,cocoonPoint)<1.25){m.attackTimer+=dt;if(m.attackTimer>=.5-1e-9){carried.state='COCOONED';carried.x=cocoon.x;carried.z=cocoon.z;carried.location=BASEMENT;carried.stairsProgress=null;carried.stairsZ=null;carried.stairsFrom=null;carried.cocoonSide=cocoon.x<108?'left':'right';carried.cocoonTimer=40;m.carryId=null;m.cocoonTarget=null;m.attackTimer=0;m.patrolExit=10;m.noise=null;m.investigate=0;m.target=null;m.state='PATROL'}}else m.attackTimer=0}else if(m.state!=='DESPAWNED'){const rage=g.ritual.progress>0&&g.ritual.state!=='FROZEN_EMERGENCY';const forcedExit=m.patrolExit>0&&!rage&&!(m.noise&&m.investigate>0&&['recorder','hammer','footstep','squeaky_floor'].includes(m.noise.kind));if(rage){m.state='RITUAL_RAGE';m.patrolExit=0;if(m.taunt>0){m.taunt=Math.max(0,m.taunt-dt);moveToward(m,m.tauntTarget,3,dt,g)}else moveToward(m,{...point(108,11),location:BASEMENT},3.2,dt,g)}else if(forcedExit){m.state='PATROL';m.patrolExit=Math.max(0,m.patrolExit-dt);moveToward(m,{...point(29,10),location:GROUND},2.8,dt,g)}else{const visible=g.players.find(p=>p.state==='FREE'&&locationFor(p)===locationFor(m)&&physicalDistance(m,p)<=3.2&&facing(m,p)&&!lineBlocked(m,p,g)),audible=g.players.find(p=>p.state==='FREE'&&locationFor(p)===locationFor(m)&&physicalDistance(m,p)<=1.8&&!p.input?.crouch);if(visible||audible){const target=visible||audible;if((m.noise&&!m.noise.reacted&&m.investigate>0)||(audible&&m.state!=='HUNT')){reactToSound(g);if(m.noise)m.noise.reacted=true}m.state='HUNT';m.patrolExit=0;m.target={...point(target.x,target.z),location:locationFor(target),stairsProgress:target.stairsProgress,stairsLinkId:target.stairsLinkId};moveToward(m,m.target,3,dt,g)}else if(m.noise&&m.investigate>0){if(!m.noise.reacted){reactToSound(g);m.noise.reacted=true}m.state='INVESTIGATE';m.patrolExit=0;moveToward(m,m.noise,2.4,dt,g);m.investigate-=dt;if(distance(m,m.noise)<.5)m.investigate=0}else{m.state='PATROL';m.noise=null;m.patrolExit=Math.max(0,m.patrolExit-dt);const wp=WAYPOINTS[m.waypoint],window=g.windows.find(w=>w.id===PATROL_WINDOWS[m.waypoint]);if(window&&window.hp>0&&distance(m,window)<1.2){/* remain at the window until its boards are removed */}else{moveToward(m,point(...wp),1.8,dt,g);if(distance(m,point(...wp))<.25&&(!window||window.hp===0))m.waypoint=(m.waypoint+1)%WAYPOINTS.length}}}for(const p of g.players){if(forcedExit||p.state!=='FREE'||locationFor(p)!==locationFor(m))continue;if(rage&&p.role==='engineer'&&p.input?.run&&physicalDistance(m,p)<=3.5&&m.taunt<=0){m.taunt=4;m.tauntTarget=point(p.x,p.z)}if(physicalDistance(m,p)<=entityRadius(m)+entityRadius(p)&&(locationFor(m)===STAIRS||!lineBlocked(m,p,g,false,entityRadius(m)))&&p.invulnerable<=0){for(const [index,item] of p.inventory.entries())dropItem(g,p,item,index);p.inventory=[];p.state='CARRIED';m.carryId=p.id;m.cocoonTarget=null;m.attackTimer=0;if(g.ritual.progress>0&&reader&&p!==reader){g.ritual.state='FROZEN_EMERGENCY';g.ritual.crisis=15;g.ritual.emergencyExpired=false}else if(p===reader||!g.ritual.progress){g.ritual.progress=0;g.ritual.crisis=0;g.ritual.state=g.ritual.slots.length===4?'READY':'LOCKED'}break}}}
 for(const p of g.players)if(p.state==='COCOONED'){if(!p.rescuing)p.cocoonTimer-=dt;if(p.cocoonTimer<=0)g.status='DEFEAT'}for(const w of g.windows){const repairer=g.players.find(p=>p.state==='FREE'&&p.role==='engineer'&&p.input?.tool&&distance(p,w)<=2),monsterAtWindow=m.state==='PATROL'&&w.hp>0&&distance(m,w)<1.2;if(monsterAtWindow&&m.state==='PATROL'&&!repairer&&!m.windowConflictWindow){w.breakProgress+=dt;if(w.breakProgress>=2.5){w.hp--;w.breakProgress=0}}else if(m.state!=='PATROL')w.breakProgress=0;else if(!repairer&&w.repairProgress>0)w.repairProgress=0}g.pings=g.pings.filter(p=>{p.ttl-=dt;return p.ttl>0})}
function facing(m,p){const angle=Math.atan2(-(p.x-m.x),-(p.z-m.z)),heading=Number.isFinite(m.yaw)?m.yaw:0,delta=Math.atan2(Math.sin(angle-heading),Math.cos(angle-heading));return Math.abs(delta)<=Math.PI/4}
function publicState(g,count){ensurePlayers(g);return{room:g.room,mode:g.mode,playersOnline:count,status:g.status,elapsed:g.elapsed,players:g.players.map(p=>({id:p.id,role:p.role,x:p.x,z:p.z,yaw:p.yaw,pitch:p.pitch,crouching:!!p.input?.crouch,running:!!p.input?.run&&!p.input?.crouch&&!!(p.input?.up||p.input?.down||p.input?.left||p.input?.right),...publicLocation(p),state:p.state,bot:p.bot,inventory:p.inventory.map(i=>i.type),cocoonTimer:p.cocoonTimer,rescue:p.rescue,rescueProgress:p.rescue,rescueTarget:p.rescueTarget,rescueAvailable:!!availableRescueTarget(p,g),rescuing:!!p.rescuing,receivedRescueProgress:p.state==='COCOONED'?(g.players.find(q=>q.rescuing&&q.rescueRole===p.role)?.rescue||0):0,recorderCooldown:p.recorderCooldown,invulnerable:p.invulnerable,speedBoost:p.speedBoost})),monster:{reactionId:g.monster.reactionId,x:g.monster.x,z:g.monster.z,yaw:g.monster.yaw,...publicLocation(g.monster),state:g.monster.state},items:g.items.filter(i=>i.state==='ground').map(i=>({type:i.type,x:i.x,y:i.y,z:i.z})),windows:g.windows.map(({id,x,z,hp,repairProgress,breakProgress})=>({id,x,z,hp,repairProgress,breakProgress})),ritual:{duration:RITUAL_DURATION,state:g.ritual.state,progress:g.ritual.progress,crisis:g.ritual.crisis,slots:g.ritual.slots},pings:g.pings}}
module.exports={createGame,tick,applyInput,publicState,attachHuman,detachHuman,positionFree,recoverPosition,cocoonInteractionPoint,rescueTarget,availableRescueTarget,cocoonForPosition,movePlayer,moveToward,interactionPoint,nextWaypoint,collisionRects,PLAYER_RADIUS};
