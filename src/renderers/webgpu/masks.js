/* eslint-env es6 */
import { Group } from '../../group.js';
import { Path } from '../../path.js';
import { Text } from '../../text.js';
import { Points } from '../../shapes/points.js';
import { StorageBuffer } from './buffer.js';
import { addEdges, circlePaths, flattenPath } from './edges.js';

export function worldMatrix(out, p, m) {
  out[0] = p[0] * m[0] + p[1] * m[3];
  out[1] = p[0] * m[1] + p[1] * m[4];
  out[2] = p[0] * m[2] + p[1] * m[5] + p[2];
  out[3] = p[3] * m[0] + p[4] * m[3];
  out[4] = p[3] * m[1] + p[4] * m[4];
  out[5] = p[3] * m[2] + p[4] * m[5] + p[5];
  return out;
}

export function maxScale(m) {
  return Math.max(Math.hypot(m[0], m[3]), Math.hypot(m[1], m[4]));
}

// Each mask is a list of shapes in backing pixels, followed through a
// one-based parent link. Siblings union within a mask, ancestors intersect.
export class Masks extends StorageBuffer {
  begin() {
    this.used = 0;
  }

  collect(node, parent, previous, renderer) {
    if (node._mask) {
      node._update();
      const matrix = worldMatrix([], parent, node._matrix.elements);
      previous = this.collect(node._mask, matrix, previous, renderer);
      if (previous < 0) return -1;
    }
    const values = [previous, 0, 0, 0];
    if (!this.append(node, parent, values, renderer)) return -1;
    const index = this.used;
    this.used += values.length;
    if (this.used * 4 > renderer._storageLimit) return -1;
    this.reserve(this.used);
    values[1] = this.used / 4;
    for (let i = 0; i < values.length; i++) {
      if (this.data[index + i] !== Math.fround(values[i])) {
        this.data.set(values, index);
        this.dirty(index, this.used);
        break;
      }
    }
    return index / 4 + 1;
  }

  append(node, parent, values, renderer) {
    if (!node.visible) return true;
    const r = node._renderer;
    renderer._hook(r, 'onBeforeRender');
    node._update();
    const m = worldMatrix([], parent, node._matrix.elements);
    const ratio = renderer.ratio;
    if (node instanceof Group) {
      for (const child of node.children)
        if (!this.append(child, m, values, renderer)) return false;
    } else if (node instanceof Text) {
      const run = renderer._text.shape(renderer, node, maxScale(m) * ratio, 0);
      if (!run || !this.text(run, m, ratio, values, renderer._storageLimit))
        return false;
    } else {
      const scale = maxScale(m),
        zoom = Math.max(1, scale * ratio);
      let paths;
      if (node instanceof Path) paths = flattenPath(node, zoom);
      else if (node instanceof Points) {
        const radius =
          node.size / (node.sizeAttenuation ? 2 : 2 * (scale || 1));
        paths = circlePaths(r.collection, radius, zoom);
      }
      if (!paths) return false;
      const start = values.length;
      values.push(0, 0, 0, 0);
      for (const { points } of paths) {
        for (let i = 0; i < points.length; i += 2) {
          const x = points[i],
            y = points[i + 1];
          points[i] = ratio * (m[0] * x + m[1] * y + m[2]);
          points[i + 1] = ratio * (m[3] * x + m[4] * y + m[5]);
        }
        addEdges(values, points);
      }
      values[start] = (values.length - start) / 4;
    }
    renderer._hook(r, 'onAfterRender');
    node.flagReset();
    return true;
  }

  // Store a glyph's coverage once alongside the clip equations. This keeps
  // nested text masks independent of the object's own texture bindings.
  text(run, m, ratio, values, limit) {
    const { width, height, resolution } = run;
    const determinant = m[0] * m[4] - m[1] * m[3];
    if (!determinant) return true;
    const count = Math.ceil((width * height) / 4);
    if ((values.length + this.used + 12 + count * 4) * 4 > limit) return false;
    if (!run.coverage) {
      const pixels = run.page.ctx.getImageData(
        run.x,
        run.y,
        width,
        height,
      ).data;
      run.coverage = new Float32Array(count * 4);
      for (let i = 0; i < width * height; i++)
        run.coverage[i] = pixels[i * 4 + 3] / 255;
    }
    const k = resolution / determinant;
    values.push(
      3 + count,
      width,
      height,
      0,
      (m[4] * k) / ratio,
      (-m[1] * k) / ratio,
      (m[1] * m[5] - m[4] * m[2]) * k - run.left * resolution,
      0,
      (-m[3] * k) / ratio,
      (m[0] * k) / ratio,
      (m[3] * m[2] - m[0] * m[5]) * k - run.top * resolution,
      0,
    );
    for (const alpha of run.coverage) values.push(alpha);
    return true;
  }
}

export const clipShader = `
@group(0) @binding(4) var<storage,read> clips: array<vec4f>;
fn clipCoverage(position: vec2f, mask: f32) -> f32 {
  var link = u32(mask);
  var alpha = 1.0;
  while (link > 0u) {
    let header = clips[link-1];
    var i = link;
    var unionAlpha = 0.0;
    while (i < u32(header.y)) {
      let end = i + u32(clips[i].x);
      if (clips[i].y > 0) {
        let xy = vec3f(position,1);
        let pixel = vec2f(dot(xy,clips[i+1].xyz),dot(xy,clips[i+2].xyz));
        if (all(pixel >= vec2f(0)) && all(pixel < clips[i].yz)) {
          let offset = u32(pixel.y)*u32(clips[i].y) + u32(pixel.x);
          unionAlpha = max(unionAlpha,clips[i+3+offset/4][offset%4]);
        }
        i = end;
        continue;
      }
      var winding = 0i;
      var dist2 = 1e20;
      for (i++; i < end; i++) {
        let edge = clips[i];
        let d = edge.zw-edge.xy;
        let p = position-edge.xy;
        let delta = p-clamp(dot(p,d)/max(dot(d,d),1e-20),0,1)*d;
        dist2 = min(dist2,dot(delta,delta));
        let side = d.x*p.y - d.y*p.x;
        if (p.y >= 0 && position.y < edge.w && side > 0) { winding++; }
        if (p.y < 0 && position.y >= edge.w && side < 0) { winding--; }
      }
      let sd = select(1.0,-1.0,winding != 0)*sqrt(dist2);
      unionAlpha = max(unionAlpha,clamp(0.5-sd,0,1));
    }
    alpha *= unionAlpha;
    link = u32(header.x);
  }
  return alpha;
}
`;
