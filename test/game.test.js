const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, tick, applyInput, publicState, positionFree, recoverPosition } = require('../src/game');

test('new game contains required objectives and locked ritual', () => {
  const g = createGame('ABC123');
  assert.equal(g.items.length, 4);
  assert.equal(g.windows.length, 4);
  assert.equal(g.ritual.state, 'LOCKED');
});

test('WASD movement runs with one human and a bot placeholder in coop', () => {
  const g = createGame('MOVE03', 'coop');
  applyInput(g, 'one', 'engineer', { yaw: 0, up: true });
  const player = g.players[0];
  const startZ = player.z;
  tick(g, 0.05);
  assert.equal(g.started, true);
  assert.ok(player.z < startZ, 'W input must move the first human before a second joins');
});
test('second human can take over the waiting bot slot', () => {
  const g = createGame('ABC123', 'coop');
  applyInput(g, 'one', 'engineer', {});
  tick(g, 0.05);
  applyInput(g, 'two', 'scout', {});
  tick(g, 0.05);
  assert.equal(g.players.filter(p => p.id).length, 2);
  assert.equal(g.players.filter(p => p.bot).length, 0);
});

test('first-person movement moves forward and stops at the interior wall', () => {
  const g = createGame('MOVE01', 'coop');
  applyInput(g, 'one', 'engineer', { yaw: 0, up: true });
  applyInput(g, 'two', 'scout', {});
  const p = g.players[0];
  const startZ = p.z;
  tick(g, 0.05);
  assert.ok(p.z < startZ, 'W moves forward from the starting spawn');
  p.x = 17.3;
  p.z = 12;
  p.yaw = -Math.PI / 2;
  applyInput(g, 'one', 'engineer', { yaw: -Math.PI / 2, up: true });
  tick(g, 0.2);
  assert.ok(p.x <= 17.44 && p.x > 17.3, 'player collider should stop before the solid wall');
});

test('all player spawn points are outside the collision geometry', () => {
  const g = createGame('SPAWN01', 'coop');
  applyInput(g, 'one', 'engineer', {});
  const a = g.players[0];
  applyInput(g, 'two', 'scout', {});
  const b = g.players[1];
  assert.ok(positionFree(a.x, a.z), `engineer spawn ${a.x},${a.z} must be free`);
  assert.ok(positionFree(b.x, b.z), `scout spawn ${b.x},${b.z} must be free`);
});

test('embedded player is pushed out of collision geometry and can move again', () => {
  const g = createGame('RECOVER01', 'coop');
  applyInput(g, 'one', 'engineer', {});
  applyInput(g, 'two', 'scout', {});
  const p = g.players[0];
  p.x = 11;
  p.z = 9;
  recoverPosition(p);
  assert.ok(positionFree(p.x, p.z), 'recovery must place the player outside the table');
  const before = p.z;
  applyInput(g, 'one', 'engineer', { yaw: 0, up: true });
  tick(g, .1);
  assert.ok(p.z < before, 'player must resume movement after recovery');
});

test('player collider stops at fixed furniture', () => {
  const g = createGame('MOVE02', 'coop');
  applyInput(g, 'one', 'engineer', {});
  applyInput(g, 'two', 'scout', {});
  const p = g.players[0];
  p.x = 12.5;
  p.z = 9;
  p.yaw = Math.PI / 2;
  applyInput(g, 'one', 'engineer', { yaw: Math.PI / 2, up: true });
  tick(g, 0.2);
  assert.ok(p.x <= 12.2, 'table collision should block movement into the table');
});

test('solo starts with a human and an AI companion', () => {
  const g = createGame('SOLO01', 'solo');
  applyInput(g, 'human', 'engineer', {});
  tick(g, 0.05);
  assert.equal(g.started, true);
  assert.equal(g.players.length, 2);
  assert.equal(g.players.filter(p => p.bot).length, 1);
  assert.equal(publicState(g, 1).mode, 'solo');
});

