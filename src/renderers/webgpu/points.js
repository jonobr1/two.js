/* eslint-env es6 */
import { maxScale } from './masks.js';

export function pointRadius(node, world) {
  return node.size / (node.sizeAttenuation ? 2 : 2 * (maxScale(world) || 1));
}

// Discs close enough to share a pixel always share a cell. Cells are a few
// discs wide, so a crowded one fails after a small number of comparisons.
function separate(cells, width, height) {
  for (const { centers } of cells.values()) {
    for (let i = 2; i < centers.length; i += 2) {
      for (let j = 0; j < i; j += 2) {
        if (
          Math.abs(centers[i] - centers[j]) < width &&
          Math.abs(centers[i + 1] - centers[j + 1]) < height
        )
          return false;
      }
    }
  }
  return true;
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
  // Discs that share no pixel can skip the search for nearby centers. Drawing
  // discs that do share one separately would thicken their antialiased edges.
  if (!half && separate(cells, dx * 2, dy * 2)) {
    for (const { x, y } of points) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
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
