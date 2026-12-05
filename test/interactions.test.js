const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, tick, applyInput, positionFree, cocoonInteractionPoint } = require('../src/game');

function joined() {
  const game = createGame('INTERACT', 'coop');
  applyInput(game, 'p1', 'engineer', {});
  applyInput(game, 'p2', 'scout', {});
  tick(game, 0.01);
  return game;
}

test('holding E places ritual items once, not repeatedly', () => {
  const game = joined();
  const player = game.players[0];
  player.x = 108;
  player.z = 11;
  player.inventory = [{ type: 'doll' }, { type: 'mirror' }];
  applyInput(game, 'p1', 'engineer', { interact: true });
  tick(game, 0.05);
  assert.deepEqual(game.ritual.slots, ['doll', 'mirror']);
  tick(game, 0.05);
  assert.deepEqual(game.ritual.slots, ['doll', 'mirror']);
});

test('item pickup requires explicit target and clear path', () => {
  const game = joined();
  const player = game.players[0];
  const item = game.items[0];
  item.x = 11;
  item.z = 9;
  player.x = 9.6;
  player.z = 9;
  applyInput(game, 'p1', 'engineer', { interact: true });
  tick(game, 0.05);
  assert.equal(item.state, 'ground', 'proximity alone must not pick up');
  applyInput(game, 'p1', 'engineer', { interact: false });
  tick(game, 0.05);
  applyInput(game, 'p1', 'engineer', { interact: true, aimItem: item.id });
  tick(game, 0.05);
  assert.equal(item.state, 'carried', 'aimed, reachable item should be picked up');
});

test('closed window blocks passage and an open window allows it', () => {
  const game = joined();
  const window = game.windows.find(w => w.id === 'north');
  assert.equal(window.open, false);
  assert.equal(positionFree(13, 6, game), false);
  window.open = true;
  assert.equal(positionFree(13, 6, game), true);
  window.open = false;
  assert.equal(positionFree(13, 6, game), false);
});

test('cocoon interaction positions are reachable outside both wire cages', () => {
  const game = joined();
  for (const station of [{ x: 102, z: 14, cocoonSide: 'left' }, { x: 114, z: 14, cocoonSide: 'right' }]) {
    const pos = cocoonInteractionPoint(station);
    assert.ok(positionFree(pos.x, pos.z, game), `interaction point ${pos.x},${pos.z} should be walkable`);
  }
});

test('right cocoon interaction point is reachable and triggers rescue', () => {
  const game = joined();
  const rescuer = game.players[0], trapped = game.players[1];
  trapped.state = 'COCOONED'; trapped.x = 114; trapped.z = 14; trapped.cocoonSide = 'right';
  const point = cocoonInteractionPoint(trapped);
  assert.ok(positionFree(point.x, point.z, game));
  rescuer.x = point.x; rescuer.z = point.z;
  applyInput(game, 'p1', 'engineer', { interact: true }); tick(game, .1);
  assert.ok(rescuer.rescue > 0);
});

test('rescue only starts beside the trapped player and pauses death timer', () => {
  const game = joined();
  const rescuer = game.players[0];
  const trapped = game.players[1];
  trapped.state = 'COCOONED';
  trapped.x = 102;
  trapped.z = 14;
  trapped.cocoonTimer = 20;
  rescuer.x = 108;
  rescuer.z = 11;
  applyInput(game, 'p1', 'engineer', { interact: true });
  tick(game, 0.1);
  assert.equal(rescuer.rescue, 0);
  assert.ok(trapped.cocoonTimer < 20);
  rescuer.x = 103.05;
  rescuer.z = 14;
  const timerBefore = trapped.cocoonTimer;
  applyInput(game, 'p1', 'engineer', { interact: true });
  tick(game, 0.1);
  assert.ok(rescuer.rescue > 0);
  assert.equal(trapped.cocoonTimer, timerBefore);
});

test('holding E for three seconds frees a cocooned partner and grants rescue buffs', () => {
  const game = joined();
  const rescuer = game.players[0];
  const trapped = game.players[1];
  trapped.state = 'COCOONED';
  trapped.x = 102;
  trapped.z = 14;
  trapped.cocoonSide = 'left';
  trapped.cocoonTimer = 25;
  rescuer.x = 103.05;
  rescuer.z = 14;
  applyInput(game, 'p1', 'engineer', { interact: true });
  for (let i = 0; i < 30; i++) tick(game, 0.1);
  assert.equal(trapped.state, 'FREE');
  assert.equal(trapped.x, 103.05);
  assert.equal(trapped.z, 14);
  assert.ok(trapped.invulnerable > 0);
  assert.ok(trapped.speedBoost > 0);
});

test('dropping item places it on floor ahead of player', () => {
  const game = joined();
  const player = game.players[0];
  const item = { id: 'doll', type: 'doll', state: 'carried', x: player.x, y: 0.98, z: player.z };
  player.inventory.push(item);
  applyInput(game, 'p1', 'engineer', { drop: true, yaw: 0 });
  tick(game, 0.05);
  assert.equal(item.state, 'ground');
  assert.ok(item.z < player.z);
  assert.equal(item.y, 0.14);
});

test('player can open and close a nearby window with the interaction key', () => {
  const game = joined();
  const player = game.players[0];
  const window = game.windows.find(w => w.id === 'north');
  game.monster.state = 'DESPAWNED';
  player.x = 13;
  player.z = 7;
  applyInput(game, 'p1', 'engineer', { interact: true, aimWindow: 'north' });
  tick(game, 0.05);
  assert.equal(window.open, true);
  assert.equal(positionFree(13, 6, game), true);
  applyInput(game, 'p1', 'engineer', { interact: false });
  tick(game, 0.05);
  applyInput(game, 'p1', 'engineer', { interact: true, aimWindow: 'north' });
  tick(game, 0.05);
  assert.equal(window.open, false);
  assert.equal(positionFree(13, 6, game), false);
});
