import { Commands } from '../utils/path-commands.js';
import {
  decomposeMatrix,
  mod,
  TWO_PI,
  getEffectiveStrokeWidth,
} from '../utils/math.js';
import { Curve } from '../utils/curves.js';
import { Events } from '../events.js';
import { getRatio } from '../utils/device-pixel-ratio.js';
import { _ } from '../utils/underscore.js';

import { Group } from '../group.js';
import { Vector } from '../vector.js';
import { Constants } from '../constants.js';

// Constants
const emptyArray = [];
const max = Math.max,
  min = Math.min,
  abs = Math.abs,
  sin = Math.sin,
  cos = Math.cos,
  acos = Math.acos,
  sqrt = Math.sqrt;

// The functions below draw to a 2D context. The WebGL renderer uses them for
// its textures, and passes its own `utils` to render gradients and textures.
// Callers read the properties once, because the hooks of effects and masks can
// change them while the shape is drawn.

export function callHook(object, name) {
  if (_.isFunction(object._renderer[name])) {
    object._renderer[name]();
  }
}

export function applyStyles(
  ctx,
  shape,
  utils,
  fill,
  stroke,
  dashes,
  strokeWidth
) {
  if (fill) {
    ctx.fillStyle = getStyle(ctx, shape, utils, fill);
  }
  if (stroke) {
    ctx.strokeStyle = getStyle(ctx, shape, utils, stroke);
    if (shape._linewidth) {
      ctx.lineWidth =
        typeof strokeWidth === 'number'
          ? strokeWidth
          : getEffectiveStrokeWidth(shape);
    }
  }
  if (dashes && dashes.length > 0) {
    ctx.lineDashOffset = dashes.offset || 0;
    ctx.setLineDash(dashes);
  }
}

function getStyle(ctx, shape, utils, paint) {
  if (typeof paint === 'string') {
    return paint;
  }
  const prop = canvas.getRendererType(paint._renderer.type);
  utils[prop].render.call(paint, ctx, shape);
  return paint._renderer.effect;
}

export function applyLineStyles(ctx, path, stroke, closed) {
  if (stroke) {
    if (path._miter) {
      ctx.miterLimit = path._miter;
    }
    if (path._join) {
      ctx.lineJoin = path._join;
    }
    if (!closed && path._cap) {
      ctx.lineCap = path._cap;
    }
  }
}

function curveTo(ctx, a, b) {
  const right = (a.controls && a.controls.right) || Vector.zero;
  const left = (b.controls && b.controls.left) || Vector.zero;

  let { x: vx, y: vy } = right;
  let { x: ux, y: uy } = left;

  if (a._relative) {
    vx += a.x;
    vy += a.y;
  }
  if (b._relative) {
    ux += b.x;
    uy += b.y;
  }

  ctx.bezierCurveTo(vx, vy, ux, uy, b.x, b.y);
}

export function tracePath(ctx, commands, length, closed) {
  let start;

  ctx.beginPath();

  for (let i = 0; i < length; i++) {
    const a = commands[closed ? mod(i - 1, length) : max(i - 1, 0)];
    const b = commands[i];

    switch (b.command) {
      case Commands.close:
        ctx.closePath();
        break;

      case Commands.arc:
        canvas.renderSvgArcCommand(
          ctx,
          a.x,
          a.y,
          b.rx,
          b.ry,
          b.largeArcFlag,
          b.sweepFlag,
          b.xAxisRotation,
          b.x,
          b.y,
        );
        break;

      case Commands.curve:
        curveTo(ctx, a, b);
        if (i >= length - 1 && closed) {
          curveTo(ctx, b, start);
        }
        break;

      case Commands.line:
        ctx.lineTo(b.x, b.y);
        break;

      case Commands.move:
        start = b;
        ctx.moveTo(b.x, b.y);
        break;
    }
  }

  // Loose ends
  if (closed) {
    ctx.closePath();
  }
}

export function paintPath(ctx, path, utils, fill, stroke, opacity) {
  if (!utils.isHidden.test(fill)) {
    ctx.globalAlpha = opacity * path._fillOpacity;
    if (fill._renderer && fill._renderer.offset) {
      canvas.fillTransformedPath(ctx, fill);
    } else {
      ctx.fill();
    }
  }
  if (!utils.isHidden.test(stroke)) {
    ctx.globalAlpha = opacity * path._strokeOpacity;
    strokePath(ctx, path, stroke);
  }
}

