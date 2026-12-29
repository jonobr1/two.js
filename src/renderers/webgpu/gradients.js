/* eslint-env es6 */
import { LinearGradient } from '../../effects/linear-gradient.js';
import { RadialGradient } from '../../effects/radial-gradient.js';
import { StorageBuffer } from './buffer.js';

// Two vec4s per gradient and five scalars per stop. Keep the tables separate:
// changing a focal point does not invalidate any colors or path instances.
const headerSize = 8;
const stopSize = 5;

function writeRecord(buffer, start, values) {
  for (let i = 0; i < values.length; i++) {
    if (buffer.data[start + i] !== values[i]) {
      buffer.data.set(values, start);
      buffer.dirty(start, start + values.length);
      return;
    }
  }
}

export class GradientPaints {
  constructor() {
    this.headers = new StorageBuffer();
    this.stops = new StorageBuffer();
    this.shared = new WeakMap();
    this.references = [];
    this.patterns = [];
    this.frame = 0;
    this.header = new Float32Array(headerSize);
    this.stop = new Float32Array(stopSize);
    this.begin();
  }

  begin() {
    this.frame++;
    this.headerFloats = this.stopFloats = 0;
  }

  collect(renderer, paint, node, cache) {
    const radial = paint instanceof RadialGradient;
    if (!radial && !(paint instanceof LinearGradient)) return null;

    const box = /objectBoundingBox/i.test(paint.units);
    let shared = this.shared.get(paint);
    if (!shared) {
      shared = {};
      this.shared.set(paint, shared);
    }
    if (
      shared.frame !== this.frame ||
      paint._flagStops ||
      paint._flagEndPoints ||
      paint._flagFocal ||
      paint._flagRadius ||
      paint._flagCenter ||
      paint._flagSpread ||
      paint._flagUnits
    ) {
      paint._update();
      shared.first = this.stopFloats / stopSize;
      if (!this.collectStops(renderer, paint.stops)) return null;
      // Invalidate any Canvas effect before consuming shared paint flags.
      if (
        paint._flagStops ||
        paint._flagEndPoints ||
        paint._flagCenter ||
        paint._flagRadius ||
        paint._flagFocal ||
        paint._flagUnits
      )
        paint._renderer.effect = null;
      paint.flagReset();
      shared.count = paint.stops.length;
      shared.color = null;
      shared.frame = this.frame;
    }
    if (!box && shared.color) return shared.color;
    if ((this.headerFloats + headerSize) * 4 > renderer._storageLimit)
      return null;

    const a = radial ? paint.center : paint.left;
    const b = radial ? paint.focal : paint.right;
    let x = a.x,
      y = a.y,
      dx = b.x - x,
      dy = b.y - y;
    let radius = radial ? paint.radius : -1;
    if (radial && radius < 0) return null;
    if (box) {
      // Match the bounding-box coordinates used by Two.CanvasRenderer.
      if (cache.boundsFrame !== renderer._frame) {
        if (
          cache.boundsFrame !== renderer._frame - 1 ||
          node._flagVertices ||
          node._flagMatrix ||
          node._matrix.manual ||
          node._flagLinewidth ||
          node._flagStroke ||
          node._flagValue ||
          node._flagSize ||
          node._flagFamily ||
          node._flagWeight ||
          node._flagStyle ||
          node._flagLeading
        )
          cache.paintBounds = node.getBoundingClientRect(true);
        cache.boundsFrame = renderer._frame;
      }
      const rect = cache.paintBounds;
      const w = rect.width * (radial ? 0.5 : 1);
      const h = rect.height * (radial ? 0.5 : 1);
      x = (x - 0.5) * w;
      y = (y - 0.5) * h;
      dx *= w;
      dy *= h;
      if (radial) radius *= Math.min(rect.width, rect.height);
    }
    const start = this.headerFloats;
    this.headerFloats += headerSize;
    this.headers.reserve(this.headerFloats);
    const header = this.header;
    header[0] = x;
    header[1] = y;
    header[2] = dx;
    header[3] = dy;
    header[4] = radius;
    header[5] = shared.first;
    header[6] = shared.count;
    header[7] =
      paint.spread === 'repeat' ? 1 : paint.spread === 'reflect' ? 2 : 0;
    writeRecord(this.headers, start, header);
    // Negative alpha distinguishes a gradient index from a solid RGBA paint.
    const slot = start / headerSize;
    const color =
      this.references[slot] || (this.references[slot] = [slot, 0, 0, -1]);
    if (!box) shared.color = color;
    return color;
  }

