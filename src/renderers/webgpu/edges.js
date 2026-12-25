/* eslint-env es6 */
import { Renderer as CanvasRenderer } from '../canvas.js';
import { cubic } from './contour.js';

// Edge lists preserve winding across holes, self intersections and disjoint
// subpaths. Two has already trimmed the path and its Bézier handles.
export function flattenPath(node, zoom) {
  const vertices = node._renderer.vertices;
  const result = [];
  let path, start;
  const tolerance = (0.04 / zoom) ** 2;
  for (let i = 0; i < vertices.length; i++) {
    const v = vertices[i],
      a = vertices[i - 1];
    if (!path || v.command === 'M') {
      start = v;
      path = { points: [v.x, v.y], closed: false };
      result.push(path);
      continue;
    }
    const p = path.points;
    switch (v.command) {
      case 'Z':
        path.closed = true;
        break;
      case 'C':
        if (!cubic(p, a, v, tolerance)) return null;
        if (
          i === vertices.length - 1 &&
          node._renderer.closed &&
          !cubic(p, v, start, tolerance)
        )
          return null;
        break;
      case 'A':
        if (!v.rx || !v.ry) p.push(v.x, v.y);
        else if (a.x !== v.x || a.y !== v.y) {
          // Share the SVG endpoint-to-arc math, without a drawing context.
          CanvasRenderer.Utils.renderSvgArcCommand(
            {
              lineTo(x, y) {
                p.push(x, y);
              },
            },
            a.x,
            a.y,
            v.rx,
            v.ry,
            v.largeArcFlag,
            v.sweepFlag,
            v.xAxisRotation,
            v.x,
            v.y,
          );
        }
        break;
      default:
        p.push(v.x, v.y);
    }
    if (
      path.closed &&
      i + 1 < vertices.length &&
      vertices[i + 1].command !== 'M'
    ) {
      path = { points: [start.x, start.y], closed: false };
      result.push(path);
    }
  }
  if (path && node._renderer.closed) path.closed = true;
  return result;
}

export function addEdges(out, p) {
  if (p.length < 6) return;
  let x = p[p.length - 2],
    y = p[p.length - 1];
  for (let i = 0; i < p.length; i += 2) {
    if (x !== p[i] || y !== p[i + 1]) out.push(x, y, p[i], p[i + 1]);
    x = p[i];
    y = p[i + 1];
  }
}

function normalize(pattern) {
  if (!pattern.length) return null;
  let total = 0;
  const lengths = Array.from(pattern, Number);
  if (lengths.length % 2) lengths.push(...lengths);
  for (const d of lengths) {
    if (!Number.isFinite(d) || d < 0) return null;
    total += d;
  }
  if (!total || !Number.isFinite(total)) return null;
  return { lengths, offset: (((pattern.offset || 0) % total) + total) % total };
}

// Restart the phase for each subpath. Keep contiguous dashes as polylines
// so a dash crossing a corner has a join instead of two caps.
function dash(path, pattern, limit) {
  const { lengths, offset } = pattern;
  const p = path.points,
    n = p.length;
  let phase = offset,
    index = 0;
  while (phase > 0 && phase >= lengths[index]) phase -= lengths[index++];
  let left = lengths[index] - phase;
  const runs = [];
  let run;
  for (let i = 2; i < n + (path.closed ? 2 : 0); i += 2) {
    const x = p[i - 2],
      y = p[i - 1],
      dx = p[i % n] - x,
      dy = p[(i % n) + 1] - y;
    const length = Math.hypot(dx, dy);
    if (!Number.isFinite(length)) return null;
    if (!length) continue;
    let distance = 0;
    while (distance < length) {
      if (--limit < 0) return null;
      const end = Math.min(distance + left, length);
      if (!(index % 2)) {
        if (!run) {
          run = [x + (dx * distance) / length, y + (dy * distance) / length];
          runs.push(run);
        }
        run.push(x + (dx * end) / length, y + (dy * end) / length);
      }
      left -= end - distance;
      if (left < 1e-9 || end === distance) {
        index = (index + 1) % lengths.length;
        left = lengths[index];
        if (index % 2 && left) run = null;
      }
      distance = end;
    }
  }
  if (path.closed && runs.length) {
    const first = runs[0],
      last = runs[runs.length - 1];
    if (
      Math.hypot(
        first[0] - p[0],
        first[1] - p[1],
        last[last.length - 2] - p[0],
        last[last.length - 1] - p[1],
      ) < 1e-7
    ) {
      if (first === last) return [{ points: first, closed: true }];
      runs[0] = runs.pop().concat(first.slice(2));
    }
  }
  return runs.map((points) => ({ points, closed: false }));
}

function arc(out, x, y, h, angle, turn, zoom) {
  const steps = Math.max(
    1,
    Math.ceil(
      Math.abs(turn) /
        Math.max(0.01, 2 * Math.acos(Math.max(0, 1 - 0.05 / (h * zoom)))),
    ),
  );
  for (let i = 1; i <= steps; i++) {
    const a = angle + (turn * i) / steps;
    out.push(x + h * Math.cos(a), y + h * Math.sin(a));
  }
}