test('solo AI contributes items to the ritual', () => {
  const g = createGame('SOLO02', 'solo');
  applyInput(g, 'human', 'engineer', {});
  const bot = g.players[1];
  g.items.forEach(i => { i.state = 'placed'; });
  g.ritual.slots = ['doll', 'mirror'];
  bot.x = 108;
  bot.z = 11;
  bot.botThink = 0;
  bot.inventory.push({ type: 'candle' }, { type: 'book' });
  tick(g, 0.3);
  assert.equal(g.ritual.slots.length, 4);
  assert.equal(g.ritual.state, 'ACTIVE');
});

test('ritual reaches victory after full progress', () => {
  const g = createGame('ABC123', 'coop');
  applyInput(g, 'one', 'engineer', {});
  applyInput(g, 'two', 'scout', {});
  tick(g, 0.05);
  g.ritual.slots = ['doll', 'mirror', 'candle', 'book'];
  g.ritual.state = 'READY';
  g.players[0].x = 108;
  g.players[0].z = 11;
  applyInput(g, 'one', 'engineer', { interact: true });
  g.ritual.progress = 9.99;
  tick(g, 0.05);
  assert.equal(g.status, 'VICTORY');
  assert.equal(g.monster.state, 'DESPAWNED');
});

test('public state omits internal server properties', () => {
  const g = createGame('ABC123');
  const view = publicState(g, 0);
  assert.equal(view.room, 'ABC123');
  assert.equal('timer' in view, false);
  assert.equal(view.players.length, 2);
});

test('ritual completes after exactly ten seconds of continuous reading at server tick rate', () => {
 for (const mode of ['solo','coop']) {
  const g=createGame('RITUAL10',mode);
  applyInput(g,'one','engineer',{});
  if(mode==='coop')applyInput(g,'two','scout',{});
  g.monster.state='DESPAWNED';
  g.items.forEach(i=>{i.state='placed'});
  g.ritual.slots=['doll','mirror','candle','book'];
  g.ritual.state='READY';
  const p=g.players[0];p.x=108;p.z=11;p.location='BASEMENT';
  applyInput(g,'one','engineer',{interact:true});
  for(let i=0;i<199;i++)tick(g,.05);
  assert.ok(g.status!=='VICTORY');
  assert.equal(publicState(g,1).ritual.duration,10);
  tick(g,.05);
  assert.equal(g.status,'VICTORY');
  assert.equal(g.ritual.progress,10);
 }
});


test('walk and run speeds match the approved 2 m/s and 4 m/s for both roles', () => {
  for (const role of ['engineer', 'scout']) {
    for (const [run, expectedSpeed] of [[false, 2], [true, 4]]) {
      const g = createGame('SPEED01', 'coop');
      applyInput(g, 'one', 'engineer', {});
      applyInput(g, 'two', 'scout', {});
      g.monster.state = 'DESPAWNED';
      const player = g.players.find(p => p.role === role);
      player.x = 26;
      player.z = 20;
      applyInput(g, player.id, player.role, { yaw: 0, up: true, run });
      const startZ = player.z;
      tick(g, 0.05);
      assert.ok(
        Math.abs((startZ - player.z) - expectedSpeed * 0.05) < 1e-8,
        `${role} ${run ? 'run' : 'walk'} speed should be ${expectedSpeed} m/s`
      );
    }
  }
});

test('both player roles can carry two items but cannot pick up a third', () => {
  for (const role of ['engineer', 'scout']) {
    const g = createGame('INV002', 'coop');
    applyInput(g, 'one', 'engineer', {});
    applyInput(g, 'two', 'scout', {});
    g.monster.state = 'DESPAWNED';
    const player = g.players.find(p => p.role === role);
    player.x = 26;
    player.z = 20;
    const [first, second, third] = g.items;
    [[26, 19], [27, 20], [25, 20]].forEach(([x, z], index) => {
      const item = [first, second, third][index];
      item.x = x;
      item.z = z;
      item.state = 'ground';
    });
    const pick = item => {
      applyInput(g, player.id, player.role, { interact: true, aimItem: item.id });
      tick(g, 0.05);
      applyInput(g, player.id, player.role, { interact: false });
      tick(g, 0.05);
    };
    pick(first);
    pick(second);
    pick(third);
    assert.deepEqual(player.inventory.map(item => item.type), [first.type, second.type]);
    assert.equal(third.state, 'ground');
  }
});
