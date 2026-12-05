const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { GROUND, STAIRS, BASEMENT, UPPER, ATTIC, nextStairLink, beginTransition, advanceTransition, publicLocation } = require('../src/stairs');
const { createGame, applyInput, tick, publicState, positionFree, collisionRects, movePlayer, nextWaypoint, moveToward } = require('../src/game');

test('ground-floor floor layers are split around the stairwell opening', () => {
  const client = fs.readFileSync(path.join(__dirname, '..', 'public', 'client.js'), 'utf8');
  const groundWorld = client.slice(client.indexOf('function buildWorldA()'), client.indexOf('function buildWorldB()'));
  const basementWorld = client.slice(client.indexOf('function buildWorldB()'), client.indexOf('function buildWorldC()'));
  assert.match(groundWorld, /floor\(zoneA,11\.5,15,23,30,mats\.grass\)/);
  assert.match(groundWorld, /floor\(zoneA,26\.5,2\.5,7,5,mats\.grass\)/);
  assert.match(groundWorld, /floor\(zoneA,26\.125,14\.95,4\.25,11\.9,mats\.grass\)/);
  assert.match(groundWorld, /floor\(zoneA,26\.125,14\.95,4\.25,11\.9,mats\.ground,-\.1\)/);
  assert.match(basementWorld, /floor\(zoneB,108,8,16,16,mats\.stone\)/);
});

test('stair progress descends, stops without input, reverses, then finishes downstairs', () => {
  const entity = { x: 29, z: 7, location: GROUND, stairsProgress: null, stairsFrom: null };
  assert.equal(beginTransition(entity, 1), true);
  advanceTransition(entity, 1, 2.5, 1);
  assert.equal(entity.location, STAIRS);
  assert.equal(entity.stairsProgress, 0.5);
  advanceTransition(entity, 0, 2.5, 1);
  assert.equal(entity.stairsProgress, 0.5);
  advanceTransition(entity, -1, 2.5, 1);
  assert.equal(entity.location, GROUND);
  assert.equal(entity.stairsProgress, null);
  assert.equal(beginTransition(entity, 1), true);
  advanceTransition(entity, 1, 2.5, 2);
  assert.equal(entity.location, BASEMENT);
  assert.equal(entity.stairsProgress, null);
});

test('upstairs transition starts at basement progress and lands on ground', () => {
  const entity = { x: 109, z: 7, location: BASEMENT, stairsProgress: null, stairsFrom: null };
  assert.equal(beginTransition(entity, -1), true);
  assert.equal(entity.stairsProgress, 1);
  advanceTransition(entity, -1, 2.5, 2);
  assert.equal(entity.location, GROUND);
  assert.equal(entity.stairsProgress, null);
});

test('public game state exposes location separately from life state', () => {
  const game = createGame('STAIRS1', 'coop');
  applyInput(game, 'one', 'engineer', {});
  applyInput(game, 'two', 'scout', {});
  const player = game.players[0];
  beginTransition(player, 1);
  advanceTransition(player, 1, 1, 1);
  const view = publicState(game, 2);
  assert.equal(view.players[0].location, STAIRS);
  assert.equal(view.players[0].state, 'FREE');
  assert.equal(view.players[0].stairsProgress, player.stairsProgress);
  assert.deepEqual(publicLocation(player), { location: STAIRS, stairsProgress: player.stairsProgress, stairsZ: player.stairsZ, stairsFrom: GROUND, stairsTo: BASEMENT, stairsLinkId: 'basement', stairsStartX: 29, stairsEndX: 109, stairsStartY: 0, stairsEndY: -2.6 });
});

test('reaching a landing cannot immediately retrigger the transition', () => {
  const game = createGame('STAIRS2', 'coop');
  applyInput(game, 'one', 'engineer', {});
  applyInput(game, 'two', 'scout', {});
  const player = game.players[0];
  game.monster.state = 'DESPAWNED';
  player.x = 29;
  player.z = 7;
  player.yaw = Math.PI / 2;
  applyInput(game, 'one', 'engineer', { up: true, yaw: Math.PI / 2 });
  tick(game, .05);
  assert.equal(player.location, STAIRS);
  for (let i = 0; i < 45; i++) tick(game, .05);
  assert.equal(player.location, BASEMENT);
  player.x = 109;
  player.z = 7;
  applyInput(game, 'one', 'engineer', { up: true, yaw: Math.PI / 2 });
  tick(game, .05);
  assert.notEqual(player.location, STAIRS);
});

