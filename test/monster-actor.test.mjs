import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMonsterActor, animateActor } from '../public/actors.js';

test('animated monster skinned meshes are not frustum-culled', () => {
  const scene = new THREE.Group(), material = new THREE.MeshStandardMaterial();
  const meshes = Array.from({ length: 3 }, () => new THREE.SkinnedMesh(new THREE.BoxGeometry(), material));
  meshes.forEach(mesh => scene.add(mesh));
  const actor = createMonsterActor(THREE, { scene, animations: [] });
  assert.equal(meshes[0].frustumCulled, false);
  assert.equal(meshes[1].frustumCulled, false);
  assert.equal(meshes[2].parent, null, 'unused LOD geometry should be detached');
  assert.equal(actor.userData.actor.monster, true);
});

test('monster animation mode ignores a one-frame movement spike', () => {
  const scene = new THREE.Group(), bone = new THREE.Bone(); bone.name = 'root'; scene.add(bone);
  const clips = ['Idle1', 'walk', 'run_all'].map(name => new THREE.AnimationClip(name, 1, [
    new THREE.VectorKeyframeTrack('root.position', [0, 1], [0, 0, 0, 0, 0, 0])
  ]));
  const actor = createMonsterActor(THREE, { scene, animations: clips });
  animateActor(actor, { x: 0, z: 0, state: 'PATROL' }, 1 / 60);
  assert.equal(actor.userData.actor.currentMode, 'idle');
  animateActor(actor, { x: .2, z: 0, state: 'PATROL' }, 1 / 60);
  for (let i = 0; i < 12; i++) animateActor(actor, { x: .2, z: 0, state: 'PATROL' }, 1 / 60);
  assert.equal(actor.userData.actor.currentMode, 'idle', 'a single position spike must not restart the walk cycle');
  let x = .2;
  for (let i = 0; i < 30; i++) { x += .02; animateActor(actor, { x, z: 0, state: 'PATROL' }, 1 / 60); }
  assert.equal(actor.userData.actor.currentMode, 'walk', 'sustained movement should select the walk cycle');
});
