import assert from 'node:assert/strict';
import { test } from 'node:test';
import Two from '../src/two.js';

test('nested text uses its headless canvas without changing the renderer font', () => {
  const ctx = {
    font: '10px sans-serif',
    measureText(value) {
      assert.equal(value, 'Wi');
      assert.match(this.font, /24px/);
      return {
        width: 31,
        actualBoundingBoxAscent: 17,
        actualBoundingBoxDescent: 3,
      };
    },
    save() {
      this.savedFont = this.font;
    },
    restore() {
      this.font = this.savedFont;
    },
  };
  const canvas = Two.Utils.polyfill({ getContext: () => ctx });
  const two = new Two({ type: Two.Types.canvas, domElement: canvas });
  const text = two.makeText('Wi', 0, 0, { size: 24, linewidth: 0 });
  two.makeGroup(text);

  const bounds = text.getBoundingClientRect();
  assert.equal(bounds.width, 31);
  assert.equal(bounds.height, 20);
  assert.equal(ctx.font, '10px sans-serif');
});

test('detached text still uses the approximation without a canvas', () => {
  const text = new Two.Text('Wi');
  assert.deepEqual(Two.Text.Measure(text), {
    width: text.value.length * text.size * Two.Text.Ratio,
    height: text.leading,
  });
});
