/* eslint-env es6 */
/* global GPUTextureUsage */
import { Events } from '../events.js';
import { Group } from '../group.js';
import { Path } from '../path.js';
import { getEffectiveStrokeWidth } from '../utils/math.js';
import { Renderer as CanvasRenderer } from './canvas.js';
import { StorageBuffer, instanceStride as stride } from './webgpu/buffer.js';
import { updateContour, updateStroke } from './webgpu/contour.js';
import { RasterLayer, layerShader } from './webgpu/layer.js';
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

function worldMatrix(out, p, m) {
  out[0] = p[0] * m[0] + p[1] * m[3];
  out[1] = p[0] * m[1] + p[1] * m[4];
  out[2] = p[0] * m[2] + p[1] * m[5] + p[2];
  out[3] = p[3] * m[0] + p[4] * m[3];
  out[4] = p[3] * m[1] + p[4] * m[4];
  out[5] = p[3] * m[2] + p[4] * m[5] + p[5];
}

function paintHook(paint) {
  return (
    paint &&
    typeof paint === 'object' &&
    (paint._renderer?.onBeforeRender || paint._renderer?.onAfterRender)
  );
}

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
  return rgba && [rgba[1] / 255, rgba[2] / 255, rgba[3] / 255, Number(rgba[4])];
}

