/* eslint-env es6 */
import { root } from './root.js';
import { Commands } from './path-commands.js';
import { decomposeMatrix } from './math.js';
import { getReflection } from './curves.js';
import { _ } from './underscore.js';
import { TwoError } from './error.js';
import { Registry } from '../registry.js';

import { Anchor } from '../anchor.js';
import { Vector } from '../vector.js';
import { Path } from '../path.js';
import { Sprite } from '../effects/sprite.js';
import { Group } from '../group.js';

import { Circle } from '../shapes/circle.js';
import { Ellipse } from '../shapes/ellipse.js';
import { Line } from '../shapes/line.js';
import { Rectangle } from '../shapes/rectangle.js';
import { RoundedRectangle } from '../shapes/rounded-rectangle.js';

import { Stop } from '../effects/stop.js';
import { Gradient } from '../effects/gradient.js';
import { LinearGradient } from '../effects/linear-gradient.js';
import { RadialGradient } from '../effects/radial-gradient.js';
import { Text } from '../text.js';

import { Constants } from '../constants.js';
import { isSvgImport, getSvgImportStyles } from './svg-import.js';

const references = new Set();
const identity = { a: 1, b: 0, c: 0, d: 1 };
// Whether the content of a <clipPath /> is read. A mask has to be one shape.
let isClipping = false;
// What a line of text takes over from the computed styles of its <text />
const lineStyles = [
  'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
  'stroke-miterlimit', 'visibility', 'font-family', 'font-size', 'font-weight',
  'font-style', 'line-height',
];

function readReference(node, styles, reference = node) {
  const tag = getTagName(node.nodeName);
  if (!Object.prototype.hasOwnProperty.call(read, tag)) {
    return null;
  }
  if (references.has(reference)) {
    throw new TwoError('Circular SVG reference.');
  }
  references.add(reference);
  try {
    return read[tag].call(this, node, styles);
  } finally {
    references.delete(reference);
  }
}

