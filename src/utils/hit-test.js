import { Commands } from './path-commands.js';
import { Curve, getComponentOnCubicBezier } from './curves.js';
import { Constants } from '../constants.js';
import { mod, TWO_PI } from './math.js';

const TRANSPARENT_REGEX = /^(?:none|transparent)$/i;
const DEFAULT_PRECISION = 8;
const EPSILON = Number.EPSILON;
// World matrices store 32-bit floats, so a point on an edge can land slightly
// off it. Allow for 32 rounding steps of 2^-24, relative to the coordinates,
// but never for more than a hundredth of a pixel.
const ROUNDING = Math.pow(2, -19);
const MAX_ROUNDING = 0.01;

function createPoint(x, y) {
  return { x, y };
}

function pointsEqual(a, b, epsilon = EPSILON) {
  return Math.abs(a.x - b.x) <= epsilon && Math.abs(a.y - b.y) <= epsilon;
}

function svgAngle(ux, uy, vx, vy) {
  const dot = ux * vx + uy * vy;
  const len =
    Math.sqrt(ux * ux + uy * uy) * Math.sqrt(vx * vx + vy * vy) || 1e-12;
  let ang = Math.acos(Math.max(-1, Math.min(1, dot / len)));
  if (ux * vy - uy * vx < 0) {
    ang = -ang;
  }
  return ang;
}

function appendArcPoints(prev, anchor, precision, appendPoint) {
  if (!prev) {
    appendPoint(createPoint(anchor.x, anchor.y));
    return;
  }

  let rx = anchor.rx;
  let ry = anchor.ry;

  if (!(rx && ry)) {
    appendPoint(createPoint(anchor.x, anchor.y));
    return;
  }

  const xAxisRotation = ((anchor.xAxisRotation || 0) * Math.PI) / 180;
  const largeArcFlag = anchor.largeArcFlag ? 1 : 0;
  const sweepFlag = anchor.sweepFlag ? 1 : 0;

  rx = Math.abs(rx);
  ry = Math.abs(ry);

  const ax = prev.x;
  const ay = prev.y;
  const x = anchor.x;
  const y = anchor.y;

  const dx2 = (ax - x) / 2;
  const dy2 = (ay - y) / 2;

  const cosRot = Math.cos(xAxisRotation);
  const sinRot = Math.sin(xAxisRotation);

  let x1p = cosRot * dx2 + sinRot * dy2;
  let y1p = -sinRot * dx2 + cosRot * dy2;

  let rxs = rx * rx;
  let rys = ry * ry;

  const cr = (x1p * x1p) / rxs + (y1p * y1p) / rys;

  if (cr > 1) {
    const s = Math.sqrt(cr);
    rx *= s;
    ry *= s;
    rxs = rx * rx;
    rys = ry * ry;
  }

  const dq = rxs * y1p * y1p + rys * x1p * x1p;
  const pq = dq === 0 ? 0 : (rxs * rys - dq) / dq;
  let q = Math.sqrt(Math.max(0, pq));

  if (largeArcFlag === sweepFlag) {
    q = -q;
  }

  const cxp = (q * rx * y1p) / ry;
  const cyp = (-q * ry * x1p) / rx;

  const cx = cosRot * cxp - sinRot * cyp + (ax + x) / 2;
  const cy = sinRot * cxp + cosRot * cyp + (ay + y) / 2;

  const startAngle = svgAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  const delta =
    svgAngle(
      (x1p - cxp) / rx,
      (y1p - cyp) / ry,
      (-x1p - cxp) / rx,
      (-y1p - cyp) / ry
    ) % TWO_PI;

  const endAngle = startAngle + delta;
  const clockwise = sweepFlag === 0;

  const raw = endAngle - startAngle;
  const samePoints = Math.abs(raw) < Number.EPSILON;

  let angleDelta = mod(raw, TWO_PI);

  if (angleDelta < Number.EPSILON) {
    angleDelta = samePoints ? 0 : TWO_PI;
  }

  if (clockwise && !samePoints) {
    angleDelta = angleDelta === TWO_PI ? -TWO_PI : angleDelta - TWO_PI;
  }

  const steps = Math.max(Constants.Resolution, Math.max(precision * 2, 1));

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const angle = startAngle + t * angleDelta;

    let px = cx + rx * Math.cos(angle);
    let py = cy + ry * Math.sin(angle);

    if (xAxisRotation !== 0) {
      const tx = px - cx;
      const ty = py - cy;
      const cosR = Math.cos(xAxisRotation);
      const sinR = Math.sin(xAxisRotation);
      px = tx * cosR - ty * sinR + cx;
      py = tx * sinR + ty * cosR + cy;
    }

    appendPoint(createPoint(px, py));
  }
}

