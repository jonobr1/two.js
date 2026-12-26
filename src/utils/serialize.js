/**
 * @private
 * Gives an element that was made from object notation the id of that object.
 */
export function restoreId(element, obj) {
  if ('id' in obj) {
    element.id = obj.id;
  }
  return element;
}

/**
 * @private
 * Copies the listed properties that the source has.
 */
export function copyProperties(target, source, properties) {
  for (let i = 0; i < properties.length; i++) {
    const k = properties[i];
    if (k in source) {
      target[k] = source[k];
    }
  }
  return target;
}

/**
 * @private
 * Adds the renderer type, the vertices and the listed properties of a shape to
 * object notation.
 */
export function writeShape(object, type, shape, properties) {
  object.renderer.type = type;
  object.vertices = shape.vertices.map((v) => v.toObject());
  for (let i = 0; i < properties.length; i++) {
    const k = properties[i];
    const value = shape[k];
    if (typeof value !== 'undefined') {
      object[k] = value.toObject ? value.toObject() : value;
    }
  }
  return object;
}

/**
 * @private
 * Copies the listed properties that are numbers in the source.
 */
export function copyNumbers(target, source, properties) {
  for (let i = 0; i < properties.length; i++) {
    const k = properties[i];
    if (k in source && typeof source[k] === 'number') {
      target[k] = source[k];
    }
  }
  return target;
}

/**
 * @private
 * Adds the renderer type and the listed properties to object notation.
 */
export function writeProperties(object, type, source, properties) {
  object.renderer.type = type;
  for (let i = 0; i < properties.length; i++) {
    const k = properties[i];
    object[k] = source[k];
  }
  return object;
}