// https://github.com/jonobr1/two.js/issues/507#issuecomment-777159213
const regex = {
  // Accept SVG 1.1 trailing decimal points, including before an exponent.
  number: /[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/g,
  cssBackgroundImage: /url\(['"]?#([\w.-]*)['"]?\)/i,
  unitSuffix: /[a-zA-Z%]*/i,
};

const alignments = {
  start: 'left',
  middle: 'center',
  end: 'right',
};

// Reserved attributes to remove
const reservedAttributesToRemove = [
  'id',
  'class',
  'transform',
  'xmlns',
  'viewBox',
];

const overwriteAttrs = ['x', 'y', 'width', 'height', 'href', 'xlink:href'];

/**
 * @name Two.Utils.getAlignment
 * @function
 * @param {AlignmentString}
 * @see {@link https://developer.mozilla.org/en-US/docs/Web/SVG/Attribute/text-anchor}
 */
function getAlignment(anchor) {
  return alignments[anchor];
}

function getBaseline(node) {
  const a = node.getAttribute('dominant-baseline');
  const b = node.getAttribute('alignment-baseline');
  return a || b;
}

function getTagName(tag) {
  return tag.replace(/svg:/gi, '').toLowerCase();
}

function applyTransformsToVector(transforms, vector) {
  vector.x += transforms.translateX;
  vector.y += transforms.translateY;

  vector.x *= transforms.scaleX;
  vector.y *= transforms.scaleY;

  if (transforms.rotation !== 0) {
    // TODO: Test further
    const l = vector.length();
    vector.x = l * Math.cos(transforms.rotation);
    vector.y = l * Math.sin(transforms.rotation);
  }
}

/**
 * @name Two.Utils.extractCSSText
 * @function
 * @param {String} text - The CSS text body to be parsed and extracted.
 * @param {Object} [styles] - The styles object to apply CSS key values to.
 * @returns {Object} styles
 * @description Parse CSS text body and apply them as key value pairs to a JavaScript object.
 */
function extractCSSText(text, styles) {
  if (!styles) {
    styles = {};
  }

  const commands = text.split(';');

  for (let i = 0; i < commands.length; i++) {
    const command = commands[i].split(':');
    const name = command[0];
    const value = command[1];
    if (typeof name === 'undefined' || typeof value === 'undefined') {
      continue;
    }

    //Delete whitespace and line breaks from name and value
    const trimmedName = name.replace(/\s/g, '');
    const trimmedValue = value.replace(/\s/g, '');

    styles[trimmedName] = trimmedValue;
  }
  return styles;
}

/**
 * @name Two.Utils.getSvgStyles
 * @function
 * @param {SVGElement} node - The SVG node to parse.
 * @returns {Object} styles
 * @description Get the CSS commands from the `style` attribute of an SVG node and apply them as key value pairs to a JavaScript object.
 */
function getSvgStyles(node) {
  const styles = {};
  const attributes = getSvgAttributes(node);
  const length = Math.max(attributes.length, node.style.length);

  for (let i = 0; i < length; i++) {
    const command = node.style[i];
    const attribute = attributes[i];

    if (command) {
      styles[command] = node.style[command];
    }
    if (attribute) {
      styles[attribute] = node.getAttribute(attribute);
    }
  }

  return styles;
}

function getSvgAttributes(node) {
  const attributes = node.getAttributeNames();

  for (let i = 0; i < reservedAttributesToRemove.length; i++) {
    const keyword = reservedAttributesToRemove[i];
    const index = Array.prototype.indexOf.call(attributes, keyword);
    if (index >= 0) {
      attributes.splice(index, 1);
    }
  }

  return attributes;
}

/**
 * @name Two.Utils.applySvgViewBox
 * @function
 * @param {Two.Shape} node - The Two.js object to apply viewbox matrix to
 * @param {String} value - The viewBox value from the SVG attribute
 * @returns {Two.Shape} node
 * @description Applies the transform of the SVG Viewbox on a given node.
 */
function applySvgViewBox(node, value) {
  const elements = value.split(/[\s,]/);

  const x = -parseFloat(elements[0]);
  const y = -parseFloat(elements[1]);
  const width = parseFloat(elements[2]);
  const height = parseFloat(elements[3]);

  if (x && y) {
    for (let i = 0; i < node.children.length; i++) {
      const child = node.children[i];
      if ('translation' in child) {
        child.translation.add(x, y);
      } else if ('x' in child) {
        child.x = x;
      } else if ('y' in child) {
        child.y = y;
      }
    }
  }

  const xExists = typeof node.x === 'number';
  const yExists = typeof node.y === 'number';
  const widthExists = typeof node.width === 'number';
  const heightExists = typeof node.height === 'number';

  if (xExists) {
    node.translation.x += node.x;
  }
  if (yExists) {
    node.translation.y += node.y;
  }
  if (widthExists || heightExists) {
    node.scale = new Vector(1, 1);
  }
  if (widthExists) {
    node.scale.x = node.width / width;
  }
  if (heightExists) {
    node.scale.y = node.height / height;
  }

  node.mask = new Rectangle(0, 0, width, height);
  node.mask.origin.set(-width / 2, -height / 2);

  return node;
}

// A manual Two matrix is local to its parent. For live graphics, remove the
// parent's transform from the browser CTM to retain CSS transforms and origins.
function getManualTransform(node, computedTransform) {
  const parent = node.parentElement;
  if (node.isConnected && node.localName !== 'svg' && node.getScreenCTM
    && parent && parent.getScreenCTM) {
    const matrix = node.getScreenCTM();
    const ancestor = parent.getScreenCTM();
    if (matrix && ancestor && ancestor.a * ancestor.d !== ancestor.b * ancestor.c) {
      return ancestor.inverse().multiply(matrix);
    }
  }

  // Computed CSS is local, including when the parent transform is singular.
  if (computedTransform && computedTransform !== 'none') {
    return new root.DOMMatrix(computedTransform);
  }

  const list = node.transform && node.transform.baseVal;
  if (!list || !list.numberOfItems) return null;
  let matrix = list.getItem(0).matrix;
  for (let i = 1; i < list.numberOfItems; i++) {
    matrix = matrix.multiply(list.getItem(i).matrix);
  }
  return matrix;
}

function getImportOpacity(value) {
  const number = parseFloat(value);
  if (!Number.isFinite(number)) return 1;
  return Math.max(0, Math.min(1, value.trim().endsWith('%') ? number / 100 : number));
}

/**
 * @name Two.Utils.applySvgAttributes
 * @function
 * @param {SVGElement} node - An SVG Node to extrapolate attributes from.
 * @param {Two.Shape} elem - The Two.js object to apply extrapolated attributes to.
 * @returns {Two.Shape} The Two.js object passed now with applied attributes.
 * @description This function iterates through an SVG Node's properties and stores ones of interest. It tries to resolve styles applied via CSS as well.
 * @TODO Reverse calculate {@link Two.Gradient}s for fill / stroke of any given path.
 */
function applySvgAttributes(node, elem, parentStyles, normalization, line) {
  const styles = {},
    attributes = {},
    extracted = {};
  let i, m, key, value, prop, attr;
  let transforms, computedTransform, x, y;
  let id, scene, ref;
  let ca, cb, cc, error;

  if (node === null) {
    return styles;
  }

  const imported = isSvgImport(node);

  // Not available in non browser environments
  if (root.getComputedStyle && !imported) {
    // Convert CSSStyleDeclaration to a normal object
    const computedStyles = root.getComputedStyle(node);
    computedTransform = computedStyles.transform;
    i = computedStyles.length;

    while (i--) {
      key = computedStyles[i];
      value = computedStyles[key];
      // Gecko returns undefined for unset properties
      // Webkit returns the default value
      if (typeof value !== 'undefined') {
        styles[key] = value;
      }
    }
  }

  // Convert NodeMap to a normal object
  for (i = 0; i < node.attributes.length; i++) {
    attr = node.attributes[i];
    if (attr.nodeName.toLowerCase() === 'style') {
      extractCSSText(attr.value, extracted);
    } else {
      attributes[attr.nodeName] = attr.value;
    }
  }

  // Getting the correct opacity is a bit tricky, since SVG path elements don't
  // support opacity as an attribute, but you can apply it via CSS.
  // So we take the opacity and set (stroke/fill)-opacity to the same value.
  if (typeof styles.opacity !== 'undefined') {
    styles['stroke-opacity'] = styles.opacity;
    styles['fill-opacity'] = styles.opacity;
    delete styles.opacity;
  }

  // Merge attributes and applied styles (attributes take precedence)
  if (parentStyles && !imported) {
    // `display` is not inherited, a hidden group already hides its children.
    const display = styles.display;
    _.defaults(styles, parentStyles);
    if (typeof display === 'undefined') {
      delete styles.display;
    }
  }
  _.extend(styles, extracted, attributes);
  if (imported) {
    _.extend(styles, getSvgImportStyles(node, parentStyles, true));
  }

  // Lines of text have their own position and styles
  if (line) {
    _.extend(styles, line.styles);
    delete styles.x;
    delete styles.y;
    if (line.fontSize) {
      styles['font-size'] = line.fontSize + 'px';
    }
    if (line.decoration) {
      styles['text-decoration'] = line.decoration;
    }
  }

  // A trusted SVG can be hidden in the page and still serve as a drawing
  // template. Child elements and SVGs passed to Two.load retain their display.
  const isTemplate = !imported && !parentStyles && getTagName(node.nodeName) === 'svg';
  styles.visible =
    (isTemplate || !/none/i.test(styles.display)) &&
    !(
      typeof styles.visibility !== 'undefined' &&
      /hidden/i.test(styles.visibility)
    );

  // Now iterate the whole thing
  for (key in styles) {
    value = styles[key];

    switch (key) {
      case 'gradientTransform':
        // TODO: Check this out https://github.com/paperjs/paper.js/blob/develop/src/svg/SvgImport.js#L315
        if (/none/i.test(value)) break;
        m =
          node.gradientTransform &&
          node.gradientTransform.baseVal &&
          node.gradientTransform.baseVal.length > 0
            ? (isSvgImport(node)
              ? node.gradientTransform.baseVal.consolidate().matrix
              : node.gradientTransform.baseVal[0].matrix)
            : node.getCTM
            ? node.getCTM()
            : null;

        if (m === null) break;

        transforms = decomposeMatrix(m);

        switch (elem._renderer.type) {
          case 'linear-gradient':
            applyTransformsToVector(transforms, elem.left);
            applyTransformsToVector(transforms, elem.right);
            break;
          case 'radial-gradient':
            elem.center.x += transforms.translateX;
            elem.center.y += transforms.translateY;

            elem.focal.x += transforms.translateX;
            elem.focal.y += transforms.translateY;

            elem.radius *= Math.max(transforms.scaleX, transforms.scaleY);
            break;
        }

        break;
      case 'transform':
        // TODO: Check this out https://github.com/paperjs/paper.js/blob/develop/src/svg/SvgImport.js#L315
        if (/none/i.test(value)) break;
        if (!Constants.AutoCalculateImportedMatrices) {
          m = getManualTransform(node, computedTransform);
          if (m) {
            elem._matrix.manual = true;
            elem._matrix.set(m.a, m.c, m.e, m.b, m.d, m.f, 0, 0, 1);
          }
          break;
        }
        m =
          node.transform &&
          node.transform.baseVal &&
          node.transform.baseVal.length > 0
            ? (isSvgImport(node)
              ? node.transform.baseVal.consolidate().matrix
              : node.transform.baseVal[0].matrix)
            : node.getCTM
            ? node.getCTM()
            : null;

        // Might happen when transform string is empty or not valid.
        if (m === null) break;

        // Decompose and infer Two.js related properties.
        transforms = decomposeMatrix(m);

        elem.translation.set(transforms.translateX, transforms.translateY);
        elem.rotation = Math.PI * (transforms.rotation / 180);
        elem.scale = new Vector(transforms.scaleX, transforms.scaleY);

        x = parseFloat((styles.x + '').replace('px'));
        y = parseFloat((styles.y + '').replace('px'));

        // Override based on attributes.
        if (x) {
          elem.translation.x = x;
        }

        if (y) {
          elem.translation.y = y;
        }

        break;
      case 'visible':
        if (elem instanceof Group) {
          elem._visible = value;
          break;
        }
        elem.visible = value;
        break;
      case 'stroke-linecap':
        if (elem instanceof Group) {
          elem._cap = value;
          break;
        }
        elem.cap = value;
        break;
      case 'stroke-linejoin':
        if (elem instanceof Group) {
          elem._join = value;
          break;
        }
        elem.join = value;
        break;
      case 'stroke-miterlimit':
        if (elem instanceof Group) {
          elem._miter = value;
          break;
        }
        elem.miter = value;
        break;
      case 'stroke-width':
        if (elem instanceof Group) {
          elem._linewidth = parseFloat(value);
          break;
        }
        elem.linewidth = parseFloat(value);
        break;
      case 'opacity':
      case 'stroke-opacity':
      case 'fill-opacity':
        if (isSvgImport(node)) {
          if (key === 'opacity') {
            elem.opacity = getImportOpacity(value);
          } else if (elem instanceof Path || elem instanceof Text) {
            const paint = key === 'fill-opacity' ? 'fillOpacity' : 'strokeOpacity';
            elem[paint] = getImportOpacity(value);
          }
          break;
        }
        if (elem instanceof Group) {
          elem._opacity = parseFloat(value);
          break;
        }
        elem.opacity = parseFloat(value);
        break;
      case 'clip-path':
        if (regex.cssBackgroundImage.test(value)) {
          id = value.replace(regex.cssBackgroundImage, '$1');
          if (read.defs.current && read.defs.current.contains(id)) {
            ref = read.defs.current.get(id);
            if (ref && ref.children.length > 0) {
              ref = ref.children[0];
              const wasClipping = isClipping;
              isClipping = true;
              try {
                elem.mask = readReference.call(this, ref, {});
              } finally {
                isClipping = wasClipping;
              }
              if (!elem.mask) break;
              switch (elem._renderer.type) {
                case 'text':
                case 'path':
                  // The matrix here needs to change to insure that the object
                  // clipping is in the same coordinate space as the `elem`.
                  elem.position.add(elem.mask.position);
                  elem.mask.position.clear();
                  break;
              }
            }
          }
        }
        break;
      case 'fill':
      case 'stroke':
        // Gradients supply paint. Resolving their inherited paint here can
        // re-enter the same definition while its stops are being imported.
        if (elem instanceof Gradient) break;
        prop = (elem instanceof Group ? '_' : '') + key;
        if (regex.cssBackgroundImage.test(value)) {
          id = value.replace(regex.cssBackgroundImage, '$1');
          // Overwritten id for non-conflicts on same page SVG documents
          // TODO: Make this non-destructive
          // node.setAttribute('two-' + key, value.replace(/\)/i, '-' + Constants.Identifier + 'applied)'));
          if (read.defs.current && read.defs.current.contains(id)) {
            ref = read.defs.current.get(id);
            if (!ref.object) {
              ref.object = readReference.call(this, ref, isSvgImport(node) ? undefined : {});
            }
            ref = ref.object;
          } else if (!isSvgImport(node)) {
            scene = getScene(this);
            ref = scene.getById(id);
          }
          if (ref) elem[prop] = ref;
        } else {
          elem[prop] = value;
        }
        break;
      case 'id':
        elem.id = value;
        // Overwritten id for non-conflicts on same page SVG documents
        // TODO: Make this non-destructive
        // node.id = value + '-' + Constants.Identifier + 'applied';
        break;
      case 'class':
      case 'className':
        elem.classList = value.split(' ');
        elem._flagClassName = true;
        break;
      case 'x':
      case 'y':
        ca = elem instanceof Gradient;
        cb = elem instanceof LinearGradient;
        cc = elem instanceof RadialGradient;
        if (ca || cb || cc) {
          break;
        }
        if (value.match('[a-z%]$') && !value.endsWith('px')) {
          error = new TwoError(
            'only pixel values are supported with the ' + key + ' attribute.'
          );
          console.warn(error.name, error.message);
        }
        elem.translation[key] = parseFloat(value);
        break;
      case 'font-family':
        if (elem instanceof Text) {
          elem.family = value;
        }
        break;
      case 'font-size':
        if (elem instanceof Text) {
          if (value.match('[a-z%]$') && !value.endsWith('px')) {
            error = new TwoError(
              'only pixel values are supported with the ' + key + ' attribute.'
            );
            console.warn(error.name, error.message);
          }
          elem.size = parseFloat(value);
        }
        break;
      case 'font-weight':
        if (elem instanceof Text) {
          elem.weight = value;
        }
        break;
      case 'font-style':
        if (elem instanceof Text) {
          elem.style = value;
        }
        break;
      case 'text-decoration':
        if (elem instanceof Text) {
          elem.decoration = value;
        }
        break;
      case 'line-height':
        if (elem instanceof Text) {
          elem.leading = value;
        }
        break;
    }
  }

  if (line) {
    // The position of a line is inside of the transform
    const inside = !m || elem._matrix.manual ? identity : m;
    elem.translation.x += inside.a * line.x + inside.c * line.y;
    elem.translation.y += inside.b * line.x + inside.d * line.y;
  }

  if (Object.keys(node.dataset).length) elem.dataset = node.dataset;

  if (elem._matrix && elem._matrix.manual) {
    // Readers center geometry around the origin. Manual matrices must apply
    // that local offset after the SVG transform, including its scale/skew.
    elem._matrix.translate(
      elem.translation.x + (normalization ? normalization.x : 0),
      elem.translation.y + (normalization ? normalization.y : 0)
    );
  }

  return styles;
}

// Two.Text has one position, so split a <text /> into the lines that its
// <tspan />s start by setting x. Returns null when there are none.
function getTextLines(node, styles) {
  if (isClipping || !Array.prototype.some.call(node.childNodes, startsLine)) {
    return null;
  }

  const inherited = isSvgImport(node)
    ? styles
    : (root.getComputedStyle && root.getComputedStyle(node)) || {};
  const fontSize = parseFloat(inherited['font-size'] || styles['font-size']) || 16;
  // Sizes of a <tspan /> can be relative to the one of the <text />
  const getFontSize = function (child) {
    if (child === node) return fontSize;
    if (isOnPage(child)) return parseFloat(root.getComputedStyle(child)['font-size']);
    const value = child.style['font-size'] || child.getAttribute('font-size');
    const size = parseFloat(value);
    if (!size) return fontSize;
    if (/%\s*$/.test(value)) return (size / 100) * fontSize;
    return /[^r]em\s*$/i.test(value) ? size * fontSize : size;
  };
  // Only the first value of a list, since the others place single letters
  const getLength = function (child, name) {
    const value = child.getAttribute(name);
    const isEm = /^\s*[^\s,]*em/i.test(value);
    return (parseFloat(value) || 0) * (isEm ? getFontSize(child) : 1);
  };
  const decoration = getDecoration(node) || styles['text-decoration'];

  let y = getLength(node, 'y');
  let line = {
    node,
    message: '',
    x: getLength(node, 'x') + getLength(node, 'dx'),
    y: y + getLength(node, 'dy'),
    decoration,
  };
  let isFirst = true;
  const lines = [line];

  for (let i = 0; i < node.childNodes.length; i++) {
    const child = node.childNodes[i];
    if (child.nodeType === 8 || !child.textContent) {
      continue;
    }
    if (child.nodeType === 1) {
      // The first letter takes the shifts of the <text /> that the child lacks
      const dx = isFirst && !child.hasAttribute('dx') ? node : child;
      const dy = isFirst && !child.hasAttribute('dy') ? node : child;
      if (startsLine(child)) {
        line = {
          node: child,
          message: '',
          x: getLength(child, 'x') + getLength(dx, 'dx'),
          fontSize: getFontSize(child),
          // The lines of a <text /> are also the ones of its children
          decoration: getDecoration(child) || decoration,
        };
        lines.push(line);
      } else if (isFirst) {
        line.x = getLength(node, 'x') + getLength(dx, 'dx');
      }
      if (isFirst || child.hasAttribute('y')) {
        y = getLength(child.hasAttribute('y') ? child : node, 'y');
      }
      y += getLength(dy, 'dy');
      if (!collapseSpaces(line.message)) {
        // Later shifts, such as the ones of superscripts, don't move the line
        line.y = y;
      }
    } else if (isFirst && collapseSpaces(child.textContent)) {
      y += getLength(node, 'dy');
    }
    line.message += child.textContent;
    isFirst = isFirst && !collapseSpaces(child.textContent);
  }

  return lines.filter(function (line) {
    // Leave out the indentation of the markup
    line.message = collapseSpaces(line.message);
    return line.message.length > 0;
  });
}

// Unlike \s this leaves non-breaking spaces alone, as SVG does
function collapseSpaces(message) {
  return message.replace(/[ \t\r\n]+/g, ' ').replace(/^ | $/g, '');
}

function isOnPage(node) {
  return node.isConnected && node.ownerDocument === root.document;
}

function getDecoration(node) {
  const value = isOnPage(node)
    ? root.getComputedStyle(node)['text-decoration-line']
    : node.style['text-decoration'] || node.getAttribute('text-decoration');
  return /none/i.test(value) ? null : value;
}

function getTextAnchor(node) {
  const styles = isOnPage(node) ? root.getComputedStyle(node) : node.style;
  return getAlignment(styles['text-anchor'] || node.getAttribute('text-anchor'));
}

// The lines of a reused text have their own positions, so move them as well
function moveTextLines(template, node, attr) {
  const name = attr.nodeName;
  if (
    (name !== 'x' && name !== 'y') ||
    getTagName(node.nodeName) !== 'text' ||
    template.hasAttribute('transform')
  ) {
    return;
  }
  node.querySelectorAll('[' + name + ']').forEach(function (line) {
    const own = parseFloat(line.getAttribute(name)) || 0;
    line.setAttribute(name, own + (parseFloat(attr.value) || 0));
  });
}

function startsLine(child) {
  return (
    child.nodeType === 1 &&
    getTagName(child.nodeName) === 'tspan' &&
    child.hasAttribute('x')
  );
}

/**
 * @name Two.Utils.updateDefsCache
 * @function
 * @param {SVGElement} node - The SVG Node with which to update the defs cache.
 * @param {Object} Object - The defs cache to be updated.
 * @description Update the cache of children of <defs /> tags.
 */
function updateDefsCache(node, defsCache) {
  for (let i = 0, l = node.childNodes.length; i < l; i++) {
    const n = node.childNodes[i];
    if (!n.id) continue;

    const tagName = getTagName(node.nodeName);
    if (tagName === '#text') continue;

    defsCache.add(n.id, n);
  }
}

/**
 * @name Two.Utils.getScene
 * @param {Two.Shape} node - The currently available object in the scenegraph.
 * @returns {Group} - The highest order {@link Two.Group} in the scenegraph.
 * @property {Function}
 */
function getScene(node) {
  while (node.parent) {
    node = node.parent;
  }

  return node.scene;
}

/**
 * @name Two.Utils.read
 * @property {Object} read - A map of functions to read any number of SVG node types and create Two.js equivalents of them. Primarily used by the {@link Two#interpret} method.
 */
export const read = {
  svg: function (node, parentStyles) {
    const previous = read.defs.current;
    const defs = (read.defs.current = new Registry());
    defs.map = Object.create(null);
    try {
      const elements = node.getElementsByTagName('defs');

      for (let i = 0; i < elements.length; i++) {
        updateDefsCache(elements[i], defs);
      }
      if (isSvgImport(node)) {
        for (const target of node.querySelectorAll('[id]')) {
          if (!defs.contains(target.id)) defs.add(target.id, target);
        }
      }

      const svg = read.g.call(this, node, parentStyles);
      const viewBox = node.getAttribute('viewBox');
      const x = node.getAttribute('x');
      const y = node.getAttribute('y');
      const width = node.getAttribute('width');
      const height = node.getAttribute('height');

      svg.defs = defs; // Export out the <defs /> for later use

      const viewBoxExists = viewBox !== null;
      const xExists = x !== null;
      const yExists = y !== null;
      const widthExists = width !== null;
      const heightExists = height !== null;

      if (xExists) {
        svg.x = parseFloat(x.replace(regex.unitSuffix, ''));
      }
      if (yExists) {
        svg.y = parseFloat(y.replace(regex.unitSuffix, ''));
      }
      if (widthExists) {
        svg.width = parseFloat(width.replace(regex.unitSuffix, ''));
      }
      if (heightExists) {
        svg.height = parseFloat(height.replace(regex.unitSuffix, ''));
      }
      if (viewBoxExists) {
        applySvgViewBox(svg, viewBox);
      }

      return svg;
    } finally {
      read.defs.current = previous;
    }
  },

  defs: function (node) {
    return null;
  },

  use: function (node, styles) {
    let error;

    const href = node.getAttribute('href') || node.getAttribute('xlink:href');
    if (!href) {
      error = new TwoError('encountered <use /> with no href.');
      console.warn(error.name, error.message);
      return null;
    }

    const id = href.slice(1);
    if (href[0] !== '#' || !read.defs.current || !read.defs.current.contains(id)) {
      error = new TwoError(
        'unable to find element for reference ' + href + '.'
      );
      console.warn(error.name, error.message);
      return null;
    }

    const template = read.defs.current.get(id);
    const fullNode = template.cloneNode(true);

    for (let i = 0; i < node.attributes.length; i++) {
      const attr = node.attributes[i];
      moveTextLines(template, fullNode, attr);
      if (attr.nodeName === 'href' || attr.nodeName === 'xlink:href') continue;
      const ca = overwriteAttrs.includes(attr.nodeName);
      const cb = !fullNode.hasAttribute(attr.nodeName);
      if (ca || cb) {
        fullNode.setAttribute(attr.nodeName, attr.value);
      }
    }

    return readReference.call(this, fullNode, styles, template);
  },

  g: function (node, parentStyles) {
    const group = new Group();

    applySvgAttributes.call(this, node, group, parentStyles);

    // Imported groups are assembled off-scene so a failed import is atomic.
    if (!isSvgImport(node)) this.add(group);

    // Switched up order to inherit more specific styles
    const styles = isSvgImport(node)
      ? getSvgImportStyles(node, parentStyles)
      : getSvgStyles.call(this, node);

    for (let i = 0, l = node.childNodes.length; i < l; i++) {
      const n = node.childNodes[i];
      const tag = n.nodeName;
      if (!tag) return;

      const tagName = getTagName(tag);

      if (Object.prototype.hasOwnProperty.call(read, tagName)) {
        const o = read[tagName].call(group, n, styles);
        if (!!o && !o.parent) {
          group.add(o);
        }
      }
    }

    return group;
  },

  polygon: function (node, parentStyles) {
    let points;

    if (typeof node === 'string') {
      points = node;
    } else {
      points = node.getAttribute('points');
    }

    const coords = (points && points.match(regex.number)) || [];
    const verts = [];
    for (let i = 0; i + 1 < coords.length; i += 2) {
      verts.push(new Anchor(parseFloat(coords[i]), parseFloat(coords[i + 1])));
    }

    const poly = new Path(verts, true);
    poly.stroke = 'none';
    poly.fill = 'black';

    applySvgAttributes.call(this, node, poly, parentStyles);

    return poly;
  },

  polyline: function (node, parentStyles) {
    const poly = read.polygon.call(this, node, parentStyles);
    poly.closed = false;
    return poly;
  },

  path: function (node, parentStyles) {
    let path;

    if (typeof node === 'string') {
      path = node;
      node = null;
    } else {
      path = node.getAttribute('d');
    }

    let points = [];
    let closed = false,
      relative = false;

    if (path) {
      // Create a Two.Path from the paths.

      let coord = new Anchor();
      let control, coords;
      let commands = path.match(/[a-df-z][^a-df-z]*/gi);
      const last = commands.length - 1;

      // Split up polybeziers

      _.each(commands.slice(0), function (command, i) {
        const items = command.slice(1).trim().match(regex.number);
        const type = command[0];
        const lower = type.toLowerCase();
        let bin, j, l, ct, times;
        const result = [];

        if (i === 0) {
          commands = [];
        }

        switch (lower) {
          case 'h':
          case 'v':
            if (items.length > 1) {
              bin = 1;
            }
            break;
          case 'm':
          case 'l':
          case 't':
            if (items.length > 2) {
              bin = 2;
            }
            break;
          case 's':
          case 'q':
            if (items.length > 4) {
              bin = 4;
            }
            break;
          case 'c':
            if (items.length > 6) {
              bin = 6;
            }
            break;
          case 'a':
            if (items.length > 7) {
              bin = 7;
            }
            break;
        }

        // This means we have a polybezier.
        if (bin) {
          for (j = 0, l = items.length, times = 0; j < l; j += bin) {
            ct = type;
            if (times > 0) {
              switch (type) {
                case 'm':
                  ct = 'l';
                  break;
                case 'M':
                  ct = 'L';
                  break;
              }
            }

            result.push(ct + items.slice(j, j + bin).join(' '));
            times++;
          }

          commands = Array.prototype.concat.apply(commands, result);
        } else {
          commands.push(command);
        }
      });

      // Create the vertices for our Two.Path

      _.each(commands, function (command, i) {
        let result, x, y;
        const type = command[0];
        const lower = type.toLowerCase();

        coords = command.slice(1).trim().match(regex.number);
        relative = type === lower;

        let x1, y1, x2, y2, x3, y3, x4, y4, reflection;
        let a, b;
        let anchor, rx, ry, xAxisRotation, largeArcFlag, sweepFlag;

        switch (lower) {
          case 'z':
            if (i >= last) {
              closed = true;
            } else {
              x = coord.x;
              y = coord.y;
              result = new Anchor(
                x,
                y,
                undefined,
                undefined,
                undefined,
                undefined,
                Commands.close
              );
              // Make coord be the last `m` command
              for (let j = points.length - 1; j >= 0; j--) {
                const point = points[j];
                if (/m/i.test(point.command)) {
                  coord = point;
                  break;
                }
              }
            }
            break;

          case 'm':
          case 'l':
            control = undefined;

            x = parseFloat(coords[0]);
            y = parseFloat(coords[1]);

            result = new Anchor(
              x,
              y,
              undefined,
              undefined,
              undefined,
              undefined,
              /m/i.test(lower) ? Commands.move : Commands.line
            );

            if (relative) {
              result.addSelf(coord);
            }

            // result.controls.left.copy(result);
            // result.controls.right.copy(result);

            coord = result;
            break;

          case 'h':
          case 'v':
            a = /h/i.test(lower) ? 'x' : 'y';
            b = /x/i.test(a) ? 'y' : 'x';

            result = new Anchor(
              undefined,
              undefined,
              undefined,
              undefined,
              undefined,
              undefined,
              Commands.line
            );
            result[a] = parseFloat(coords[0]);
            result[b] = coord[b];

            if (relative) {
              result[a] += coord[a];
            }

            // result.controls.left.copy(result);
            // result.controls.right.copy(result);

            coord = result;
            break;

          case 'c':
          case 's':
            x1 = coord.x;
            y1 = coord.y;

            if (!control) {
              control = new Vector(); //.copy(coord);
            }

            if (/c/i.test(lower)) {
              x2 = parseFloat(coords[0]);
              y2 = parseFloat(coords[1]);
              x3 = parseFloat(coords[2]);
              y3 = parseFloat(coords[3]);
              x4 = parseFloat(coords[4]);
              y4 = parseFloat(coords[5]);
            } else {
              // Calculate reflection control point for proper x2, y2
              // inclusion.

              reflection = getReflection(coord, control, relative);

              x2 = reflection.x;
              y2 = reflection.y;
              x3 = parseFloat(coords[0]);
              y3 = parseFloat(coords[1]);
              x4 = parseFloat(coords[2]);
              y4 = parseFloat(coords[3]);
            }

            if (relative) {
              x2 += x1;
              y2 += y1;
              x3 += x1;
              y3 += y1;
              x4 += x1;
              y4 += y1;
            }

            coord.controls.right.set(x2 - coord.x, y2 - coord.y);
            result = new Anchor(
              x4,
              y4,
              x3 - x4,
              y3 - y4,
              undefined,
              undefined,
              Commands.curve
            );

            coord = result;
            control = result.controls.left;

            break;

          case 't':
          case 'q':
            x1 = coord.x;
            y1 = coord.y;

            if (!control) {
              control = new Vector();
            }

            if (/q/i.test(lower)) {
              x2 = parseFloat(coords[0]);
              y2 = parseFloat(coords[1]);
              x3 = parseFloat(coords[0]);
              y3 = parseFloat(coords[1]);
              x4 = parseFloat(coords[2]);
              y4 = parseFloat(coords[3]);
            } else {
              reflection = getReflection(coord, control, relative);

              x2 = reflection.x;
              y2 = reflection.y;
              x3 = reflection.x;
              y3 = reflection.y;
              x4 = parseFloat(coords[0]);
              y4 = parseFloat(coords[1]);
            }

            if (relative) {
              x2 += x1;
              y2 += y1;
              x3 += x1;
              y3 += y1;
              x4 += x1;
              y4 += y1;
            }

            coord.controls.right.set(
              (x2 - coord.x) * 0.33,
              (y2 - coord.y) * 0.33
            );
            result = new Anchor(
              x4,
              y4,
              x3 - x4,
              y3 - y4,
              undefined,
              undefined,
              Commands.curve
            );

            coord = result;
            control = result.controls.left;

            break;

          case 'a':
            x1 = coord.x;
            y1 = coord.y;

            rx = parseFloat(coords[0]);
            ry = parseFloat(coords[1]);
            xAxisRotation = parseFloat(coords[2]); // * PI / 180;
            largeArcFlag = parseFloat(coords[3]);
            sweepFlag = parseFloat(coords[4]);

            x4 = parseFloat(coords[5]);
            y4 = parseFloat(coords[6]);

            if (relative) {
              x4 += x1;
              y4 += y1;
            }

            anchor = new Anchor(x4, y4);
            anchor.command = Commands.arc;
            anchor.rx = rx;
            anchor.ry = ry;
            anchor.xAxisRotation = xAxisRotation;
            anchor.largeArcFlag = largeArcFlag;
            anchor.sweepFlag = sweepFlag;

            result = anchor;

            coord = anchor;
            control = undefined;

            break;
        }

        if (result) {
          if (Array.isArray(result)) {
            points = points.concat(result);
          } else {
            points.push(result);
          }
        }
      });
    }

    path = new Path(points, closed, undefined, true);
    path.stroke = 'none';
    path.fill = 'black';

    const rect = path.getBoundingClientRect(true);

    // Center objects to stay consistent
    // with the rest of the Two.js API.
    rect.centroid = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };

    _.each(path.vertices, function (v) {
      v.subSelf(rect.centroid);
    });

    applySvgAttributes.call(this, node, path, parentStyles, rect.centroid);

    path.translation.addSelf(rect.centroid);

    return path;
  },

  circle: function (node, parentStyles) {
    const x = parseFloat(node.getAttribute('cx')) || 0;
    const y = parseFloat(node.getAttribute('cy')) || 0;
    const r = parseFloat(node.getAttribute('r'));

    const circle = new Circle(0, 0, r);
    circle.stroke = 'none';
    circle.fill = 'black';

    applySvgAttributes.call(this, node, circle, parentStyles, { x, y });

    circle.translation.x = x;
    circle.translation.y = y;

    return circle;
  },

  ellipse: function (node, parentStyles) {
    const x = parseFloat(node.getAttribute('cx')) || 0;
    const y = parseFloat(node.getAttribute('cy')) || 0;
    const width = parseFloat(node.getAttribute('rx'));
    const height = parseFloat(node.getAttribute('ry'));

    const ellipse = new Ellipse(0, 0, width, height);
    ellipse.stroke = 'none';
    ellipse.fill = 'black';

    applySvgAttributes.call(this, node, ellipse, parentStyles, { x, y });

    ellipse.translation.x = x;
    ellipse.translation.y = y;

    return ellipse;
  },

  rect: function (node, parentStyles) {
    const rx = parseFloat(node.getAttribute('rx'));
    const ry = parseFloat(node.getAttribute('ry'));

    if (!_.isNaN(rx) || !_.isNaN(ry)) {
      return read['rounded-rect'].call(this, node, parentStyles);
    }

    const width = parseFloat(node.getAttribute('width'));
    const height = parseFloat(node.getAttribute('height'));

    const w2 = width / 2;
    const h2 = height / 2;

    const rect = new Rectangle(0, 0, width, height);
    rect.stroke = 'none';
    rect.fill = 'black';

    applySvgAttributes.call(this, node, rect, parentStyles, { x: w2, y: h2 });

    // For rectangles, (x, y) is the center of the shape rather than the top
    // left corner.
    rect.translation.x += w2;
    rect.translation.y += h2;

    return rect;
  },

  'rounded-rect': function (node, parentStyles) {
    const rx = parseFloat(node.getAttribute('rx')) || 0;
    const ry = parseFloat(node.getAttribute('ry')) || 0;

    const width = parseFloat(node.getAttribute('width'));
    const height = parseFloat(node.getAttribute('height'));

    const w2 = width / 2;
    const h2 = height / 2;
    const radius = new Vector(rx, ry);

    const rect = new RoundedRectangle(0, 0, width, height, radius);
    rect.stroke = 'none';
    rect.fill = 'black';

    applySvgAttributes.call(this, node, rect, parentStyles, { x: w2, y: h2 });

    // For rectangles, (x, y) is the center of the shape rather than the top
    // left corner.
    rect.translation.x += w2;
    rect.translation.y += h2;

    return rect;
  },

  line: function (node, parentStyles) {
    const x1 = parseFloat(node.getAttribute('x1'));
    const y1 = parseFloat(node.getAttribute('y1'));
    const x2 = parseFloat(node.getAttribute('x2'));
    const y2 = parseFloat(node.getAttribute('y2'));

    const line = new Line(x1, y1, x2, y2).noFill();

    applySvgAttributes.call(this, node, line, parentStyles);

    return line;
  },

  lineargradient: function (node, parentStyles) {
    let units = node.getAttribute('gradientUnits');
    let spread = node.getAttribute('spreadMethod');

    if (!units) {
      units = 'objectBoundingBox';
    }
    if (!spread) {
      spread = 'pad';
    }

    let x1 = parseFloat(node.getAttribute('x1') || 0);
    let y1 = parseFloat(node.getAttribute('y1') || 0);
    let x2 = parseFloat(node.getAttribute('x2') || 0);
    let y2 = parseFloat(node.getAttribute('y2') || 0);

    const ox = (x2 + x1) / 2;
    const oy = (y2 + y1) / 2;

    if (/userSpaceOnUse/i.test(units)) {
      x1 -= ox;
      y1 -= oy;
      x2 -= ox;
      y2 -= oy;
    }

    const stops = [];
    const importedStyles = isSvgImport(node) ? getSvgImportStyles(node, parentStyles) : null;
    for (let i = 0; i < node.children.length; i++) {
      const child = node.children[i];

      let offset = child.getAttribute('offset');
      if (/%/gi.test(offset)) {
        offset = parseFloat(offset.replace(/%/gi, '')) / 100;
      }
      offset = parseFloat(offset);

      let color = child.getAttribute('stop-color');
      let opacity = child.getAttribute('stop-opacity');
      let style = child.getAttribute('style');

      let matches;
      if (color === null) {
        matches = style ? style.match(/stop-color:\s?([#a-fA-F0-9]*)/) : false;
        color = matches && matches.length > 1 ? matches[1] : undefined;
      }

      if (opacity === null) {
        matches = style ? style.match(/stop-opacity:\s?([0-9.-]*)/) : false;
        opacity = matches && matches.length > 1 ? parseFloat(matches[1]) : 1;
      } else {
        opacity = parseFloat(opacity);
      }

      if (importedStyles) {
        const stopStyles = getSvgImportStyles(child, importedStyles, true);
        color = stopStyles['stop-color'] || '#000';
        opacity = parseFloat(stopStyles['stop-opacity'] || '1');
      }

      stops.push(new Stop(offset, color, opacity));
    }

    const gradient = new LinearGradient(x1, y1, x2, y2, stops);

    gradient.spread = spread;
    gradient.units = units;

    applySvgAttributes.call(this, node, gradient, parentStyles);

    return gradient;
  },

  radialgradient: function (node, parentStyles) {
    let units = node.getAttribute('gradientUnits');
    let spread = node.getAttribute('spreadMethod');

    if (!units) {
      units = 'objectBoundingBox';
    }
    if (!spread) {
      spread = 'pad';
    }

    let cx = parseFloat(node.getAttribute('cx')) || 0;
    let cy = parseFloat(node.getAttribute('cy')) || 0;
    let r = parseFloat(node.getAttribute('r'));

    let fx = parseFloat(node.getAttribute('fx'));
    let fy = parseFloat(node.getAttribute('fy'));

    if (_.isNaN(fx)) {
      fx = cx;
    }

    if (_.isNaN(fy)) {
      fy = cy;
    }

    const ox = Math.abs(cx + fx) / 2;
    const oy = Math.abs(cy + fy) / 2;

    if (/userSpaceOnUse/i.test(units)) {
      cx -= ox;
      cy -= oy;
      fx -= ox;
      fy -= oy;
    }

    const stops = [];
    const importedStyles = isSvgImport(node) ? getSvgImportStyles(node, parentStyles) : null;
    for (let i = 0; i < node.children.length; i++) {
      const child = node.children[i];

      let offset = child.getAttribute('offset');
      if (/%/gi.test(offset)) {
        offset = parseFloat(offset.replace(/%/gi, '')) / 100;
      }
      offset = parseFloat(offset);

      let color = child.getAttribute('stop-color');
      let opacity = child.getAttribute('stop-opacity');
      let style = child.getAttribute('style');

      let matches;
      if (color === null) {
        matches = style ? style.match(/stop-color:\s?([#a-fA-F0-9]*)/) : false;
        color = matches && matches.length > 1 ? matches[1] : undefined;
      }

      if (opacity === null) {
        matches = style ? style.match(/stop-opacity:\s?([0-9.-]*)/) : false;
        opacity = matches && matches.length > 1 ? parseFloat(matches[1]) : 1;
      } else {
        opacity = parseFloat(opacity);
      }

      if (importedStyles) {
        const stopStyles = getSvgImportStyles(child, importedStyles, true);
        color = stopStyles['stop-color'] || '#000';
        opacity = parseFloat(stopStyles['stop-opacity'] || '1');
      }

      stops.push(new Stop(offset, color, opacity));
    }

    const gradient = new RadialGradient(cx, cy, r, stops, fx, fy);

    gradient.spread = spread;
    gradient.units = units;

    applySvgAttributes.call(this, node, gradient, parentStyles);

    return gradient;
  },

  text: function (node, parentStyles) {
    const alignment = getTextAnchor(node) || 'left';
    const baseline = getBaseline(node) || 'baseline';
    const styles = isSvgImport(node)
      ? getSvgImportStyles(node, parentStyles)
      : _.defaults(getSvgStyles.call(this, node), parentStyles || {});
    const lines = getTextLines(node, styles);

    const createText = function (message, source, inherited, line) {
      const text = new Text(message);
      const anchor = line ? line.node : node;

      applySvgAttributes.call(this, source, text, inherited, undefined, line);

      text.alignment = getTextAnchor(anchor) || alignment;
      text.baseline = getBaseline(anchor) || baseline;

      return text;
    }.bind(this);

    if (!lines || lines.length <= 0) {
      return createText(node.textContent, node, parentStyles);
    }

    if (lines.length === 1) {
      const line = lines[0];
      if (line.node !== node) {
        line.styles = isSvgImport(node)
          ? getSvgImportStyles(line.node, styles, true)
          : getSvgStyles.call(this, line.node);
      }
      const opacity = line.styles && line.styles.opacity;
      if (!opacity) {
        return createText(line.message, node, parentStyles, line);
      }
      // The styles of the line replace the ones of the text, but opacities multiply
      delete line.styles.opacity;
      const text = createText(line.message, node, parentStyles, line);
      text.opacity *= getImportOpacity(opacity);
      return text;
    }

    // The group has the transform, the opacity and the mask of the text
    const group = new Group();
    applySvgAttributes.call(this, node, group, parentStyles, undefined, { x: 0, y: 0 });

    if (!isSvgImport(node)) {
      delete styles.opacity;
      delete styles['fill-opacity'];
      delete styles['stroke-opacity'];
      delete styles['clip-path'];
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let source = line.node;
      if (source === node) {
        // Text before the first line. The group already has its attributes.
        source = node.ownerDocument.createElementNS(node.namespaceURI, 'tspan');
        if (isOnPage(node)) {
          const computedStyles = root.getComputedStyle(node);
          line.styles = {};
          lineStyles.forEach((name) => {
            line.styles[name] = computedStyles[name];
          });
        }
      }
      group.add(createText(line.message, source, styles, line));
    }

    return group;
  },

  clippath: function (node, parentStyles) {
    if (read.defs.current && !read.defs.current.contains(node.id)) {
      read.defs.current.add(node.id, node);
    }
    return null;
  },

  image: function (node, parentStyles) {
    let error;

    const href = node.getAttribute('href') || node.getAttribute('xlink:href');
    if (!href) {
      error = new TwoError('encountered <image /> with no href.');
      console.warn(error.name, error.message);
      return null;
    }

    const x = parseFloat(node.getAttribute('x')) || 0;
    const y = parseFloat(node.getAttribute('y')) || 0;
    const width = parseFloat(node.getAttribute('width'));
    const height = parseFloat(node.getAttribute('height'));

    const sprite = new Sprite(href, x, y);

    if (!_.isNaN(width)) {
      sprite.width = width;
    }
    if (!_.isNaN(height)) {
      sprite.height = height;
    }

    applySvgAttributes.call(this, node, sprite, parentStyles);

    return sprite;
  },
};