test('stairwell walls block player and monster-sized movement', () => {
  const game = createGame('STAIRS4', 'coop');
  const sideWalls = collisionRects(game).filter(rect => [23.6, 108.6].includes(rect[0]));
  assert.equal(sideWalls.length, 6);
  assert.equal(positionFree(26, 5.85, game), false);
  assert.equal(positionFree(26, 8.15, game), false);
  assert.equal(positionFree(111, 5.85, game), false);
  assert.equal(positionFree(111, 8.15, game), false);
  const player = { x: 26, z: 5.3, colliderRadius: .32 };
  movePlayer(player, 26, 6.2, game);
  assert.ok(player.z < 5.75, `player should stop at the stairwell wall, got z=${player.z}`);
  const monster = { x: 26, z: 5.1, colliderRadius: .6 };
  movePlayer(monster, 26, 6.4, game);
  assert.ok(monster.z < 5.75, `monster should stop at the stairwell wall, got z=${monster.z}`);
  const basementPlayer = { x: 111, z: 5.3, colliderRadius: .32 };
  movePlayer(basementPlayer, 111, 6.2, game);
  assert.ok(basementPlayer.z < 5.75, `basement player should stop at the stairwell wall, got z=${basementPlayer.z}`);
});

test('player can enter the stairs from the basement and climb upward', () => {
  const game = createGame('STAIRS3', 'coop');
  applyInput(game, 'one', 'engineer', {});
  applyInput(game, 'two', 'scout', {});
  const player = game.players[0];
  game.monster.state = 'DESPAWNED';
  player.x = 109;
  player.z = 7;
  applyInput(game, 'one', 'engineer', { up: true, yaw: -Math.PI / 2 });
  tick(game, .05);
  assert.equal(player.location, STAIRS);
  assert.ok(player.stairsProgress < 1);
  for (let i = 0; i < 45; i++) tick(game, .05);
  assert.equal(player.location, GROUND);
});

test('stair movement follows view direction and permits bounded lateral movement',()=>{
 const game=createGame('STAIRS5','coop');applyInput(game,'one','engineer',{});applyInput(game,'two','scout',{});
 game.monster.state='DESPAWNED';const p=game.players[0];p.x=29;p.z=7;
 applyInput(game,'one','engineer',{up:true,yaw:0});tick(game,.05);assert.equal(p.location,GROUND);
 p.x=29;p.z=7;applyInput(game,'one','engineer',{up:true,yaw:Math.PI/2});tick(game,.05);
 assert.equal(p.location,STAIRS);const first=p.stairsProgress;
 applyInput(game,'one','engineer',{up:true,yaw:0});for(let i=0;i<8;i++)tick(game,.05);
 assert.ok(Math.abs(p.stairsProgress-first)<1e-8);assert.ok(p.stairsZ<7&&p.stairsZ>=6.4);
 applyInput(game,'one','engineer',{up:true,yaw:-Math.PI/2});tick(game,.05);assert.ok(p.location===GROUND||p.stairsProgress<first);
});
test('upper stair opening cannot be crossed on the flat ground floor',()=>{
 const game=createGame('STAIRS6','coop');assert.equal(positionFree(26,7,game),false);assert.equal(positionFree(26,22,game),false);
 assert.equal(positionFree(29,7,game),true);
});


test('upper stair link transitions between ground floor and upper floor', () => {
  const entity = { x: 29, z: 22, location: GROUND };
  assert.equal(beginTransition(entity, 1, 'upper'), true);
  advanceTransition(entity, 1, 1.6, 1);
  assert.equal(entity.location, STAIRS);
  assert.equal(entity.stairsProgress, 0.32);
  assert.equal(publicLocation(entity).stairsTo, UPPER);
  advanceTransition(entity, 1, 3.4, 1);
  assert.equal(entity.location, UPPER);
  assert.equal(entity.x, 224);
  assert.equal(entity.stairsProgress, null);
  assert.equal(beginTransition(entity, -1, 'upper'), true);
  advanceTransition(entity, -1, 3.2, 1);
  advanceTransition(entity, -1, 3.2, 1);
  assert.equal(entity.location, GROUND);
  assert.equal(entity.x, 29);
});

