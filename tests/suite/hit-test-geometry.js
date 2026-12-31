import {
  buildPathHitParts,
  pointInPolygons,
  distanceToSegments,
} from '../../src/utils/hit-test.js';

QUnit.module('Hit Geometry');

QUnit.test('A single polygon can wind around a point twice', function (assert) {
  var square = [
    { x: 0, y: 0 }, { x: 100, y: 0 },
    { x: 100, y: 100 }, { x: 0, y: 100 }, { x: 0, y: 0 },
  ];
  assert.ok(pointInPolygons([square.concat(square)], 50, 50),
    'Tracing the square twice keeps its center filled.');
  assert.notOk(pointInPolygons([square.concat(square.slice().reverse())], 50, 50),
    'Retracing the square in reverse cancels its winding.');
  assert.notOk(pointInPolygons([square.concat(square)], 50, 50, 0, 'evenodd'),
    'The even-odd rule leaves out areas that are traced twice.');
  assert.ok(pointInPolygons([square], 50, 50, 0, 'evenodd'),
    'The even-odd rule keeps areas that are traced once.');
  assert.notOk(pointInPolygons([square], -10, 0),
    'A ray along a horizontal edge stays outside the square.');
});

QUnit.test('A ray through a polygon vertex counts each crossing once', function (assert) {
  var triangle = [
    { x: 0, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 100 },
  ];
  assert.ok(pointInPolygons([triangle], 50, 50), 'The ray crosses the tip.');
  assert.notOk(pointInPolygons([triangle], -10, 50), 'The two crossings cancel.');
  assert.notOk(pointInPolygons([triangle], -10, 0), 'A tangent leaves the winding unchanged.');
});

QUnit.test('The outline of a polygon is inside it', function (assert) {
  var triangle = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }];
  [[50, 0], [100, 25], [50, 25], [0, 0], [100, 0], [100, 50]].forEach(function (point) {
    assert.ok(pointInPolygons([triangle], point[0], point[1]), 'Contains ' + point + '.');
  });
  [[150, 0], [-50, 0], [100, 51], [50, 25.01], [100.01, 25]].forEach(function (point) {
    assert.notOk(pointInPolygons([triangle], point[0], point[1]), 'Excludes ' + point + '.');
  });
  assert.ok(pointInPolygons([triangle], 100.01, 25, 0.02), 'Tolerance widens the outline.');
  assert.notOk(pointInPolygons([triangle], 100.03, 25, 0.02), 'Tolerance stays bounded.');
});

QUnit.test('Open contours are filled without a stroke across the gap', function (assert) {
  function build(closed) {
    return buildPathHitParts({
      vertices: [
        { x: 0, y: 0, command: 'M' }, { x: 100, y: 0, command: 'L' },
        { x: 100, y: 100, command: 'L' }, { x: 0, y: 100, command: 'L' },
        { x: 200, y: 0, command: 'M' }, { x: 300, y: 0, command: 'L' },
        { x: 300, y: 100, command: 'L' }, { x: 200, y: 100, command: 'L' },
      ],
      closed: closed,
    });
  }
  var open = build(false);
  assert.ok(pointInPolygons(open.polygons, 50, 50), 'The first contour is filled.');
  assert.ok(pointInPolygons(open.polygons, 250, 50), 'The last contour is filled.');
  assert.ok(pointInPolygons(open.polygons, 0, 50), 'The implicit edge bounds the fill.');
  assert.strictEqual(open.segments.length, 6, 'Only drawn edges are stroked.');
  assert.strictEqual(distanceToSegments(open.segments, 0, 50), 50, 'The first gap has no stroke.');
  assert.strictEqual(distanceToSegments(open.segments, 200, 50), 50, 'The last gap has no stroke.');

  var closed = build(true);
  assert.strictEqual(distanceToSegments(closed.segments, 0, 50), 50,
    'A closed path leaves earlier contours open.');
  assert.strictEqual(distanceToSegments(closed.segments, 200, 50), 0,
    'A closed path strokes its last closing edge.');

  var explicit = buildPathHitParts({
    vertices: [
      { x: 0, y: 0, command: 'M' }, { x: 100, y: 0, command: 'L' },
      { x: 100, y: 100, command: 'L' }, { x: 0, y: 0, command: 'Z' },
      { x: 200, y: 0, command: 'M' }, { x: 300, y: 0, command: 'L' },
    ],
  });
  assert.strictEqual(distanceToSegments(explicit.segments, 50, 50), 0,
    'An explicit close strokes its closing edge.');
});

