/**
 * @private
 * Creates an enumerable descriptor that marks a scalar property dirty when it changes.
 */
export function scalarProperty(
  property,
  flag = '_flag' + property[0].toUpperCase() + property.slice(1)
) {
  const key = '_' + property;

  return {
    enumerable: true,
    get: function () {
      return this[key];
    },
    set: function (value) {
      if (Object.is(value, this[key])) {
        return;
      }
      this[key] = value;
      this[flag] = true;
    },
  };
}

// Every object defines its properties on itself. V8 takes about a third longer
// to create an object with `Object.defineProperties`.
export function defineProperties(object, properties) {
  for (const name in properties) {
    Object.defineProperty(object, name, properties[name]);
  }
}
