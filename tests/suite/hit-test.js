QUnit.module('Hit Testing');

function createFilledPath(commands) {
  var path = new Two.Path(commands.map(function (command) {
    return new Two.Anchor(command[1], command[2], 0, 0, 0, 0, command[0]);
  }), false, false, true);
  path.fill = 'blue';
  path.noStroke();
  return path;
}

QUnit.test('Hit query results belong to the caller', function (assert) {
  var group = new Two.Group();
  var a = new Two.Rectangle(10, 10, 10, 10);
  var b = new Two.Rectangle(40, 40, 10, 10);
  group.add(a, b);

  ['all', 'deepest'].forEach(function (mode) {
    var first = group.getShapesAtPoint(10, 10, { mode: mode });
    var second = group.getShapesAtPoint(40, 40, { mode: mode });
    assert.notStrictEqual(first, second, mode + ' returns independent arrays.');
    assert.deepEqual(first, [a], mode + ' preserves a retained result.');
    second.push(a);
    assert.deepEqual(
      group.getShapesAtPoint(40, 40, { mode: mode }),
      [b],
      mode + ' is unaffected by caller mutations.'
    );

    var empty = group.getShapesAtPoint(-100, -100, { mode: mode });
    empty.push(a);
    assert.deepEqual(
      group.getShapesAtPoint(-100, -100, { mode: mode }),
      [],
      mode + ' returns independent empty arrays.'
    );
    assert.deepEqual(empty, [a], mode + ' preserves caller-owned empty results.');
  });
});

QUnit.test('Hit queries isolate nested calls and recover after exceptions', function (assert) {
  var group = new Two.Group();
  var a = new Two.Rectangle(10, 10, 10, 10);
  var b = new Two.Rectangle(40, 40, 10, 10);
  group.add(a, b);
  var other = new Two.Group(new Two.Rectangle(80, 80, 10, 10));

  ['all', 'deepest'].forEach(function (mode) {
    var nested;
    var hits = group.getShapesAtPoint(10, 10, {
      mode: mode,
      filter: function () {
        nested = group.getShapesAtPoint(40, 40, {
          mode: 'deepest',
          filter: function () {
            assert.strictEqual(
              other.getShapesAtPoint(80, 80).length,
              1,
              'A third query can run on another group.'
            );
            return true;
          },
        });
        return true;
      },
    });
    assert.deepEqual(hits, [a], mode + ' preserves outer coordinates and results.');
    assert.deepEqual(nested, [b], mode + ' preserves the nested result.');
  });

  var error = new Error('filter failed');
  assert.throws(function () {
    group.getShapesAtPoint(10, 10, {
      filter: function () {
        group.getShapesAtPoint(40, 40);
        throw error;
      },
    });
  }, function (caught) { return caught === error; }, 'Filter exceptions propagate.');
  assert.deepEqual(group.getShapesAtPoint(40, 40), [b], 'The next query recovers.');
});

QUnit.test('Hit query options reset between calls and survive nested calls', function (assert) {
  var group = new Two.Group();
  var shape = new Two.Rectangle(10, 10, 10, 10);
  group.add(shape);
  var observed = [];
  shape.contains = function (x, y, options) {
    observed.push({
      precision: options.precision,
      fill: options.fill,
      stroke: options.stroke,
      tolerance: options.tolerance,
      ignoreVisibility: options.ignoreVisibility,
    });
    return true;
  };
  var options = { precision: 3, fill: false, stroke: true, tolerance: 2, visibleOnly: false };
  group.getShapesAtPoint(10, 10, options);
  var original = observed[0];
  observed.length = 0;
  group.getShapesAtPoint(10, 10, {
    precision: 3, fill: false, stroke: true, tolerance: 2, visibleOnly: false,
    filter: function () {
      group.getShapesAtPoint(10, 10);
      return true;
    },
  });
  assert.deepEqual(observed[1], original, 'Nested defaults leave outer options intact.');
  observed.length = 0;
  group.getShapesAtPoint(10, 10);
  assert.deepEqual(observed[0], {
    precision: undefined, fill: undefined, stroke: undefined,
    tolerance: 0, ignoreVisibility: false,
  }, 'Optional values do not leak into later queries.');
  assert.strictEqual(options.precision, 3, 'Caller options are not reset.');
});

