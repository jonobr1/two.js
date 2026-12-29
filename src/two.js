import { hasEffectReferences, unbindEffects } from './utils/effects.js';
// Utils

import { CanvasPolyfill } from './utils/canvas-polyfill.js';
import * as Curves from './utils/curves.js';
import { dom } from './utils/dom.js';
import { TwoError } from './utils/error.js';
import { getRatio } from './utils/device-pixel-ratio.js';
import { read } from './utils/interpret-svg.js';
import * as math from './utils/math.js';
import { Commands } from './utils/path-commands.js';
import { _ } from './utils/underscore.js';
import { xhr } from './utils/xhr.js';
import { parseSvg } from './utils/svg-import.js';
import { root } from './utils/root.js';

// Core Classes

import { Anchor } from './anchor.js';
import { Collection } from './collection.js';
import { Events } from './events.js';
import { Group } from './group.js';
import { Matrix } from './matrix.js';
import { Path } from './path.js';
import { Registry } from './registry.js';
import { Element } from './element.js';
import { Shape } from './shape.js';
import { Text } from './text.js';
import { Vector } from './vector.js';

// Effects

import { Stop } from './effects/stop.js';
import { Gradient } from './effects/gradient.js';
import { Image } from './effects/image.js';
import { ImageSequence } from './effects/image-sequence.js';
import { LinearGradient } from './effects/linear-gradient.js';
import { RadialGradient } from './effects/radial-gradient.js';
import { Sprite } from './effects/sprite.js';
import { Texture } from './effects/texture.js';

// Secondary Classes

import { ArcSegment } from './shapes/arc-segment.js';
import { Circle } from './shapes/circle.js';
import { Ellipse } from './shapes/ellipse.js';
import { Line } from './shapes/line.js';
import { Points } from './shapes/points.js';
import { Polygon } from './shapes/polygon.js';
import { Rectangle } from './shapes/rectangle.js';
import { RoundedRectangle } from './shapes/rounded-rectangle.js';
import { Star } from './shapes/star.js';

// Renderers

import { Renderer as CanvasRenderer } from './renderers/canvas.js';
import { Renderer as SVGRenderer } from './renderers/svg.js';
import { Renderer as WebGPURenderer } from './renderers/webgpu.js';
import { Renderer as WebGLRenderer } from './renderers/webgl.js';

import { Constants } from './constants.js';

const Utils = _.extend(
  {
    Error: TwoError,
    getRatio,
    read,
    xhr,
  },
  _,
  CanvasPolyfill,
  Curves,
  math
);

let fullscreenInstances = 0;
let previousBodyStyle;

/**
 * @name Two
 * @class
 * @global
 * @extends Two.Events
 * @param {Object} [options]
 * @param {Boolean} [options.fullscreen=false] - Set to `true` to automatically make the stage adapt to the width and height of the parent document. This parameter overrides `width` and `height` parameters if set to `true`. This overrides `options.fitted` as well.
 * @param {Boolean} [options.fitted=false] - Set to `true` to automatically make the stage adapt to the width and height of the parent element. This parameter overrides `width` and `height` parameters if set to `true`.
 * @param {Number} [options.width=640] - The width of the stage on construction. This can be set at a later time.
 * @param {Number} [options.height=480] - The height of the stage on construction. This can be set at a later time.
 * @param {String} [options.type=Two.Types.svg] - The type of renderer to setup drawing with. See {@link Two.Types} for available options.
 * @param {Boolean} [options.autostart=false] - Set to `true` to add the instance to draw on `requestAnimationFrame`. This is a convenient substitute for {@link Two#play}.
 * @param {Element} [options.domElement] - The canvas or SVG element to draw into. This overrides the `options.type` argument.
 * @description The entrypoint for Two.js. Instantiate a `new Two` in order to setup a scene to render to. `Two` is also the publicly accessible namespace that all other sub-classes, functions, and utilities attach to.
 */
export default class Two {
  // Warning: inherit events while overriding static properties
  /**
   * @private
   */
  _events = new Events();

  // Getters and setters aren't enumerable
  get _bound() {
    return this._events._bound;
  }
  set _bound(v) {
    this._events._bound = v;
  }

  addEventListener() {
    return this._events.addEventListener?.apply(this, arguments);
  }
  on() {
    return this._events.addEventListener?.apply(this, arguments);
  }
  bind() {
    return this._events.addEventListener?.apply(this, arguments);
  }
  removeEventListener() {
    return this._events.removeEventListener?.apply(this, arguments);
  }
  off() {
    return this._events.removeEventListener?.apply(this, arguments);
  }
  unbind() {
    return this._events.removeEventListener?.apply(this, arguments);
  }
  dispatchEvent() {
    return this._events.dispatchEvent?.apply(this, arguments);
  }
  trigger() {
    return this._events.dispatchEvent?.apply(this, arguments);
  }
  listen() {
    return this._events.listen?.apply(this, arguments);
  }
  ignore() {
    return this._events.ignore?.apply(this, arguments);
  }

  /**
   * @name Two#type
   * @property {String} - A string representing which type of renderer the instance has instantiated.
   */
  type = '';

  /**
   * @name Two#renderer
   * @property {(Two.SVGRenderer|Two.CanvasRenderer|Two.WebGLRenderer|Two.WebGPURenderer)} - The instantiated rendering class for the instance. For a list of possible rendering types check out Two.Types.
   */
  renderer = null;