export function paintPoints(ctx, points, utils, fill, stroke) {
  if (!utils.isHidden.test(fill)) {
    const transformed = startPaint(ctx, fill);
    ctx.fill();
    if (transformed) {
      ctx.restore();
    }
  }
  if (!utils.isHidden.test(stroke)) {
    strokePath(ctx, points, stroke);
  }
}

function strokePath(ctx, shape, stroke) {
  const transformed = startPaint(ctx, stroke);
  if (transformed) {
    ctx.lineWidth = shape._linewidth / stroke._renderer.scale.x;
  }
  ctx.stroke();
  if (transformed) {
    ctx.restore();
  }
}

// Move to the space of a texture. Returns whether the context needs a restore.
function startPaint(ctx, paint) {
  if (!paint._renderer || !paint._renderer.offset) {
    return false;
  }
  const { offset, scale } = paint._renderer;
  ctx.save();
  ctx.translate(-offset.x, -offset.y);
  ctx.scale(scale.x, scale.y);
  return true;
}

// Texts with two textures get their font when they are drawn.
export function hasOffsets(fill, stroke) {
  return (
    fill._renderer &&
    fill._renderer.offset &&
    stroke._renderer &&
    stroke._renderer.offset
  );
}

export function getFont(text) {
  return [
    text._style,
    text._weight,
    text._size + 'px/' + text._leading + 'px',
    text._family,
  ].join(' ');
}

export function paintText(ctx, text, utils, fill, stroke, opacity) {
  if (!utils.isHidden.test(fill)) {
    ctx.globalAlpha = opacity * text._fillOpacity;
    drawText(ctx, text, fill, 'fillText');
  }
  if (!utils.isHidden.test(stroke)) {
    ctx.globalAlpha = opacity * text._strokeOpacity;
    drawText(ctx, text, stroke, 'strokeText');
  }
}

function drawText(ctx, text, paint, method) {
  if (!startPaint(ctx, paint)) {
    ctx[method](text.value, 0, 0);
    return;
  }

  const { offset, scale } = paint._renderer;
  ctx.font = [
    text._style,
    text._weight,
    text._size / scale.y + 'px/',
    text._leading / scale.y + 'px',
    text._family,
  ].join(' ');
  if (method === 'strokeText') {
    ctx.lineWidth = text._linewidth / scale.x;
  }
  ctx[method](text.value, offset.x / scale.x, offset.y / scale.y);
  ctx.restore();
}

export function decorateText(
  ctx,
  text,
  decoration,
  opacity,
  alignment,
  baseline
) {
  if (!/(underline|strikethrough)/i.test(decoration)) {
    return;
  }

  const metrics = ctx.measureText(text.value);
  let x = -metrics.width / 2;
  let y;
  let scalar = 1;

  switch (decoration) {
    case 'underline':
      y = metrics.actualBoundingBoxDescent;
      break;
    case 'strikethrough':
      y = 0;
      scalar = 0.5;
      break;
  }

  switch (baseline) {
    case 'top':
      y += text._size * scalar;
      break;
    case 'baseline':
    case 'bottom':
      y -= text._size * scalar;
      break;
  }

  switch (alignment) {
    case 'left':
    case 'start':
      x = 0;
      break;
    case 'right':
    case 'end':
      x = -metrics.width;
      break;
  }

  ctx.lineWidth = Math.max(Math.floor(text._size / 15), 1);
  ctx.globalAlpha = opacity * text._fillOpacity;
  ctx.strokeStyle = ctx.fillStyle;

  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + metrics.width, y);
  ctx.stroke();
}

export function updateTextureOffset(texture) {
  if (!texture._flagOffset && !texture._flagLoaded && !texture._flagScale) {
    return;
  }
  if (!(texture._renderer.offset instanceof Vector)) {
    texture._renderer.offset = new Vector();
  }

  const { _renderer: renderer, image, _scale: scale } = texture;

  renderer.offset.x = -texture._offset.x;
  renderer.offset.y = -texture._offset.y;

  if (image) {
    renderer.offset.x += image.width / 2;
    renderer.offset.y += image.height / 2;

    if (scale instanceof Vector) {
      renderer.offset.x *= scale.x;
      renderer.offset.y *= scale.y;
    } else {
      renderer.offset.x *= scale;
      renderer.offset.y *= scale;
    }
  }
}

function getParentOpacity(shape) {
  const parent = shape.parent;
  return parent && parent._renderer ? parent._renderer.opacity : 1;
}

