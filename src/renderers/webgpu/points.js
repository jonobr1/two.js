/* eslint-env es6 */
import { maxScale } from './masks.js';

export function pointRadius(node, world) {
  return node.size / (node.sizeAttenuation ? 2 : 2 * (maxScale(world) || 1));
}

// Two.Points paints all discs in one fill followed by a single stroke. A
// separate draw per translucent point would overpaint overlapping interiors.
// Bucket these clouds into disjoint quads with short lists of nearby centers.
export function collectPoints(renderer, node, cache, alpha, half) {
  const m = cache.world;
  const radius = pointRadius(node, m);
  if (!(radius > 0)) return true;
  const det = Math.abs(m[0] * m[4] - m[1] * m[3]) * renderer.ratio;
  if (!det) return true;
  const dx = radius + half + (Math.abs(m[4]) + Math.abs(m[1])) / det;
  const dy = radius + half + (Math.abs(m[0]) + Math.abs(m[3])) / det;
  const points = node._renderer.collection;
  if (!half && alpha === 1 && cache.fill[3] === 1) {
    for (const { x, y } of points) {
      if (
        !renderer._quad(
          cache,
          node,
          alpha,
          0,
          x - dx,
          y - dy,
          x + dx,
          y + dy,
          x,
          y,
          -4,
          radius,
          0,
        )
      )
        return false;
    }
    return true;
  }
  const width = dx * 6,
    height = dy * 6;
  const cells = new Map();
  for (const { x, y } of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const minX = Math.floor((x - dx) / width),
      maxX = Math.floor((x + dx) / width);
    const minY = Math.floor((y - dy) / height),
      maxY = Math.floor((y + dy) / height);
    if (
      !Number.isSafeInteger(minX) ||
      !Number.isSafeInteger(minY) ||
      !Number.isSafeInteger(maxX) ||
      !Number.isSafeInteger(maxY)
    )
      continue;
    for (let row = minY; row <= maxY; row++) {
      for (let col = minX; col <= maxX; col++) {
        const key = row + ',' + col;
        let cell = cells.get(key);
        if (!cell) {
          cell = { row, col, centers: [] };
          cells.set(key, cell);
        }
        cell.centers.push(x, y);
      }
    }
  }
  const geometry = renderer._geometry;
  for (const { row, col, centers } of cells.values()) {
    const start = renderer._floats;
    renderer._floats += centers.length;
    if (renderer._floats * 4 > renderer._storageLimit) return false;
    geometry.reserve(renderer._floats);
    for (let i = 0; i < centers.length; i++) {
      if (geometry.data[start + i] !== Math.fround(centers[i])) {
        geometry.data.set(centers, start);
        geometry.dirty(start, renderer._floats);
        break;
      }
    }
    if (
      !renderer._quad(
        cache,
        node,
        alpha,
        half,
        col * width,
        row * height,
        (col + 1) * width,
        (row + 1) * height,
        start / 2,
        centers.length / 2,
        -6,
        radius,
        0,
      )
    )
      return false;
  }
  return true;
}
