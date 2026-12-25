/* eslint-env es6 */
/* global GPUTextureUsage */
import { Events } from '../events.js';
import { Group } from '../group.js';
import { Path } from '../path.js';
import { getEffectiveStrokeWidth } from '../utils/math.js';
import { Renderer as CanvasRenderer } from './canvas.js';
import { StorageBuffer, instanceStride as stride } from './webgpu/buffer.js';
import { updateContour, updateStroke } from './webgpu/contour.js';
import { Points } from '../shapes/points.js';
import { Text } from '../text.js';
import { Texture } from '../effects/texture.js';
import { pointRadius, collectPoints } from './webgpu/points.js';
import { TextAtlas } from './webgpu/text.js';
import { Masks, maxScale, worldMatrix } from './webgpu/masks.js';
import { updateEdges, flattenPath, circlePaths } from './webgpu/edges.js';
import {
  ImageTextures,
  isImageQuad,
  imageShader,
  updateImageSource,
} from './webgpu/images.js';
import { GradientPaints } from './webgpu/gradients.js';
import { pathShader } from './webgpu/shader.js';

const identity = [1, 0, 0, 0, 1, 0];
const clear = [0, 0, 0, 0];

function parsePaint(ctx, value) {
  if (typeof value !== 'string') return null;
  if (CanvasRenderer.Utils.isHidden.test(value)) return clear;
  // Let the browser resolve CSS named colors and legacy color functions.
  // An invalid assignment leaves fillStyle unchanged.
  ctx.fillStyle = '#010203';
  ctx.fillStyle = value;
  const color = ctx.fillStyle;
  if (color === '#010203') {
    ctx.fillStyle = '#040506';
    ctx.fillStyle = value;
    if (ctx.fillStyle !== color) return null;
  }
  if (/^#[0-9a-f]{6}$/i.test(color)) {
    const rgb = parseInt(color.slice(1), 16);
    return [(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, 1];
  }
  const rgba = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(color);
  if (rgba)
    return [rgba[1] / 255, rgba[2] / 255, rgba[3] / 255, Number(rgba[4])];
  // Resolve newer CSS color spaces in the same sRGB space as the output.
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillRect(0, 0, 1, 1);
  return Array.from(
    ctx.getImageData(0, 0, 1, 1).data,
    (channel) => channel / 255,
  );
}

/**
 * @name Two.WebGPURenderer
 * @class
 * @extends Two.Events
 * @param {Object} [parameters] - Renderer options passed by Two.
 * @param {HTMLCanvasElement} [parameters.domElement] - The output canvas.
 * @param {Boolean} [parameters.overdraw=false] - Keep the previous frame under the current drawing.
 * @param {Boolean} [parameters.smoothing=true] - Use linear filtering for images.
 * @description Select WebGPU with `new Two({ type: Two.Types.webgpu })` on HTTPS or localhost. Await `two.renderer.ready` before the first explicit draw. An adapter and an origin-clean source are required for texture uploads.
 *
 * Paths, curves, holes, dashes, trims and points use GPU coverage in scene order. Masks follow the transforms of the shape or group they clip. Solid colors, linear and radial gradients, and image patterns can paint both fills and strokes. Gradients support pad, repeat and reflect.
 *
 * The browser shapes text into cached glyph runs. WebGPU applies paint, transforms, opacity and clipping to those runs. Images and sprites share decoded textures. Live video and canvas sources update once per source per rendered frame. Unchanged scenes can skip submission unless overdraw is active.
 *
 * Inspect `two.renderer.stats.mode` and `two.renderer.stats.reason` after rendering. A scene that exceeds geometry, storage or texture limits, or uses an unsupported paint, can require a Canvas raster pass. Failure to acquire WebGPU rejects `ready`.
 * @example
 * const two = new Two({ type: Two.Types.webgpu }).appendTo(document.body);
 * two.makeCircle(80, 80, 40);
 * await two.renderer.ready;
 * two.update();
 */
export class Renderer extends Events {
  constructor(params = {}) {
    super();
    this.domElement = params.domElement || document.createElement('canvas');
    this.scene = new Group();
    this.scene.parent = this;
    this.overdraw = !!params.overdraw;
    this.smoothing = params.smoothing !== false;
    /**
     * @name Two.WebGPURenderer#stats
     * @property {Object} - The latest frame's mode, rasterization reason, total GPU draw calls, native instance count, uploaded buffer bytes, texture upload count and texture bytes. residentTextures and residentTextureBytes include retained images and text atlas pages. A native frame can upload texture data without rasterizing the scene.
     */
    this.stats = {
      mode: 'pending',
      reason: '',
      draws: 0,
      instances: 0,
      bufferBytes: 0,
      textureUploads: 0,
      textureBytes: 0,
      residentTextures: 0,
      residentTextureBytes: 0,
    };
    this._instances = new StorageBuffer();
    this._geometry = new StorageBuffer();
    this._images = new ImageTextures();
    this._gradients = new GradientPaints();
    this._cache = new WeakMap();
    this._paints = new Map();
    this._shared = new Map();
    this._masks = new Masks();
    this._text = new TextAtlas();
    this._quadData = new Float32Array(stride);
    this._colors = document
      .createElement('canvas')
      .getContext('2d', { willReadFrequently: true });
    this._colors.canvas.width = this._colors.canvas.height = 1;
    this._frame = 0;
    this._lastCount = -1;
    // Hooks called while collecting the current frame, as target/name pairs.
    this._hooks = [];
    this._start();
  }

  _start() {
    this.error = null;
    /**
     * @name Two.WebGPURenderer#ready
     * @property {Promise} - Resolves to this renderer when the device and pipeline are ready. Initialization failures reject this promise, set renderer.error and emit an error event. After an unexpected device loss the renderer replaces this promise, emits devicelost, and redraws when the replacement device is ready.
     */
    this.ready = this._initialize();
    this.ready.catch((error) => {
      if (this._disposed) return;
      this.error = error;
      this.stats.mode = 'error';
      this.trigger('error', error);
    });
  }

  async _initialize() {
    const gpu = typeof navigator !== 'undefined' && navigator.gpu;
    if (!gpu)
      throw new Error(
        'WebGPU is unavailable. A secure context and a WebGPU adapter are required.',
      );
    const adapter = await gpu.requestAdapter();
    if (this._disposed) return this;
    if (!adapter) throw new Error('No WebGPU adapter is available.');
    const device = await adapter.requestDevice();
    if (this._disposed) {
      device.destroy();
      return this;
    }
    try {
      const ctx = this.domElement.getContext('webgpu');
      if (!ctx)
        throw new Error('The canvas could not acquire a WebGPU context.');
      const format = gpu.getPreferredCanvasFormat();
      const blend = {
        srcFactor: 'one',
        dstFactor: 'one-minus-src-alpha',
        operation: 'add',
      };
      const makePipeline = (code) => {
        const module = device.createShaderModule({ code });
        return device.createRenderPipelineAsync({
          layout: 'auto',
          vertex: { module, entryPoint: 'vertex' },
          fragment: {
            module,
            entryPoint: 'fragment',
            targets: [{ format, blend: { color: blend, alpha: blend } }],
          },
          primitive: { topology: 'triangle-list' },
        });
      };
      const [pipeline, texturedPipeline, imagePipeline] = await Promise.all([
        makePipeline(pathShader(false)),
        makePipeline(pathShader(true)),
        makePipeline(imageShader),
      ]);
      if (this._disposed) {
        device.destroy();
        return this;
      }
      ctx.configure({
        device,
        format,
        alphaMode: 'premultiplied',
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_DST,
      });
      this.ctx = ctx;
      this._pipeline = pipeline;
      this._texturedPipeline = texturedPipeline;
      this._imagePipeline = imagePipeline;
      this._device = device;
      this._storageLimit = Math.min(
        device.limits.maxStorageBufferBindingSize,
        device.limits.maxBufferSize,
      );
      this.stats.mode = 'native';
      device.lost.then((info) => {
        if (this._disposed || this._device !== device) return;
        this._releaseGPU();
        this._pending = true;
        this.stats.mode = 'pending';
        this._start();
        this.trigger('devicelost', info);
      });
    } catch (error) {
      device.destroy();
      throw error;
    }
    if (this._pending) this.render();
    return this;
  }

  /**
   * @name Two.WebGPURenderer#setSize
   * @function
   * @description Resize the canvas and invalidate its presentation and pixel-dependent geometry.
   */
  setSize(width, height, ratio = window.devicePixelRatio || 1) {
    this.width = width;
    this.height = height;
    this.ratio = ratio;
    const elem = this.domElement;
    elem.width = width * ratio;
    elem.height = height * ratio;
    elem.style.width = width + 'px';
    elem.style.height = height + 'px';
    this._resized = true;
    if (this._raster) this._raster.setSize(width, height, ratio);
    return this.trigger(Events.Types.resize, width, height, ratio);
  }

  _paint(value) {
    if (this._paints.has(value)) return this._paints.get(value);
    const color = parsePaint(this._colors, value);
    if (this._paints.size >= 1024) this._paints.clear();
    this._paints.set(value, color);
    return color;
  }

  _hook(target, name) {
    if (typeof target[name] !== 'function') return;
    this._hooks.push(target, name);
    target[name]();
  }

  // Canvas visits the scene again after a partial collection. Skip as many
  // calls of each hook as this frame already made, then run the rest. A paint
  // shared by several shapes has one call per use.
  _renderRaster() {
    const hooks = this._hooks,
      before = new Map(),
      after = new Map();
    for (let i = 0; i < hooks.length; i += 2) {
      const target = hooks[i],
        name = hooks[i + 1],
        entries = name === 'onBeforeRender' ? before : after;
      const previous = entries.get(target);
      if (previous) {
        previous.skip++;
        continue;
      }
      const hook = target[name];
      // A hook can remove itself.
      if (typeof hook !== 'function') continue;
      const entry = { hook, skip: 1 };
      entry.wrapper = function () {
        if (entry.skip > 0) entry.skip--;
        else hook.call(this);
      };
      target[name] = entry.wrapper;
      entries.set(target, entry);
    }
    try {
      this._raster.render();
    } finally {
      // Keep a replacement that a later hook installed during this render.
      for (const [target, { hook, wrapper }] of before)
        if (target.onBeforeRender === wrapper) target.onBeforeRender = hook;
      for (const [target, { hook, wrapper }] of after)
        if (target.onAfterRender === wrapper) target.onAfterRender = hook;
      hooks.length = 0;
    }
  }

  _collect(node, parent, opacity, parentDirty, mask = 0) {
    const r = node._renderer;
    if (
      !node._visible ||
      node.clip ||
      (!node._opacity && !(node instanceof Group))
    )
      return '';
    this._hook(r, 'onBeforeRender');
    let cache = this._cache.get(node);
    if (!cache) {
      cache = {
        world: new Float64Array(6),
        points: [],
        outline: [],
        normals: [],
        frame: -1,
      };
      this._cache.set(node, cache);
    }
    const fresh = cache.frame !== this._frame - 1 || cache.parent !== parent;
    cache.frame = this._frame;
    cache.parent = parent;
    if (node._texture) updateImageSource(node._texture);
    node._update();
    const dirty =
      fresh ||
      parentDirty ||
      node._flagMatrix ||
      node._matrix.manual ||
      node._flagOpacity;
    if (dirty) worldMatrix(cache.world, parent, node._matrix.elements);
    if (node._mask) {
      mask = this._masks.collect(node._mask, cache.world, mask, this);
      if (mask < 0) return 'unsupported mask or storage limit';
    }
    const changed = dirty || cache.mask !== mask;
    cache.mask = mask;
    const alpha = opacity * node._opacity;
    if (node instanceof Group) {
      r.opacity = alpha;
      if (alpha && node._scale !== 0) {
        for (let i = 0; i < node.children.length; i++) {
          const reason = this._collect(
            node.children[i],
            cache.world,
            alpha,
            changed,
            mask,
          );
          if (reason) return reason;
        }
      }
    } else {
      const slot = this._count;
      const quad = isImageQuad(node);
      if (quad) this._hook(node._fill._renderer, 'onBeforeRender');
      if (quad && this._images.collect(this, node, cache, fresh, alpha)) {
        this._hook(node._fill._renderer, 'onAfterRender');
      } else {
        const wasImage = !!cache.image;
        cache.image = null;
        cache.fillImage = cache.strokeImage = null;
        const previousFill = cache.fill,
          previousStroke = cache.stroke;
        if (
          fresh ||
          wasImage ||
          node._flagFill ||
          typeof node._fill !== 'string'
        )
          cache.fill = this._collectPaint(
            node._fill,
            node,
            cache,
            'fillImage',
            quad,
          );
        if (
          fresh ||
          wasImage ||
          node._flagStroke ||
          typeof node._stroke !== 'string'
        )
          cache.stroke = this._collectPaint(
            node._stroke,
            node,
            cache,
            'strokeImage',
            false,
          );
        if (!cache.fill || !cache.stroke)
          return 'unsupported paint or storage limit';
        const paintChanged =
          cache.fill !== previousFill || cache.stroke !== previousStroke;
        const half = cache.stroke[3] ? getEffectiveStrokeWidth(node) / 2 : 0;
        let atlas;
        if (node instanceof Text) {
          const scale = this.ratio * maxScale(cache.world);
          atlas = this._text.collect(this, node, cache, scale, half);
          if (!atlas) return 'text exceeds texture size';
          const run = cache.run;
          if (
            !this._quad(
              cache,
              node,
              alpha,
              half,
              run.left,
              run.top,
              run.right,
              run.bottom,
              run.x,
              run.y,
              -5,
              run.stroke,
              run.resolution,
            )
          )
            return 'storage limit';
        } else if (node instanceof Points && !node.dashes.length) {
          if (!collectPoints(this, node, cache, alpha, half))
            return 'storage limit';
          cache.analyticPoints = true;
        } else if (node instanceof Path || node instanceof Points) {
          const reason = this._collectPath(
            node,
            cache,
            fresh || wasImage || cache.analyticPoints,
            changed || paintChanged,
            alpha,
            half,
          );
          cache.analyticPoints = false;
          if (reason) return reason;
        } else return 'unknown shape';
        this._images.patternRun(this, cache, slot, atlas);
      }
    }
    this._hook(r, 'onAfterRender');
    node.flagReset();
    return '';
  }

  _collectPaint(paint, node, cache, key, started) {
    if (typeof paint === 'string') return this._paint(paint);
    if (!paint) return clear;
    const r = paint._renderer;
    if (!started) this._hook(r, 'onBeforeRender');
    let value;
    if (paint instanceof Texture) {
      const entry = this._images.source(this, paint);
      cache[key] = entry;
      value = entry
        ? this._gradients.pattern(this, paint, entry)
        : paint.loaded
          ? null
          : clear;
    } else value = this._gradients.collect(this, paint, node, cache);
    this._hook(r, 'onAfterRender');
    return value;
  }

  // Share one instance layout across text, point cells and vector shapes.
  // The span slot holds coordinates or a range into the geometry buffer.
  _quad(
    cache,
    node,
    alpha,
    half,
    left,
    top,
    right,
    bottom,
    x,
    y,
    kind,
    w,
    resolution,
  ) {
    const offset = this._count * stride;
    if ((offset + stride) * 4 > this._storageLimit) return false;
    const m = cache.world,
      data = this._quadData;
    const sx = 2 / this.width,
      sy = -2 / this.height;
    data[0] = m[0] * sx;
    data[1] = m[1] * sx;
    data[2] = m[2] * sx - 1;
    data[3] = half;
    data[4] = m[3] * sy;
    data[5] = m[4] * sy;
    data[6] = m[5] * sy + 1;
    data[7] = alpha;
    if (kind === -5 && cache.hinted) {
      data[2] = (Math.round(m[2] * this.ratio * 4) / (this.ratio * 4)) * sx - 1;
      data[6] = (Math.round(m[5] * this.ratio) / this.ratio) * sy + 1;
    }
    data[8] = left;
    data[9] = top;
    data[10] = right;
    data[11] = bottom;
    data.set(cache.fill, 12);
    data.set(cache.stroke, 16);
    data[20] = x;
    data[21] = y;
    data[22] = kind;
    data[23] = w;
    data[24] = node._fillOpacity ?? 1;
    data[25] = node._strokeOpacity ?? 1;
    data[26] = cache.mask;
    data[27] = resolution;
    const instances = this._instances;
    instances.reserve(offset + stride);
    for (let i = 0; i < stride; i++) {
      if (instances.data[offset + i] !== data[i]) {
        instances.data.set(data, offset);
        instances.dirty(offset, offset + stride);
        break;
      }
    }
    this._count++;
    return true;
  }

  _collectPath(node, cache, fresh, dirty, alpha, half) {
    const m = cache.world;
    const zoom =
      this.ratio *
      Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[3] * m[3] + m[4] * m[4]);
    const points = node instanceof Points;
    const radius = points ? pointRadius(node, m) : 0;
    // Dash arrays and their offsets are mutable and do not set a Two flag.
    const dash = node.dashes.length
      ? node.dashes.join(',') + '@' + node.dashes.offset
      : '';
    const filled = !!cache.fill[3];
    const strokeDirty =
      fresh ||
      node._flagVertices ||
      (cache.curved && zoom > cache.zoom) ||
      cache.half !== half ||
      node._flagJoin ||
      node._flagMiter ||
      node._flagCap ||
      cache.dash !== dash ||
      cache.radius !== radius ||
      cache.filled !== filled;
    if (strokeDirty) {
      if (
        points ||
        dash ||
        !updateContour(node, cache, zoom) ||
        !updateStroke(cache, node._join, node._miter, half)
      ) {
        const bucket = Math.pow(2, Math.ceil(Math.log2(Math.max(1, zoom))));
        const paths = points
          ? circlePaths(node._renderer.collection, radius, bucket)
          : flattenPath(node, bucket);
        if (!updateEdges(node, cache, bucket, half, paths))
          return 'geometry limit';
      }
      cache.half = half;
      cache.filled = filled;
      cache.dash = dash;
      cache.radius = radius;
    }
    const length = cache.points.length + cache.outline.length;
    // Intern identical initial contours within a draw. Edited paths receive
    // their own range and can upload new vertices without touching siblings.
    if (strokeDirty)
      cache.key =
        fresh && length <= 1024
          ? cache.points.join(',') + '|' + cache.outline.join(',')
          : null;
    const shared = cache.key !== null && this._shared.has(cache.key);
    const start = shared ? this._shared.get(cache.key) : this._floats;
    if (
      (this._count + 1) * stride * 4 > this._storageLimit ||
      (!shared && (start + length) * 4 > this._storageLimit)
    )
      return 'storage limit';
    if (!shared && cache.key !== null) this._shared.set(cache.key, start);
    const moved =
      fresh ||
      cache.slot !== this._count ||
      cache.start !== start ||
      cache.shared !== shared;
    if (!shared && (strokeDirty || moved)) {
      this._geometry.reserve(this._floats + length);
      this._geometry.data.set(cache.points, this._floats);
      if (cache.outline.length)
        this._geometry.data.set(
          cache.outline,
          this._floats + cache.points.length,
        );
      this._geometry.dirty(this._floats, this._floats + length);
    }
    if (
      moved ||
      dirty ||
      strokeDirty ||
      node._flagLinewidth ||
      node._flagStrokeAttenuation ||
      this._resized
    ) {
      const offset = this._count * stride;
      this._instances.reserve(offset + stride);
      const data = this._instances.data;
      const det = Math.abs(m[0] * m[4] - m[1] * m[3]) * this.ratio;
      const padX =
        cache.padding + (det ? (Math.abs(m[4]) + Math.abs(m[1])) / det : 0);
      const padY =
        cache.padding + (det ? (Math.abs(m[0]) + Math.abs(m[3])) / det : 0);
      const sx = 2 / this.width,
        sy = -2 / this.height;
      data[offset] = m[0] * sx;
      data[offset + 1] = m[1] * sx;
      data[offset + 2] = m[2] * sx - 1;
      data[offset + 3] = half;
      data[offset + 4] = m[3] * sy;
      data[offset + 5] = m[4] * sy;
      data[offset + 6] = m[5] * sy + 1;
      data[offset + 7] = alpha;
      data[offset + 8] = cache.left - padX;
      data[offset + 9] = cache.top - padY;
      data[offset + 10] = cache.right + padX;
      data[offset + 11] = cache.bottom + padY;
      data.set(cache.fill, offset + 12);
      data.set(cache.stroke, offset + 16);
      data[offset + 20] = start / 2;
      data[offset + 21] = cache.points.length / 2;
      data[offset + 22] = cache.outer;
      data[offset + 23] = cache.inner;
      data[offset + 24] = node._fillOpacity ?? 1;
      data[offset + 25] = node._strokeOpacity ?? 1;
      data[offset + 26] = cache.mask;
      data[offset + 27] = 0;
      this._instances.dirty(offset, offset + stride);
    }
    cache.slot = this._count++;
    cache.start = start;
    cache.shared = shared;
    if (!shared) this._floats += length;
    return '';
  }

  // Reserve the compatibility path for invalid/unsupported paints and
  // device resource limits. Normal primitives always use GPU pipelines.
  _drawRaster(reason) {
    this._images.dispose();
    this._gradients.dispose();
    this._bindings = this._texturedBindings = null;
    this._text.clear();
    this._masks.dispose();
    this.stats.residentTextures = this.stats.residentTextureBytes = 0;

    if (!this._raster) {
      this._raster = new CanvasRenderer({ smoothing: this.smoothing });
      this._raster.scene = this.scene;
      this._raster.setSize(this.width, this.height, this.ratio);
    }
    if (this.overdraw && !this._resized && this._lastCount >= 0) {
      // Turning on trails after native rendering starts from the image the
      // user saw on the preceding frame.
      const ctx = this._raster.ctx;
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.drawImage(this.domElement, 0, 0);
    }
    this._raster.overdraw = this.overdraw;
    // Resizing a canvas restores its default filtering.
    this._raster.ctx.imageSmoothingEnabled = this.smoothing;
    this._renderRaster();
    const texture = this.ctx.getCurrentTexture();
    this._ensureTarget(texture);
    this._device.queue.copyExternalImageToTexture(
      { source: this._raster.domElement },
      { texture: this._target, premultipliedAlpha: true },
      [texture.width, texture.height],
    );
    this._present(this._device.createCommandEncoder(), texture);
    this._resized = false;
    this.stats.mode = 'canvas-raster';
    this.stats.reason = reason;
    this.stats.textureUploads = 1;
    this.stats.textureBytes = texture.width * texture.height * 4;
    // Canvas consumes the scene's dirty flags. Rebuild all native data on
    // re-entry, including objects visited before this frame selected Canvas.
    this._cache = new WeakMap();
    this._instances.ranges.length = this._geometry.ranges.length = 0;
    this._lastCount = -1;
  }

  /**
   * @name Two.WebGPURenderer#render
   * @function
   * @description Render the scene. A request made during device initialization is replayed with the latest scene when ready.
   */
  render() {
    if (this._disposed || this.error) return this;
    if (!this._device) {
      this._pending = true;
      return this;
    }
    if (!this.domElement.width || !this.domElement.height) return this;
    this._pending = false;
    const stats = this.stats;
    stats.draws =
      stats.bufferBytes =
      stats.textureUploads =
      stats.textureBytes =
      stats.instances =
        0;
    this._frame++;
    this._count = this._floats = 0;
    this._shared.clear();
    this._hooks.length = 0;
    this._images.begin();
    this._gradients.begin();
    this._masks.begin();
    const reason = this._collect(this.scene, identity, 1, false);
    if (reason) {
      this._drawRaster(reason);
      return this;
    }
    this._text.prune(this._frame);
    this._images.prune(this._frame);
    stats.residentTextures = this._images.entries.size;
    stats.residentTextureBytes = this._images.bytes;
    stats.mode = 'native';
    stats.reason = '';
    stats.instances = this._count;
    if (
      !this.overdraw &&
      !this._lastOverdraw &&
      !this._resized &&
      !this._images.changed &&
      !this._gradients.headers.ranges.length &&
      !this._gradients.stops.ranges.length &&
      (!this._images.runs.length ||
        this.smoothing === this._images.smoothing) &&
      this._count === this._lastCount &&
      !this._masks.ranges.length &&
      !this._geometry.ranges.length &&
      !this._instances.ranges.length
    )
      return this;
    const device = this._device;
    const gradients = this._gradients;
    const buffers = [
      this._instances,
      this._geometry,
      gradients.headers,
      gradients.stops,
      this._masks,
    ];
    const sizes = [
      this._count * stride,
      this._floats,
      gradients.headerFloats,
      gradients.stopFloats,
      this._masks.used,
    ];
    for (let i = 0; i < buffers.length; i++) {
      const buffer = buffers[i],
        old = buffer.buffer;
      stats.bufferBytes += buffer.upload(device, sizes[i]);
      if (old !== buffer.buffer) this._bindings = this._texturedBindings = null;
    }
    const bind = (pipeline) =>
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: buffers.map((storage, binding) => ({
          binding,
          resource: { buffer: storage.buffer },
        })),
      });
    if (!this._bindings) this._bindings = bind(this._pipeline);
    this._images.upload(
      device,
      this._imagePipeline,
      this._texturedPipeline,
      this._instances.buffer,
      this._masks.buffer,
      this.smoothing,
      stats,
    );
    this._text.uploaded(this._images);
    const encoder = device.createCommandEncoder();
    const output = this.ctx.getCurrentTexture();
    this._ensureTarget(output);
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this._target.createView(),
          clearValue: clear,
          loadOp: this.overdraw && !this._resized ? 'load' : 'clear',
          storeOp: 'store',
        },
      ],
    });
    let first = 0;
    while (first < this._count) {
      const run = this._images.runs[this._images.nextRun];
      let stop;
      if (run && run.start === first) {
        if (run.entry) {
          pass.setPipeline(this._imagePipeline);
          pass.setBindGroup(0, this._images.binding);
          pass.setBindGroup(1, run.entry.binding);
        } else {
          if (!this._texturedBindings)
            this._texturedBindings = bind(this._texturedPipeline);
          pass.setPipeline(this._texturedPipeline);
          pass.setBindGroup(0, this._texturedBindings);
          pass.setBindGroup(1, run.binding);
        }
        stop = run.end;
        this._images.nextRun++;
      } else {
        pass.setPipeline(this._pipeline);
        pass.setBindGroup(0, this._bindings);
        stop = run ? run.start : this._count;
      }
      pass.draw(6, stop - first, 0, first);
      stats.draws++;
      first = stop;
    }
    pass.end();
    this._present(encoder, output);
    this._lastOverdraw = this.overdraw;
    this._lastCount = this._count;
    this._resized = false;
    return this;
  }

  _ensureTarget(output) {
    // The swap chain is cleared between presentations. A persistent color
    // attachment keeps overdraw entirely on the GPU across frame boundaries.
    if (!this._target || this._resized) {
      this._target?.destroy();
      this._target = this._device.createTexture({
        size: [output.width, output.height],
        format: output.format,
        usage:
          GPUTextureUsage.RENDER_ATTACHMENT |
          GPUTextureUsage.COPY_SRC |
          GPUTextureUsage.COPY_DST,
      });
    }
  }

  _present(encoder, output) {
    encoder.copyTextureToTexture(
      { texture: this._target },
      { texture: output },
      [output.width, output.height],
    );
    this._device.queue.submit([encoder.finish()]);
  }

  _releaseGPU() {
    this._instances.dispose();
    this._geometry.dispose();
    this._images.dispose();
    this._gradients.dispose();
    this._masks.dispose();
    this._text.dispose();
    this._target?.destroy();
    this._target = this._texturedBindings = this._bindings = null;
    this.stats.residentTextures = this.stats.residentTextureBytes = 0;
    this._texturedPipeline =
      this._imagePipeline =
      this._pipeline =
      this._device =
        null;
    this._cache = new WeakMap();
    this._lastCount = -1;
  }

  /**
   * @name Two.WebGPURenderer#dispose
   * @function
   * @description Unconfigure the canvas and destroy this renderer's buffers and device. Two.dispose calls this automatically.
   */
  dispose() {
    if (this._disposed) return this;
    this._disposed = true;
    const device = this._device;
    this._releaseGPU();
    this.ctx?.unconfigure();
    device?.destroy();
    this._paints.clear();
    this._shared.clear();
    this._instances = this._geometry = null;
    this._raster = this._colors = null;
    return this;
  }
}