// Returns whether the context needs a restore.
function transform(ctx, shape) {
  const m = shape._matrix.elements;
  if (isDefaultMatrix(m)) {
    return false;
  }
  ctx.save();
  ctx.transform(m[0], m[3], m[1], m[4], m[2], m[5]);
  return true;
}

function renderMask(ctx, mask) {
  if (mask) {
    const prop = canvas.getRendererType(mask._renderer.type);
    canvas[prop].render.call(mask, ctx, true);
  }
}

function finishShape(ctx, shape, dashes) {
  if (dashes && dashes.length > 0) {
    ctx.setLineDash(emptyArray);
  }
  callHook(shape, 'onAfterRender');
  return shape.flagReset();
}

const canvas = {
  isHidden: /(undefined|none|transparent)/i,

  alignments: {
    left: 'start',
    middle: 'center',
    right: 'end',
  },

  baselines: {
    top: 'top',
    middle: 'middle',
    bottom: 'bottom',
    baseline: 'alphabetic',
  },

  getRendererType: function (type) {
    return type in canvas ? type : 'path';
  },

  fillTransformedPath: function (ctx, fill) {
    const { offset, scale, type } = fill._renderer;
    ctx.save();
    ctx.translate(-offset.x, -offset.y);
    ctx.scale(scale.x, scale.y);

    if (type === 'texture' && fill._repeat === 'no-repeat' && fill.loaded) {
      // Drawing the image once keeps the area outside its bounds transparent.
      // Some Canvas implementations extend edge pixels for non-repeating patterns.
      ctx.clip();
      ctx.drawImage(fill.image, 0, 0);
    } else {
      ctx.fill();
    }

    ctx.restore();
  },

  group: {
    renderChild: function (child) {
      const prop = canvas.getRendererType(child._renderer.type);
      canvas[prop].render.call(child, this.ctx, true, this.clip);
    },

    render: function (ctx) {
      if (!this._visible) {
        return this;
      }

      callHook(this, 'onBeforeRender');

      this._update();

      this._renderer.opacity = this._opacity * getParentOpacity(this);

      if (!this._renderer.context) {
        this._renderer.context = {};
      }

      this._renderer.context.ctx = ctx;

      let shouldIsolate = transform(ctx, this);
      if (this._mask) {
        if (!shouldIsolate) {
          ctx.save();
          shouldIsolate = true;
        }
        renderMask(ctx, this._mask);
      }

      if (this._opacity > 0 && this._scale !== 0) {
        for (let i = 0; i < this.children.length; i++) {
          const child = this.children[i];
          const prop = canvas.getRendererType(child._renderer.type);
          canvas[prop].render.call(child, ctx);
        }
      }

      if (shouldIsolate) {
        ctx.restore();
      }

      callHook(this, 'onAfterRender');

      return this.flagReset();
    },
  },

  path: {
    render: function (ctx, forced, parentClipped) {
      const mask = this._mask;
      const clip = this._clip;
      const opacity = this._opacity * (getParentOpacity(this) || 1);

      if (!forced && (!this._visible || clip || opacity === 0)) {
        return this;
      }

      callHook(this, 'onBeforeRender');
      this._update();

      const { _fill: fill, _stroke: stroke, dashes } = this;
      const { vertices, closed } = this._renderer;
      const { length } = vertices;
      const transformed = transform(ctx, this);
      renderMask(ctx, mask);

      applyStyles(ctx, this, canvas, fill, stroke, dashes);
      applyLineStyles(ctx, this, stroke, closed);
      tracePath(ctx, vertices, length, closed);

      if (!clip && !parentClipped) {
        paintPath(ctx, this, canvas, fill, stroke, opacity);
      }
      if (transformed) {
        ctx.restore();
      }
      if (clip && !parentClipped) {
        ctx.clip();
      }

      return finishShape(ctx, this, dashes);
    },
  },

  points: {
    render: function (ctx, forced, parentClipped) {
      const opacity = this._opacity * (getParentOpacity(this) || 1);

      if (!forced && (!this._visible || opacity === 0)) {
        return this;
      }

      callHook(this, 'onBeforeRender');
      this._update();

      const { _fill: fill, _stroke: stroke, dashes } = this;
      const commands = this._renderer.collection;
      const { length } = commands;
      const transformed = transform(ctx, this);
      let radius = this._size * 0.5;

      applyStyles(ctx, this, canvas, fill, stroke, dashes);
      if (typeof opacity === 'number') {
        ctx.globalAlpha = opacity;
      }

      if (!this._sizeAttenuation) {
        const me = this.worldMatrix.elements;
        const m = decomposeMatrix(me[0], me[3], me[1], me[4], me[2], me[5]);
        radius /= Math.max(m.scaleX, m.scaleY);
      }

      ctx.beginPath();
      for (let i = 0; i < length; i++) {
        const { x, y } = commands[i];
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, TWO_PI);
      }

      if (!parentClipped) {
        paintPoints(ctx, this, canvas, fill, stroke);
      }
      if (transformed) {
        ctx.restore();
      }

      return finishShape(ctx, this, dashes);
    },
  },

  text: {
    render: function (ctx, forced, parentClipped) {
      const mask = this._mask;
      const clip = this._clip;
      const opacity = this._opacity * getParentOpacity(this);

      if (!forced && (!this._visible || clip || opacity === 0)) {
        return this;
      }

      callHook(this, 'onBeforeRender');
      this._update();

      const { _fill: fill, _stroke: stroke, dashes } = this;
      const { _decoration: decoration, _direction: direction } = this;
      const isOffset = hasOffsets(fill, stroke);
      const alignment = canvas.alignments[this._alignment] || this._alignment;
      const baseline = canvas.baselines[this._baseline] || this._baseline;
      const transformed = transform(ctx, this);
      renderMask(ctx, mask);

      if (!isOffset) {
        ctx.font = getFont(this);
      }
      ctx.textAlign = alignment;
      ctx.textBaseline = baseline;
      ctx.direction = direction;
      applyStyles(ctx, this, canvas, fill, stroke, dashes);

      if (!clip && !parentClipped) {
        paintText(ctx, this, canvas, fill, stroke, opacity);
      }
      decorateText(ctx, this, decoration, opacity, alignment, baseline);

      if (transformed) {
        ctx.restore();
      }

      // TODO: Test for text
      if (clip && !parentClipped) {
        ctx.clip();
      }

      return finishShape(ctx, this, dashes);
    },
  },

  'linear-gradient': {
    render: function (ctx, parent) {
      if (!parent) {
        return;
      }

      callHook(this, 'onBeforeRender');

      this._update();

      if (
        !this._renderer.effect ||
        this._flagEndPoints ||
        this._flagStops ||
        this._flagUnits
      ) {
        let rect;
        let lx = this.left._x;
        let ly = this.left._y;
        let rx = this.right._x;
        let ry = this.right._y;

        if (/objectBoundingBox/i.test(this._units)) {
          // Convert objectBoundingBox units to userSpaceOnUse units
          rect = parent.getBoundingClientRect(true);
          lx = (lx - 0.5) * rect.width;
          ly = (ly - 0.5) * rect.height;
          rx = (rx - 0.5) * rect.width;
          ry = (ry - 0.5) * rect.height;
        }

        this._renderer.effect = ctx.createLinearGradient(lx, ly, rx, ry);

        for (let i = 0; i < this.stops.length; i++) {
          const stop = this.stops[i];
          this._renderer.effect.addColorStop(stop._offset, stop._color);
        }
      }

      callHook(this, 'onAfterRender');

      return this.flagReset();
    },
  },

  'radial-gradient': {
    render: function (ctx, parent) {
      if (!parent) {
        return;
      }

      callHook(this, 'onBeforeRender');

      this._update();

      if (
        !this._renderer.effect ||
        this._flagCenter ||
        this._flagFocal ||
        this._flagRadius ||
        this._flagStops ||
        this._flagUnits
      ) {
        let rect;
        let cx = this.center._x;
        let cy = this.center._y;
        let fx = this.focal._x;
        let fy = this.focal._y;
        let radius = this._radius;

        if (/objectBoundingBox/i.test(this._units)) {
          // Convert objectBoundingBox units to userSpaceOnUse units
          rect = parent.getBoundingClientRect(true);
          cx = (cx - 0.5) * rect.width * 0.5;
          cy = (cy - 0.5) * rect.height * 0.5;
          fx = (fx - 0.5) * rect.width * 0.5;
          fy = (fy - 0.5) * rect.height * 0.5;
          radius *= Math.min(rect.width, rect.height);
        }

        this._renderer.effect = ctx.createRadialGradient(
          cx,
          cy,
          0,
          fx,
          fy,
          radius,
        );

        for (let i = 0; i < this.stops.length; i++) {
          const stop = this.stops[i];
          this._renderer.effect.addColorStop(stop._offset, stop._color);
        }
      }

      callHook(this, 'onAfterRender');

      return this.flagReset();
    },
  },

  texture: {
    render: function (ctx) {
      callHook(this, 'onBeforeRender');

      this._update();

      if (
        !this._renderer.effect ||
        ((this._flagLoaded ||
          this._flagImage ||
          this._flagVideo ||
          this._flagRepeat) &&
          this.loaded)
      ) {
        this._renderer.effect = ctx.createPattern(this.image, this._repeat);
      }

      updateTextureOffset(this);

      if (this._flagScale || this._flagLoaded) {
        if (!(this._renderer.scale instanceof Vector)) {
          this._renderer.scale = new Vector();
        }

        if (this._scale instanceof Vector) {
          this._renderer.scale.copy(this._scale);
        } else {
          this._renderer.scale.set(this._scale, this._scale);
        }
      }

      callHook(this, 'onAfterRender');

      return this.flagReset();
    },
  },

  renderSvgArcCommand: function (
    ctx,
    ax,
    ay,
    rx,
    ry,
    largeArcFlag,
    sweepFlag,
    xAxisRotation,
    x,
    y,
  ) {
    xAxisRotation = (xAxisRotation * Math.PI) / 180;

    // Ensure radii are positive
    rx = abs(rx);
    ry = abs(ry);

    // Compute (x1′, y1′)
    const dx2 = (ax - x) / 2.0;
    const dy2 = (ay - y) / 2.0;
    const x1p = cos(xAxisRotation) * dx2 + sin(xAxisRotation) * dy2;
    const y1p = -sin(xAxisRotation) * dx2 + cos(xAxisRotation) * dy2;

    // Compute (cx′, cy′)
    const x1ps = x1p * x1p;
    const y1ps = y1p * y1p;
    let rxs = rx * rx;
    let rys = ry * ry;

    // Ensure radii are large enough
    const cr = x1ps / rxs + y1ps / rys;

    if (cr > 1) {
      // scale up rx,ry equally so cr == 1
      const s = sqrt(cr);
      rx = s * rx;
      ry = s * ry;
      rxs = rx * rx;
      rys = ry * ry;
    }

    const dq = rxs * y1ps + rys * x1ps;
    const pq = (rxs * rys - dq) / dq;
    let q = sqrt(max(0, pq));

    if (largeArcFlag === sweepFlag) q = -q;

    const cxp = (q * rx * y1p) / ry;
    const cyp = (-q * ry * x1p) / rx;

    // Step 3: Compute (cx, cy) from (cx′, cy′)
    const cx =
      cos(xAxisRotation) * cxp - sin(xAxisRotation) * cyp + (ax + x) / 2;
    const cy =
      sin(xAxisRotation) * cxp + cos(xAxisRotation) * cyp + (ay + y) / 2;

    // Step 4: Compute θ1 and Δθ
    const startAngle = svgAngle(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
    const delta =
      svgAngle(
        (x1p - cxp) / rx,
        (y1p - cyp) / ry,
        (-x1p - cxp) / rx,
        (-y1p - cyp) / ry,
      ) % TWO_PI;

    const endAngle = startAngle + delta;

    const clockwise = sweepFlag === 0;

    renderArcEstimate(
      ctx,
      cx,
      cy,
      rx,
      ry,
      startAngle,
      endAngle,
      clockwise,
      xAxisRotation,
    );
  },
};