  /**
   * @name Two#scene
   * @property {Two.Group} - The base level {@link Two.Group} which houses all objects for the instance. Because it is a {@link Two.Group} transformations can be applied to it that will affect all objects in the instance. This is handy as a makeshift inverted camera.
   */
  scene = null;

  /**
   * @name Two#width
   * @property {Number} - The width of the instance's dom element.
   */
  width = 0;

  /**
   * @name Two#height
   * @property {Number} - The height of the instance's dom element.
   */
  height = 0;

  /**
   * @name Two#frameCount
   * @property {Number} - An integer representing how many frames have elapsed.
   */
  frameCount = 0;

  /**
   * @name Two#timeDelta
   * @property {Number} - A number representing how much time has elapsed since the last frame in milliseconds.
   */
  timeDelta = 0;

  /**
   * @name Two#playing
   * @property {Boolean} - A boolean representing whether or not the instance is being updated through the automatic `requestAnimationFrame`.
   */
  playing = false;

  /**
   * @private
   */
  _disposed = false;

  constructor(options) {
    // Determine what Renderer to use and setup a scene.

    const params = _.defaults(options || {}, {
      fullscreen: false,
      fitted: false,
      width: 640,
      height: 480,
      type: Two.Types.svg,
      autostart: false,
    });

    _.each(
      params,
      function (v, k) {
        if (/fullscreen/i.test(k) || /autostart/i.test(k)) {
          return;
        }
        this[k] = v;
      },
      this
    );

    // Specified domElement overrides type declaration only if the element does not support declared renderer type.
    if (_.isElement(params.domElement)) {
      const tagName = params.domElement.tagName.toLowerCase();
      // TODO: Reconsider this if statement's logic.
      if (
        !/^(CanvasRenderer-canvas|WebGLRenderer-canvas|WebGPURenderer-canvas|SVGRenderer-svg)$/.test(
          this.type + '-' + tagName
        )
      ) {
        this.type = Two.Types[tagName];
      }
    }

    this.renderer = new Two[this.type](this);
    this.setPlaying(params.autostart);
    this.frameCount = 0;

    /**
     * @name Two#fit
     * @function
     * @description If `options.fullscreen` or `options.fitted` in construction create this function. It sets the `width` and `height` of the instance to its respective parent `window` or `element` depending on the `options` passed.
     */
    if (params.fullscreen) {
      this.fit = fitToWindow.bind(this);
      this.fit.domElement = window;
      this.fit.attached = true;
      const bodyStyle = {
        overflow: 'hidden',
        margin: 0,
        padding: 0,
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        position: 'fixed',
      };
      // Share the original styles until the last fullscreen owner is disposed.
      if (fullscreenInstances === 0) {
        previousBodyStyle = {};
        _.each(bodyStyle, function (v, k) {
          previousBodyStyle[k] = document.body.style[k];
        });
      }
      fullscreenInstances++;
      this.fit.fullscreen = true;
      _.extend(document.body.style, bodyStyle);
      _.extend(this.renderer.domElement.style, {
        display: 'block',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        position: 'fixed',
      });
      dom.bind(this.fit.domElement, 'resize', this.fit);
      this.fit();
    } else if (params.fitted) {
      this.fit = fitToParent.bind(this);
      _.extend(this.renderer.domElement.style, {
        display: 'block',
      });
    } else if (
      typeof params.width === 'number' &&
      typeof params.height === 'number'
    ) {
      this.renderer.setSize(params.width, params.height, this.ratio);
      this.width = params.width;
      this.height = params.height;
    }

    this.renderer.bind(Events.Types.resize, updateDimensions.bind(this));
    this.scene = this.renderer.scene;

    Two.Instances.push(this);
    if (params.autostart) {
      raf.init();
    }
  }

  static NextFrameId = Constants.NextFrameId;

  // Primitive

  /**
   * @name Two.Types
   * @property {Object} - The different rendering types available in the library.
   */
  static Types = Constants.Types;

  /**
   * @name Two.Version
   * @property {String} - The current working version of the library, `$version`.
   */
  static Version = Constants.Version;

  /**
   * @name Two.PublishDate
   * @property {String} - The automatically generated publish date in the build process to verify version release candidates.
   */
  static PublishDate = Constants.PublishDate;

  /**
   * @name Two.Identifier
   * @property {String} - String prefix for all Two.js object's ids. This trickles down to SVG ids.
   */
  static Identifier = Constants.Identifier;

  /**
   * @name Two.Resolution
   * @property {Number} - Default amount of vertices to be used for interpreting Arcs and ArcSegments.
   */
  static Resolution = Constants.Resolution;

  /**
   * @name Two.AutoCalculateImportedMatrices
   * @property {Boolean} - When importing SVGs through the {@link Two#interpret} and {@link Two#load}, this boolean determines whether Two.js infers and then overrides the exact transformation matrix of the reference SVG.
   * @nota-bene `false` copies the exact transformation matrix values, but also sets the path's `matrix.manual = true`.
   */
  static get AutoCalculateImportedMatrices() {
    return Constants.AutoCalculateImportedMatrices;
  }
  static set AutoCalculateImportedMatrices(value) {
    Constants.AutoCalculateImportedMatrices = value;
  }

