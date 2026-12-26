import { Collection } from '../collection.js';
import { Events } from '../events.js';
import { bindEffects } from './effects.js';
import { scalarProperty } from './scalar-property.js';
import { _ } from './underscore.js';
import { Vector } from '../vector.js';

// Property descriptors that several classes share. A `handler` is the name of a
// callback on `_renderer`, such as `flagFill`, and sets the flag `_flagFill`.

/**
 * @private
 * Creates a callback that marks a property of an object dirty.
 */
export function flagger(object, flag) {
  return function () {
    object[flag] = true;
  };
}

/**
 * @private
 * Creates a descriptor for a property without a flag.
 */
export function plainProperty(property) {
  const key = '_' + property;
  return {
    enumerable: true,
    get: function () {
      return this[key];
    },
    set: function (value) {
      this[key] = value;
    },
  };
}

/**
 * @private
 * Creates a descriptor that converts its value to a boolean and sets one or two flags.
 */
export function booleanProperty(property, flag, secondFlag) {
  const { enumerable, get, set } = scalarProperty(property, flag);
  const key = '_' + property;
  return {
    enumerable,
    get,
    set: function (value) {
      if (secondFlag && !!value !== this[key]) {
        this[secondFlag] = true;
      }
      set.call(this, !!value);
    },
  };
}

/**
 * @private
 * Creates a descriptor for a color, gradient or texture.
 */
export function paintProperty(property, handler) {
  const key = '_' + property;
  const flag = '_' + handler;
  return {
    enumerable: true,
    get: function () {
      return this[key];
    },
    set: function (value) {
      if (typeof value === 'string' && value === this[key]) {
        return;
      }
      bindEffects(this, property, [value], this._renderer[handler]);
      this[key] = value;
      this[flag] = true;
    },
  };
}

/**
 * @private
 * Creates a descriptor for a vector whose changes mark its owner dirty.
 */
export function vectorProperty(property, handler) {
  const key = '_' + property;
  const flag = '_' + handler;
  return {
    enumerable: true,
    get: function () {
      return this[key];
    },
    set: function (value) {
      if (this[key]) {
        this[key].unbind(Events.Types.change, this._renderer[handler]);
      }
      this[key] = value;
      value.bind(Events.Types.change, this._renderer[handler]);
      this[flag] = true;
    },
  };
}

/**
 * @private
 * Creates a descriptor for a number or a vector, such as a scale.
 */
export function numberOrVectorProperty(property, handler, secondFlag) {
  const key = '_' + property;
  const flag = '_' + handler;
  return {
    enumerable: true,
    get: function () {
      return this[key];
    },
    set: function (value) {
      if (typeof value === 'number' && Object.is(value, this[key])) {
        return;
      }
      if (this[key] instanceof Vector) {
        this[key].unbind(Events.Types.change, this._renderer[handler]);
      }
      this[key] = value;
      if (value instanceof Vector) {
        value.bind(Events.Types.change, this._renderer[handler]);
      }
      this[flag] = true;
      if (secondFlag) {
        this[secondFlag] = true;
      }
    },
  };
}

/**
 * @private
 * Creates a descriptor for a collection. The callbacks `bind` and `unbind` on
 * `_renderer` receive the items that enter and leave it.
 */
export function collectionProperty(key, bind, unbind, create) {
  return {
    enumerable: true,
    get: function () {
      return this[key];
    },
    set: function (items) {
      const { [bind]: insert, [unbind]: remove } = this._renderer;
      if (this[key]) {
        this[key]
          .unbind(Events.Types.insert, insert)
          .unbind(Events.Types.remove, remove);
      }
      this[key] = create(items);
      this[key]
        .bind(Events.Types.insert, insert)
        .bind(Events.Types.remove, remove);
      insert(this[key]);
    },
  };
}

/** @private Copies a list of stops or textures into a new collection. */
export function copyToCollection(items) {
  return new Collection((items || []).slice(0));
}

export const verticesProperty = collectionProperty(
  '_collection',
  'bindVertices',
  'unbindVertices',
  function (vertices) {
    return vertices instanceof Collection
      ? vertices
      : new Collection(vertices || []);
  }
);

export const lengthProperty = {
  get: function () {
    if (this._flagLength) {
      this._updateLength();
    }
    return this._length;
  },
};

export const maskProperty = {
  enumerable: true,
  get: function () {
    return this._mask;
  },
  set: function (value) {
    this._mask = value;
    this._flagMask = true;
    if (_.isObject(value) && !value.clip) {
      value.clip = true;
    }
  },
};

export const dashesProperty = {
  enumerable: true,
  get: function () {
    return this._dashes;
  },
  set: function (value) {
    if (typeof value.offset !== 'number') {
      value.offset = (this._dashes && this._dashes.offset) || 0;
    }
    this._dashes = value;
  },
};

export const strokeAttenuationProperty = booleanProperty(
  'strokeAttenuation',
  '_flagStrokeAttenuation',
  '_flagLinewidth'
);