function buildPathHitParts(path, precision = DEFAULT_PRECISION) {
  const polygons = [];
  const segments = [];

  const vertices =
    path._renderer &&
    path._renderer.vertices &&
    path._renderer.vertices.length > 0
      ? path._renderer.vertices
      : path.vertices;

  if (!vertices || vertices.length === 0) {
    return { polygons, segments };
  }

  const limit = Math.max(1, Math.floor(precision));

  let currentPolygon = null;
  let firstPoint = null;
  let lastPoint = null;
  let prevVertex = null;

  const closePolygon = (forceClose) => {
    if (!currentPolygon) {
      return;
    }

    if (forceClose && !pointsEqual(firstPoint, lastPoint)) {
      segments.push({
        a: lastPoint,
        b: createPoint(firstPoint.x, firstPoint.y),
      });
    }

    // Fills close open subpaths too. pointInPolygons joins the last point to
    // the first, so the gap never becomes a stroke segment.
    if (currentPolygon.length > 1) {
      polygons.push(currentPolygon);
    }

    currentPolygon = null;
    firstPoint = null;
    lastPoint = null;
  };

  const appendPoint = (pt) => {
    if (!lastPoint) {
      lastPoint = pt;
      if (currentPolygon) {
        currentPolygon.push(pt);
      }
      return;
    }

    if (pointsEqual(lastPoint, pt)) {
      return;
    }

    segments.push({ a: lastPoint, b: pt });
    if (currentPolygon) {
      currentPolygon.push(pt);
    }
    lastPoint = pt;
  };

  for (let i = 0; i < vertices.length; i++) {
    const vertex = vertices[i];
    const command = vertex.command || (i === 0 ? Commands.move : Commands.line);

    if (command === Commands.move) {
      closePolygon(false);
      const pt = createPoint(vertex.x, vertex.y);
      currentPolygon = [pt];
      firstPoint = pt;
      lastPoint = pt;
      prevVertex = vertex;
      continue;
    }

    if (!prevVertex) {
      prevVertex = vertices[Math.max(i - 1, 0)];
    }

    if (command === Commands.line) {
      appendPoint(createPoint(vertex.x, vertex.y));
    } else if (command === Commands.curve) {
      // Match getSubdivisions' sampling without constructing Anchors (and
      // their control vectors) that are immediately copied into plain points.
      const right = prevVertex.controls && prevVertex.controls.right;
      const left = vertex.controls && vertex.controls.left;
      let x2 = (right || prevVertex).x;
      let y2 = (right || prevVertex).y;
      let x3 = (left || vertex).x;
      let y3 = (left || vertex).y;
      if (right && prevVertex._relative) {
        x2 += prevVertex.x;
        y2 += prevVertex.y;
      }
      if (left && vertex._relative) {
        x3 += vertex.x;
        y3 += vertex.y;
      }
      if (
        !(Math.abs(prevVertex.x - vertex.x) < 0.001 &&
          Math.abs(prevVertex.y - vertex.y) < 0.001)
      ) {
        const amount = (limit || Curve.RecursionLimit) + 1;
        for (let j = 1; j < amount; j++) {
          const t = j / amount;
          appendPoint(createPoint(
            getComponentOnCubicBezier(t, prevVertex.x, x2, x3, vertex.x),
            getComponentOnCubicBezier(t, prevVertex.y, y2, y3, vertex.y)
          ));
        }
      }
      appendPoint(createPoint(vertex.x, vertex.y));
    } else if (command === Commands.arc) {
      appendArcPoints(prevVertex, vertex, limit, appendPoint);
    } else if (command === Commands.close) {
      closePolygon(true);
      prevVertex = vertex;
      continue;
    } else {
      appendPoint(createPoint(vertex.x, vertex.y));
    }

    prevVertex = vertex;
  }

  closePolygon(!!path._closed || !!path.closed);

  return { polygons, segments };
}