  /**
   * @name Two.Instances
   * @property {Two[]} - Registered list of all Two.js instances in the current session.
   */
  static Instances = Constants.Instances;

  /**
   * @function Two.uniqueId
   * @description Simple method to access an incrementing value. Used for `id` allocation on all Two.js objects.
   * @returns {Number} Ever increasing Number.
   */
  static uniqueId = Constants.uniqueId;

  static Anchor = Anchor;
  static Collection = Collection;
  static Events = Events;
  static Group = Group;
  static Matrix = Matrix;
  static Path = Path;
  static Registry = Registry;
  static Element = Element;
  static Shape = Shape;
  static Text = Text;
  static Vector = Vector;

  static Gradient = Gradient;
  static Image = Image;
  static ImageSequence = ImageSequence;
  static LinearGradient = LinearGradient;
  static RadialGradient = RadialGradient;
  static Sprite = Sprite;
  static Stop = Stop;
  static Texture = Texture;

  static ArcSegment = ArcSegment;
  static Circle = Circle;
  static Ellipse = Ellipse;
  static Line = Line;
  static Points = Points;
  static Polygon = Polygon;
  static Rectangle = Rectangle;
  static RoundedRectangle = RoundedRectangle;
  static Star = Star;

  static CanvasRenderer = CanvasRenderer;
  static SVGRenderer = SVGRenderer;
  static WebGPURenderer = WebGPURenderer;
  static WebGLRenderer = WebGLRenderer;

  /**
   * @name Two.Commands
   * @property {Object} - Map of possible path commands. Taken from the SVG specification. Commands include: `move`, `line`, `curve`, `arc`, and `close`.
   */
  static Commands = Commands;

  /**
   * @name Two.Utils
   * @property {Object} Utils - A massive object filled with utility functions and properties.
   * @property {Object} Two.Utils.read - A collection of SVG parsing functions indexed by element name.
   * @property {Function} Two.Utils.read.path - Parse SVG path element or `d` attribute string.
   */
  static Utils = Utils;

  /**
   * @name Two#appendTo
   * @function
   * @param {Element} elem - The DOM element to append the Two.js stage to.
   * @description Shorthand method to append your instance of Two.js to the `document`.
   */
  appendTo(elem) {
    elem.appendChild(this.renderer.domElement);

    if (this.fit) {
      if (this.fit.domElement !== window) {
        this.fit.domElement = elem;
        this.fit.attached = false;
      }
      this.update();
    }

    return this;
  }

  /**
   * @name Two#play
   * @function
   * @fires play
   * @description Call to start an internal animation loop.
   * @nota-bene This function initiates a `requestAnimationFrame` loop.
   */
  play() {
    if (this._disposed) {
      return this;
    }
    this.playing = true;
    raf.init();
    return this.trigger(Events.Types.play);
  }

  /**
   * @name Two#pause
   * @function
   * @fires pause
   * @description Call to stop the internal animation loop for a specific instance of Two.js.
   */
  pause() {
    this.playing = false;
    return this.trigger(Events.Types.pause);
  }

  setPlaying(p) {
    this.playing = !this._disposed && p;
  }

  /**
   * @name Two#dispose
   * @function
   * @fires pause
   * @returns {Two} The instance itself.
   * @description Tear down the instance. This pauses it, removes it from {@link Two.Instances}, detaches the resize listener of a `fitted` or `fullscreen` instance, restores the `document.body` styles when the last fullscreen instance is disposed, releases scene and renderer resources, and removes the renderer's DOM element from the document. An element passed in as `options.domElement` stays where it is. Repeated calls have no effect. A disposed instance cannot play, update, or render again.
   * @nota-bene The shared `requestAnimationFrame` loop stops when no instance is playing and starts again on {@link Two#play}.
   */
  dispose() {
    if (this._disposed) {
      return this;
    }
    this._disposed = true;
    this.pause();

    const index = Two.Instances.indexOf(this);
    if (index >= 0) {
      Two.Instances.splice(index, 1);
    }

    if (this.fit) {
      if (this.fit.attached) {
        dom.unbind(this.fit.domElement, 'resize', this.fit);
      }
      if (this.fit.fullscreen) {
        fullscreenInstances--;
        this.fit.fullscreen = false;
        if (fullscreenInstances === 0) {
          _.extend(document.body.style, previousBodyStyle);
          previousBodyStyle = null;
        }
      }
      this.fit.attached = false;
      this.fit.domElement = null;
    }

    this.release();
    if (this.renderer.defs) {
      // Shared SVG effects can move out of these definitions on their next render.
      this.renderer.defs._disposed = true;
    }
    if (typeof this.renderer.dispose === 'function') {
      this.renderer.dispose();
    }

    const elem = this.renderer.domElement;
    if (!this.domElement && elem.parentNode) {
      elem.parentNode.removeChild(elem);
    }

    this.renderer.unbind();
    this.unbind();

    return this;
  }

