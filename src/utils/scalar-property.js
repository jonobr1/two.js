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
