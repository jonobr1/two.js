import { root } from '../utils/root.js';
import {
  getPoT,
  NumArray,
  TWO_PI,
  getEffectiveStrokeWidth,
} from '../utils/math.js';
import { shaders } from '../utils/shaders.js';
import { Events } from '../events.js';
import { TwoError } from '../utils/error.js';
import { getRatio } from '../utils/device-pixel-ratio.js';
import { _ } from '../utils/underscore.js';

import { Group } from '../group.js';
import { Vector } from '../vector.js';
import { Matrix } from '../matrix.js';
import { Registry } from '../registry.js';

import { LinearGradient } from '../effects/linear-gradient.js';
import { RadialGradient } from '../effects/radial-gradient.js';
import { Texture } from '../effects/texture.js';

import {
  Renderer as CanvasRenderer,
  applyLineStyles,
  applyStyles,
  callHook,
  decorateText,
  getFont,
  hasOffsets,
  paintPath,
  paintPoints,
  paintText,
  tracePath,
  updateTextureOffset,
} from './canvas.js';

// Constants

const multiplyMatrix = Matrix.Multiply,
  identity = [1, 0, 0, 0, 1, 0, 0, 0, 1],
  transformation = new NumArray(9),
  CanvasUtils = CanvasRenderer.Utils,
  vector = new Vector();

const quad = new NumArray([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]);

function strokeWidthChanged(shape, matrixChanged) {
  return (
    shape._flagLinewidth ||
    (!shape._strokeAttenuation &&
      matrixChanged &&
      !Object.is(shape._renderer.strokeWidth, getEffectiveStrokeWidth(shape)))
  );
}

function getUtils(object) {
  return webgl[CanvasUtils.getRendererType(object._renderer.type)];
}

// Whether a gradient or texture changed since the last upload.
function effectChanged(effect) {
  if (effect instanceof LinearGradient) {
    return effect._flagSpread || effect._flagStops || effect._flagEndPoints;
  }
  if (effect instanceof RadialGradient) {
    return (
      effect._flagSpread ||
      effect._flagStops ||
      effect._flagRadius ||
      effect._flagCenter ||
      effect._flagFocal
    );
  }
  return (
    effect instanceof Texture &&
    ((effect._flagLoaded && effect.loaded) ||
      effect._flagImage ||
      effect._flagVideo ||
      effect._flagRepeat ||
      effect._flagOffset ||
      effect._flagScale)
  );
}

function matrixChanged(shape, parent) {
  return (
    parent._matrix.manual ||
    parent._flagMatrix ||
    shape._matrix.manual ||
    shape._flagMatrix ||
    shape._renderer.parent !== parent
  );
}

// Whether something changed that all shapes draw into their texture.
function textureChanged(shape, parent) {
  return (
    shape._flagFill ||
    effectChanged(shape._fill) ||
    effectChanged(shape._stroke) ||
    shape._flagStroke ||
    strokeWidthChanged(shape, matrixChanged(shape, parent)) ||
    shape._flagOpacity ||
    parent._flagOpacity ||
    shape._flagVisible ||
    shape._flagScale ||
    (shape.dashes && shape.dashes.length > 0) ||
    !shape._renderer.texture
  );
}

function multiplyMatrices(object, parent) {
  if (!object._renderer.matrix) {
    object._renderer.matrix = new NumArray(9);
  }

  // Reduce amount of object / array creation / deletion
  object._matrix.toTransformArray(true, transformation);
  multiplyMatrix(
    transformation,
    parent._renderer.matrix,
    object._renderer.matrix
  );

  if (!(object._renderer.scale instanceof Vector)) {
    object._renderer.scale = new Vector();
  }
}

function updateMatrix(shape, parent) {
  if (!matrixChanged(shape, parent)) {
    return;
  }

  multiplyMatrices(shape, parent);

  const scale = shape._scale;
  const isVector = scale instanceof Vector;
  const { x, y } = parent._renderer.scale;
  shape._renderer.scale.x = Math.abs((isVector ? scale.x : scale) * x);
  shape._renderer.scale.y = Math.abs((isVector ? scale.y : scale) * y);
  shape._renderer.parent = parent;
}