QUnit.test('Degenerate contours enclose nothing', function (assert) {
  var polygons = buildPathHitParts({
    vertices: [
      { x: 500, y: 500, command: 'M' }, { x: 0, y: 0, command: 'M' },
      { x: 100, y: 0, command: 'L' }, { x: 100, y: 0, command: 'L' },
      { x: 100, y: 100, command: 'L' }, { x: 200, y: 0, command: 'M' },
      { x: 300, y: 100, command: 'L' }, { x: 400, y: 0, command: 'M' },
      { x: 400, y: 0, command: 'L' }, { x: 600, y: 600, command: 'M' },
    ],
  }).polygons;
  assert.ok(pointInPolygons(polygons, 75, 25), 'A repeated point leaves the triangle filled.');
  assert.ok(pointInPolygons(polygons, 50, 50), 'Its implicit edge is inside.');
  assert.notOk(pointInPolygons(polygons, 250, 50), 'A single line has no fill.');
  assert.notOk(pointInPolygons(polygons, 400, 0), 'A zero-length line has no fill.');
  assert.notOk(pointInPolygons(polygons, 500, 500), 'A leading move has no fill.');
  assert.notOk(pointInPolygons(polygons, 600, 600), 'A trailing move has no fill.');
});

QUnit.test('Cubic hit geometry supports absolute and relative controls', function (assert) {
  [true, false].forEach(function (relative) {
    var path = {
      vertices: [
        { x: 0, y: 0, command: 'M', _relative: relative,
          controls: { right: { x: 0, y: 100 } } },
        { x: 100, y: 0, command: 'C', _relative: relative,
          controls: { left: { x: relative ? 0 : 100, y: 100 } } },
      ],
      closed: true,
    };
    [1, 3, 8, 16].forEach(function (precision) {
      var parts = buildPathHitParts(path, precision);
      assert.ok(pointInPolygons(parts.polygons, 50, 30),
        'The filled arch contains an interior point at precision ' + precision + '.');
      assert.notOk(pointInPolygons(parts.polygons, 50, 90),
        'The filled arch excludes a point above the curve.');
      assert.ok(distanceToSegments(parts.segments, 50, 75) < 10,
        'The stroke follows the curve apex.');
    });
  });
});

QUnit.test('Arc hit geometry preserves sweep, degenerate radii, and result ownership', function (assert) {
  [0, 1].forEach(function (sweep) {
    var path = {
      vertices: [
        { x: 0, y: 0, command: 'M' },
        { x: 100, y: 0, command: 'A', rx: 50, ry: 50,
          xAxisRotation: 0, largeArcFlag: 0, sweepFlag: sweep },
      ],
      closed: true,
    };
    var first = buildPathHitParts(path, 8);
    var y = sweep ? -20 : 20;
    assert.ok(pointInPolygons(first.polygons, 50, y), 'Sweep selects the filled semicircle.');
    assert.notOk(pointInPolygons(first.polygons, 50, -y), 'The other semicircle is excluded.');
    var saved = JSON.stringify(first);
    path.vertices[1].ry = 0;
    var second = buildPathHitParts(path, 8);
    assert.strictEqual(JSON.stringify(first), saved, 'Later builds preserve retained geometry.');
    assert.strictEqual(second.segments.length, 2, 'Zero radius falls back to a closing line.');
    assert.strictEqual(distanceToSegments(second.segments, 50, 10), 10,
      'The degenerate arc retains straight-line stroke distance.');
  });
});