function join(out, x, y, a, b, h, style, limit, zoom) {
  const cross = a.x * b.y - a.y * b.x;
  const dot = a.x * b.x + a.y * b.y;
  const divisor = 1 + dot;
  out.push(x + h * a.x, y + h * a.y);
  if (cross > 0) {
    // Interior overlaps wind in the same direction. No intersections or
    // special handling of strokes wider than the shape are required.
    out.push(x, y);
  } else if (style === 'round') {
    arc(out, x, y, h, Math.atan2(a.y, a.x), Math.atan2(cross || -0, dot), zoom);
    return;
  } else if (
    style === 'miter' &&
    divisor > 1e-9 &&
    2 <= limit * limit * divisor
  ) {
    out.push(x + (h * (a.x + b.x)) / divisor, y + (h * (a.y + b.y)) / divisor);
  }
  out.push(x + h * b.x, y + h * b.y);
}

function strokeEdges(out, path, node, h, zoom) {
  const p = path.points,
    closed = path.closed;
  const cap = node._cap || 'butt';
  const vertices = [];
  for (let i = 0; i < p.length; i += 2) {
    const prev = vertices[vertices.length - 1];
    if (!prev || Math.hypot(prev.x - p[i], prev.y - p[i + 1]) > 1e-8)
      vertices.push({ x: p[i], y: p[i + 1] });
  }
  const first = vertices[0];
  if (!first) return;
  const last = vertices[vertices.length - 1];
  if (
    closed &&
    vertices.length > 1 &&
    Math.hypot(first.x - last.x, first.y - last.y) < 1e-8
  )
    vertices.pop();
  const n = vertices.length;
  const side = [];
  if (n === 1) {
    if (p.length < 4 || closed) return;
    const { x, y } = first;
    if (cap === 'round') arc(side, x, y, h, 0, -Math.PI * 2, zoom);
    else if (cap === 'square')
      side.push(x - h, y - h, x - h, y + h, x + h, y + h, x + h, y - h);
    addEdges(out, side);
    return;
  }
  // Walk the left side forward and the right side backward. Closed strokes
  // have two rings of opposite winding. Open strokes join at their caps.
  for (let k = 0; k < 2; k++) {
    const normals = [];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = vertices[i],
        b = vertices[(i + 1) % n];
      const dx = b.x - a.x,
        dy = b.y - a.y,
        len = Math.hypot(dx, dy);
      normals.push({ x: -dy / len, y: dx / len });
    }
    for (let i = 0; i < n; i++) {
      const { x, y } = vertices[i];
      if (closed || (i && i < n - 1)) {
        join(
          side,
          x,
          y,
          normals[(i + n - 1) % n],
          normals[i],
          h,
          node._join || 'miter',
          node._miter || 10,
          zoom,
        );
      } else {
        const normal = normals[i ? i - 1 : 0];
        const extra = cap === 'square' ? (i ? h : -h) : 0;
        side.push(
          x + h * normal.x + extra * normal.y,
          y + h * normal.y - extra * normal.x,
        );
        if (i && cap === 'round')
          arc(side, x, y, h, Math.atan2(normal.y, normal.x), -Math.PI, zoom);
      }
    }
    if (closed || k) {
      addEdges(out, side);
      side.length = 0;
    }
    vertices.reverse();
  }
}

export function circlePaths(collection, radius, zoom) {
  const paths = [];
  for (const { x, y } of collection) {
    const points = [x + radius, y];
    arc(points, x, y, radius, 0, Math.PI * 2, zoom);
    paths.push({ points, closed: true });
  }
  return paths;
}

export function updateEdges(node, cache, zoom, half, paths) {
  const fill = cache.points,
    stroke = cache.outline;
  fill.length = stroke.length = 0;
  const pattern = normalize(node.dashes);
  if (!paths) return false;
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const path of paths) {
    const p = path.points;
    if (cache.fill[3]) addEdges(fill, p);
    if (half) {
      const lines = pattern ? dash(path, pattern, 65536) : [path];
      if (!lines) return false;
      for (const line of lines) strokeEdges(stroke, line, node, half, zoom);
    }
    for (let i = 0; i < p.length; i += 2) {
      left = Math.min(left, p[i]);
      right = Math.max(right, p[i]);
      top = Math.min(top, p[i + 1]);
      bottom = Math.max(bottom, p[i + 1]);
    }
  }
  for (let i = 0; i < stroke.length; i += 2) {
    left = Math.min(left, stroke[i]);
    right = Math.max(right, stroke[i]);
    top = Math.min(top, stroke[i + 1]);
    bottom = Math.max(bottom, stroke[i + 1]);
  }
  if (!paths.length) left = top = right = bottom = 0;
  cache.left = left;
  cache.top = top;
  cache.right = right;
  cache.bottom = bottom;
  cache.padding = 0;
  cache.outer = -3;
  cache.inner = stroke.length / 2;
  cache.curved = true;
  cache.zoom = zoom;
  return true;
}
