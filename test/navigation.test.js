const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, applyInput, tick, nextWaypoint, moveToward, positionFree, movePlayer, cocoonForPosition } = require('../src/game');

function joined() {
  const game = createGame('NAV001', 'coop');
  applyInput(game, 'one', 'engineer', {});
  applyInput(game, 'two', 'scout', {});
  tick(game, .01);
  game.monster.state = 'DESPAWNED';
  return game;
}

test('navigation returns a reachable route around a wall and stays on the same floor', () => {
  const game = joined(), entity = game.players[0];
  entity.x = 10; entity.z = 10;
  const target = { x: 14, z: 10 };
  const waypoint = nextWaypoint(game, entity, target);
  assert.ok(waypoint);
  assert.ok(positionFree(waypoint.x, waypoint.z, game, entity.colliderRadius));
  assert.ok(waypoint.x < 12 || waypoint.z < 9 || waypoint.z > 11, `route should detour around the table: ${JSON.stringify(waypoint)}`);
  moveToward(entity, target, 2, .2, game);
  assert.ok(positionFree(entity.x, entity.z, game, entity.colliderRadius));
});

test('radius-aware navigation permits the doorway for a player but not the wider monster', () => {
  const game = joined();
  const player = game.players[0];
  player.x = 13; player.z = 7;
  game.windows.find(window => window.id === 'north').open = true;
  assert.ok(nextWaypoint(game, player, { x: 13, z: 5 }));
  player.x = 17; player.z = 10;
  assert.ok(nextWaypoint(game, player, { x: 19, z: 10 }));
  assert.ok(player._navigationCache.path.some(point => point.x > 17.5 && point.x < 18.5 && point.z > 9.5 && point.z < 10.5), 'player route should pass the doorway');
  game.monster.x = 17; game.monster.z = 10; game.monster.colliderRadius = .8;
  assert.equal(nextWaypoint(game, game.monster, { x: 19, z: 10 }), null, 'wider entity cannot pass through the narrow doorway');
});

test('closed window blocks navigation and opening it invalidates route cache', () => {
  const game = joined(), player = game.players[0];
  player.x = 13; player.z = 7;
  const target = { x: 13, z: 5 };
  const detour=nextWaypoint(game, player, target);
  assert.ok(detour, 'the separate main entrance provides a detour around the closed window');
  assert.ok(player._navigationCache.path.some(point=>point.x>=15.5&&point.x<=16.5&&Math.abs(point.z-6)<.5),'closed window must route through the entrance');
  game.windows.find(window => window.id === 'north').open = true;
  const open = nextWaypoint(game, player, target);
  assert.ok(open, 'opening the window makes the route traversable');
  assert.ok(Math.abs(open.x-13)<=.5, 'opened window provides the direct route');
});

test('unreachable goal returns null', () => {
  const game = joined();
  assert.equal(nextWaypoint(game, { x: 2, z: 2, colliderRadius: 100 }, { x: 13, z: 6 }), null);
});

test('monster swept collision blocks a large movement step through a wall', () => {
  const game = joined(), monster = game.monster;
  monster.x = 16.5; monster.z = 12;
  movePlayer(monster, 19, 12, game);
  assert.ok(monster.x < 17.5, `monster must stop before the wall even on a large step, got ${monster.x}`);
  assert.ok(positionFree(monster.x, monster.z, game, monster.colliderRadius));
});

test('monster collider stops at rendered furniture and partition geometry', () => {
  const game = joined(), monster = game.monster;
  monster.x = 8; monster.z = 9;
  movePlayer(monster, 14, 9, game);
  assert.ok(monster.x < 10.28, `monster should stop before the rendered table, got ${monster.x}`);
  assert.ok(positionFree(monster.x, monster.z, game, monster.colliderRadius));
  monster.x = 16.5; monster.z = 12;
  movePlayer(monster, 19, 12, game);
  assert.ok(monster.x < 17.5, `monster should stop before the rendered partition, got ${monster.x}`);
  assert.ok(positionFree(monster.x, monster.z, game, monster.colliderRadius));
});

test('large safe movement steps do not cross solid walls', () => {
  const game = joined(), player = game.players[0];
  player.x = 2; player.z = 10;
  movePlayer(player, 38, 10, game);
  assert.ok(player.x < 7.5, `movement should stop at the solid wall, got ${player.x}`);
  assert.ok(positionFree(player.x, player.z, game));
});

test('recovery keeps an entity on its original floor', () => {
  const game = joined(), player = game.players[0];
  player.x = 13; player.z = 6;
  movePlayer(player, 13, 6, game);
  assert.ok(player.x < 90, `recovery must not teleport to basement: ${player.x}`);
  assert.ok(positionFree(player.x, player.z, game));
});

test('monster cannot capture a player through a solid partition', () => {
  const game = joined(), monster = game.monster, player = game.players[0];
  monster.x = 16.9; monster.z = 12; monster.yaw = Math.PI / 2; monster.state = 'HUNT';
  player.x = 19; player.z = 12; player.state = 'FREE'; player.invulnerable = 0;
  game.ritual.progress = 0;
  tick(game, .05);
  assert.equal(player.state, 'FREE');
  assert.ok(positionFree(monster.x, monster.z, game, monster.colliderRadius));
});

test('carrying monster routes to a free point beside the cocoon', () => {
  const game = joined(), monster = game.monster, carried = game.players[0];
  monster.x = 109; monster.z = 7; monster.state = 'CARRY_TO_COCOON';
  monster.carryId = carried.id; carried.state = 'CARRIED';
  const cocoon = cocoonForPosition(monster);
  for (let i = 0; i < 150; i++) tick(game, .05);
  assert.ok(positionFree(monster.x, monster.z, game, monster.colliderRadius));
  assert.equal(monster.state, 'PATROL');
  assert.equal(carried.state, 'COCOONED');
  assert.ok(cocoon.x === 102 || cocoon.x === 114);
});


test('monster world position remains continuous while traversing the stairwell', () => {
  const game = joined(), monster = game.monster;
  monster.x = 27; monster.z = 18; monster.location = 'GROUND'; monster.colliderRadius = .6;
  const target = { x: 109, z: 7, location: 'BASEMENT' };
  const visual = entity => entity.location === 'STAIRS'
    ? { x: 29 - 5 * entity.stairsProgress, y: -2.6 * entity.stairsProgress, z: entity.stairsZ }
    : { x: entity.x > 90 ? entity.x - 85 : entity.x, y: entity.x > 90 ? -2.6 : 0, z: entity.z };
  let previous = visual(monster), reached = false, maxStep = 0;
  for (let i = 0; i < 1200; i++) {
    moveToward(monster, target, 3, .05, game);
    const current = visual(monster), step = Math.hypot(current.x - previous.x, current.y - previous.y, current.z - previous.z);
    maxStep = Math.max(maxStep, step);
    assert.ok(step <= .7, `monster visual position jumped ${step.toFixed(3)}m in one 50ms tick`);
    previous = current;
    if (monster.location === 'BASEMENT') { reached = true; break; }
  }
  assert.ok(reached, 'monster should reach the basement through the stairwell');
  assert.ok(maxStep <= .7, `unexpected visual movement spike: ${maxStep.toFixed(3)}m`);
});
