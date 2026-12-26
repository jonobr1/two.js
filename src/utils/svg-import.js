/* eslint-env es6 */
import { root } from './root.js';
import { TwoError } from './error.js';

const namespace = 'http://www.w3.org/2000/svg';
const xlink = 'http://www.w3.org/1999/xlink';
const documents = new WeakSet();

// This is the drawing format understood by the interpreter, not arbitrary SVG.
const tags = new Set([
  'svg', 'g', 'defs', 'use', 'path', 'polygon', 'polyline', 'circle',
  'ellipse', 'rect', 'line', 'linearGradient', 'radialGradient', 'stop',
  'clipPath', 'text', 'tspan', 'image', 'title', 'desc',
]);
const presentation = [
  'fill', 'stroke', 'color', 'opacity', 'fill-opacity', 'stroke-opacity',
  'fill-rule', 'clip-rule',
  'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit',
  'stroke-dasharray', 'stroke-dashoffset', 'display', 'visibility',
  'clip-path', 'font-family', 'font-size', 'font-weight', 'font-style',
  'text-decoration', 'line-height', 'text-anchor', 'dominant-baseline',
  'alignment-baseline', 'stop-color', 'stop-opacity',
];
const attributes = new Set([
  'id', 'class',
  'x', 'y', 'x1', 'x2', 'y1', 'y2', 'width', 'height', 'cx', 'cy', 'r',
  'rx', 'ry', 'fx', 'fy', 'd', 'points', 'transform', 'viewBox',
  'gradientUnits', 'gradientTransform', 'spreadMethod', 'offset',
  ...presentation,
]);
const fragment = /^#[\w.-]+$/;
const paintReference = /^url\(\s*['"]?(#[\w.-]+)['"]?\s*\)$/i;
const raster = /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[a-z\d+/=\s]+$/i;
const nonInherited = /^(display|opacity|clip-path|stop-color|stop-opacity)$/;
const initialStyles = {
  fill: '#000', stroke: 'none', color: '#000', opacity: '1',
  'fill-rule': 'nonzero', 'clip-rule': 'nonzero',
  'fill-opacity': '1', 'stroke-opacity': '1', 'stroke-width': '1',
  'stroke-linecap': 'butt', 'stroke-linejoin': 'miter', 'stroke-miterlimit': '4',
  'stroke-dasharray': 'none', 'stroke-dashoffset': '0', display: 'inline',
  visibility: 'visible', 'clip-path': 'none', 'font-family': 'serif',
  'font-size': '16', 'font-weight': 'normal', 'font-style': 'normal',
  'text-decoration': 'none', 'line-height': 'normal', 'text-anchor': 'start',
  'dominant-baseline': 'auto', 'alignment-baseline': 'baseline',
  'stop-color': '#000', 'stop-opacity': '1',
};

export function isSvgImport(node) {
  return documents.has(node.ownerDocument);
}

function drawingValue(name, value) {
  value = value.trim();
  if (name === 'clip-path') {
    return value === 'none' || paintReference.test(value);
  }
  if (/^(fill|stroke|color|stop-color)$/.test(name)) {
    if (paintReference.test(value)) {
      return name === 'fill' || name === 'stroke';
    }
    // A finite color grammar excludes CSS variables, escaped URLs and imports.
    return /^(?:none|inherit|currentColor|[a-z]+|#[a-f\d]+|(?:rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color)\([-\w\s,.%+/]+\))$/i.test(value);
  }
  // Other supported presentation properties cannot introduce URL functions.
  return /^[-\w\s.,%+'"]+$/.test(value);
}

function imageURL(value, options, baseURL) {
  if (raster.test(value)) {
    return value;
  }
  if (options.allowExternalImages === true) {
    try {
      const url = new root.URL(value, baseURL);
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        return url.href;
      }
    } catch (_error) {
      // Invalid resource URLs are discarded, never handed to Texture.
    }
  }
  return null;
}

function copyDrawing(source, document, form, options, baseURL) {
  const name = source.localName;
  if (source.namespaceURI !== namespace || !tags.has(name)) return null;

  const node = document.createElementNS(namespace, name);
  for (const attr of source.attributes) {
    if (attr.namespaceURI !== null || !attributes.has(attr.localName)) continue;
    const value = attr.value.trim();
    if (attr.localName === 'id' && (value in document || value in form)) continue;
    node.setAttribute(attr.localName, value);
  }

  // Read inline CSS as presentation values without copying the style attribute.
  for (const property of presentation) {
    const value = source.style.getPropertyValue(property);
    if (value) node.setAttribute(property, value);
    if (node.hasAttribute(property) && !drawingValue(property, node.getAttribute(property))) {
      node.removeAttribute(property);
    }
  }

  if (name === 'image' || name === 'use') {
    const href = (source.getAttributeNS(null, 'href') || '').trim();
    const linkedHref = (source.getAttributeNS(xlink, 'href') || '').trim();
    if (name === 'image') {
      const reference = href || linkedHref;
      const url = reference && imageURL(reference, options, baseURL);
      if (!url) return null;
      node.setAttribute('href', url);
    } else {
      if (href && fragment.test(href)) node.setAttribute('href', href);
      if (linkedHref && fragment.test(linkedHref)) node.setAttributeNS(xlink, 'xlink:href', linkedHref);
    }
  }

  for (const child of source.childNodes) {
    if (child.nodeType === 3 || child.nodeType === 4) {
      node.appendChild(document.createTextNode(child.data));
    } else if (child.nodeType === 1 && name !== 'title' && name !== 'desc') {
      const drawing = copyDrawing(child, document, form, options, baseURL);
      if (drawing) node.appendChild(drawing);
    }
  }
  return node;
}

/**
 * Parse XML and build the supported drawing subset in a private document.
 * Neither source nodes nor arbitrary attributes are adopted into that tree.
 */
export function parseSvg(input, options, baseURL) {
  if (!root.DOMParser || !root.document) {
    throw new TwoError('SVG loading requires a browser DOM.');
  }
  if (input && input.nodeType === 1) {
    input = new root.XMLSerializer().serializeToString(input);
  }
  if (typeof input !== 'string') {
    throw new TwoError('Invalid SVG content.');
  }
  // Illustrator commonly emits the standard SVG 1.1 declaration. Remove this
  // exact inert declaration before parsing; custom DTDs/entities are rejected.
  input = input.replace(/<!DOCTYPE\s+svg\s+PUBLIC\s+"-\/\/W3C\/\/DTD SVG 1\.1\/\/EN"\s+"https?:\/\/www\.w3\.org\/Graphics\/SVG\/1\.1\/DTD\/svg11\.dtd"\s*>/g, '');
  if (/<!DOCTYPE/i.test(input)) throw new TwoError('SVG DTDs are not supported.');

  const parser = new root.DOMParser();
  let document = parser.parseFromString(input, 'image/svg+xml');
  const source = document.documentElement;
  const wrapped = !source || source.localName !== 'svg' || source.namespaceURI !== namespace;
  if (wrapped) {
    // Preserve SVG fragments and multiple roots without HTML error recovery.
    document = parser.parseFromString(
      '<svg xmlns="' + namespace + '" xmlns:xlink="' + xlink + '">'
      + input + '</svg>', 'image/svg+xml'
    );
  }
  if (document.getElementsByTagNameNS('*', 'parsererror').length) {
    throw new TwoError('Invalid SVG content.');
  }

  const isolated = root.document.implementation.createDocument(namespace, null);
  const form = isolated.createElementNS('http://www.w3.org/1999/xhtml', 'form');
  const svg = copyDrawing(document.documentElement, isolated, form, options, baseURL);

  // Browser defaults previously came from getComputedStyle in the live page.
  for (const name of ['fill', 'stroke', 'font-family', 'font-size', 'font-weight']) {
    if (!svg.hasAttribute(name)) svg.setAttribute(name, initialStyles[name]);
  }

  const ids = new Map();
  for (const node of [svg, ...svg.querySelectorAll('[id]')]) {
    if (node.id && !ids.has(node.id)) ids.set(node.id, node);
  }
  for (const node of [svg, ...svg.querySelectorAll('*')]) {
    for (const name of ['fill', 'stroke', 'clip-path']) {
      const match = paintReference.exec(node.getAttribute(name) || '');
      if (!match) continue;
      const target = ids.get(match[1].slice(1));
      const valid = target && (name === 'clip-path'
        ? target.localName === 'clipPath'
        : /^(linearGradient|radialGradient)$/.test(target.localName));
      if (valid) {
        node.setAttribute(name, 'url(' + match[1] + ')');
      } else {
        node.removeAttribute(name);
      }
    }
    if (node.localName === 'use') {
      // Missing references must not resolve against host-page IDs if the
      // sanitized callback tree is later inserted by the application.
      for (const name of ['href', 'xlink:href']) {
        const href = node.getAttribute(name);
        if (href && !ids.has(href.slice(1))) node.removeAttribute(name);
      }
    }
  }

  documents.add(isolated);
  return { svg, wrapped };
}

export function getSvgImportStyles(node, parentStyles, resolvePaint = false) {
  if (!parentStyles && node.parentElement) {
    parentStyles = getSvgImportStyles(node.parentElement);
  }
  const styles = {};
  for (const name of presentation) {
    const own = node.getAttribute(name);
    let value = own !== null ? own
      : !nonInherited.test(name) && parentStyles ? parentStyles[name] : undefined;
    if (typeof value === 'undefined') continue;
    const keyword = value.trim().toLowerCase();
    if (keyword === 'inherit' || (name === 'color' && keyword === 'currentcolor')) {
      value = parentStyles && parentStyles[name] || initialStyles[name];
    }
    styles[name] = value;
  }
  styles.color = styles.color || initialStyles.color;
  // Keep currentColor as a keyword in the inheritance chain so a child's own
  // color can override it. Resolve paints only when applying to a drawable.
  if (resolvePaint) {
    for (const name of ['fill', 'stroke', 'stop-color']) {
      if (/^currentcolor$/i.test((styles[name] || '').trim())) {
        styles[name] = styles.color;
      }
    }
  }
  return styles;
}
