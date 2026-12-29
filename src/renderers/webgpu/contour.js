// Use the compact contour shader for small simple polygons. The general
// edge list handles multiple subpaths, self-intersections and longer curves.
const maxPoints = 128;

function append(points, x, y) {
  const n = points.length;
  if (n && Math.abs(points[n - 2] - x) + Math.abs(points[n - 1] - y) < 1e-8)
    return true;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  points.push(x, y);
  return true;
}

// Distance to the chord segment (including its ends) bounds the convex hull
// of the four controls. This also catches collinear curves that double back.
function distanceToSegment(x, y, ax, ay, dx, dy, length2) {
  const t = length2
    ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / length2))
    : 0;
  const ex = x - ax - t * dx,
    ey = y - ay - t * dy;
  return ex * ex + ey * ey;
}

function flatten(points, tolerance2, ax, ay, bx, by, cx, cy, dx, dy, depth) {
  const vx = dx - ax,
    vy = dy - ay,
    len2 = vx * vx + vy * vy;
  if (
    distanceToSegment(bx, by, ax, ay, vx, vy, len2) <= tolerance2 &&
    distanceToSegment(cx, cy, ax, ay, vx, vy, len2) <= tolerance2
  ) {
    return append(points, dx, dy);
  }
  if (depth >= 12) return false;
  const abx = (ax + bx) / 2,
    aby = (ay + by) / 2,
    bcx = (bx + cx) / 2,
    bcy = (by + cy) / 2;
  const cdx = (cx + dx) / 2,
    cdy = (cy + dy) / 2;
  const ex = (abx + bcx) / 2,
    ey = (aby + bcy) / 2,
    fx = (bcx + cdx) / 2,
    fy = (bcy + cdy) / 2;
  const mx = (ex + fx) / 2,
    my = (ey + fy) / 2;
  return (
    flatten(points, tolerance2, ax, ay, abx, aby, ex, ey, mx, my, depth + 1) &&
    flatten(points, tolerance2, mx, my, fx, fy, cdx, cdy, dx, dy, depth + 1)
  );
}

export function cubic(points, a, b, tolerance2) {
  const ar = a.controls.right,
    bl = b.controls.left;
  return flatten(
    points,
    tolerance2,
    a.x,
    a.y,
    ar.x + (a.relative ? a.x : 0),
    ar.y + (a.relative ? a.y : 0),
    bl.x + (b.relative ? b.x : 0),
    bl.y + (b.relative ? b.y : 0),
    b.x,
    b.y,
    0,
  );
}

export function updateContour(path, cache, pixelsPerUnit) {
  const vertices = path._renderer.vertices;
  const points = cache.points;
  points.length = 0;
  if (!path._renderer.closed || !vertices.length || vertices[0].command !== 'M')
    return false;
  const first = vertices[0];
  if (!append(points, first.x, first.y)) return false;
  // A zoom bucket amortizes subdivisions while keeping geometric error below
  // one fifth of a backing-store pixel, including under skew/nonuniform scale.
  cache.zoom = Math.pow(2, Math.ceil(Math.log2(Math.max(1, pixelsPerUnit))));
  const tolerance2 = Math.pow(0.2 / cache.zoom, 2);
  cache.curved = false;
  for (let i = 1; i < vertices.length; i++) {
    if (points.length > maxPoints * 2) return false;
    const v = vertices[i];
    switch (v.command) {
      case 'L':
        if (!append(points, v.x, v.y)) return false;
        break;
      case 'C':
        cache.curved = true;
        if (!cubic(points, vertices[i - 1], v, tolerance2)) return false;
        if (i === vertices.length - 1 && !cubic(points, v, first, tolerance2))
          return false;
        break;
      case 'Z':
        if (i !== vertices.length - 1) return false;
        break;
      default:
        return false;
    }
  }
  let n = points.length;
  if (
    Math.abs(points[n - 2] - points[0]) + Math.abs(points[n - 1] - points[1]) <
    1e-7
  ) {
    points.length = n -= 2;
  }
  if (n < 6 || n > maxPoints * 2) return false;
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (let i = 0; i < n; i += 2) {
    left = Math.min(left, points[i]);
    right = Math.max(right, points[i]);
    top = Math.min(top, points[i + 1]);
    bottom = Math.max(bottom, points[i + 1]);
  }
  cache.left = left;
  cache.top = top;
  cache.right = right;
  cache.bottom = bottom;
  return true;
}

function cross(ax, ay, bx, by) {
  return ax * by - ay * bx;
}

