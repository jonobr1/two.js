import assert from 'node:assert/strict';
import { test } from 'node:test';
import Two from '../src/two.js';

for (const scale of [1e-200, 1e200]) {
  test(`vector lengths and distances at scale ${scale}`, () => {
    const origin = new Two.Vector();
    const v = new Two.Vector(3 * scale, 4 * scale);

    assert.equal(v.length(), 5 * scale);
    assert.equal(v.distanceTo(origin), 5 * scale);
    assert.equal(Two.Vector.distanceBetween(origin, v), 5 * scale);

    v.normalize();
    assert.ok(Math.abs(v.x - 0.6) < 1e-15);
    assert.ok(Math.abs(v.y - 0.8) < 1e-15);
  });
}