QUnit.test('Shape.contains evaluates fill and stroke geometry', function (assert) {
  assert.expect(8);

  var two = new Two({ width: 400, height: 400, autostart: false });

  var circle = new Two.Circle(100, 100, 20);
  two.add(circle);
  two.update();

  assert.ok(circle.contains(100, 100), 'Circle contains its center point.');
  assert.notOk(circle.contains(140, 100), 'Circle excludes distant point.');

  var line = new Two.Line(0, 0, 100, 0);
  line.linewidth = 12;
  two.add(line);
  two.update();

  assert.ok(line.contains(50, 4), 'Line stroke hit succeeds within tolerance.');
  assert.notOk(line.contains(50, 40), 'Line stroke rejects far point.');

  var rect = new Two.Rectangle(150, 150, 40, 40);
  rect.rotation = Math.PI / 4;
  two.add(rect);
  two.update();

  assert.ok(rect.contains(150, 150), 'Rotated rectangle contains its center.');
  assert.notOk(rect.contains(200, 150), 'Rotated rectangle excludes outside point.');

  var invisible = new Two.Circle(200, 200, 10);
  invisible.visible = false;
  two.add(invisible);
  two.update();

  assert.notOk(
    invisible.contains(200, 200),
    'Invisible shapes bypass contains unless ignoreVisibility is set.'
  );
  assert.ok(
    invisible.contains(200, 200, { ignoreVisibility: true }),
    'ignoreVisibility option bypasses visibility check.'
  );
});

QUnit.test('Path.contains uses nonzero winding for nested contours', function (assert) {
  function square(min, max, direction) {
    var clockwise = direction === 'clockwise';
    var x = clockwise ? max : min;
    var y = clockwise ? min : max;
    return [
      new Two.Anchor(min, min, 0, 0, 0, 0, 'M'),
      new Two.Anchor(x, y, 0, 0, 0, 0, 'L'),
      new Two.Anchor(max, max, 0, 0, 0, 0, 'L'),
      new Two.Anchor(y, x, 0, 0, 0, 0, 'L'),
      new Two.Anchor(min, min, 0, 0, 0, 0, 'Z'),
    ];
  }

  function check(outer, inner, filled) {
    var label = outer + ' outer, ' + inner + ' inner';
    var vertices = square(0, 100, outer).concat(square(25, 75, inner));
    var path = new Two.Path(vertices, false, false, true);
    path.fill = 'blue';
    path.noStroke();

    assert.strictEqual(path.contains(50, 50), filled, label + ' at center');
    assert.ok(path.contains(10, 10), label + ' in ring');
    assert.notOk(path.contains(110, 50), label + ' outside');
  }

  check('clockwise', 'clockwise', true);
  check('counterclockwise', 'counterclockwise', true);
  check('clockwise', 'counterclockwise', false);
  check('counterclockwise', 'clockwise', false);
});

QUnit.test('Path.contains accepts points on the fill boundary', function (assert) {
  var path = createFilledPath([
    ['M', 0, 0], ['L', 100, 0], ['L', 100, 100], ['L', 0, 100], ['Z', 0, 0],
    ['M', 25, 25], ['L', 25, 75], ['L', 75, 75], ['L', 75, 25], ['Z', 25, 25],
  ]);

  [
    [0, 50], [100, 50], [50, 0], [50, 100], [0, 0], [100, 0], [100, 100], [0, 100],
  ].forEach(function (point) {
    assert.ok(path.contains(point[0], point[1]), 'Outer edge at ' + point);
  });
  [[25, 50], [75, 50], [50, 25], [50, 75], [25, 25], [75, 75]].forEach(function (point) {
    assert.ok(path.contains(point[0], point[1]), 'Hole edge at ' + point);
  });
  [[-0.01, 50], [100.01, 50], [50, -0.01], [50, 100.01], [25.01, 50], [50, 74.99]].forEach(
    function (point) {
      assert.notOk(path.contains(point[0], point[1]), 'Just off the fill at ' + point);
    }
  );

  assert.notOk(path.contains(103, 50, { tolerance: 5 }), 'Tolerance does not grow the fill.');

  var triangle = createFilledPath([['M', -70, -30], ['L', 70 / 3, 10], ['L', -50, 80]]);
  assert.ok(triangle.contains(0, 0), 'Diagonal edge through the origin');
});

