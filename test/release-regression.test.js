const test=require('node:test');
const assert=require('node:assert/strict');
const {createGame,applyInput,tick,detachHuman,publicState}=require('../src/game');

test('full companion inventory is deposited even while other items remain',()=>{
 const g=createGame('BOT001','solo');applyInput(g,'human','engineer',{});
 g.monster.state='DESPAWNED';const bot=g.players[1],item=g.items[0];
 item.state='carried';bot.inventory=[item];bot.x=108;bot.z=11;bot.location='BASEMENT';
 tick(g,.05);assert.equal(item.state,'placed');assert.equal(bot.inventory.length,0);
 assert.ok(g.ritual.slots.includes(item.type));assert.ok(g.items.some(i=>i.state==='ground'));
});
test('disconnected human releases their role to a bot and a new human can take it',()=>{
 const g=createGame('JOIN01','coop');applyInput(g,'a','engineer',{up:true});applyInput(g,'b','scout',{});
 assert.equal(detachHuman(g,'a'),true);assert.equal(g.players[0].bot,true);
 assert.equal(g.players[0].id,null);assert.deepEqual(g.players[0].input,{});
 applyInput(g,'c','engineer',{});assert.equal(g.players[0].id,'c');assert.equal(g.players[0].bot,false);
 assert.equal(publicState(g,2).players.filter(p=>p.id).length,2);
});
test('ritual progress resets when a monster captures either partner',()=>{
 const g=createGame('RIT001','coop');applyInput(g,'a','engineer',{});applyInput(g,'b','scout',{});
 g.monster.state='DESPAWNED';g.ritual.slots=['doll','mirror','book','candle'];g.ritual.progress=5;g.ritual.state='ACTIVE';
 const p=g.players[1];p.state='COCOONED';p.x=102;p.z=14;p.location='BASEMENT';
 tick(g,.05);assert.equal(g.ritual.state,'READY');assert.equal(g.ritual.progress,0);assert.equal(g.ritual.crisis,0);
 p.state='FREE';tick(g,.05);assert.equal(g.ritual.state,'READY');assert.equal(g.ritual.progress,0);
});
test('a despawned monster stays despawned during simulation',()=>{
 const g=createGame('MON001','solo');applyInput(g,'a','engineer',{});g.monster.state='DESPAWNED';
 for(let i=0;i<10;i++)tick(g,.05);assert.equal(g.monster.state,'DESPAWNED');
});

test('companion collects a reachable item without getting stuck with a full inventory',()=>{
 const g=createGame('BOT002','solo');applyInput(g,'human','engineer',{});
 g.monster.state='DESPAWNED';const bot=g.players[1];
 g.items.forEach((item,i)=>{item.state=i===0?'ground':'placed';if(i===0){item.x=15;item.z=12;item.y=.98}});
 for(let i=0;i<180;i++)tick(g,.05);
 assert.ok(g.items[0].state!=='ground','companion must collect reachable item');
});

test('companion can carry all four items through both stair directions and finish the ritual',()=>{
 const g=createGame('BOT003','solo');applyInput(g,'human','engineer',{});g.monster.state='DESPAWNED';
 const locations=[[11,9],[15,12],[21,18],[29,20]];g.items.forEach((item,i)=>{[item.x,item.z]=locations[i]});
 for(let i=0;i<4400&&g.status!=='VICTORY';i++)tick(g,.05);
 assert.equal(g.ritual.slots.length,4);assert.equal(g.status,'VICTORY');
});

test('monster carries a player from the yard through the entrance and stairs, then rescue completes',()=>{
 const g=createGame('CYCLE1','coop');applyInput(g,'a','engineer',{});applyInput(g,'b','scout',{});
 const [carried,rescuer]=g.players,m=g.monster;m.x=4;m.z=3;m.state='CARRY_TO_COCOON';carried.state='CARRIED';m.carryId=carried.id;rescuer.invulnerable=1000;
 for(let i=0;i<1400&&carried.state==='CARRIED';i++)tick(g,.05);
 assert.equal(carried.state,'COCOONED');
 const {cocoonInteractionPoint}=require('../src/game');const p=cocoonInteractionPoint(carried);rescuer.x=p.x;rescuer.z=p.z;rescuer.location='BASEMENT';applyInput(g,'b','scout',{interact:true});
 for(let i=0;i<65&&carried.state!=='FREE';i++)tick(g,.05);
 assert.equal(carried.state,'FREE');assert.ok(carried.invulnerable>0);
});
test('item dropped facing a wall remains reachable',()=>{
 const g=createGame('DROP01','coop');applyInput(g,'a','engineer',{});applyInput(g,'b','scout',{});g.monster.state='DESPAWNED';
 const p=g.players[0],item=g.items[0];p.x=17.35;p.z=12;item.state='carried';p.inventory=[item];applyInput(g,'a','engineer',{drop:true,yaw:-Math.PI/2});tick(g,.05);
 assert.equal(item.state,'ground');assert.ok(item.x<17.75);
 const {positionFree}=require('../src/game');assert.ok(positionFree(item.x,item.z,g,.08));
});