  /**
   * @name Two#release
   * @function
   * @param {Two.Element} [obj] - Object to release from event listening. If none provided then the root {@link Two.Group} will be used.
   * @returns {Two.Element} The object passed for event deallocation.
   * @description Release a {@link Two.Element}’s events from memory and recurse through its children, effects, and/or vertices.
   * Shared effects keep their other shapes' listeners until the last assignment
   * is released. Releasing a shape does not dispose the effect's renderer resources.
   */
  release(obj) {
    if (typeof obj === 'undefined') {
      obj = this.scene;
    }

    // Factory effects are scene children too. Visit them after all shapes have
    // released their assignments, including shapes in sibling and nested groups.
    const effects = [];
    release.call(this, obj, effects);
    for (let i = 0; i < effects.length; i++) {
      const effect = effects[i];
      if (!hasEffectReferences(effect)) {
        release.call(this, effect, effects);
      }
    }
    return obj;
  }

  /**
   * @name Two#getShapesAtPoint
   * @function
   * @param {Number} x - X coordinate in world space.
   * @param {Number} y - Y coordinate in world space.
   * @param {Object} [options] - Hit test configuration.
   * @param {Boolean} [options.visibleOnly=true] - Limit results to visible shapes.
   * @param {Boolean} [options.includeGroups=false] - Include groups in the hit results.
   * @param {('all'|'deepest')} [options.mode='all'] - Whether to return all intersecting shapes or only the top-most.
   * @param {Boolean} [options.deepest] - Alias for `mode: 'deepest'`.
   * @param {Number} [options.precision] - Segmentation precision for curved geometry.
   * @param {Number} [options.tolerance=0] - Pixel tolerance applied to hit testing.
   * @param {Boolean} [options.fill] - Override fill testing behaviour.
   * @param {Boolean} [options.stroke] - Override stroke testing behaviour.
   * @param {Function} [options.filter] - Predicate to filter shapes from the result set.
   * @returns {Two.Shape[]} Ordered list of shapes under the specified point, front to back.
   * @description Returns shapes underneath the provided coordinates. Coordinates are expected in world space (matching the renderer output).
   * @nota-bene Delegates to {@link Two.Group#getShapesAtPoint} on the root scene.
   */
  getShapesAtPoint(x, y, options) {
    if (this.scene && typeof this.scene.getShapesAtPoint === 'function') {
      return this.scene.getShapesAtPoint(x, y, options);
    }
    return [];
  }

  /**
   * @name Two#update
   * @function
   * @fires update
   * @description Update positions and calculations in one pass before rendering. Then render to the canvas.
   * @nota-bene This function is called automatically if using {@link Two#play} or the `autostart` parameter in construction.
   */
  update() {
    if (this._disposed) {
      return this;
    }
    const animated = !!this._lastFrame;
    const now = _.performance.now();

    if (animated) {
      this.timeDelta = parseFloat((now - this._lastFrame).toFixed(3));
    }
    this._lastFrame = now;

    if (this.fit && this.fit.domElement && !this.fit.attached) {
      dom.bind(this.fit.domElement, 'resize', this.fit);
      this.fit.attached = true;
      this.fit();
    }

    const width = this.width;
    const height = this.height;
    const renderer = this.renderer;

    // Update width / height for the renderer
    if (width !== renderer.width || height !== renderer.height) {
      renderer.setSize(width, height, this.ratio);
    }

    this.trigger(Events.Types.update, this.frameCount, this.timeDelta);

    return this.render();
  }

  /**
   * @name Two#render
   * @function
   * @fires render
   * @description Render all drawable and visible objects of the scene.
   */
  render() {
    if (this._disposed) {
      return this;
    }
    this.renderer.render();
    return this.trigger(Events.Types.render, this.frameCount++);
  }

  // Convenience Methods

  /**
   * @name Two#add
   * @function
   * @param {(Two.Shape[]|...Two.Shape)} [objects] - An array of Two.js objects. Alternatively can add objects as individual arguments.
   * @description A shorthand method to add specific Two.js objects to the scene.
   */
  add(objects) {
    if (!(objects instanceof Array)) {
      objects = Array.prototype.slice.call(arguments);
    }

    this.scene.add(objects);
    return this;
  }

  /**
   * @name Two#remove
   * @function
   * @param {(Two.Shape[]|...Two.Shape)} [objects] - An array of Two.js objects.
   * @description A shorthand method to remove specific Two.js objects from the scene.
   */
  remove(objects) {
    if (!(objects instanceof Array)) {
      objects = Array.prototype.slice.call(arguments);
    }

    this.scene.remove(objects);

    return this;
  }

  /**
   * @name Two#clear
   * @function
   * @description Removes all objects from the instance's scene. If you intend to have the browser garbage collect this, don't forget to delete the references in your application as well.
   */
  clear() {
    this.scene.remove(this.scene.children);
    return this;
  }

  /**
   * @name Two#makeLine
   * @function
   * @param {Number} x1
   * @param {Number} y1
   * @param {Number} x2
   * @param {Number} y2
   * @returns {Two.Line}
   * @description Creates a Two.js line and adds it to the scene.
   */
  makeLine(x1, y1, x2, y2) {
    const line = new Line(x1, y1, x2, y2);
    this.scene.add(line);

    return line;
  }