QUnit.test('Path.contains accepts transformed fill boundaries', function (assert) {
  var path = createFilledPath([
    ['M', -50, -50], ['L', 50, -50], ['L', 50, 50], ['L', -50, 50], ['Z', -50, -50],
  ]);
  var group = new Two.Group();
  var root = new Two.Group();
  group.add(path);
  root.add(group);

  function check(label, project) {
    [[-50, 10], [50, 10], [10, -50], [10, 50]].forEach(function (point) {
      var on = project(point[0], point[1]);
      var off = project(point[0] * 1.01, point[1] * 1.01);
      assert.ok(path.contains(on[0], on[1]), label + ' edge at ' + point);
      assert.strictEqual(root.getShapesAtPoint(on[0], on[1]).length, 1, label + ' query at ' + point);
      assert.notOk(path.contains(off[0], off[1]), label + ' outside of ' + point);
    });
  }

  path.position.set(33.3, 12.1);
  check('Moved', function (x, y) {
    return [x + 33.3, y + 12.1];
  });

  path.scale = 0.7;
  check('Scaled', function (x, y) {
    return [x * 0.7 + 33.3, y * 0.7 + 12.1];
  });

  path.rotation = 0.6;
  group.position.set(2100.4, 957.7);
  group.scale = 1.3;
  check('Nested and rotated', function (x, y) {
    var c = Math.cos(0.6) * 0.7;
    var s = Math.sin(0.6) * 0.7;
    return [(x * c - y * s + 33.3) * 1.3 + 2100.4, (x * s + y * c + 12.1) * 1.3 + 957.7];
  });

  path.rotation = 0;
  path.scale = new Two.Vector(0.05, 20);
  check('Stretched', function (x, y) {
    return [(x * 0.05 + 33.3) * 1.3 + 2100.4, (y * 20 + 12.1) * 1.3 + 957.7];
  });
});

QUnit.test('Path.contains rejects points off the fill at any coordinate size', function (assert) {
  // Moves a triangle from its own coordinates to a right triangle with 100px
  // legs and its corner at (corner, corner).
  function check(label, offset, scale, corner) {
    var leg = 100 / scale;
    var path = createFilledPath([
      ['M', offset, offset], ['L', offset + leg, offset], ['L', offset, offset + leg],
    ]);
    var group = new Two.Group(path);
    path.scale = scale;
    path.position.set(corner - offset * scale, corner - offset * scale);

    [
      [20, 20, true], [50, 50, true], [100, 0, true],
      [50.1, 50.1, false], [90, 90, false], [100.1, 0, false],
    ].forEach(function (point) {
      var x = corner + point[0];
      var y = corner + point[1];
      var message = label + ' at ' + point[0] + ',' + point[1];
      assert.strictEqual(path.contains(x, y), point[2], message);
      assert.strictEqual(group.getShapesAtPoint(x, y).length, point[2] ? 1 : 0, message + ' (query)');
    });
  }

  check('Recentered from 1e8', 1e8, 1, 0);
  check('Recentered from 1e6', 1e6, 1, 0);
  check('Recentered from 1e8 and scaled', 1e8, 1.5, 160);
  check('Recentered from 2e4 and scaled', 2e4, 0.7, 0);
  check('Scaled up from 1e-6', 0, 1e8, 0);
  check('Placed at 1e6', 0, 1, 1e6);
});

QUnit.test('Path.contains measures strokes around a scaled fill', function (assert) {
  var path = createFilledPath([
    ['M', 0, 0], ['L', 100, 0], ['L', 100, 100], ['L', 0, 100], ['Z', 0, 0],
  ]);
  path.stroke = 'red';
  path.linewidth = 10;
  path.scale = 2;

  assert.ok(path.contains(209, 100), 'On the stroke, outside the fill');
  assert.notOk(path.contains(211, 100), 'Outside the stroke');
  assert.ok(path.contains(215, 100, { tolerance: 5 }), 'Within the tolerance');
  assert.notOk(path.contains(215.005, 100, { tolerance: 5 }), 'Just past the tolerance');

  var thin = createFilledPath([['M', 0, 0], ['L', 1e8, 0], ['L', 1e8, 1e8], ['L', 0, 1e8]]);
  thin.stroke = 'red';
  thin.linewidth = 1;
  thin.scale = 1e-6;
  thin.position.set(33.3, 12.1);
  assert.ok(thin.contains(133.3, 62.1), 'Fill edge under a very thin stroke');
});

