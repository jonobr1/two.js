import { lerp } from './math.js';
import { scalarProperty } from './scalar-property.js';
import { _ } from './underscore.js';

/**
 * @private
 * Creates a descriptor for a property without a flag.
 */
function plainProperty(property, convert) {
  const key = '_' + property;
  return {
    enumerable: true,
    get: function () {
      return this[key];
    },
    set: function (value) {
      this[key] = convert ? convert(value) : value;
    },
  };
}

/** @private The properties that sprites and image sequences share. */
export const playbackProperties = {
  frameRate: plainProperty('frameRate'),
  index: scalarProperty('index'),
  firstFrame: plainProperty('firstFrame'),
  lastFrame: plainProperty('lastFrame'),
  loop: plainProperty('loop', Boolean),
};

/** @private Start playing a sprite or an image sequence. */
export function play(shape, firstFrame, lastFrame, onLastFrame) {
  shape._playing = true;
  shape._firstFrame = 0;
  shape._lastFrame = shape.amount - 1;
  shape._startTime = _.performance.now();

  if (typeof firstFrame === 'number') {
    shape._firstFrame = firstFrame;
  }
  if (typeof lastFrame === 'number') {
    shape._lastFrame = lastFrame;
  }
  if (typeof onLastFrame === 'function') {
    shape._onLastFrame = onLastFrame;
  } else {
    delete shape._onLastFrame;
  }

  if (shape._index !== shape._firstFrame) {
    shape._startTime -=
      (1000 * Math.abs(shape._index - shape._firstFrame)) / shape._frameRate;
  }

  return shape;
}

/** @private The frame that a playing sprite or image sequence shows now. */
export function getCurrentFrame(shape) {
  if (_.isNaN(shape._lastFrame)) {
    shape._lastFrame = shape._amount - 1;
  }

  // TODO: Offload perf logic to instance of `Two`.
  const frames = shape._lastFrame + 1;
  const duration = (1000 * (frames - shape._firstFrame)) / shape._frameRate;
  let elapsed = _.performance.now() - shape._startTime;

  if (shape._loop) {
    elapsed = elapsed % duration;
  } else {
    elapsed = Math.min(elapsed, duration);
  }

  return Math.floor(lerp(shape._firstFrame, frames, elapsed / duration));
}