  /**
   * @name Two#makeArrow
   * @function
   * @param {Number} x1
   * @param {Number} y1
   * @param {Number} x2
   * @param {Number} y2
   * @returns {Two.Path}
   * @description Creates a Two.js arrow and adds it to the scene.
   */
  makeArrow(x1, y1, x2, y2, size) {
    const headlen = typeof size === 'number' ? size : 10;

    const angle = Math.atan2(y2 - y1, x2 - x1);

    const vertices = [
      new Anchor(
        x1,
        y1,
        undefined,
        undefined,
        undefined,
        undefined,
        Commands.move
      ),
      new Anchor(
        x2,
        y2,
        undefined,
        undefined,
        undefined,
        undefined,
        Commands.line
      ),
      new Anchor(
        x2 - headlen * Math.cos(angle - Math.PI / 4),
        y2 - headlen * Math.sin(angle - Math.PI / 4),
        undefined,
        undefined,
        undefined,
        undefined,
        Commands.line
      ),

      new Anchor(
        x2,
        y2,
        undefined,
        undefined,
        undefined,
        undefined,
        Commands.move
      ),
      new Anchor(
        x2 - headlen * Math.cos(angle + Math.PI / 4),
        y2 - headlen * Math.sin(angle + Math.PI / 4),
        undefined,
        undefined,
        undefined,
        undefined,
        Commands.line
      ),
    ];

    const path = new Path(vertices, false, false, true);
    path.noFill();
    path.cap = 'round';
    path.join = 'round';

    this.scene.add(path);

    return path;
  }

  /**
   * @name Two#makeRectangle
   * @function
   * @param {Number} x
   * @param {Number} y
   * @param {Number} width
   * @param {Number} height
   * @returns {Two.Rectangle}
   * @description Creates a Two.js rectangle and adds it to the scene.
   */
  makeRectangle(x, y, width, height) {
    const rect = new Rectangle(x, y, width, height);
    this.scene.add(rect);

    return rect;
  }

  /**
   * @name Two#makeRoundedRectangle
   * @function
   * @param {Number} x
   * @param {Number} y
   * @param {Number} width
   * @param {Number} height
   * @param {(Number|Two.Vector)} radius
   * @returns {Two.RoundedRectangle}
   * @description Creates a Two.js rounded rectangle and adds it to the scene.
   */
  makeRoundedRectangle(x, y, width, height, radius) {
    const rect = new RoundedRectangle(x, y, width, height, radius);
    this.scene.add(rect);

    return rect;
  }

  /**
   * @name Two#makeCircle
   * @function
   * @param {Number} x
   * @param {Number} y
   * @param {Number} radius
   * @param {Number} [resolution=4]
   * @returns {Two.Circle}
   * @description Creates a Two.js circle and adds it to the scene.
   */
  makeCircle(x, y, radius, resolution) {
    const circle = new Circle(x, y, radius, resolution);
    this.scene.add(circle);

    return circle;
  }

  /**
   * @name Two#makeEllipse
   * @function
   * @param {Number} x
   * @param {Number} y
   * @param {Number} rx
   * @param {Number} ry
   * @param {Number} [resolution=4]
   * @returns {Two.Ellipse}
   * @description Creates a Two.js ellipse and adds it to the scene.
   */
  makeEllipse(x, y, rx, ry, resolution) {
    const ellipse = new Ellipse(x, y, rx, ry, resolution);
    this.scene.add(ellipse);

    return ellipse;
  }

  /**
   * @name Two#makeStar
   * @function
   * @param {Number} x
   * @param {Number} y
   * @param {Number} innerRadius
   * @param {Number} outerRadius
   * @param {Number} sides
   * @returns {Two.Star}
   * @description Creates a Two.js star and adds it to the scene.
   */
  makeStar(x, y, innerRadius, outerRadius, sides) {
    const star = new Star(x, y, innerRadius, outerRadius, sides);
    this.scene.add(star);

    return star;
  }

  /**
   * @name Two#makeCurve
   * @function
   * @param {Two.Anchor[]} [points] - An array of {@link Two.Anchor} points.
   * @param {...Number} - Alternatively you can pass alternating `x` / `y` coordinate values as individual arguments. These will be combined into {@link Two.Anchor}s for use in the path.
   * @returns {Two.Path} - Where `path.curved` is set to `true`.
   * @description Creates a Two.js path that is curved and adds it to the scene.
   * @nota-bene In either case of passing an array or passing numbered arguments the last argument is an optional `Boolean` that defines whether the path should be open or closed.
   */
  makeCurve(points) {
    const l = arguments.length;

    if (!Array.isArray(points)) {
      points = [];
      for (let i = 0; i < l; i += 2) {
        const x = arguments[i];
        if (typeof x !== 'number') {
          break;
        }
        const y = arguments[i + 1];
        points.push(new Anchor(x, y));
      }
    }

    const last = arguments[l - 1];
    const curve = new Path(
      points,
      !(typeof last === 'boolean' ? last : undefined),
      true
    );
    const rect = curve.getBoundingClientRect();
    curve
      .center()
      .translation.set(rect.left + rect.width / 2, rect.top + rect.height / 2);

    this.scene.add(curve);

    return curve;
  }

  /**
   * @name Two#makePolygon
   * @function
   * @param {Number} x
   * @param {Number} y
   * @param {Number} radius
   * @param {Number} sides
   * @returns {Two.Polygon}
   * @description Creates a Two.js polygon and adds it to the scene.
   */
  makePolygon(x, y, radius, sides) {
    const poly = new Polygon(x, y, radius, sides);
    this.scene.add(poly);

    return poly;
  }