/**
 * @name Two.WebGPURenderer
 * @class
 * @extends Two.Events
 * @param {Object} [parameters] - Renderer options passed by Two.
 * @param {HTMLCanvasElement} [parameters.domElement] - The output canvas.
 * @description Select this renderer with `new Two({ type: Two.Types.webgpu })` on HTTPS or localhost. Solid closed paths draw as ordered instances with shared contour storage, adaptive cubic subdivision, antialiased coverage and premultiplied source-over blending. Editable paths upload changed data. Unchanged scenes retain their previous presentation. Decoded images and sprite sheets on unstroked rectangles share source textures. Moving images and changing sprite frames update instance data. Canvas image sources are refreshed once per source per rendered frame. Linear and radial gradient fills and strokes on native paths use retained parameter and color-stop buffers. Changing a stop or focal point updates these buffers. Text and complex contours can be composed as ordered Canvas raster layers at backing resolution. Masks, render hooks, overdraw and scenes exceeding the layer budget use a single Canvas raster pass. These uploads require an origin-clean canvas. Inspect renderer.stats.mode to identify the active path.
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
     * @property {Object} - The latest frame's mode, rasterization reason, total GPU draw calls, native instance count, uploaded buffer bytes, texture upload count and texture bytes. residentTextures and residentTextureBytes count native source textures retained after this frame.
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
    this._layers = [];
    this._colors = document.createElement('canvas').getContext('2d');
    this._frame = 0;
    this._lastCount = -1;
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
      const [pipeline, gradientPipeline, composite, imagePipeline] =
        await Promise.all([
          makePipeline(pathShader(false)),
          makePipeline(pathShader(true)),
          makePipeline(layerShader),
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
      this._gradientPipeline = gradientPipeline;
      this._imagePipeline = imagePipeline;
      this._composite = composite;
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

  _collect(node, parent, opacity, parentDirty) {
    const r = node._renderer;
    if (node._mask || r.onBeforeRender || r.onAfterRender)
      return 'mask or render hook';
    if (!node._visible || !node._opacity || node._clip) return '';
    // A paint callback can change a later scene object. Execute it during
    // the normal Canvas traversal so those side effects keep painter order.
    if (
      paintHook(node._fill) ||
      paintHook(node._stroke) ||
      paintHook(node._texture)
    )
      return 'paint render hook';
    if (!(node instanceof Group) && !(node instanceof Path)) {
      return this._queueLayer(node, parent, 'non-path content', null);
    }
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
    const dirty =
      fresh ||
      parentDirty ||
      node._flagMatrix ||
      node._matrix.manual ||
      node._flagOpacity;
    cache.frame = this._frame;
    cache.parent = parent;
    // Image and Sprite derive their bounds and frame offset from the loaded source.
    if (node._texture) updateImageSource(node._texture);
    node._update();
    if (dirty) worldMatrix(cache.world, parent, node._matrix.elements);
    const alpha = opacity * node._opacity;
    if (node instanceof Group) {
      r.opacity = alpha;
      for (let i = 0; i < node.children.length; i++) {
        const reason = this._collect(
          node.children[i],
          cache.world,
          alpha,
          dirty,
        );
        if (reason) return reason;
      }
    } else if (
      isImageQuad(node) &&
      this._images.collect(this, node, cache, fresh, alpha)
    ) {
      node.flagReset();
      return '';
    } else {
      const wasImage = !!cache.image;
      cache.image = null;
      const reason = this._collectPath(
        node,
        cache,
        fresh || wasImage,
        dirty,
        alpha,
      );
      if (reason) {
        cache.frame = -1;
        return this._queueLayer(
          node,
          parent,
          reason,
          reason === 'complex stroke' ? cache : null,
        );
      }
    }
    node.flagReset();
    return '';
  }

  _collectPath(node, cache, fresh, dirty, alpha) {
    if (!(node instanceof Path) || !node._renderer.closed || node.dashes.length)
      return 'open, dashed or non-path content';
    const previousFill = cache.fill;
    const previousStroke = cache.stroke;
    if (typeof node._fill !== 'string')
      cache.fill = this._gradients.collect(this, node._fill, node, cache);
    else if (fresh || node._flagFill) cache.fill = this._paint(node._fill);
    if (typeof node._stroke !== 'string')
      cache.stroke = this._gradients.collect(this, node._stroke, node, cache);
    else if (fresh || node._flagStroke)
      cache.stroke = this._paint(node._stroke);
    if (!cache.fill || !cache.stroke) return 'unsupported paint';
    // Paint records are packed in traversal order. Removing a different
    // gradient may relocate this path's reference while its own flags are clean.
    const paintChanged =
      cache.fill !== previousFill || cache.stroke !== previousStroke;
    if (cache.stroke[3] && !(node._linewidth > 0)) return 'stroke style';
    const m = cache.world;
    const zoom =
      this.ratio *
      Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[3] * m[3] + m[4] * m[4]);
    const rebuild =
      fresh || node._flagVertices || (cache.curved && zoom > cache.zoom);
    if (rebuild && !updateContour(node, cache, zoom)) return 'complex contour';
    const half = cache.stroke[3] ? getEffectiveStrokeWidth(node) / 2 : 0;
    cache.layerPadding = Math.max(1, node._miter) * half;
    const strokeDirty =
      rebuild || cache.half !== half || node._flagJoin || node._flagMiter;
    if (strokeDirty && !updateStroke(cache, node._join, node._miter, half))
      return 'complex stroke';
    cache.half = half;
    const length = cache.points.length + cache.outline.length;
    // Intern identical initial contours within a draw. Edited paths receive
    // their own range and can upload new vertices without touching siblings.
    if (strokeDirty)
      cache.key = fresh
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
      paintChanged ||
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
      this._instances.dirty(offset, offset + stride);
    }
    cache.slot = this._count++;
    cache.start = start;
    cache.shared = shared;
    if (!shared) this._floats += length;
    return '';
  }

  _queueLayer(node, parent, reason, cache) {
    let layer = this._layers[this._layerCount - 1];
    if (!layer || layer.before !== this._count) {
      // Cap full-resolution texture memory and interleaved compositing draws.
      // Above this limit a single Canvas pass preserves the same ordering.
      const pixels = this.domElement.width * this.domElement.height;
      if (
        this._layerCount >= 4 ||
        (this._layerCount + 1) * pixels * 4 > 32 * 1024 * 1024
      )
        return 'raster layer budget';
      layer = this._layers[this._layerCount] || new RasterLayer();
      this._layers[this._layerCount++] = layer;
      layer.reset(this._count, reason);
    }
    layer.include(node, parent, cache, this.ratio);
    return '';
  }

  _trimLayers(count) {
    while (this._layers.length > count) this._layers.pop().dispose();
  }

  _uploadLayers() {
    if (!this._layerContext)
      this._layerContext = document.createElement('canvas').getContext('2d');
    const ctx = this._layerContext;
    if (ctx.canvas.width !== this.domElement.width)
      ctx.canvas.width = this.domElement.width;
    if (ctx.canvas.height !== this.domElement.height)
      ctx.canvas.height = this.domElement.height;
    ctx.imageSmoothingEnabled = this.smoothing;
    for (let i = 0; i < this._layerCount; i++) {
      const bytes = this._layers[i].upload(
        ctx,
        this._device,
        this._composite,
        this.ratio,
      );
      if (bytes) this.stats.textureUploads++;
      this.stats.textureBytes += bytes;
    }
  }

  _drawRaster(reason) {
    this._images.dispose();
    this._gradients.dispose();
    this._gradientBindings = null;
    this.stats.residentTextures = this.stats.residentTextureBytes = 0;
    this._trimLayers(0);
    if (!this._raster) {
      this._raster = new CanvasRenderer({ smoothing: this.smoothing });
      this._raster.scene = this.scene;
      this._raster.setSize(this.width, this.height, this.ratio);
    }
    if (this.overdraw && !this._resized && this._lastCount >= 0) {
      // Turning on trails after native rendering starts from the image the
      // user saw, including hybrid layers composited in that presentation.
      const ctx = this._raster.ctx;
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.drawImage(this.domElement, 0, 0);
    }
    this._raster.overdraw = this.overdraw;
    this._raster.render();
    const texture = this.ctx.getCurrentTexture();
    this._device.queue.copyExternalImageToTexture(
      { source: this._raster.domElement },
      { texture, premultipliedAlpha: true },
      [texture.width, texture.height],
    );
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
    this._count = this._floats = this._layerCount = 0;
    this._shared.clear();
    this._images.begin();
    this._gradients.begin();
    const reason = this.overdraw
      ? 'overdraw'
      : this._collect(this.scene, identity, 1, false);
    if (reason || (!this._count && this._layerCount)) {
      this._drawRaster(reason || this._layers[0].reason);
      return this;
    }
    this._trimLayers(this._layerCount);
    this._images.prune(this._frame);
    stats.residentTextures = this._images.entries.size;
    stats.residentTextureBytes = this._images.bytes;
    stats.mode = this._layerCount ? 'hybrid' : 'native';
    stats.reason = this._layerCount ? this._layers[0].reason : '';
    stats.instances = this._count;
    if (
      !this._layerCount &&
      !this._lastLayerCount &&
      !this._resized &&
      !this._images.changed &&
      !this._gradients.headers.ranges.length &&
      !this._gradients.stops.ranges.length &&
      (!this._images.runs.length ||
        this.smoothing === this._images.smoothing) &&
      this._count === this._lastCount &&
      !this._geometry.ranges.length &&
      !this._instances.ranges.length
    )
      return this;
    const device = this._device;
    const oldInstances = this._instances.buffer,
      oldGeometry = this._geometry.buffer;
    stats.bufferBytes =
      this._instances.upload(device, this._count * stride) +
      this._geometry.upload(device, this._floats);
    if (
      oldInstances !== this._instances.buffer ||
      oldGeometry !== this._geometry.buffer
    ) {
      this._bindings = this._gradientBindings = null;
    }
    const gradients = this._gradients;
    const gradientFrame = gradients.headerFloats > 0;
    const pipeline = gradientFrame ? this._gradientPipeline : this._pipeline;
    if (gradientFrame) {
      const oldHeaders = gradients.headers.buffer;
      const oldStops = gradients.stops.buffer;
      stats.bufferBytes +=
        gradients.headers.upload(device, gradients.headerFloats) +
        gradients.stops.upload(device, gradients.stopFloats);
      if (
        oldHeaders !== gradients.headers.buffer ||
        oldStops !== gradients.stops.buffer
      )
        this._gradientBindings = null;
    }
    let bindings = gradientFrame ? this._gradientBindings : this._bindings;
    if (!bindings) {
      const entries = [
        { binding: 0, resource: { buffer: this._instances.buffer } },
        { binding: 1, resource: { buffer: this._geometry.buffer } },
      ];
      if (gradientFrame) {
        entries.push(
          { binding: 2, resource: { buffer: gradients.headers.buffer } },
          { binding: 3, resource: { buffer: gradients.stops.buffer } },
        );
      }
      bindings = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries,
      });
      if (gradientFrame) this._gradientBindings = bindings;
      else this._bindings = bindings;
    }
    this._images.upload(
      device,
      this._imagePipeline,
      this._instances.buffer,
      this.smoothing,
      stats,
    );
    if (this._layerCount) this._uploadLayers();
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.ctx.getCurrentTexture().createView(),
          clearValue: clear,
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });
    let first = 0;
    for (let i = 0; i <= this._layerCount; i++) {
      const layer = i < this._layerCount ? this._layers[i] : null;
      const end = layer ? layer.before : this._count;
      while (first < end) {
        const run = this._images.runs[this._images.nextRun];
        let stop;
        if (run && run.start === first) {
          pass.setPipeline(this._imagePipeline);
          pass.setBindGroup(0, this._images.binding);
          pass.setBindGroup(1, run.entry.binding);
          stop = run.end;
          this._images.nextRun++;
        } else {
          pass.setPipeline(pipeline);
          pass.setBindGroup(0, bindings);
          stop = run ? Math.min(end, run.start) : end;
        }
        pass.draw(6, stop - first, 0, first);
        stats.draws++;
        first = stop;
      }
      if (layer && layer.width && layer.height) {
        pass.setScissorRect(layer.x, layer.y, layer.width, layer.height);
        pass.setPipeline(this._composite);
        pass.setBindGroup(0, layer.binding);
        pass.draw(3);
        pass.setScissorRect(
          0,
          0,
          this.domElement.width,
          this.domElement.height,
        );
        stats.draws++;
      }
      first = end;
    }
    pass.end();
    device.queue.submit([encoder.finish()]);
    this._lastCount = this._count;
    this._lastLayerCount = this._layerCount;
    this._resized = false;
    return this;
  }

  _releaseGPU() {
    this._instances.dispose();
    this._geometry.dispose();
    this._images.dispose();
    this._gradients.dispose();
    this._gradientBindings = null;
    this.stats.residentTextures = this.stats.residentTextureBytes = 0;
    this._gradientPipeline = this._imagePipeline = null;
    this._trimLayers(0);
    this._bindings = this._pipeline = this._composite = this._device = null;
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
    this._raster = this._colors = this._layerContext = null;
    return this;
  }
}
