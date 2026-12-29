/* eslint-env es6 */
/* global GPUTextureUsage */
import { clipShader } from './masks.js';
import { instanceStride } from './buffer.js';
import { Rectangle } from '../../shapes/rectangle.js';
import { Texture } from '../../effects/texture.js';

// Image and path draws share instance slots to preserve scene order.
// Each instance is seven vec4s.

export const imageShader = `
${clipShader}
struct ImageInstance {
  rowX: vec4f, rowY: vec4f, bounds: vec4f, mapping: vec4f, limits: vec4f, padding: vec4f, style: vec4f,
}
@group(0) @binding(0) var<storage, read> items: array<ImageInstance>;
@group(0) @binding(1) var imageSampler: sampler;
@group(1) @binding(0) var pixels: texture_2d<f32>;

struct Varyings {
  @builtin(position) position: vec4f, @location(0) local: vec2f,
  @location(1) @interpolate(flat) id: u32,
}
@vertex fn vertex(@builtin(vertex_index) v: u32, @builtin(instance_index) id: u32) -> Varyings {
  let corners = array<vec2f,6>(vec2f(0,0), vec2f(1,0), vec2f(0,1), vec2f(0,1), vec2f(1,0), vec2f(1,1));
  let s = items[id];
  let p = mix(s.bounds.xy-s.padding.xy, s.bounds.zw+s.padding.xy, corners[v]);
  return Varyings(vec4f(dot(vec3f(p,1),s.rowX.xyz),dot(vec3f(p,1),s.rowY.xyz),0,1),p,id);
}
@fragment fn fragment(in: Varyings) -> @location(0) vec4f {
  let s = items[in.id];
  let footprint = max(fwidth(in.local),vec2f(0.000001));
  let lo = clamp((in.local-s.bounds.xy)/footprint+0.5,vec2f(0),vec2f(1));
  let hi = clamp((s.bounds.zw-in.local)/footprint+0.5,vec2f(0),vec2f(1));
  let cover = max(lo+hi-1,vec2f(0));
  let sourceUV = in.local*s.mapping.xy+s.mapping.zw;
  let uv = clamp(sourceUV, s.limits.xy, s.limits.zw);
  // Canvas patterns interpolate transparent black outside a non-repeating
  // source. Its filter coverage is independent of antialiasing the path.
  let edge = min(sourceUV,1.0-sourceUV)*vec2f(textureDimensions(pixels));
  let nearest = select(vec2f(0),vec2f(1),edge >= vec2f(0));
  let weight = select(nearest,clamp(edge+0.5,vec2f(0),vec2f(1)),s.padding.z != 0);
  let border = select(vec2f(1),weight,s.limits.xy >= vec2f(0));
  return textureSampleLevel(pixels,imageSampler,uv,0) * (s.rowY.w*cover.x*cover.y*border.x*border.y) * clipCoverage(in.position.xy,s.style.z);
}`;

// A quad represents only the actual untrimmed rectangle. Custom contours,
// strokes and trimmed images use pattern paint on the general path pipeline.
export function isImageQuad(node) {
  if (
    !(node instanceof Rectangle) ||
    !(node._fill instanceof Texture) ||
    !node._renderer.closed ||
    node.dashes.length ||
    !/^(none|transparent)$/i.test(node._stroke)
  )
    return false;
  const v = node._renderer.vertices;
  if (v.length !== 4 && v.length !== 5) return false;
  return (
    v[0].command === 'M' &&
    v[1].command === 'L' &&
    v[2].command === 'L' &&
    v[3].command === 'L' &&
    v[0].x === v[3].x &&
    v[1].x === v[2].x &&
    v[0].y === v[1].y &&
    v[2].y === v[3].y &&
    (v.length === 4 ||
      (v[4].command === 'L' && v[4].x === v[0].x && v[4].y === v[0].y))
  );
}

export function updateImageSource(paint) {
  if (!(paint instanceof Texture) || !(paint._flagSrc || paint._flagImage))
    return;
  paint._update();
  // Leave loaded, offset and scale flags for any subsequent Canvas pattern
  // consumer. Only source acquisition has been handled by this path.
  paint._flagSrc = paint._flagImage = false;
}

export class ImageTextures {
  constructor() {
    this.entries = new Map();
    this.runs = [];
    this.values = new Float32Array(instanceStride);
  }

  begin() {
    this.runs.length = 0;
    this.nextRun = 0;
    this.bytes = 0;
    this.changed = false;
  }