  /**
   * @name Two#makeArcSegment
   * @function
   * @param {Number} x
   * @param {Number} y
   * @param {Number} innerRadius
   * @param {Number} outerRadius
   * @param {Number} startAngle
   * @param {Number} endAngle
   * @param {Number} [resolution=Two.Resolution] - The number of vertices that should comprise the arc segment.
   * @returns {Two.ArcSegment}
   */
  makeArcSegment(
    x,
    y,
    innerRadius,
    outerRadius,
    startAngle,
    endAngle,
    resolution
  ) {
    const arcSegment = new ArcSegment(
      x,
      y,
      innerRadius,
      outerRadius,
      startAngle,
      endAngle,
      resolution
    );
    this.scene.add(arcSegment);
    return arcSegment;
  }

  /**
   * @name Two#makePoints
   * @function
   * @param {Two.Vector[]} [points] - An array of {@link Two.Vector} points
   * @param {...Number} - Alternatively you can pass alternating `x` / `y` coordinate values as individual arguments. These will be combined into {@link Two.Vector}s for use in the points object.
   * @returns {Two.Points}
   * @description Creates a Two.js points object and adds it to the current scene.
   */
  makePoints(p) {
    const l = arguments.length;
    let vertices = p;

    if (!Array.isArray(p)) {
      vertices = [];
      for (let i = 0; i < l; i += 2) {
        const x = arguments[i];
        if (typeof x !== 'number') {
          break;
        }
        const y = arguments[i + 1];
        vertices.push(new Vector(x, y));
      }
    }

    const points = new Points(vertices);

    this.scene.add(points);

    return points;
  }

  /**
   * @name Two#makePath
   * @function
   * @param {Two.Anchor[]} [points] - An array of {@link Two.Anchor} points
   * @param {...Number} - Alternatively you can pass alternating `x` / `y` coordinate values as individual arguments. These will be combined into {@link Two.Anchor}s for use in the path.
   * @returns {Two.Path}
   * @description Creates a Two.js path and adds it to the scene.
   * @nota-bene In either case of passing an array or passing numbered arguments the last argument is an optional `Boolean` that defines whether the path should be open or closed.
   */
  makePath(p) {
    const l = arguments.length;
    let points = p;

    if (!Array.isArray(p)) {
      points = [];
      for (let i = 0; i < l; i += 2) {
        const x = arguments[i];
        if (typeof x !== 'number') {
          break;
        }
        const y = arguments[i + 1];
        points.push(new Anchor(x, y));
      }
    }

    const last = arguments[l - 1];
    const path = new Path(
      points,
      !(typeof last === 'boolean' ? last : undefined)
    );
    const rect = path.getBoundingClientRect();
    if (
      typeof rect.top === 'number' &&
      typeof rect.left === 'number' &&
      typeof rect.right === 'number' &&
      typeof rect.bottom === 'number'
    ) {
      path
        .center()
        .translation.set(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2
        );
    }

    this.scene.add(path);

    return path;
  }

  /**
   * @name Two#makeText
   * @function
   * @param {String} message
   * @param {Number} x
   * @param {Number} y
   * @param {Object} [styles] - An object to describe any of the {@link Two.Text.Properties} including `fill`, `stroke`, `linewidth`, `family`, `alignment`, `leading`, `opacity`, etc..
   * @returns {Two.Text}
   * @description Creates a Two.js text object and adds it to the scene.
   */
  makeText(message, x, y, styles) {
    const text = new Text(message, x, y, styles);
    this.add(text);
    return text;
  }

  /**
   * @name Two#makeLinearGradient
   * @function
   * @param {Number} x1
   * @param {Number} y1
   * @param {Number} x2
   * @param {Number} y2
   * @param {...Two.Stop} args - Any number of color stops sometimes referred to as ramp stops. If none are supplied then the default black-to-white two stop gradient is applied.
   * @returns {Two.LinearGradient}
   * @description Creates a Two.js linear gradient and adds it to the scene. In the case of an effect it's added to an invisible "definitions" group.
   */
  makeLinearGradient(x1, y1, x2, y2 /* stops */) {
    const stops = Array.prototype.slice.call(arguments, 4);
    const gradient = new LinearGradient(x1, y1, x2, y2, stops);

    this.add(gradient);

    return gradient;
  }

  /**
   * @name Two#makeRadialGradient
   * @function
   * @param {Number} x1
   * @param {Number} y1
   * @param {Number} radius
   * @param {...Two.Stop} args - Any number of color stops sometimes referred to as ramp stops. If none are supplied then the default black-to-white two stop gradient is applied.
   * @returns {Two.RadialGradient}
   * @description Creates a Two.js radial-gradient object and adds it to the scene. In the case of an effect it's added to an invisible "definitions" group.
   */
  makeRadialGradient(x1, y1, radius /* stops */) {
    const stops = Array.prototype.slice.call(arguments, 3);
    const gradient = new RadialGradient(x1, y1, radius, stops);

    this.add(gradient);

    return gradient;
  }

  /**
   * @name Two#makeSprite
   * @function
   * @param {(String|Two.Texture)} src - The URL path to an image or an already created {@link Two.Texture}.
   * @param {Number} x
   * @param {Number} y
   * @param {Number} [columns=1]
   * @param {Number} [rows=1]
   * @param {Number} [frameRate=0]
   * @param {Boolean} [autostart=false]
   * @returns {Two.Sprite}
   * @description Creates a Two.js sprite object and adds it to the scene. Sprites can be used for still images as well as animations.
   */
  makeSprite(src, x, y, columns, rows, frameRate, autostart) {
    const sprite = new Sprite(src, x, y, columns, rows, frameRate);
    if (autostart) {
      sprite.play();
    }
    this.add(sprite);

    return sprite;
  }