  pattern(renderer, paint, entry) {
    const start = this.headerFloats;
    if ((start + headerSize) * 4 > renderer._storageLimit) return null;
    this.headerFloats += headerSize;
    this.headers.reserve(this.headerFloats);
    const { width, height, source } = entry;
    const scale = paint.scale;
    const sx = typeof scale === 'number' ? scale : scale.x;
    const sy = typeof scale === 'number' ? scale : scale.y;
    const header = this.header;
    header[0] = 1 / (width * sx);
    header[1] = 1 / (height * sy);
    header[2] = (source.width / 2 - paint.offset.x) / width;
    header[3] = (source.height / 2 - paint.offset.y) / height;
    header[4] = +(paint.repeat === 'repeat' || paint.repeat === 'repeat-x');
    header[5] = +(paint.repeat === 'repeat' || paint.repeat === 'repeat-y');
    header[6] = +renderer.smoothing;
    header[7] = 0;
    writeRecord(this.headers, start, header);
    const index = start / headerSize;
    return this.patterns[index] || (this.patterns[index] = [index, 0, 0, -2]);
  }

  collectStops(renderer, list) {
    if (
      !list ||
      (this.stopFloats + list.length * stopSize) * 4 > renderer._storageLimit
    )
      return false;
    let stops = list;
    for (let i = 1; i < list.length; i++) {
      if (list[i].offset < list[i - 1].offset) {
        // Preserve insertion order for coincident stops without mutating Two's collection.
        stops = Array.from(list).sort((a, b) => a.offset - b.offset);
        break;
      }
    }
    this.stops.reserve(this.stopFloats + list.length * stopSize);
    let index = this.stopFloats;
    for (const stop of stops) {
      const offset = stop.offset;
      const color = renderer._paint(stop.color);
      if (!(offset >= 0 && offset <= 1) || !color) return false;
      this.stop[0] = offset;
      this.stop.set(color, 1);
      writeRecord(this.stops, index, this.stop);
      index += stopSize;
    }
    this.stopFloats = index;
    return true;
  }

  dispose() {
    this.begin();
    this.patterns.length = this.references.length = 0;
    this.headers.dispose();
    this.stops.dispose();
  }
}

export const gradientShader = `
@group(0) @binding(2) var<storage, read> gradients: array<vec4f>;
struct Stop { offset: f32, r: f32, g: f32, b: f32, a: f32 }
@group(0) @binding(3) var<storage, read> stops: array<Stop>;

fn stopColor(s: Stop) -> vec4f { return vec4f(s.r, s.g, s.b, s.a); }

// Find the last nonnegative solution of |p - t*delta| = t*radius.
// A negative result lies outside both the cone and its padded ends.
fn radialParameter(p: vec2f, delta: vec2f, radius: f32) -> f32 {
  let a = dot(delta,delta) - radius*radius;
  let b = dot(p,delta);
  let c = dot(p,p);
  if (radius == 0) { return -1; }
  if (a == 0) {
    if (c == 0) { return 1; }
    if (b <= 0) { return -1; }
    return c / (2*b);
  }
  let discriminant = b*b - a*c;
  if (discriminant < 0 || (a > 0 && b < 0)) { return -1; }
  let root = sqrt(discriminant);
  if (a > 0) { return (b+root)/a; }
  // Rationalize the small numerator to avoid cancellation near a tangent.
  if (b > 0) { return c/(b+root); }
  return (b-root)/a;
}

fn samplePaint(paint: vec4f, local: vec2f) -> vec4f {
  if (paint.a >= 0) { return paint; }
  let index = u32(paint.x)*2;
  let axis = gradients[index];
  let info = gradients[index+1];
  let p = local - axis.xy;
  let count = u32(info.z);
  if (count == 0) { return vec4f(0); }
  var t: f32;
  if (info.x < 0) {
    let length2 = dot(axis.zw,axis.zw);
    if (length2 == 0) { return vec4f(0); }
    t = dot(p,axis.zw)/length2;
  } else {
    t = radialParameter(p,axis.zw,info.x);
    if (t < 0) { return vec4f(0); }
  }
  if (info.w == 1) { t = fract(t); }
  if (info.w == 2) { t = 1-abs(2*fract(0.5*t)-1); }
  let first = u32(info.y);
  // Upper bound selects the last inserted color at a coincident stop.
  var lo = 0u;
  var hi = count;
  while (lo < hi) {
    let mid = (lo+hi)/2;
    if (t < stops[first+mid].offset) { hi = mid; } else { lo = mid+1; }
  }
  if (lo == 0) { return stopColor(stops[first]); }
  let left = stops[first+lo-1];
  if (lo == count) { return stopColor(left); }
  let right = stops[first+lo];
  return mix(stopColor(left),stopColor(right),(t-left.offset)/(right.offset-left.offset));
}
`;