function simple(points) {
  const n = points.length;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    for (let k = i + 4; k < n; k += 2) {
      const l = (k + 2) % n;
      if (l === i) continue;
      const ax = points[i],
        ay = points[i + 1],
        bx = points[j],
        by = points[j + 1];
      const cx = points[k],
        cy = points[k + 1],
        dx = points[l],
        dy = points[l + 1];
      if (
        Math.max(ax, bx) < Math.min(cx, dx) ||
        Math.max(cx, dx) < Math.min(ax, bx) ||
        Math.max(ay, by) < Math.min(cy, dy) ||
        Math.max(cy, dy) < Math.min(ay, by)
      )
        continue;
      if (
        cross(bx - ax, by - ay, cx - ax, cy - ay) *
          cross(bx - ax, by - ay, dx - ax, dy - ay) <=
          0 &&
        cross(dx - cx, dy - cy, ax - cx, ay - cy) *
          cross(dx - cx, dy - cy, bx - cx, by - cy) <=
          0
      )
        return false;
    }
  }
  return true;
}

// Convex mitered polygons can be evaluated with half planes, even when a
// thick stroke consumes the interior. For other simple polygons construct the
// two parallel outlines, rejecting offsets that fold or change topology.
export function updateStroke(cache, join, limit, half) {
  const pts = cache.points,
    n = pts.length;
  cache.outer = cache.inner = 0;
  cache.padding = half;
  cache.outline.length = 0;
  if (!simple(pts)) return false;
  if (!half || join === 'round') return true;
  if ((join !== 'miter' && join !== 'bevel') || !(limit > 0)) return false;
  let area = 0;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    area += pts[i] * pts[j + 1] - pts[i + 1] * pts[j];
  }
  const sign = Math.sign(area);
  if (!sign) return false;
  const normals = cache.normals;
  let convex = true,
    minDivisor = 2;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    const dx = pts[j] - pts[i],
      dy = pts[j + 1] - pts[i + 1];
    const length = Math.sqrt(dx * dx + dy * dy);
    if (!length) return false;
    normals[i] = (sign * dy) / length;
    normals[i + 1] = (-sign * dx) / length;
  }
  for (let i = 0; i < n; i += 2) {
    const p = (i + n - 2) % n;
    if (
      cross(normals[p], normals[p + 1], normals[i], normals[i + 1]) * sign <
      0
    )
      convex = false;
    minDivisor = Math.min(
      minDivisor,
      1 + normals[p] * normals[i] + normals[p + 1] * normals[i + 1],
    );
  }
  if (minDivisor < 1e-9) return false;
  const longest = Math.sqrt(2 / minDivisor);
  cache.padding = Math.max(1, Math.min(longest, limit)) * half;
  if (convex && join === 'miter' && longest <= limit) {
    cache.outer = sign > 0 ? -1 : -2;
    return true;
  }

  const outer = cache.outerPoints || (cache.outerPoints = []);
  const inner = cache.innerPoints || (cache.innerPoints = []);
  outer.length = inner.length = 0;
  let lastOuter = 0,
    lastInner = 0;
  for (let i = 0; i < n; i += 2) {
    const p = (i + n - 2) % n,
      x = pts[i],
      y = pts[i + 1];
    const nx = normals[p],
      ny = normals[p + 1],
      mx = normals[i],
      my = normals[i + 1];
    const divisor = 1 + nx * mx + ny * my;
    const sx = (nx + mx) / divisor,
      sy = (ny + my) / divisor;
    const outside = cross(nx, ny, mx, my) * sign >= 0;
    const bevel = join === 'bevel' || 2 > limit * limit * divisor;
    const oi = outer.length,
      ii = inner.length;
    if (outside && bevel)
      outer.push(x + half * nx, y + half * ny, x + half * mx, y + half * my);
    else outer.push(x + half * sx, y + half * sy);
    if (!outside && bevel)
      inner.push(x - half * nx, y - half * ny, x - half * mx, y - half * my);
    else inner.push(x - half * sx, y - half * sy);
    const dx = x - pts[p],
      dy = y - pts[p + 1];
    if (
      i &&
      ((outer[oi] - outer[lastOuter]) * dx +
        (outer[oi + 1] - outer[lastOuter + 1]) * dy <=
        0 ||
        (inner[ii] - inner[lastInner]) * dx +
          (inner[ii + 1] - inner[lastInner + 1]) * dy <=
          0)
    )
      return false;
    lastOuter = outer.length - 2;
    lastInner = inner.length - 2;
  }
  const dx = pts[0] - pts[n - 2],
    dy = pts[1] - pts[n - 1];
  if (
    (outer[0] - outer[lastOuter]) * dx +
      (outer[1] - outer[lastOuter + 1]) * dy <=
      0 ||
    (inner[0] - inner[lastInner]) * dx +
      (inner[1] - inner[lastInner + 1]) * dy <=
      0 ||
    !simple(outer) ||
    !simple(inner)
  )
    return false;
  cache.outer = outer.length / 2;
  cache.inner = inner.length / 2;
  cache.outline.push(...outer, ...inner);
  return true;
}