  /**
   * @name Two#makeImage
   * @function
   * @param {(String|Two.Texture)} src - The URL path to an image or an already created {@link Two.Texture}.
   * @param {Number} x
   * @param {Number} y
   * @param {Number} width
   * @param {Number} height
   * @param {String} [mode="fill"]
   * @returns {Two.Image}
   * @description Creates a Two.js image object and adds it to the scene. Images are scaled to fit the provided width and height.
   */
  makeImage(src, x, y, width, height, mode) {
    const image = new Image(src, x, y, width, height, mode);
    this.add(image);

    return image;
  }

  /**
   * @name Two#makeImageSequence
   * @function
   * @param {(String[]|Two.Texture[])} src - An array of paths or of {@link Two.Textures}.
   * @param {Number} x
   * @param {Number} y
   * @param {Number} [frameRate=0]
   * @param {Boolean} [autostart=false]
   * @returns {Two.ImageSequence}
   * @description Creates a Two.js image sequence object and adds it to the scene.
   */
  makeImageSequence(src, x, y, frameRate, autostart) {
    const imageSequence = new ImageSequence(src, x, y, frameRate);
    if (autostart) {
      imageSequence.play();
    }
    this.add(imageSequence);

    return imageSequence;
  }

  /**
   * @name Two#makeTexture
   * @function
   * @param {(String|HTMLImageElement|HTMLCanvasElement|HTMLVideoElement)} [src] - The URL path to an image or a DOM image-like element.
   * @param {Function} [callback] - Function to be invoked when the image is loaded.
   * @returns {Two.Texture}
   * @description Creates a Two.js texture object.
   */
  makeTexture(src, callback) {
    const texture = new Texture(src, callback);
    return texture;
  }

  /**
   * @name Two#makeGroup
   * @function
   * @param {(Two.Shape[]|...Two.Shape)} [objects] - Two.js objects to be added to the group in the form of an array or as individual arguments.
   * @returns {Two.Group}
   * @description Creates a Two.js group object and adds it to the scene.
   */
  makeGroup(objects) {
    if (!(objects instanceof Array)) {
      objects = Array.prototype.slice.call(arguments);
    }

    const group = new Group();
    this.scene.add(group);
    group.add(objects);

    return group;
  }

  /**
   * @name Two#interpret
   * @function
   * @param {SVGElement} svg - The SVG node to be parsed.
   * @param {Boolean} shallow - Don't create a top-most group but append all content directly.
   * @param {Boolean} [add=true] – Automatically add the reconstructed SVG node to scene.
   * @returns {Two.Group}
   * @description Interpret a trusted SVG Node and add it to this instance's scene. This does not sanitize the source DOM. Use {@link Two#load} for untrusted SVG text. Interpretation reconstructs compatible Two.js objects rather than transcribing SVG directly.
   * A top-level SVG hidden with `display: none` can serve as a drawing template.
   */
  interpret(svg, shallow, add) {
    const tag = svg.tagName.toLowerCase();

    add = typeof add !== 'undefined' ? add : true;

    if (!Object.prototype.hasOwnProperty.call(read, tag)) {
      return null;
    }

    const node = read[tag].call(this, svg);

    if (add && node) {
      this.add(shallow && node instanceof Group ? node.children : node);
    } else if (node && node.parent) {
      // Remove `g` tags that have been added to scenegraph / DOM
      // in order to be compatible with `getById` methods.
      node.remove();
    }

    return node;
  }

  /**
   * @name Two#load
   * @function
   * @param {String|SVGElement} pathOrSVGContent - The URL path of an SVG file or an SVG document as text.
   * @param {Function} [callback] - Function to call once loading has completed.
   * @param {Object} [options] - SVG import options.
   * @param {Boolean} [options.allowExternalImages=false] - Opt in to HTTP(S) image requests. Embedded PNG, JPEG, GIF, WebP and AVIF images are allowed by default.
   * @param {Function} [options.onError] - Called with an error on failure. Inline failures throw if omitted; asynchronous failures emit an `error` event on this instance.
   * @returns {Two.Group}
   * @description Load SVG through a sanitized, detached drawing document. Active content, stylesheets and external references are removed. The success callback receives sanitized detached nodes (a stable array for multiple roots). Existing DOM nodes are serialized and sanitized. Effects from their earlier insertion may already have occurred. See the [SVG import contract and migration guide](/svg-import/).
   */
  load(pathOrSVGContent, callback, options = {}) {
    const group = new Group();
    const fail = (error, asynchronous) => {
      if (typeof options.onError === 'function') {
        options.onError(error);
      } else if (asynchronous) {
        this.trigger(Events.Types.error, error);
      } else {
        throw error;
      }
    };

    const attach = (data, baseURL, asynchronous) => {
      let nodes;
      try {
        const parsed = parseSvg(data, options, baseURL);
        nodes = parsed.wrapped ? Array.from(parsed.svg.children) : [parsed.svg];
        const child = this.interpret(parsed.svg, false, false);
        group.add(parsed.wrapped ? child.children.slice() : child);
      } catch (error) {
        fail(error, asynchronous);
        return;
      }

      if (typeof callback === 'function') {
        callback(group, nodes.length <= 1 ? nodes[0] : nodes);
      }
    };

    const baseURL = root.document && root.document.baseURI;
    if (typeof pathOrSVGContent === 'string' && pathOrSVGContent.trim()
      && !/^\s*</.test(pathOrSVGContent)) {
      try {
        const url = new root.URL(pathOrSVGContent, baseURL);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') {
          throw new TwoError('SVG URLs must use HTTP or HTTPS.');
        }
        xhr(url.href, (data, request) => {
          attach(data, request.responseURL || url.href, true);
        }, (error) => fail(error, true));
      } catch (error) {
        fail(error, false);
      }
    } else {
      attach(pathOrSVGContent, baseURL, false);
    }