function renderMask(gl, programs, object) {
  if (!object._mask) {
    return;
  }

  // Stencil away everything that isn't rendered by the mask
  gl.clear(gl.STENCIL_BUFFER_BIT);
  gl.enable(gl.STENCIL_TEST);

  gl.stencilFunc(gl.ALWAYS, 1, 0);
  gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
  // Don't draw the element onto the canvas, only onto the stencil buffer
  gl.colorMask(false, false, false, false);

  getUtils(object._mask).render.call(object._mask, gl, programs, object);

  gl.stencilFunc(gl.EQUAL, 1, 0xff);
  gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
  gl.colorMask(true, true, true, true);
}

// We still need to update child Two elements on the fill and stroke
// properties when the texture stays the same.
function updateEffects(shape) {
  if (shape._fill && shape._fill._update) {
    shape._fill._update();
  }
  if (shape._stroke && shape._stroke._update) {
    shape._stroke._update();
  }
}

function setResolution(gl, programs, program) {
  gl.uniform2f(
    gl.getUniformLocation(program, 'u_resolution'),
    programs.resolution.width,
    programs.resolution.height
  );
}

function resizeCanvas({ canvas, ctx }, gl, elem) {
  const { rect } = elem._renderer;
  const scale = vector.copy(elem._renderer.scale).multiply(gl.renderer.ratio);

  canvas.width = Math.max(Math.ceil(rect.width * scale.x), 1);
  canvas.height = Math.max(Math.ceil(rect.height * scale.y), 1);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  return scale;
}

// Draws a path or a text as a rectangle with a texture. `changed` tells whether
// the texture is outdated, and `measure` updates the size of the rectangle.
function renderTexture(shape, gl, programs, forcedParent, changed, measure) {
  if (!shape._visible || !shape._opacity) {
    return shape;
  }

  callHook(shape, 'onBeforeRender');
  shape._update();

  const parent = forcedParent || shape.parent;
  const program =
    programs[CanvasUtils.getRendererType(shape._renderer.type)];
  const flagTexture = changed(shape) || textureChanged(shape, parent);

  updateMatrix(shape, parent);
  renderMask(gl, programs, shape);

  if (flagTexture) {
    if (!shape._renderer.rect) {
      shape._renderer.rect = {};
    }
    shape._renderer.opacity = shape._opacity * parent._renderer.opacity;
    measure(shape);
    webgl.updateTexture(gl, shape);
  } else {
    updateEffects(shape);
  }

  if ((shape._clip && !forcedParent) || !shape._renderer.texture) {
    return shape;
  }

  if (programs.current !== program) {
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, programs.buffers.position);
    gl.vertexAttribPointer(program.position, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(program.position);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

    if (!programs.resolution.flagged) {
      setResolution(gl, programs, program);
    }
    programs.current = program;
  }

  if (programs.resolution.flagged) {
    setResolution(gl, programs, program);
  }

  // Draw Texture
  gl.bindTexture(gl.TEXTURE_2D, shape._renderer.texture);

  // Draw Rect
  const { rect, matrix } = shape._renderer;
  gl.uniformMatrix3fv(program.matrix, false, matrix);
  gl.uniform4f(program.rect, rect.left, rect.top, rect.right, rect.bottom);
  gl.drawArrays(gl.TRIANGLES, 0, 6);

  if (shape._mask) {
    gl.disable(gl.STENCIL_TEST);
  }

  callHook(shape, 'onAfterRender');
  return shape.flagReset();
}

function pathChanged(path) {
  return (
    path._flagVertices || path._flagCap || path._flagJoin || path._flagMiter
  );
}

function measurePath(path) {
  const { vertices, rect } = path._renderer;
  webgl.path.getBoundingClientRect(vertices, path._linewidth, rect);
}