QUnit.test('Path.contains fills open subpaths', function (assert) {
  var ring = createFilledPath([
    ['M', 0, 0], ['L', 100, 0], ['L', 100, 100], ['L', 0, 100],
    ['M', 25, 25], ['L', 25, 75], ['L', 75, 75], ['L', 75, 25],
  ]);
  assert.ok(ring.contains(10, 10), 'The ring is filled.');
  assert.notOk(ring.contains(50, 50), 'The hole is empty.');
  assert.ok(ring.contains(0, 50), 'The implicit outer edge is inside.');
  assert.ok(ring.contains(50, 25), 'The implicit hole edge is inside.');

  var square = createFilledPath([
    ['M', 0, 0], ['L', 100, 0], ['L', 100, 100], ['L', 0, 100], ['M', 200, 200],
  ]);
  assert.ok(square.contains(50, 50), 'A trailing move keeps the square filled.');
  assert.notOk(square.contains(150, 150), 'A trailing move does not fill the bounds.');

  var line = createFilledPath([['M', 0, 0], ['L', 100, 100], ['M', 200, 200]]);
  assert.notOk(line.contains(20, 80), 'A two-point subpath does not fill the bounds.');

  ring.noFill();
  ring.stroke = 'red';
  ring.linewidth = 2;
  assert.ok(ring.contains(100, 50), 'The outer stroke is hit.');
  assert.ok(ring.contains(50, 75), 'The inner stroke is hit.');
  assert.notOk(ring.contains(0, 50), 'The gap of the first subpath has no stroke.');
  assert.notOk(ring.contains(50, 25), 'The gap of the last subpath has no stroke.');
  ring.closed = true;
  assert.ok(ring.contains(50, 25), 'Closing the path strokes the last gap.');
  assert.notOk(ring.contains(0, 50), 'Closing the path leaves the first gap open.');
});

QUnit.test('Two#getShapesAtPoint respects options', function (assert) {
  assert.expect(6);

  var two = new Two({ width: 400, height: 400, autostart: false });

  var circle = new Two.Circle(100, 100, 20);
  two.add(circle);

  var line = new Two.Line(0, 0, 100, 0);
  line.linewidth = 12;
  two.add(line);

  var rect = new Two.Rectangle(150, 150, 40, 40);
  rect.rotation = Math.PI / 4;
  two.add(rect);

  var hidden = new Two.Circle(200, 200, 10);
  hidden.visible = false;
  two.add(hidden);

  two.update();

  var circleHits = two.getShapesAtPoint(100, 100);
  assert.ok(circleHits.indexOf(circle) > -1, 'Circle reported at its center.');

  var sceneHits = two.scene.getShapesAtPoint(100, 100);
  assert.ok(
    sceneHits.indexOf(circle) > -1,
    'Scene group reports circle at its center.'
  );

  var deepest = two.getShapesAtPoint(50, 4, { mode: 'deepest' });
  assert.deepEqual(deepest, [line], 'Deepest mode returns top-most shape only.');

  var visibleHits = two.getShapesAtPoint(200, 200);
  assert.strictEqual(
    visibleHits.indexOf(hidden),
    -1,
    'Hidden shapes excluded when visibleOnly is true.'
  );

  var allHits = two.getShapesAtPoint(200, 200, { visibleOnly: false });
  assert.ok(
    allHits.indexOf(hidden) > -1,
    'Hidden shapes included when visibleOnly is false.'
  );

  var sceneAll = two.scene.getShapesAtPoint(200, 200, {
    visibleOnly: false,
  });
  assert.ok(
    sceneAll.indexOf(hidden) > -1,
    'Scene group honours visibleOnly option.'
  );
});