function pointInPolygons(polygons, x, y, tolerance = 0, fillRule) {
  const toleranceSquared = tolerance * tolerance;
  let winding = 0;

  for (let i = 0; i < polygons.length; i++) {
    const polygon = polygons[i];
    if (!polygon || polygon.length < 3) {
      continue;
    }

    let lastIndex = polygon.length - 1;

    for (let j = 0; j < polygon.length; j++) {
      const v0 = polygon[lastIndex];
      const v1 = polygon[j];

      lastIndex = j;

      if (
        y < Math.min(v0.y, v1.y) - tolerance ||
        y > Math.max(v0.y, v1.y) + tolerance
      ) {
        continue;
      }

      // The outline belongs to the fill, whatever the winding beside it.
      if (distanceToSegmentSquared(x, y, v0, v1) <= toleranceSquared) {
        return true;
      }

      // Half-open y intervals skip horizontal edges and count shared vertices once.
      if ((v0.y > y) === (v1.y > y)) {
        continue;
      }

      // The cross product selects crossings to the right of the point.
      const cross = (v1.x - v0.x) * (y - v0.y) - (v1.y - v0.y) * (x - v0.x);
      if (v1.y > y && cross > 0) {
        winding++;
      } else if (v0.y > y && cross < 0) {
        winding--;
      }
    }
  }

  // Every crossing adds or subtracts one, so an odd sum means an odd count.
  return fillRule === 'evenodd' ? winding % 2 !== 0 : winding !== 0;
}

// Compares in world pixels, the unit of the rounding allowance.
function fillContains(polygons, matrix, x, y, fillRule) {
  const e = matrix.elements;
  const size = 1 + Math.abs(x) + Math.abs(y) + Math.abs(e[2]) + Math.abs(e[5]);
  const rounding = Math.min(size * ROUNDING, MAX_ROUNDING);
  // Stroke segments share these points and stay local, so project copies.
  const projected = polygons.map((polygon) =>
    polygon.map((pt) =>
      createPoint(
        e[0] * pt.x + e[1] * pt.y + e[2],
        e[3] * pt.x + e[4] * pt.y + e[5]
      )
    )
  );

  return pointInPolygons(projected, x, y, rounding, fillRule);
}

function distanceToSegmentSquared(x, y, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;

  if (Math.abs(dx) < EPSILON && Math.abs(dy) < EPSILON) {
    const ddx = x - a.x;
    const ddy = y - a.y;
    return ddx * ddx + ddy * ddy;
  }

  const t = ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy);
  const clamped = Math.max(0, Math.min(1, t));

  const cx = a.x + clamped * dx;
  const cy = a.y + clamped * dy;

  const ddx = x - cx;
  const ddy = y - cy;
  return ddx * ddx + ddy * ddy;
}

function distanceToSegments(segments, x, y) {
  if (!segments || segments.length === 0) {
    return Infinity;
  }

  let minDistance = Infinity;

  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const distance = distanceToSegmentSquared(x, y, segment.a, segment.b);
    if (distance < minDistance) {
      minDistance = distance;
    }
  }

  return Math.sqrt(minDistance);
}

function hasVisibleFill(shape, override) {
  if (typeof override === 'boolean') {
    return override;
  }

  const fill = shape.fill;

  if (shape.fillOpacity === 0 || (!fill && fill !== 0)) {
    return false;
  }

  if (typeof fill === 'string') {
    return !TRANSPARENT_REGEX.test(fill);
  }

  return true;
}

function hasVisibleStroke(shape, override) {
  const linewidth =
    typeof shape.linewidth === 'number'
      ? shape.linewidth
      : shape._linewidth || 0;

  if (typeof override === 'boolean') {
    return override && linewidth > 0;
  }

  if (shape.strokeOpacity === 0 || !(linewidth > 0)) {
    return false;
  }

  const stroke = shape.stroke;

  if (!stroke && stroke !== 0) {
    return false;
  }

  if (typeof stroke === 'string') {
    return !TRANSPARENT_REGEX.test(stroke);
  }

  return true;
}

function boundsContains(rect, x, y, tolerance = 0) {
  if (!rect) {
    return false;
  }

  // Only a first pass, so let through every point Shape#contains may accept.
  const padding = tolerance + MAX_ROUNDING;
  const left = rect.left - padding;
  const right = rect.right + padding;
  const top = rect.top - padding;
  const bottom = rect.bottom + padding;

  return x >= left && x <= right && y >= top && y <= bottom;
}

export {
  buildPathHitParts,
  pointInPolygons,
  fillContains,
  distanceToSegments,
  hasVisibleFill,
  hasVisibleStroke,
  boundsContains,
  MAX_ROUNDING,
};