// Exercise actual approaches, not just a teleport to one hardcoded interaction point.
test('both cages can be rescued from their accessible front and inner sides',()=>{
 for(const x of [102,114])for(const [dx,dz] of [[0,-1.15],[0,1.15],[x===102?1.15:-1.15,0]]){
  const g=createGame('RESCUEA','coop');applyInput(g,'a','engineer',{});applyInput(g,'b','scout',{});
  g.monster.state='DESPAWNED';const [a,b]=g.players;b.state='COCOONED';b.x=x;b.z=14;b.location='BASEMENT';b.cocoonSide=x===102?'left':'right';a.x=x+dx;a.z=14+dz;a.location='BASEMENT';
  assert.equal(publicState(g,2).players[0].rescueAvailable,true);
  const timer=b.cocoonTimer;applyInput(g,'a','engineer',{interact:true});for(let i=0;i<20;i++)tick(g,.05);
  assert.equal(b.cocoonTimer,timer);assert.ok(publicState(g,2).players[1].receivedRescueProgress>.9);
  applyInput(g,'a','engineer',{});tick(g,.05);assert.equal(a.rescue,0);assert.ok(b.cocoonTimer<timer);
  applyInput(g,'a','engineer',{interact:true});for(let i=0;i<60;i++)tick(g,.05);
  assert.equal(b.state,'FREE');assert.ok(b.invulnerable>0);
 }
});
test('rescue cannot start remotely or while on stairs',()=>{
 const g=createGame('RESCUEB','coop');applyInput(g,'a','engineer',{});applyInput(g,'b','scout',{});g.monster.state='DESPAWNED';
 const [a,b]=g.players;b.state='COCOONED';b.x=114;b.z=14;b.location='BASEMENT';a.x=112.95;a.z=14;a.location='STAIRS';a.stairsProgress=.8;
 applyInput(g,'a','engineer',{interact:true});tick(g,.05);assert.equal(a.rescue,0);
 a.location='BASEMENT';a.x=108;a.z=10;tick(g,.05);assert.equal(a.rescue,0);
});
test('monster actually leaves the basement after cocooning instead of immediately hunting a walking rescuer',()=>{
 const g=createGame('RESCUEC','coop');applyInput(g,'a','engineer',{});applyInput(g,'b','scout',{});
 const [a,b]=g.players,m=g.monster;a.state='COCOONED';a.x=114;a.z=14;a.location='BASEMENT';b.x=112.95;b.z=14;b.location='BASEMENT';
 m.x=112.2;m.z=14;m.state='PATROL';m.patrolExit=10;
 applyInput(g,'b','scout',{interact:true});for(let i=0;i<60;i++)tick(g,.05);
 assert.equal(a.state,'FREE');assert.equal(b.state,'FREE');assert.equal(m.state,'PATROL');assert.ok(m.patrolExit>0);
});
test('solo companion completes a real carry and rescue with an active monster',()=>{
 const g=createGame('RESCUED','solo');applyInput(g,'a','engineer',{});
 const [a,b]=g.players,m=g.monster;g.items.forEach((item,i)=>{[item.x,item.z]=[[11,9],[15,12],[21,18],[29,20]][i]});
 a.state='CARRIED';m.carryId=a.id;m.state='CARRY_TO_COCOON';m.x=109;m.z=7;
 b.x=24.39;b.z=9.5;
 let entered=false;
 for(let i=0;i<1000&&a.state!=='FREE'&&g.status!=='DEFEAT';i++){tick(g,.05);if(a.state==='COCOONED')entered=true}
 assert.ok(entered);assert.equal(a.state,'FREE');assert.equal(b.state,'FREE');assert.ok(a.invulnerable>0);
});

test('nearby running noise triggers a monster reaction but continuous noise is rate limited',()=>{
 const g=createGame('SOUND1','coop');applyInput(g,'a','engineer',{});applyInput(g,'b','scout',{});
 const [p,b]=g.players,m=g.monster;p.x=12;p.z=12;b.x=30;b.z=20;m.x=12;m.z=9.5;m.yaw=Math.PI;p.invulnerable=100;b.invulnerable=100;
 applyInput(g,'a','engineer',{run:true,up:true,yaw:Math.PI/2});tick(g,.05);
 assert.equal(publicState(g,2).monster.reactionId,1);
 for(let i=0;i<20;i++)tick(g,.05);assert.equal(m.reactionId,1);
});
test('holding sprint while stationary does not create footstep reactions',()=>{
 const g=createGame('SOUND2','coop');applyInput(g,'a','engineer',{run:true});applyInput(g,'b','scout',{});
 const [p,b]=g.players,m=g.monster;p.x=12;p.z=12;b.x=30;b.z=20;m.x=12;m.z=8;m.yaw=0;
 tick(g,.05);assert.equal(m.reactionId,0);
});

test('heard running noise triggers a reaction even if monster already sees a player',()=>{
 const g=createGame('SOUND3','coop');applyInput(g,'a','engineer',{});applyInput(g,'b','scout',{});
 const [p,b]=g.players,m=g.monster;p.x=12;p.z=12;b.x=30;b.z=20;m.x=12;m.z=9.5;m.yaw=Math.PI;p.invulnerable=100;b.invulnerable=100;m.state='HUNT';
 applyInput(g,'a','engineer',{run:true,up:true,yaw:Math.PI/2});tick(g,.05);
 assert.equal(publicState(g,2).monster.reactionId,1);
});
