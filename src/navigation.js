'use strict';

const CELL = 0.5;
const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function zoneFor(point) {
  if (point.x >= 300 && point.x < 400) return 'attic';
  if (point.x >= 200 && point.x < 300) return 'upper';
  return point.x >= 100 && point.x < 200 ? 'basement' : 'main';
}

function cellFor(point, bounds) {
  return { x: Math.round((point.x - bounds.minX) / CELL), z: Math.round((point.z - bounds.minZ) / CELL) };
}

function centerOf(cell, bounds) {
  return { x: bounds.minX + cell.x * CELL, z: bounds.minZ + cell.z * CELL };
}

function cellKey(cell) {
  return `${cell.x},${cell.z}`;
}

function heuristic(a, b) {
  const dx = Math.abs(a.x - b.x), dz = Math.abs(a.z - b.z);
  return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
}

class MinHeap {
  constructor() { this.values = []; }
  push(value) {
    const values = this.values;
    values.push(value);
    let index = values.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (values[parent].priority <= value.priority) break;
      values[index] = values[parent]; index = parent;
    }
    values[index] = value;
  }
  pop() {
    const values = this.values;
    if (!values.length) return null;
    const first = values[0], last = values.pop();
    if (values.length) {
      let index = 0;
      while (true) {
        let child = index * 2 + 1;
        if (child >= values.length) break;
        if (child + 1 < values.length && values[child + 1].priority < values[child].priority) child++;
        if (values[child].priority >= last.priority) break;
        values[index] = values[child]; index = child;
      }
      values[index] = last;
    }
    return first;
  }
  get length() { return this.values.length; }
}

function nearestCell(point, bounds, isFree, segmentFree, radius, maxRadius = 3) {
  const start = cellFor(point, bounds);
  const candidates = [];
  for (let dz = -maxRadius; dz <= maxRadius; dz++) for (let dx = -maxRadius; dx <= maxRadius; dx++) {
    const cell = { x: start.x + dx, z: start.z + dz }, center = centerOf(cell, bounds);
    const dist = Math.hypot(center.x - point.x, center.z - point.z);
    if (dist <= maxRadius * CELL + CELL && isFree(center.x, center.z, radius) && segmentFree(point, center, radius)) candidates.push({ cell, dist });
  }
  candidates.sort((a, b) => a.dist - b.dist);
  return candidates[0]?.cell || null;
}

function searchPath(start, goal, bounds, isFree, segmentFree, radius) {
  const startKey = cellKey(start), goalKey = cellKey(goal), open = new MinHeap();
  const cameFrom = new Map(), costs = new Map([[startKey, 0]]), cells = new Map([[startKey, start]]), closed = new Set();
  open.push({ cell: start, key: startKey, priority: heuristic(start, goal) });
  while (open.length) {
    const current = open.pop();
    if (closed.has(current.key)) continue;
    if (current.key === goalKey) {
      const path = [goal];
      let key = goalKey;
      while (key !== startKey) { key = cameFrom.get(key); if (!key) return null; path.push(cells.get(key)); }
      path.reverse();
      return path.map(cell => centerOf(cell, bounds));
    }
    closed.add(current.key);
    const currentPoint = centerOf(current.cell, bounds), currentCost = costs.get(current.key);
    for (const [dx, dz] of DIRECTIONS) {
      const next = { x: current.cell.x + dx, z: current.cell.z + dz }, nextKey = cellKey(next);
      if (closed.has(nextKey) || next.x < 0 || next.z < 0 || next.x >= bounds.width || next.z >= bounds.height) continue;
      const nextPoint = centerOf(next, bounds);
      if (!isFree(nextPoint.x, nextPoint.z, radius) || !segmentFree(currentPoint, nextPoint, radius)) continue;
      if (dx && dz) {
        const sideX = centerOf({ x: current.cell.x + dx, z: current.cell.z }, bounds);
        const sideZ = centerOf({ x: current.cell.x, z: current.cell.z + dz }, bounds);
        if (!isFree(sideX.x, sideX.z, radius) || !isFree(sideZ.x, sideZ.z, radius)) continue;
      }
      const nextCost = currentCost + (dx && dz ? Math.SQRT2 : 1);
      if (nextCost >= (costs.get(nextKey) ?? Infinity)) continue;
      costs.set(nextKey, nextCost); cameFrom.set(nextKey, current.key); cells.set(nextKey, next);
      open.push({ cell: next, key: nextKey, priority: nextCost + heuristic(next, goal) });
    }
  }
  return null;
}

function createNavigation({ bounds, defaultRadius, isFree, segmentFree, signature }) {
  return { bounds, defaultRadius, isFree, segmentFree, signature };
}

function nextWaypoint(game, entity, target) {
  const nav = game?._navigation;
  if (!nav || !entity || !target || !Number.isFinite(target.x) || !Number.isFinite(target.z)) return null;
  const radius = Number.isFinite(entity.colliderRadius) ? entity.colliderRadius : nav.defaultRadius;
  const zone = zoneFor(entity), bounds = nav.bounds[zone];
  const isFree = (x, z, r) => nav.isFree(game, x, z, r);
  const segmentFree = (a, b, r) => nav.segmentFree(game, a, b, r);
  if (zoneFor(target) !== zone) return null;
  const signature = nav.signature(game, radius), targetCell = cellFor(target, bounds), key = `${zone}|r${radius.toFixed(3)}|${signature}|${cellKey(targetCell)}`;
  let cache = entity._navigationCache;
  if (!cache || cache.key !== key) {
    const start = nearestCell(entity, bounds, isFree, segmentFree, radius);
    const goal = nearestCell(target, bounds, isFree, segmentFree, radius, 4);
    const path = start && goal ? searchPath(start, goal, bounds, isFree, segmentFree, radius) : null;
    cache = { key, path, index: 0, lastX: entity.x, lastZ: entity.z, stuck: 0 };
    Object.defineProperty(entity, '_navigationCache', { value: cache, writable: true, configurable: true, enumerable: false });
  }
  if (!cache.path?.length) return null;
  if (Math.hypot(entity.x - cache.lastX, entity.z - cache.lastZ) < 0.015) cache.stuck++; else cache.stuck = 0;
  cache.lastX = entity.x; cache.lastZ = entity.z;
  if (cache.stuck > 20) { delete entity._navigationCache; return nextWaypoint(game, entity, target); }
  while (cache.index < cache.path.length - 1 && Math.hypot(entity.x - cache.path[cache.index].x, entity.z - cache.path[cache.index].z) < 0.08) cache.index++;
  const waypoint = cache.path[cache.index];
  return { x: waypoint.x, z: waypoint.z };
}

module.exports = { nextWaypoint, createNavigation, CELL };