  source(renderer, paint) {
    updateImageSource(paint);
    const source = paint.image;
    const type = source?.tagName?.toLowerCase();
    const video = type === 'video';
    const live = type === 'canvas' || video;
    if (
      !paint.loaded ||
      (video && source.readyState < 2) ||
      (!live && (type !== 'img' || !source.complete))
    )
      return null;
    const width = video
      ? source.videoWidth
      : live
        ? source.width
        : source.naturalWidth;
    const height = video
      ? source.videoHeight
      : live
        ? source.height
        : source.naturalHeight;
    const limit = renderer._device.limits.maxTextureDimension2D;
    if (!width || !height || width > limit || height > limit) return null;
    return this.useSource(source, width, height, live, renderer._frame);
  }

  collect(renderer, node, cache, fresh, alpha) {
    const paint = node._fill;
    const entry = this.source(renderer, paint);
    if (
      !entry ||
      (renderer._count + 1) * instanceStride * 4 > renderer._storageLimit
    )
      return false;
    const { source, width, height } = entry;
    const scale = paint.scale;
    const sx = typeof scale === 'number' ? scale : scale.x;
    const sy = typeof scale === 'number' ? scale : scale.y;
    if (!sx || !sy) return false;
    const v = node._renderer.vertices;
    const left = Math.min(v[0].x, v[2].x),
      top = Math.min(v[0].y, v[2].y);
    const right = Math.max(v[0].x, v[2].x),
      bottom = Math.max(v[0].y, v[2].y);
    const ox = (source.width / 2 - paint.offset.x) / width;
    const oy = (source.height / 2 - paint.offset.y) / height;
    const repeatX = paint.repeat === 'repeat' || paint.repeat === 'repeat-x';
    const repeatY = paint.repeat === 'repeat' || paint.repeat === 'repeat-y';
    const w = width * sx,
      h = height * sy;
    if (!(right > left && bottom > top)) return false;

    const slot = renderer._count++,
      offset = slot * instanceStride;
    const m = cache.world,
      data = this.values,
      ax = 2 / renderer.width,
      ay = -2 / renderer.height;
    const det = Math.abs(m[0] * m[4] - m[1] * m[3]) * renderer.ratio;
    data[0] = m[0] * ax;
    data[1] = m[1] * ax;
    data[2] = m[2] * ax - 1;
    data[4] = m[3] * ay;
    data[5] = m[4] * ay;
    data[6] = m[5] * ay + 1;
    data[7] = alpha * node._fillOpacity;
    data[26] = cache.mask;
    data[8] = left;
    data[9] = top;
    data[10] = right;
    data[11] = bottom;
    data[12] = 1 / w;
    data[13] = 1 / h;
    data[14] = ox;
    data[15] = oy;
    data[16] = repeatX ? -1e20 : 0.5 / width;
    data[17] = repeatY ? -1e20 : 0.5 / height;
    data[18] = repeatX ? 1e20 : 1 - 0.5 / width;
    data[19] = repeatY ? 1e20 : 1 - 0.5 / height;
    data[20] = det ? (Math.abs(m[4]) + Math.abs(m[1])) / det : 0;
    data[21] = det ? (Math.abs(m[0]) + Math.abs(m[3])) / det : 0;
    data[22] = renderer.smoothing ? 1 : 0;
    const instances = renderer._instances;
    instances.reserve(offset + instanceStride);
    for (let i = 0; i < instanceStride; i++) {
      if (instances.data[offset + i] !== data[i]) {
        instances.data.set(data, offset);
        instances.dirty(offset, offset + instanceStride);
        break;
      }
    }
    if (fresh || cache.slot !== slot || cache.image !== entry || entry.dirty)
      this.changed = true;
    cache.image = entry;
    cache.slot = slot;
    const last = this.runs[this.runs.length - 1];
    if (last && last.end === slot && last.entry === entry) last.end++;
    else this.runs.push({ start: slot, end: slot + 1, entry });
    return true;
  }

  // Adjacent textured paths can share one binding without reordering the
  // scene. The same page may contain many independently shaped text runs.
  patternRun(renderer, cache, first, atlas) {
    const fill = cache.fillImage,
      stroke = cache.strokeImage;
    if (first === renderer._count) return;
    if (
      cache.lastFill !== fill ||
      cache.lastStroke !== stroke ||
      cache.atlas !== atlas ||
      ((fill || stroke || atlas) && first !== cache.textureSlot)
    )
      this.changed = true;
    cache.textureSlot = first;
    cache.lastFill = fill;
    cache.lastStroke = stroke;
    cache.atlas = atlas;
    if (!fill && !stroke && !atlas) return;
    const last = this.runs[this.runs.length - 1];
    if (
      last &&
      !last.entry &&
      last.end === first &&
      last.fill === fill &&
      last.stroke === stroke &&
      last.atlas === atlas
    )
      last.end = renderer._count;
    else
      this.runs.push({
        start: first,
        end: renderer._count,
        fill,
        stroke,
        atlas,
        cache,
      });
  }

