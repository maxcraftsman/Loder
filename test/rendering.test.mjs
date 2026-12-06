import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const client = fs.readFileSync(new URL('../public/client.js', import.meta.url), 'utf8');

test('both floors remain renderable so the stairwell does not open to the purple scene background', () => {
  assert.match(client, /zoneA\.visible=true;zoneB\.visible=true;/);
  assert.doesNotMatch(client, /zoneA\.visible=showA|zoneB\.visible=showB/);
});

test('only the stable directional light casts shadows', () => {
  assert.match(client, /moon\.shadow\.normalBias=\.025/);
  assert.match(client, /moon\.shadow\.camera\.left=-24/);
  assert.match(client, /moon\.shadow\.camera\.right=24/);
  assert.match(client, /flashlight\.castShadow=false/);
  assert.doesNotMatch(client, /flashlight\.castShadow=true/);
});

test('window warmup works before a network snapshot and filters windows by floor after joining', () => {
  const updateSource = client.slice(client.indexOf('function updateWindowBoards('), client.indexOf('const rescueStations='));
  const floorSource = client.match(/^const floorOf=.*;$/m)[0];
  const board = { visible: false, position: {}, children: [{}, {visible:false}, {visible:false}] };
  const makeUpdater = new Function('windowBoards', 'myId', 'initialState', floorSource + '\nlet gameState=initialState,nextShadowRefresh=0;\n' + updateSource + '\nreturn {updateWindowBoards,setState:s=>{gameState=s}};');
  const updater = makeUpdater(new Map([['north',board]]), 'player', null);
  const state = { windows:[{id:'north',x:13,hp:2}] };
  updater.updateWindowBoards(state);
  assert.equal(board.visible,true);
  assert.equal(board.children[1].visible,true);
  assert.equal(board.children[2].visible,true);
  updater.setState({players:[{id:'player',location:'ATTIC',x:324}]});
  updater.updateWindowBoards(state);
  assert.equal(board.visible,false);
  updater.setState({players:[{id:'player',location:'GROUND',x:13}]});
  updater.updateWindowBoards(state);
  assert.equal(board.visible,true);
});

test('carried camera receives the local player including stair endpoints', () => {
  assert.match(client,/function carriedCamera\(monster,local\)\{\s*const zone=floorOf\(local\)/);
  assert.match(client,/carriedCamera\(monster,local\);/);
});