/**
 * @name Two.CanvasRenderer
 * @class
 * @extends Two.Events
 * @param {Object} [parameters] - This object is inherited when constructing a new instance of {@link Two}.
 * @param {Element} [parameters.domElement] - The `<canvas />` to draw to. If none given a new one will be constructed.
 * @param {Boolean} [parameters.overdraw] - Determines whether the canvas should clear the background or not. Defaults to `true`.
 * @param {Boolean} [parameters.smoothing=true] - Determines whether the canvas should antialias drawing. Set it to `false` when working with pixel art. `false` can lead to better performance, since it would use a cheaper interpolation algorithm.
 * @description This class is used by {@link Two} when constructing with `type` of `Two.Types.canvas`. It takes Two.js' scenegraph and renders it to a `<canvas />`.
 */
export class Renderer extends Events {
  constructor(params) {
    super();

    // It might not make a big difference on GPU backed canvases.
    const smoothing = params.smoothing !== false;

    /**
     * @name Two.CanvasRenderer#domElement
     * @property {Element} - The `<canvas />` associated with the Two.js scene.
     */
    this.domElement = params.domElement || document.createElement('canvas');

    /**
     * @name Two.CanvasRenderer#ctx
     * @property {Canvas2DContext} - Associated two dimensional context to render on the `<canvas />`.
     */
    this.ctx = this.domElement.getContext('2d');

    /**
     * @name Two.CanvasRenderer#overdraw
     * @property {Boolean} - Determines whether the canvas clears the background each draw call.
     * @default true
     */
    this.overdraw = params.overdraw || false;

    if (typeof this.ctx.imageSmoothingEnabled !== 'undefined') {
      this.ctx.imageSmoothingEnabled = smoothing;
    }

    /**
     * @name Two.CanvasRenderer#scene
     * @property {Two.Group} - The root group of the scenegraph.
     */
    this.scene = new Group();
    this.scene.parent = this;
  }