test('player can enter and leave the upper staircase through normal movement', () => {
  const game = createGame('UPPER-STAIR', 'coop');
  applyInput(game, 'one', 'engineer', { yaw: Math.PI / 2, up: true });
  const player = game.players[0];
  player.x = 29.2;
  player.z = 22;
  player.yaw = Math.PI / 2;
  game.monster.state = 'DESPAWNED';
  for (let i = 0; i < 55 && player.location !== UPPER; i++) tick(game, 0.05);
  assert.equal(player.location, UPPER);
  assert.equal(player.x, 224);

  applyInput(game, 'one', 'engineer', { yaw: -Math.PI / 2, up: true });
  player.x = 224.2;
  player.z = 22;
  player.yaw = -Math.PI / 2;
  for (let i = 0; i < 55 && player.location !== GROUND; i++) tick(game, 0.05);
  assert.equal(player.location, GROUND);
  assert.equal(player.x, 29);
});

test('attic staircase connects upper floor to attic in both directions',()=>{
 const e={x:229,z:12.8,location:UPPER};
 assert.equal(beginTransition(e,1,'attic'),true);
 advanceTransition(e,1,2.5,1);
 assert.equal(publicLocation(e).stairsLinkId,'attic');
 advanceTransition(e,1,2.5,1);
 assert.equal(e.location,ATTIC);assert.equal(e.x,324);
 assert.equal(beginTransition(e,-1,'attic'),true);
 advanceTransition(e,-1,5,1);
 assert.equal(e.location,UPPER);assert.equal(e.x,229);
 assert.equal(nextStairLink(ATTIC,BASEMENT).id,'attic');
 assert.equal(nextStairLink(BASEMENT,ATTIC).id,'basement');
 assert.equal(nextStairLink(GROUND,ATTIC).id,'upper');
});
test('all 18 room reference points and both attic landings are walkable',()=>{
 const layout=require('../public/house-layout.json'),game=createGame('WORLD01');
 assert.equal(Object.values(layout).reduce((sum,floor)=>sum+floor.rooms.length,0),18);
 for(const floor of Object.values(layout))for(const [name,x,z] of floor.rooms)
  assert.ok(positionFree(x,z,game),name+' must be walkable');
 assert.ok(positionFree(229,12.8,game));
 assert.ok(positionFree(324,12.8,game));
 assert.equal(positionFree(326,12.8,game),false);
 assert.equal(positionFree(305,10,game),false);
});
test('attic transition is driven by authoritative player movement',()=>{
 const game=createGame('ATTIC','coop');
 applyInput(game,'one','engineer',{});
 applyInput(game,'two','scout',{});
 const p=game.players[0];game.monster.state='DESPAWNED';
 p.x=229.1;p.z=12.8;p.location=UPPER;
 applyInput(game,'one','engineer',{yaw:Math.PI/2,up:true});
 for(let i=0;i<60&&p.location!==ATTIC;i++)tick(game,.05);
 assert.equal(p.location,ATTIC);
 applyInput(game,'one','engineer',{yaw:-Math.PI/2,up:true});
 for(let i=0;i<70&&p.location!==UPPER;i++)tick(game,.05);
 assert.equal(p.location,UPPER);
});

test('all room reference points are reachable from every stair landing on their floor',()=>{
 const layout=require('../public/house-layout.json'),game=createGame('WORLD01-REACH');
 const landings={ground:[[29,7],[29,22]],basement:[[109,7]],upper:[[224,22],[229,12.8]],attic:[[324,12.8]]};
 for(const [floor,plan] of Object.entries(layout))for(const [sx,sz] of landings[floor])for(const [name,x,z] of plan.rooms){
  assert.ok(nextWaypoint(game,{x:sx,z:sz},{x,z}),floor+': '+name+' from '+sx+','+sz);
  assert.ok(nextWaypoint(game,{x,z},{x:sx,z:sz}),floor+': '+name+' to '+sx+','+sz);
 }
});

test('player and monster sized navigation can traverse basement to attic and back',()=>{
 const game=createGame('WORLD01-CROSS');
 for(const colliderRadius of [.32,.6])for(const [start,target] of [
  [{x:109,z:7,location:BASEMENT},{x:315,z:20,location:ATTIC}],
  [{x:324,z:12.8,location:ATTIC},{x:108,z:11,location:BASEMENT}]
 ]){
  const entity={...start,colliderRadius};
  let reached=false;
  for(let i=0;i<1800;i++){
   moveToward(entity,target,2.6,.05,game);
   if(entity.location===target.location&&Math.hypot(entity.x-target.x,entity.z-target.z)<.55){reached=true;break}
  }
  assert.ok(reached,start.location+' to '+target.location+' with radius '+colliderRadius);
 }
});