  // Key by decoded source: different Texture wrappers can have independent
  // offsets, scales and frame indices while referring to the same pixels.
  useSource(source, width, height, canvas, frame) {
    let entry = this.entries.get(source);
    if (!entry) {
      entry = { source, dirty: true };
      entry.invalidate = () => {
        entry.dirty = true;
      };
      if (!canvas) source.addEventListener('load', entry.invalidate);
      this.entries.set(source, entry);
    }
    const url = canvas ? '' : source.currentSrc || source.src;
    if (
      entry.width !== width ||
      entry.height !== height ||
      entry.url !== url ||
      canvas
    )
      entry.dirty = true;
    if (entry.frame !== frame) this.bytes += width * height * 4;
    if (entry.dirty) this.changed = true;
    entry.width = width;
    entry.height = height;
    entry.url = url;
    entry.frame = frame;
    return entry;
  }

  prune(frame) {
    for (const [source, entry] of this.entries) {
      if (entry.frame === frame) continue;
      source.removeEventListener('load', entry.invalidate);
      entry.texture?.destroy();
      entry.view = entry.texture = entry.binding = null;
      this.entries.delete(source);
    }
  }

  upload(device, pipeline, textured, instances, masks, smoothing, stats) {
    if (!this.runs.length) return;
    if (
      this.buffer !== instances ||
      this.masks !== masks ||
      this.smoothing !== smoothing
    ) {
      this.masks = masks;
      this.buffer = instances;
      this.smoothing = smoothing;
      const filter = smoothing ? 'linear' : 'nearest';
      this.sampler = device.createSampler({
        magFilter: filter,
        minFilter: filter,
        addressModeU: 'repeat',
        addressModeV: 'repeat',
      });
      this.binding = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: instances } },
          { binding: 1, resource: this.sampler },
          { binding: 4, resource: { buffer: masks } },
        ],
      });
    }
    for (const entry of this.entries.values()) {
      if (!entry.dirty) continue;
      const { width, height, source } = entry;
      if (
        !entry.texture ||
        entry.texture.width !== width ||
        entry.texture.height !== height
      ) {
        entry.texture?.destroy();
        entry.texture = device.createTexture({
          size: [width, height],
          format: 'rgba8unorm',
          usage:
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.RENDER_ATTACHMENT,
        });
        entry.view = entry.texture.createView();
        entry.binding = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(1),
          entries: [{ binding: 0, resource: entry.view }],
        });
      }
      const region = entry.region;
      const origin = region ? [region.x, region.y] : [0, 0];
      const size = region
        ? [region.right - region.x, region.bottom - region.y]
        : [width, height];
      // WebKit can alias two equal-sized HTMLImageElement copies queued in
      // the same frame. Snapshot decoded pixels for multi-source uploads.
      // This is a one-time copy per decoded image, never a scene raster.
      let pixels = source;
      if (source.tagName === 'IMG' && this.entries.size > 1) {
        pixels = document.createElement('canvas');
        pixels.width = width;
        pixels.height = height;
        pixels.getContext('2d').drawImage(source, 0, 0, width, height);
      }
      device.queue.copyExternalImageToTexture(
        { source: pixels, origin },
        { texture: entry.texture, origin, premultipliedAlpha: true },
        size,
      );
      stats.textureUploads++;
      stats.textureBytes += size[0] * size[1] * 4;
      entry.region = null;
      entry.dirty = false;
    }
    for (const run of this.runs) {
      if (run.entry) continue;
      const { fill, stroke, atlas, cache } = run;
      const fallback = (fill || stroke || atlas).view;
      const views = [
        this.sampler,
        fill?.view || fallback,
        stroke?.view || fallback,
        atlas?.view || fallback,
      ];
      if (!cache.views || views.some((v, i) => v !== cache.views[i])) {
        cache.views = views;
        cache.binding = device.createBindGroup({
          layout: textured.getBindGroupLayout(1),
          entries: views.map((resource, binding) => ({ binding, resource })),
        });
      }
      run.binding = cache.binding;
    }
  }

  dispose() {
    this.prune(-1);
    this.begin();
    this.binding = this.buffer = this.masks = this.sampler = null;
  }
}
