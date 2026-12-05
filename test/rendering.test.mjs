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