    return group;
  }
}

/** @private Release a subtree while deferring its effect children. */
function release(obj, pendingEffects) {
  let i, v, child;

  if (typeof obj.unbind === 'function') {
    obj.unbind();
  }

  // Release only this object's effect assignments. Other shapes may still
  // use the same effects, including shapes belonging to another Two instance.
  unbindEffects(obj);

  // Unbind vertices on an object
  if (obj.vertices) {
    if (typeof obj.vertices.unbind === 'function') {
      try {
        obj.vertices.unbind();
      } catch (e) {
        // Ignore unbind errors for incomplete Collection objects
      }
    }
    for (i = 0; i < obj.vertices.length; i++) {
      v = obj.vertices[i];
      if (typeof v.unbind === 'function') {
        v.unbind();
      }
      if (v.controls) {
        if (v.controls.left && typeof v.controls.left.unbind === 'function') {
          v.controls.left.unbind();
        }
        if (
          v.controls.right &&
          typeof v.controls.right.unbind === 'function'
        ) {
          v.controls.right.unbind();
        }
      }
    }
  }

  // Unbind any children of the object
  if (obj.children) {
    for (i = 0; i < obj.children.length; i++) {
      child = obj.children[i];
      if (child instanceof Gradient || child instanceof Texture) {
        pendingEffects.push(child);
      } else {
        release.call(this, child, pendingEffects);
      }
    }
    if (typeof obj.children.unbind === 'function') {
      try {
        obj.children.unbind();
      } catch (e) {
        // Ignore unbind errors for incomplete Collection objects
      }
    }
  }

  // Clean up renderer-specific resources
  if (obj._renderer) {
    // SVG DOM element cleanup
    if (obj._renderer.elem && obj._renderer.elem.parentNode) {
      obj._renderer.elem.parentNode.removeChild(obj._renderer.elem);
      delete obj._renderer.elem;
    }

    // WebGL resource cleanup
    if (this.type === 'WebGLRenderer' && this.renderer.ctx) {
      const gl = this.renderer.ctx;

      // Clean up textures
      if (obj._renderer.texture) {
        gl.deleteTexture(obj._renderer.texture);
        delete obj._renderer.texture;
      }

      // Clean up buffers
      if (obj._renderer.positionBuffer) {
        gl.deleteBuffer(obj._renderer.positionBuffer);
        delete obj._renderer.positionBuffer;
      }

      delete obj._renderer.gl;

      // Clean up any other WebGL effects
      if (obj._renderer.effect) {
        obj._renderer.effect = null;
      }
    }

    // Canvas renderer cleanup - clear cached contexts and data
    if (this.type === 'CanvasRenderer' && obj._renderer.context) {
      delete obj._renderer.context;
    }
  }

  return obj;
}

function fitToWindow() {
  const wr = document.body.getBoundingClientRect();

  const width = (this.width = wr.width);
  const height = (this.height = wr.height);

  this.renderer.setSize(width, height, this.ratio);
}

function fitToParent() {
  const parent = this.renderer.domElement.parentElement;
  if (!parent) {
    console.warn('Two.js: Attempting to fit to parent, but no parent found.');
    return;
  }
  const wr = parent.getBoundingClientRect();

  const width = (this.width = wr.width);
  const height = (this.height = wr.height);

  this.renderer.setSize(width, height, this.ratio);
}

function updateDimensions(width, height) {
  this.width = width;
  this.height = height;
  this.trigger(Events.Types.resize, width, height);
}

// Request Animation Frame

const raf = dom.getRequestAnimationFrame();

let looping = false;

function loop() {
  try {
    // User callbacks may remove any instance from the live registry.
    const instances = Two.Instances.slice();
    for (let i = 0; i < instances.length; i++) {
      const t = instances[i];
      if (t.playing && !t._disposed) {
        t.update();
      }
    }

    // Sleep when no instance is playing. Two#play calls raf.init to wake up.
    const playing = Two.Instances.some((t) => t.playing && !t._disposed);
    if (playing) {
      Two.NextFrameId = raf(loop);
    } else {
      Two.NextFrameId = null;
      looping = false;
    }
  } catch (error) {
    // A failed startup or scheduled update has no next frame. Allow play() to
    // restart the shared loop after the caller handles the original exception.
    Two.NextFrameId = null;
    looping = false;
    throw error;
  }
}

raf.init = function () {
  if (!looping) {
    looping = true;
    loop();
  }
};