  /**
   * @name Two.CanvasRenderer.Utils
   * @property {Object} - A massive object filled with utility functions and properties to render Two.js objects to a `<canvas />`.
   */
  static Utils = canvas;

  /**
   * @name Two.CanvasRenderer#setSize
   * @function
   * @fires resize
   * @param {Number} width - The new width of the renderer.
   * @param {Number} height - The new height of the renderer.
   * @param {Number} [ratio] - The new pixel ratio (pixel density) of the renderer. Defaults to calculate the pixel density of the user's screen.
   * @description Change the size of the renderer.
   */
  setSize(width, height, ratio) {
    this.width = width;
    this.height = height;

    this.ratio = typeof ratio === 'undefined' ? getRatio(this.ctx) : ratio;

    this.domElement.width = width * this.ratio;
    this.domElement.height = height * this.ratio;

    if (this.domElement.style) {
      _.extend(this.domElement.style, {
        width: width + 'px',
        height: height + 'px',
      });
    }

    return this.trigger(Events.Types.resize, width, height, ratio);
  }

  /**
   * @name Two.CanvasRenderer#render
   * @function
   * @description Render the current scene to the `<canvas />`.
   */
  render() {
    const isOne = this.ratio === 1;

    if (!isOne) {
      this.ctx.save();
      this.ctx.scale(this.ratio, this.ratio);
    }

    if (!this.overdraw) {
      this.ctx.clearRect(0, 0, this.width, this.height);
    }

    canvas.group.render.call(this.scene, this.ctx);

    if (!isOne) {
      this.ctx.restore();
    }

    return this;
  }
}