function textChanged(text) {
  return (
    text._flagVertices ||
    text._flagValue ||
    text._flagFamily ||
    text._flagSize ||
    text._flagLeading ||
    text._flagAlignment ||
    text._flagBaseline ||
    text._flagStyle ||
    text._flagWeight ||
    text._flagDecoration
  );
}

function measureText(text) {
  webgl.text.getBoundingClientRect(text, text._renderer.rect);
}

const webgl = {
  precision: 0.9,

  isHidden: /(undefined|none|transparent)/i,

  canvas: root.document
    ? root.document.createElement('canvas')
    : { getContext: function () {} },

  alignments: {
    left: 'start',
    middle: 'center',
    right: 'end',
  },

  matrix: new Matrix(),

  group: {
    removeChild: function (child, gl) {
      if (child.children) {
        for (let i = 0; i < child.children.length; i++) {
          webgl.group.removeChild(child.children[i], gl);
        }
      }
      // Deallocate texture to free up gl memory.
      if (child._renderer.texture) {
        gl.deleteTexture(child._renderer.texture);
        delete child._renderer.texture;
      }
      // Deallocate vertices to free up gl memory.
      if (child._renderer.positionBuffer) {
        gl.deleteBuffer(child._renderer.positionBuffer);
        delete child._renderer.positionBuffer;
      }
      delete child._renderer.gl;
    },

    /**
     * @function
     * @param {WebGLContext} gl
     * @param {Object} programs
     */
    render: function (gl, programs) {
      if (!this._visible) {
        return;
      }

      callHook(this, 'onBeforeRender');

      this._update();

      const parent = this.parent;
      const flagParentMatrix =
        (parent._matrix && parent._matrix.manual) || parent._flagMatrix;
      const flagMatrix = this._matrix.manual || this._flagMatrix;

      if (flagParentMatrix || flagMatrix) {
        multiplyMatrices(this, parent);

        if (this._scale instanceof Vector) {
          this._renderer.scale.x = this._scale.x;
          this._renderer.scale.y = this._scale.y;
        } else {
          this._renderer.scale.x = this._scale;
          this._renderer.scale.y = this._scale;
        }

        if (!/renderer/i.test(parent._renderer.type)) {
          this._renderer.scale.x *= parent._renderer.scale.x;
          this._renderer.scale.y *= parent._renderer.scale.y;
        }

        if (flagParentMatrix) {
          this._flagMatrix = true;
        }
      }

      renderMask(gl, programs, this);

      this._flagOpacity = parent._flagOpacity || this._flagOpacity;

      this._renderer.opacity =
        this._opacity *
        (parent && parent._renderer ? parent._renderer.opacity : 1);

      let i;
      if (this._flagSubtractions) {
        for (i = 0; i < this.subtractions.length; i++) {
          webgl.group.removeChild(this.subtractions[i], gl);
        }
      }

      for (i = 0; i < this.children.length; i++) {
        const child = this.children[i];
        getUtils(child).render.call(child, gl, programs);
      }

      if (this._mask) {
        gl.disable(gl.STENCIL_TEST);
      }

      callHook(this, 'onAfterRender');

      return this.flagReset();
    },
  },

  path: {
    updateCanvas: function (gl, elem, strokeWidth = getEffectiveStrokeWidth(elem)) {
      const ctx = this.ctx;
      const scale = resizeCanvas(this, gl, elem);
      const { centroid } = elem._renderer.rect;
      const opacity = elem._renderer.opacity || elem._opacity;
      const { _fill: fill, _stroke: stroke, dashes } = elem;
      const { vertices, closed } = elem._renderer;
      const { length } = vertices;

      applyStyles(ctx, elem, webgl, fill, stroke, dashes, strokeWidth);
      applyLineStyles(ctx, elem, stroke, closed);

      ctx.save();
      ctx.scale(scale.x, scale.y);
      ctx.translate(centroid.x, centroid.y);
      tracePath(ctx, vertices, length, closed);
      paintPath(ctx, elem, webgl, fill, stroke, opacity);
      ctx.restore();
    },

    // Returns the rect of a set of verts. Typically takes vertices that are
    // "centered" around 0 and returns them to be anchored upper-left.
    getBoundingClientRect: function (vertices, border, rect) {
      let left = Infinity,
        right = -Infinity,
        top = Infinity,
        bottom = -Infinity,
        width,
        height;

      vertices.forEach(function (v) {
        const x = v.x,
          y = v.y,
          controls = v.controls;
        let a, b, c, d, cl, cr;

        top = Math.min(y, top);
        left = Math.min(x, left);
        right = Math.max(x, right);
        bottom = Math.max(y, bottom);

        if (!v.controls) {
          return;
        }

        cl = controls.left;
        cr = controls.right;

        if (!cl || !cr) {
          return;
        }

        a = v._relative ? cl.x + x : cl.x;
        b = v._relative ? cl.y + y : cl.y;
        c = v._relative ? cr.x + x : cr.x;
        d = v._relative ? cr.y + y : cr.y;

        if (!a || !b || !c || !d) {
          return;
        }

        top = Math.min(b, d, top);
        left = Math.min(a, c, left);
        right = Math.max(a, c, right);
        bottom = Math.max(b, d, bottom);
      });

      // Expand borders

      if (typeof border === 'number') {
        top -= border;
        left -= border;
        right += border;
        bottom += border;
      }

      width = right - left;
      height = bottom - top;

      rect.top = top;
      rect.left = left;
      rect.right = right;
      rect.bottom = bottom;
      rect.width = width;
      rect.height = height;

      if (!rect.centroid) {
        rect.centroid = {};
      }

      rect.centroid.x = -left;
      rect.centroid.y = -top;
    },

    render: function (gl, programs, forcedParent) {
      return renderTexture(
        this,
        gl,
        programs,
        forcedParent,
        pathChanged,
        measurePath
      );
    },
  },

  points: {
    // The canvas is a texture that is a rendering of one vertex
    updateCanvas: function (gl, elem, strokeWidth = getEffectiveStrokeWidth(elem)) {
      const canvas = this.canvas;
      const ctx = this.ctx;
      const ratio = gl.renderer.ratio;

      // Styles
      const { _fill: fill, _stroke: stroke, dashes } = elem;
      const opacity = elem._renderer.opacity || elem._opacity;
      const size = elem._size * ratio;
      const closed = elem._closed;
      let dimension = size;

      if (!webgl.isHidden.test(stroke)) {
        dimension += elem._linewidth;
      }

      canvas.width = getPoT(dimension);
      canvas.height = canvas.width;

      const aspect = dimension / canvas.width;

      const cx = canvas.width / 2;
      const cy = canvas.height / 2;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      applyStyles(ctx, elem, webgl, fill, stroke, dashes, strokeWidth / aspect);
      if (typeof opacity === 'number') {
        ctx.globalAlpha = opacity;
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(webgl.precision, webgl.precision); // Precision for even rendering
      ctx.beginPath();
      ctx.arc(0, 0, (size / aspect) * 0.5, 0, TWO_PI);
      ctx.restore();

      // Loose ends

      if (closed) {
        ctx.closePath();
      }

      paintPoints(ctx, elem, webgl, fill, stroke);
    },

    render: function (gl, programs, forcedParent) {
      if (!this._visible || !this._opacity) {
        return this;
      }

      callHook(this, 'onBeforeRender');

      this._update();

      // Calculate what changed

      let size = this._size;
      const parent = forcedParent || this.parent;
      const program = programs[this._renderer.type];
      const sizeAttenuation = this._sizeAttenuation;
      const stroke = this._stroke;
      const linewidth = this._linewidth;
      const commands = this._renderer.vertices;
      const length = this._renderer.collection.length;
      const flagVertices = this._flagVertices;
      const flagTexture = textureChanged(this, parent);

      updateMatrix(this, parent);

      if (flagVertices) {
        const positionBuffer = this._renderer.positionBuffer;
        if (positionBuffer) {
          gl.deleteBuffer(positionBuffer);
        }

        // Retain the allocating context for disposal after detachment.
        this._renderer.gl = gl;
        // Bind the vertex buffer
        this._renderer.positionBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this._renderer.positionBuffer);
        gl.vertexAttribPointer(program.position, 2, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(program.position);
        gl.bufferData(gl.ARRAY_BUFFER, new NumArray(commands), gl.STATIC_DRAW);
      }

      if (flagTexture) {
        this._renderer.opacity = this._opacity * parent._renderer.opacity;

        webgl.updateTexture.call(webgl, gl, this);
      } else {
        updateEffects(this);
      }

      if ((this._clip && !forcedParent) || !this._renderer.texture) {
        return this;
      }

      if (!webgl.isHidden.test(stroke)) {
        size += linewidth;
      }
      size /= webgl.precision;
      if (sizeAttenuation) {
        size *= Math.max(this._renderer.scale.x, this._renderer.scale.y);
      }

      if (programs.current !== program) {
        gl.useProgram(program);
        if (!programs.resolution.flagged) {
          setResolution(gl, programs, program);
        }
        programs.current = program;
      }

      if (programs.resolution.flagged) {
        setResolution(gl, programs, program);
      }

      // Draw Texture
      gl.bindTexture(gl.TEXTURE_2D, this._renderer.texture);

      // Draw Points
      gl.uniformMatrix3fv(program.matrix, false, this._renderer.matrix);
      gl.uniform1f(program.size, size * programs.resolution.ratio);
      gl.drawArrays(gl.POINTS, 0, length);

      callHook(this, 'onAfterRender');

      return this.flagReset();
    },
  },

  text: {
    updateCanvas: function (gl, elem, strokeWidth = getEffectiveStrokeWidth(elem)) {
      const ctx = this.ctx;
      const scale = resizeCanvas(this, gl, elem);
      const { centroid } = elem._renderer.rect;
      const opacity = elem._renderer.opacity || elem._opacity;
      const { _fill: fill, _stroke: stroke, dashes } = elem;
      const decoration = elem._decoration;

      if (!hasOffsets(fill, stroke)) {
        ctx.font = getFont(elem);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.textDirection = elem._direction;
      applyStyles(ctx, elem, webgl, fill, stroke, dashes, strokeWidth);

      ctx.save();
      ctx.scale(scale.x, scale.y);
      ctx.translate(centroid.x, centroid.y);
      paintText(ctx, elem, webgl, fill, stroke, opacity);
      decorateText(ctx, elem, decoration, opacity, 'center', 'middle');
      ctx.restore();
    },

    getBoundingClientRect: function (elem, rect) {
      const ctx = webgl.ctx;

      ctx.font = getFont(elem);

      ctx.textAlign = 'center';
      ctx.textBaseline =
        CanvasUtils.baselines[elem._baseline] || elem._baseline;

      const metrics = ctx.measureText(elem._value);
      let width = metrics.width;
      // TODO: Why does the height need to be scaled by 15%
      // in order to not cut off / mask the bitmap data.
      let height =
        1.15 *
        (metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent);

      if (this._linewidth && !webgl.isHidden.test(this._stroke)) {
        width += this._linewidth * 2;
        height += this._linewidth * 2;
      }

      const w = width / 2;
      const h = height / 2;

      switch (webgl.alignments[elem._alignment] || elem._alignment) {
        case webgl.alignments.left:
          if (elem.direction === 'ltr') {
            rect.left = 0;
            rect.right = width;
          } else {
            rect.left = -width;
            rect.right = 0;
          }
          break;
        case webgl.alignments.right:
          if (elem.direction === 'ltr') {
            rect.left = -width;
            rect.right = 0;
          } else {
            rect.left = 0;
            rect.right = width;
          }
          break;
        default:
          rect.left = -w;
          rect.right = w;
      }

      // TODO: Gradients aren't inherited...
      switch (elem._baseline) {
        case 'bottom':
          rect.top = -height;
          rect.bottom = 0;
          break;
        case 'top':
          rect.top = 0;
          rect.bottom = height;
          break;
        case 'baseline':
          rect.top = -h * 1.5; // TODO: Improve calculation based on text metrics
          rect.bottom = h * 0.5;
          break;
        default:
          rect.top = -h;
          rect.bottom = h;
      }

      rect.width = width;
      rect.height = height;

      if (!rect.centroid) {
        rect.centroid = {};
      }

      // TODO:
      rect.centroid.x = w;
      rect.centroid.y = h;
    },

    render: function (gl, programs, forcedParent) {
      return renderTexture(
        this,
        gl,
        programs,
        forcedParent,
        textChanged,
        measureText
      );
    },
  },

  'linear-gradient': {
    render: function (ctx, parent) {
      if (ctx.canvas.getContext('2d')) {
        return CanvasUtils['linear-gradient'].render.call(this, ctx, parent);
      }
    },
  },

  'radial-gradient': {
    render: function (ctx, parent) {
      if (ctx.canvas.getContext('2d')) {
        return CanvasUtils['radial-gradient'].render.call(this, ctx, parent);
      }
    },
  },

  texture: {
    render: function (ctx, elem) {
      if (!ctx.canvas.getContext('2d')) {
        return;
      }

      callHook(this, 'onBeforeRender');

      this._update();

      if (
        (this._flagLoaded ||
          this._flagImage ||
          this._flagVideo ||
          this._flagRepeat) &&
        this.loaded
      ) {
        this._renderer.effect = ctx.createPattern(this.image, this._repeat);
      } else if (!this._renderer.effect) {
        return this.flagReset();
      }

      updateTextureOffset(this);

      if (this._flagScale || this._flagLoaded) {
        if (!(this._renderer.scale instanceof Vector)) {
          this._renderer.scale = new Vector();
        }

        const scale = this._scale;
        const isVector = scale instanceof Vector;
        this._renderer.scale.x = Math.abs(isVector ? scale.x : scale);
        this._renderer.scale.y = Math.abs(isVector ? scale.y : scale);
      }

      callHook(this, 'onAfterRender');

      return this.flagReset();
    },
  },

  updateTexture: function (gl, elem) {
    const prop = CanvasUtils.getRendererType(elem._renderer.type);
    const strokeWidth = getEffectiveStrokeWidth(elem);
    this[prop].updateCanvas.call(webgl, gl, elem, strokeWidth);

    if (this.canvas.width <= 0 || this.canvas.height <= 0) {
      if (elem._renderer.texture) {
        gl.deleteTexture(elem._renderer.texture);
      }
      delete elem._renderer.texture;
      return;
    }

    if (!elem._renderer.texture) {
      // Retain the allocating context for disposal after detachment.
      elem._renderer.gl = gl;
      elem._renderer.texture = gl.createTexture();
    }

    gl.bindTexture(gl.TEXTURE_2D, elem._renderer.texture);

    // Upload the image into the texture.
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.canvas,
    );
    elem._renderer.strokeWidth = strokeWidth;

    // Set the parameters so we can render any size image.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  },

  program: {
    create: function (gl, shaders) {
      let program, linked, error;
      program = gl.createProgram();
      _.each(shaders, function (s) {
        gl.attachShader(program, s);
      });

      gl.linkProgram(program);
      linked = gl.getProgramParameter(program, gl.LINK_STATUS);
      if (!linked) {
        error = gl.getProgramInfoLog(program);
        gl.deleteProgram(program);
        throw new TwoError('unable to link program: ' + error);
      }

      return program;
    },
  },

  extensions: {
    init: function (gl) {
      const extensions = {};
      const names = [
        'EXT_texture_filter_anisotropic',
        'WEBGL_compressed_texture_s3tc',
        'OES_texture_float_linear',
        'WEBGL_multisampled_render_to_texture',
      ];
      for (let i = 0; i < names.length; i++) {
        const name = names[i];
        extensions[name] = webgl.extensions.get(gl, name);
      }
      return extensions;
    },
    get: function (gl, name) {
      return (
        gl.getExtension(name) ||
        gl.getExtension(`MOZ_${name}`) ||
        gl.getExtension(`WEBKIT_${name}`)
      );
    },
  },

  TextureRegistry: new Registry(),
};

webgl.ctx = webgl.canvas.getContext('2d');

/**
 * @name Two.WebGLRenderer
 * @class
 * @extends Two.Events
 * @param {Object} [parameters] - This object is inherited when constructing a new instance of {@link Two}.
 * @param {Element} [parameters.domElement] - The `<canvas />` to draw to. If none given a new one will be constructed.
 * @param {HTMLCanvasElement} [parameters.offscreenElement] - The offscreen two dimensional `<canvas />` to render each element on WebGL texture updates.
 * @param {Boolean} [parameters.antialias] - Determines whether the canvas should clear render with antialias on.
 * @description This class is used by {@link Two} when constructing with `type` of `Two.Types.webgl`. It takes Two.js' scenegraph and renders it to a `<canvas />` through the WebGL api.
 * @see {@link https://www.khronos.org/registry/webgl/specs/latest/1.0/}
 */
export class Renderer extends Events {
  constructor(params) {
    super();

    let gl, program, vs, fs;

    /**
     * @name Two.WebGLRenderer#domElement
     * @property {Element} - The `<canvas />` associated with the Two.js scene.
     */
    this.domElement = params.domElement || document.createElement('canvas');

    if (typeof params.offscreenElement !== 'undefined') {
      webgl.canvas = params.offscreenElement;
      webgl.ctx = webgl.canvas.getContext('2d');
    }

    /**
     * @name Two.WebGLRenderer#scene
     * @property {Two.Group} - The root group of the scenegraph.
     */
    this.scene = new Group();
    this.scene.parent = this;

    this._renderer = {
      type: 'renderer',
      matrix: new NumArray(identity),
      scale: 1,
      opacity: 1,
    };
    this._flagMatrix = true;

    // http://games.greggman.com/game/webgl-and-alpha/
    // http://www.khronos.org/registry/webgl/specs/latest/#5.2
    params = _.defaults(params || {}, {
      antialias: false,
      alpha: true,
      premultipliedAlpha: true,
      stencil: true,
      preserveDrawingBuffer: true,
      overdraw: false,
    });

    /**
     * @name Two.WebGLRenderer#overdraw
     * @property {Boolean} - Determines whether the canvas clears the background each draw call.
     * @default true
     */
    this.overdraw = params.overdraw;

    /**
     * @name Two.WebGLRenderer#ctx
     * @property {WebGLContext} - Associated two dimensional context to render on the `<canvas />`.
     */
    gl = this.ctx =
      this.domElement.getContext('webgl', params) ||
      this.domElement.getContext('experimental-webgl', params);

    if (!this.ctx) {
      throw new TwoError(
        'unable to create a webgl context. Try using another renderer.',
      );
    }

    // Compile Base Shaders to draw in pixel space.
    vs = shaders.create(gl, shaders.path.vertex, shaders.types.vertex);
    fs = shaders.create(gl, shaders.path.fragment, shaders.types.fragment);

    /**
     * @name Two.WebGLRenderer#programs
     * @property {Object} - Associated WebGL programs to render all elements from the scenegraph.
     */
    this.programs = {
      current: null,
      buffers: {
        position: gl.createBuffer(),
      },
      resolution: {
        width: 0,
        height: 0,
        ratio: 1,
        flagged: false,
      },
    };

    program = this.programs.path = webgl.program.create(gl, [vs, fs]);
    this.programs.text = this.programs.path;

    gl.extensions = webgl.extensions.init(gl);
    gl.renderer = this;

    // Create and bind the drawing buffer

    // look up where the vertex data needs to go.
    program.position = gl.getAttribLocation(program, 'a_position');
    program.matrix = gl.getUniformLocation(program, 'u_matrix');
    program.rect = gl.getUniformLocation(program, 'u_rect');

    // Bind the vertex buffer
    gl.bindBuffer(gl.ARRAY_BUFFER, this.programs.buffers.position);
    gl.vertexAttribPointer(program.position, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(program.position);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

    // Compile Base Shaders to draw in pixel space.
    vs = shaders.create(gl, shaders.points.vertex, shaders.types.vertex);
    fs = shaders.create(gl, shaders.points.fragment, shaders.types.fragment);

    program = this.programs.points = webgl.program.create(gl, [vs, fs]);

    // Create and bind the drawing buffer

    // look up where the vertex data needs to go.
    program.position = gl.getAttribLocation(program, 'a_position');
    program.matrix = gl.getUniformLocation(program, 'u_matrix');
    program.size = gl.getUniformLocation(program, 'u_size');

    // Setup some initial statements of the gl context
    gl.enable(gl.BLEND);

    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /**
   * @name Two.WebGLRenderer.Utils
   * @property {Object} - A massive object filled with utility functions and properties to render Two.js objects to a `<canvas />` through the WebGL API.
   */
  static Utils = webgl;

  /**
   * @name Two.WebGLRenderer#dispose
   * @function
   * @returns {Two.WebGLRenderer} The renderer itself.
   * @description Release scene textures, buffers, programs, shaders, and event listeners while preserving the canvas and its WebGL context.
   */
  dispose() {
    if (this._disposed) {
      return this;
    }
    this._disposed = true;

    const gl = this.ctx;
    const programs = [this.programs.path, this.programs.points];
    webgl.group.removeChild(this.scene, gl);

    if (programs.indexOf(gl.getParameter(gl.CURRENT_PROGRAM)) >= 0) {
      gl.useProgram(null);
    }
    for (let i = 0; i < programs.length; i++) {
      const program = programs[i];
      const attached = gl.getAttachedShaders(program) || [];
      for (let j = 0; j < attached.length; j++) {
        gl.detachShader(program, attached[j]);
        gl.deleteShader(attached[j]);
      }
      gl.deleteProgram(program);
    }
    _.each(this.programs.buffers, function (buffer) {
      gl.deleteBuffer(buffer);
    });
    this.programs.buffers = {};
    this.programs.current = this.programs.path = this.programs.text =
      this.programs.points = null;

    if (gl.renderer === this) {
      delete gl.renderer;
    }
    this.unbind();
    return this;
  }

  /**
   * @name Two.WebGLRenderer#setSize
   * @function
   * @fires resize
   * @param {Number} width - The new width of the renderer.
   * @param {Number} height - The new height of the renderer.
   * @param {Number} [ratio] - The new pixel ratio (pixel density) of the renderer. Defaults to calculate the pixel density of the user's screen.
   * @description Change the size of the renderer.
   */
  setSize(width, height, ratio) {
    if (this._disposed) {
      return this;
    }
    let w, h;
    const ctx = this.ctx;

    this.width = width;
    this.height = height;

    this.ratio = typeof ratio === 'undefined' ? getRatio(ctx) : ratio;

    this.domElement.width = width * this.ratio;
    this.domElement.height = height * this.ratio;

    if (_.isObject(this.domElement.style)) {
      _.extend(this.domElement.style, {
        width: width + 'px',
        height: height + 'px',
      });
    }

    // Set for this.stage parent scaling to account for HDPI
    this._renderer.matrix[0] =
      this._renderer.matrix[4] =
      this._renderer.scale =
        this.ratio;

    this._flagMatrix = true;

    w = width * this.ratio;
    h = height * this.ratio;

    ctx.viewport(0, 0, w, h);

    this.programs.resolution.width = w;
    this.programs.resolution.height = h;
    this.programs.resolution.ratio = this.ratio;
    this.programs.resolution.flagged = true;

    return this.trigger(Events.Types.resize, width, height, ratio);
  }

  /**
   * @name Two.WebGLRenderer#render
   * @function
   * @description Render the current scene to the `<canvas />`.
   */
  render() {
    if (this._disposed) {
      return this;
    }
    const gl = this.ctx;

    if (!this.overdraw) {
      gl.clear(gl.COLOR_BUFFER_BIT);
    }

    webgl.group.render.call(this.scene, gl, this.programs);
    this._flagMatrix = false;
    this.programs.resolution.flagged = true;

    return this;
  }
}
