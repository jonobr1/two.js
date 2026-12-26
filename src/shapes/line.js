import { Commands } from '../utils/path-commands.js';
import { TwoError } from '../utils/error.js';
import { _ } from '../utils/underscore.js';

import { Path } from '../path.js';
import { Anchor } from '../anchor.js';
import { defineProperties } from '../utils/scalar-property.js';

/**
 * @name Two.Line
 * @class
 * @extends Two.Path
 * @param {Number} [x1=0] - The x position of the first vertex on the line.
 * @param {Number} [y1=0] - The y position of the first vertex on the line.
 * @param {Number} [x2=0] - The x position of the second vertex on the line.
 * @param {Number} [y2=0] - The y position of the second vertex on the line.
 */
export class Line extends Path {
  constructor(x1, y1, x2, y2) {
    const points = [new Anchor(x1, y1), new Anchor(x2, y2)];
    super(points);

    defineProperties(this, proto);

    this.vertices[0].command = Commands.move;
    this.vertices[1].command = Commands.line;

    this.automatic = false;
  }

  static Properties = ['left', 'right'];
}

function endProperty(property, index, command) {
  return {
    enumerable: true,
    get: function () {
      return this.vertices[index];
    },
    set: function (v) {
      if (_.isObject(v)) {
        this.vertices.splice(index, 1, v);
        this.vertices[index].command = command;
      } else {
        const error = new TwoError(
          'Two.Line.' + property + ' argument is not an object.'
        );
        console.warn(error.name, error.message);
      }
    },
  };
}

const proto = {
  left: endProperty('left', 0, Commands.move),
  right: endProperty('right', 1, Commands.line),
};