function renderArcEstimate(
  ctx,
  ox,
  oy,
  rx,
  ry,
  startAngle,
  endAngle,
  clockwise,
  xAxisRotation,
) {
  const delta = endAngle - startAngle;
  const epsilon = Curve.Tolerance.epsilon;
  const samePoints = Math.abs(delta) < epsilon;

  // ensures that deltaAngle is 0 .. 2 PI
  let deltaAngle = mod(delta, TWO_PI);

  if (deltaAngle < epsilon) {
    if (samePoints) {
      deltaAngle = 0;
    } else {
      deltaAngle = TWO_PI;
    }
  }

  if (clockwise === true && !samePoints) {
    if (deltaAngle === TWO_PI) {
      deltaAngle = -TWO_PI;
    } else {
      deltaAngle = deltaAngle - TWO_PI;
    }
  }

  for (let i = 0; i < Constants.Resolution; i++) {
    const t = i / (Constants.Resolution - 1);

    const angle = startAngle + t * deltaAngle;
    let x = ox + rx * Math.cos(angle);
    let y = oy + ry * Math.sin(angle);

    if (xAxisRotation !== 0) {
      const cos = Math.cos(xAxisRotation);
      const sin = Math.sin(xAxisRotation);

      const tx = x - ox;
      const ty = y - oy;

      // Rotate the point about the center of the ellipse.
      x = tx * cos - ty * sin + ox;
      y = tx * sin + ty * cos + oy;
    }

    ctx.lineTo(x, y);
  }
}

function svgAngle(ux, uy, vx, vy) {
  const dot = ux * vx + uy * vy;
  const len = sqrt(ux * ux + uy * uy) * sqrt(vx * vx + vy * vy);
  // floating point precision, slightly over values appear
  let ang = acos(max(-1, min(1, dot / len)));
  if (ux * vy - uy * vx < 0) {
    ang = -ang;
  }

  return ang;
}

// Returns true if this is a non-transforming matrix
function isDefaultMatrix(m) {
  return (
    m[0] === 1 &&
    m[3] === 0 &&
    m[1] === 0 &&
    m[4] === 1 &&
    m[2] === 0 &&
    m[5] === 0
  );
}
