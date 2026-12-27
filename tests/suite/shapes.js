QUnit.module('Primitives');

QUnit.test('Two.Points', function (assert) {
  var props = Two.Points.Properties.slice(0, 7);

  assert.expect(props.length + 15);

  var two = new Two();
  var points = new Two.Points();
  two.add(points);
  two.update();

  points = new Two.Points([
    new Two.Anchor(0, 0),
    new Two.Anchor(100, 100),
    new Two.Anchor(200, 200),
    new Two.Anchor(300, 300),
  ]);

  assert.equal(points.vertices.length, 4, 'Amount of vertices set correctly.');

  points.fill = 'red';
  assert.equal(points.fill, 'red', 'Can get property fill correctly.');
  assert.equal(points._fill, 'red', 'Can set property fill correctly.');

  points.stroke = 'red';
  assert.equal(points.stroke, 'red', 'Can get property stroke correctly.');
  assert.equal(points._stroke, 'red', 'Can set property stroke correctly.');

  points.size = 6;
  assert.equal(points.size, 6, 'Can get property size correctly.');
  assert.equal(points._size, 6, 'Can set property size correctly.');

  points.sizeAttenuation = true;
  assert.equal(
    points.sizeAttenuation,
    true,
    'Can get property sizeAttenuation correctly.'
  );
  assert.equal(
    points._sizeAttenuation,
    true,
    'Can set property sizeAttenuation correctly.'
  );

  points.strokeAttenuation = true;
  assert.equal(
    points.strokeAttenuation,
    true,
    'Can get property strokeAttenuation correctly.'
  );
  assert.equal(
    points._strokeAttenuation,
    true,
    'Can set property strokeAttenuation correctly.'
  );

  points.dashes = [2, 2];
  assert.equal(
    points.dashes.length === 2 &&
      points.dashes[0] === 2 &&
      points.dashes[1] === 2,
    true,
    'Can get property dashes correctly.'
  );
  assert.equal(
    points._dashes.length === 2 &&
      points._dashes[0] === 2 &&
      points._dashes[1] === 2,
    true,
    'Can set property dashes correctly.'
  );

  points.className = 'ui-points';
  assert.equal(
    points.className,
    'ui-points',
    'Can get property className correctly.'
  );
  assert.equal(
    points._className,
    'ui-points',
    'Can set property className correctly.'
  );

  points._update();
  points.flagReset();

  for (var i = 0; i < props.length; i++) {
    var prop = props[i];
    assert.equal(
      points['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
      false,
      'Reset flag ' + prop + ' correctly.'
    );
  }

  points.beginning = 0.5;
  points.ending = 0.5;
  two.add(points);
  two.update();
});

QUnit.test('Two.Points Object Conversion', function (assert) {
  assert.expect(7);

  var point = new Two.Points(new Two.Anchor(50, 50));
  point.id = 'my-point';

  var obj = point.toObject();

  assert.equal(typeof obj, 'object', 'Two.Points.toObject creates an object');
  assert.equal(obj.vertices[0].x, 50, 'Two.Points.toObject preserves x');
  assert.equal(obj.vertices[0].y, 50, 'Two.Points.toObject preserves y');
  assert.equal(obj.id, 'my-point', 'Two.Points.toObject preserves id');

  var newPoint = Two.Points.fromObject(obj);

  assert.equal(
    newPoint.vertices[0].x,
    point.vertices[0].x,
    'Two.Points.fromObject preserves x'
  );
  assert.equal(
    newPoint.vertices[0].y,
    point.vertices[0].y,
    'Two.Points.fromObject preserves y'
  );

  var copiedPoint = new Two.Points().copy(point);
  assert.deepEqual(
    { ...copiedPoint.toObject(), id: point.id },
    point.toObject(),
    'Two.Points.copy creates identical point'
  );
});

QUnit.test('Two.ArcSegment', function (assert) {
  assert.expect(Two.ArcSegment.Properties.length * 4 + 2);

  var innerRadius = 5;
  var outerRadius = 10;
  var startAngle = 0;
  var endAngle = Math.PI / 2;

  var properties = [startAngle, endAngle, innerRadius, outerRadius];

  var path = new Two.ArcSegment(
    0,
    0,
    innerRadius,
    outerRadius,
    startAngle,
    endAngle
  );
  assert.equal(
    path.vertices.length,
    Two.Resolution * 3,
    'Amount of vertices set correctly.'
  );

  for (var i = 0; i < Two.ArcSegment.Properties.length; i++) {
    var prop = Two.ArcSegment.Properties[i];
    assert.equal(
      path[prop],
      properties[i],
      'Can get property ' + prop + ' correctly.'
    );
    var newValue = properties[i] + 1;
    path[prop] = newValue;
    assert.equal(
      path[prop],
      newValue,
      'Can set property ' + prop + ' correctly.'
    );
    assert.equal(
      path['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
      true,
      'Set ' + prop + "'s property flag correctly."
    );
  }

  path._update();
  path.flagReset();

  for (var i = 0; i < Two.ArcSegment.Properties.length; i++) {
    var prop = Two.ArcSegment.Properties[i];
    assert.equal(
      path['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
      false,
      'Reset flag ' + prop + ' correctly.'
    );
  }

  path.closed = false;
  path._update();

  assert.equal(
    path.vertices[0].equals(path.vertices[path.vertices.length - 1]),
    true,
    'Circle has standardized vertex generation when shape is not closed'
  );
});

QUnit.test('Two.ArcSegment closes a full turn from any start angle', function (assert) {
  var startAngles = [Math.PI / 6, 0.1, (5 * Math.PI) / 180, -Math.PI / 3];
  assert.expect(startAngles.length * 2);

  function commands(innerRadius, startAngle) {
    var arc = new Two.ArcSegment(
      0,
      0,
      innerRadius,
      10,
      startAngle,
      startAngle + Math.PI * 2
    );
    arc._update();
    return arc.vertices.map(function (v) {
      return v.command;
    }).join('');
  }

  // A full turn from 0 is drawn as a closed circle or ring,
  // without a line to the center or a seam between the two radii.
  var circle = commands(0, 0);
  var ring = commands(5, 0);

  for (var i = 0; i < startAngles.length; i++) {
    var sa = startAngles[i];
    assert.equal(commands(0, sa), circle, 'circle from ' + sa);
    assert.equal(commands(5, sa), ring, 'ring from ' + sa);
  }
});

QUnit.test('Two.ArcSegment only draws radial lines on partial turns', function (assert) {
  assert.expect(6);

  function commands(arc) {
    arc._update();
    return arc.vertices.map(function (v) {
      return v.command;
    }).join('');
  }

  var start = 0.1;
  var end = start + 2 * Math.PI;
  var circle = new Two.ArcSegment(0, 0, 0, 10, start, end);
  var ring = new Two.ArcSegment(0, 0, 5, 10, start, end);
  assert.ok(/^MC+Z$/.test(commands(circle)), 'Circle closes without a radius');
  assert.ok(/^MC+ZMC+Z$/.test(commands(ring)), 'Ring closes each contour separately');

  circle.endAngle = ring.endAngle = end - 1e-9;
  assert.ok(/^MC+LL$/.test(commands(circle)), 'Partial pie connects through the center');
  assert.ok(/^MC+LC+L$/.test(commands(ring)), 'Partial ring connects both ends');

  circle.endAngle = ring.endAngle = start - 2 * Math.PI;
  assert.ok(/^MC+Z$/.test(commands(circle)), 'Circle clears the previous radial lines');
  assert.ok(/^MC+ZMC+Z$/.test(commands(ring)), 'Reverse full turn clears both seams');
});

QUnit.test('Two.ArcSegment follows its radii at any resolution', function (assert) {
  var resolutions = [12, 13, 24, 25, Two.Resolution * 3];
  var sweeps = [Math.PI / 2, Math.PI, Math.PI * 1.5, Math.PI * 2, -Math.PI];
  assert.expect(resolutions.length * 2 + 1);

  function bezier(t, a, b, c, d) {
    var u = 1 - t;
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
  }

  // Largest distance between the curves of an arc segment and its closest radius
  function getDeviation(innerRadius, sweep, resolution) {
    var arc = new Two.ArcSegment(0, 0, innerRadius, 100, 0.3, 0.3 + sweep, resolution);
    arc._update();
    var result = 0;
    for (var i = 1; i < arc.vertices.length; i++) {
      var a = arc.vertices[i - 1];
      var b = arc.vertices[i];
      if (b.command !== Two.Commands.curve) {
        continue;
      }
      for (var t = 0; t <= 1; t += 0.05) {
        var x = bezier(t, a.x, a.x + a.controls.right.x, b.x + b.controls.left.x, b.x);
        var y = bezier(t, a.y, a.y + a.controls.right.y, b.y + b.controls.left.y, b.y);
        var radius = Math.sqrt(x * x + y * y);
        result = Math.max(
          result,
          Math.min(Math.abs(radius - innerRadius), Math.abs(radius - 100))
        );
      }
    }
    return result;
  }

  resolutions.forEach(function (resolution) {
    [0, 60].forEach(function (innerRadius) {
      var deviations = sweeps.map(function (sweep) {
        return getDeviation(innerRadius, sweep, resolution);
      });
      assert.ok(
        Math.max.apply(Math, deviations) < 0.5,
        'inner radius ' + innerRadius + ', resolution ' + resolution
      );
    });
  });

  var ring = new Two.ArcSegment(0, 0, 60, 100, 0, Math.PI, 9);
  assert.equal(
    ring.vertices
      .map(function (v) {
        return v.command;
      })
      .join(''),
    'MCCCCLCCL',
    'uses every vertex of an odd resolution'
  );
});

QUnit.test('Two.ArcSegment updates to the same shape as a new one', function (assert) {
  assert.expect(4);

  function getShape(arc) {
    arc._update();
    return {
      bounds: arc.getBoundingClientRect(true),
      vertices: arc.vertices.map(function (v) {
        return v.toObject();
      }),
    };
  }

  [0, 5].forEach(function (innerRadius) {
    [Math.PI / 2, Math.PI * 2].forEach(function (endAngle) {
      var arc = new Two.ArcSegment(
        0,
        0,
        innerRadius,
        10,
        0,
        endAngle === Math.PI / 2 ? Math.PI * 2 : Math.PI / 2
      );
      arc.endAngle = endAngle;
      assert.deepEqual(
        getShape(arc),
        getShape(new Two.ArcSegment(0, 0, innerRadius, 10, 0, endAngle)),
        'inner radius ' + innerRadius + ', changed to end at ' + endAngle
      );
    });
  });
});

QUnit.test('Two.Path.smooth assigns handles', function (assert) {
  assert.expect(5);

  var a0 = new Two.Anchor(0, 0);
  var a1 = new Two.Anchor(50, 100);
  var a2 = new Two.Anchor(100, 0);
  var path = new Two.Path([a0, a1, a2]);

  assert.strictEqual(
    path.automatic,
    true,
    'automatic defaults to true before smoothing'
  );

  path.smooth({ type: 'continuous' });

  assert.strictEqual(
    path.automatic,
    false,
    'smooth disables automatic plotting for manual control'
  );

  var middle = path.vertices[1];
  assert.ok(
    middle.controls.left.length() > 0,
    'left handle assigned on interior vertex'
  );
  assert.ok(
    middle.controls.right.length() > 0,
    'right handle assigned on interior vertex'
  );

  assert.strictEqual(
    middle.command,
    Two.Commands.curve,
    'middle vertex command converted to curve'
  );
});

QUnit.test('Two.Path.subdivide recomputes handles', function (assert) {
  assert.expect(5);

  var start = new Two.Anchor(0, 0);
  start.controls.right.set(50, 0);
  var end = new Two.Anchor(100, 0);
  end.controls.left.set(-50, 0);
  var path = new Two.Path([start, end]);

  path.subdivide(1);

  assert.strictEqual(path.vertices.length, 3, 'midpoint inserted');
  assert.ok(
    path.vertices[0].controls.right.length() > 0,
    'original start handle preserved after subdivision'
  );
  assert.ok(
    path.vertices[2].controls.left.length() > 0,
    'original end handle preserved after subdivision'
  );

  var mid = path.vertices[1];
  assert.strictEqual(
    mid.command,
    Two.Commands.curve,
    'midpoint inherits curve command'
  );
  assert.ok(
    mid.controls.left.length() > 0 && mid.controls.right.length() > 0,
    'midpoint handles computed from original curve'
  );
});

QUnit.test('Two.ArcSegment Object Conversion', function (assert) {
  assert.expect(11);

  // Create original arc segment
  var innerRadius = 5;
  var outerRadius = 10;
  var startAngle = 0;
  var endAngle = Math.PI / 2;
  var arcSegment = new Two.ArcSegment(
    0,
    0,
    innerRadius,
    outerRadius,
    startAngle,
    endAngle
  );
  arcSegment.fill = '#0000ff';
  arcSegment.stroke = '#ff00ff';
  arcSegment.linewidth = 3;
  arcSegment.id = 'my-arcSegment';

  // Convert to object
  var obj = arcSegment.toObject();

  // Test object has expected properties
  assert.equal(
    typeof obj,
    'object',
    'Two.ArcSegment.toObject creates an object'
  );
  assert.equal(
    obj.innerRadius,
    innerRadius,
    'Two.ArcSegment.toObject preserves innerRadius'
  );
  assert.equal(
    obj.outerRadius,
    outerRadius,
    'Two.ArcSegment.toObject preserves outerRadius'
  );
  assert.equal(
    obj.startAngle,
    startAngle,
    'Two.ArcSegment.toObject preserves startAngle'
  );
  assert.equal(
    obj.endAngle,
    endAngle,
    'Two.ArcSegment.toObject preserves endAngle'
  );
  assert.equal(obj.fill, '#0000ff', 'Two.ArcSegment.toObject preserves fill');
  assert.equal(obj.id, 'my-arcSegment', 'Two.ArcSegment.toObject preserves id');

  // Create new arc segment from object
  var newArcSegment = Two.ArcSegment.fromObject(obj);

  // Test new circle matches original
  assert.equal(
    newArcSegment.radius,
    arcSegment.radius,
    'Two.ArcSegment.fromObject preserves radius'
  );
  assert.equal(
    newArcSegment.fill,
    arcSegment.fill,
    'Two.ArcSegment.fromObject preserves fill'
  );
  assert.equal(
    newArcSegment.id,
    arcSegment.id,
    'Two.ArcSegment.fromObject preserves id'
  );

  // Test copy method
  var copiedArcSegment = new Two.ArcSegment().copy(arcSegment);
  assert.deepEqual(
    { ...copiedArcSegment.toObject(), id: arcSegment.id },
    arcSegment.toObject(),
    'Two.ArcSegment.copy creates identical arcSegment'
  );
});

QUnit.test('Two.Circle', function (assert) {
  assert.expect(Two.Circle.Properties.length * 4 + 2);

  var radius = 50;
  var properties = [radius];

  var path = new Two.Circle(0, 0, radius);
  assert.equal(path.vertices.length, 4, 'Amount of vertices set correctly.');

  for (var i = 0; i < Two.Circle.Properties.length; i++) {
    var prop = Two.Circle.Properties[i];
    assert.equal(
      path[prop],
      properties[i],
      'Can get property ' + prop + ' correctly.'
    );
    path[prop] = properties[i] * 2;
    assert.equal(
      path[prop],
      properties[i] * 2,
      'Can set property ' + prop + ' correctly.'
    );
    assert.equal(
      path['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
      true,
      'Set ' + prop + "'s property flag correctly."
    );
  }

  path._update();
  path.flagReset();

  for (var i = 0; i < Two.Circle.Properties.length; i++) {
    var prop = Two.Circle.Properties[i];
    assert.equal(
      path['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
      false,
      'Reset flag ' + prop + ' correctly.'
    );
  }

  path.closed = false;
  path._update();

  assert.equal(
    path.vertices[0].equals(path.vertices[path.vertices.length - 1]),
    true,
    'Circle has standardized vertex generation when shape is not closed'
  );
});

QUnit.test('Two.Circle Object Conversion', function (assert) {
  assert.expect(8);

  // Create original circle
  var circle = new Two.Circle(100, 100, 50);
  circle.fill = '#0000ff';
  circle.stroke = '#ff00ff';
  circle.linewidth = 3;
  circle.id = 'my-circle';

  // Convert to object
  var obj = circle.toObject();

  // Test object has expected properties
  assert.equal(typeof obj, 'object', 'Two.Circle.toObject creates an object');
  assert.equal(obj.radius, 50, 'Two.Circle.toObject preserves radius');
  assert.equal(obj.fill, '#0000ff', 'Two.Circle.toObject preserves fill');
  assert.equal(obj.id, 'my-circle', 'Two.Circle.toObject preserves id');

  // Create new circle from object
  var newCircle = Two.Circle.fromObject(obj);

  // Test new circle matches original
  assert.equal(
    newCircle.radius,
    circle.radius,
    'Two.Circle.fromObject preserves radius'
  );
  assert.equal(
    newCircle.fill,
    circle.fill,
    'Two.Circle.fromObject preserves fill'
  );
  assert.equal(newCircle.id, circle.id, 'Two.Circle.fromObject preserves id');

  // Test copy method
  var copiedCircle = new Two.Circle().copy(circle);
  assert.deepEqual(
    { ...copiedCircle.toObject(), id: circle.id },
    circle.toObject(),
    'Two.Circle.copy creates identical circle'
  );
});

QUnit.test('Two.Ellipse', function (assert) {
  assert.expect(Two.Ellipse.Properties.length * 4 + 2);

  var rx = 50;
  var ry = 75;
  var properties = [rx * 2, ry * 2];

  var path = new Two.Ellipse(0, 0, rx, ry);
  assert.equal(path.vertices.length, 4, 'Amount of vertices set correctly.');

  for (var i = 0; i < Two.Ellipse.Properties.length; i++) {
    var prop = Two.Ellipse.Properties[i];
    assert.equal(
      path[prop],
      properties[i],
      'Can get property ' + prop + ' correctly.'
    );
    path[prop] = properties[i] * 2;
    assert.equal(
      path[prop],
      properties[i] * 2,
      'Can set property ' + prop + ' correctly.'
    );
    assert.equal(
      path['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
      true,
      'Set ' + prop + "'s property flag correctly."
    );
  }

  path._update();
  path.flagReset();

  for (var i = 0; i < Two.Ellipse.Properties.length; i++) {
    var prop = Two.Ellipse.Properties[i];
    assert.equal(
      path['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
      false,
      'Reset flag ' + prop + ' correctly.'
    );
  }

  path.closed = false;
  path._update();

  assert.equal(
    path.vertices[0].equals(path.vertices[path.vertices.length - 1]),
    true,
    'Ellipse has standardized vertex generation when shape is not closed'
  );
});

QUnit.test('Two.Ellipse Object Conversion', function (assert) {
  assert.expect(9);

  // Create original ellipse
  var ellipse = new Two.Ellipse(100, 100, 50, 75);
  ellipse.fill = '#0000ff';
  ellipse.stroke = '#ff00ff';
  ellipse.linewidth = 3;
  ellipse.id = 'my-ellipse';

  // Convert to object
  var obj = ellipse.toObject();

  // Test object has expected properties
  assert.equal(typeof obj, 'object', 'Two.Ellipse.toObject creates an object');
  assert.equal(obj.width, 100, 'Two.Ellipse.toObject preserves width');
  assert.equal(obj.height, 150, 'Two.Ellipse.toObject preserves height');
  assert.equal(obj.fill, '#0000ff', 'Two.Ellipse.toObject preserves fill');
  assert.equal(obj.id, 'my-ellipse', 'Two.Ellipse.toObject preserves id');

  // Create new ellipse from object
  var newEllipse = Two.Ellipse.fromObject(obj);

  // Test new ellipse matches original
  assert.equal(
    newEllipse.width,
    ellipse.width,
    'Two.Ellipse.fromObject preserves width'
  );
  assert.equal(
    newEllipse.height,
    ellipse.height,
    'Two.Ellipse.fromObject preserves height'
  );
  assert.equal(
    newEllipse.fill,
    ellipse.fill,
    'Two.Ellipse.fromObject preserves fill'
  );

  // Test copy method
  var copiedEllipse = new Two.Ellipse().copy(ellipse);
  assert.deepEqual(
    { ...copiedEllipse.toObject(), id: ellipse.id },
    ellipse.toObject(),
    'Two.Ellipse.copy creates identical ellipse'
  );
});

QUnit.test('Two.Polygon', function (assert) {
  assert.expect(Two.Polygon.Properties.length * 4 + 1);

  var radius = 50;
  var sides = 5;
  var properties = [radius * 2, radius * 2, sides];

  var path = new Two.Polygon(0, 0, radius, sides);

  for (var i = 0; i < Two.Polygon.Properties.length; i++) {
    var prop = Two.Polygon.Properties[i];
    assert.equal(
      path[prop],
      properties[i],
      'Can get property ' + prop + ' correctly.'
    );
    path[prop] = properties[i] * 2;
    assert.equal(
      path[prop],
      properties[i] * 2,
      'Can set property ' + prop + ' correctly.'
    );
    assert.equal(
      path['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
      true,
      'Set ' + prop + "'s property flag correctly."
    );
  }

  path._update();
  path.flagReset();

  for (var i = 0; i < Two.Polygon.Properties.length; i++) {
    var prop = Two.Polygon.Properties[i];
    assert.equal(
      path['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
      false,
      'Reset flag ' + prop + ' correctly.'
    );
  }

  path.closed = false;
  path._update();

  assert.equal(
    path.vertices[0].equals(path.vertices[path.vertices.length - 1]),
    true,
    'Polygon has standardized vertex generation when shape is not closed'
  );
});

QUnit.test('Two.Polygon Object Conversion', function (assert) {
  assert.expect(9);

  // Create original polygon
  var polygon = new Two.Polygon(100, 100, 50, 5);
  polygon.fill = '#0000ff';
  polygon.stroke = '#ff00ff';
  polygon.linewidth = 3;
  polygon.id = 'my-polygon';

  // Convert to object
  var obj = polygon.toObject();

  // Test object has expected properties
  assert.equal(typeof obj, 'object', 'Two.Polygon.toObject creates an object');
  assert.equal(obj.width, 100, 'Two.Polygon.toObject preserves width');
  assert.equal(obj.height, 100, 'Two.Polygon.toObject preserves height');
  assert.equal(obj.sides, 5, 'Two.Polygon.toObject preserves sides');
  assert.equal(obj.fill, '#0000ff', 'Two.Polygon.toObject preserves fill');
  assert.equal(obj.id, 'my-polygon', 'Two.Polygon.toObject preserves id');

  // Create new polygon from object
  var newPolygon = Two.Polygon.fromObject(obj);

  // Test new polygon matches original
  assert.equal(
    newPolygon.width,
    polygon.width,
    'Two.Polygon.fromObject preserves width'
  );
  assert.equal(
    newPolygon.sides,
    polygon.sides,
    'Two.Polygon.fromObject preserves sides'
  );

  // Test copy method
  var copiedPolygon = new Two.Polygon().copy(polygon);
  assert.deepEqual(
    { ...copiedPolygon.toObject(), id: polygon.id },
    polygon.toObject(),
    'Two.Polygon.copy creates identical polygon'
  );
});

QUnit.test('Two.Rectangle', function (assert) {
  assert.expect(Two.Rectangle.Properties.length * 4 + 1);

  var width = 50;
  var height = 75;
  var origin = '{"x":0,"y":0}';
  var properties = [width, height, origin];

  var path = new Two.Rectangle(0, 0, width, height);

  for (var i = 0; i < Two.Rectangle.Properties.length; i++) {
    var prop = Two.Rectangle.Properties[i];
    var isOrigin = i === 2;
    assert.equal(
      isOrigin ? JSON.stringify(path[prop].toObject()) : path[prop],
      properties[i],
      'Can get property ' + prop + ' correctly.'
    );
    if (isOrigin) {
      path[prop].set(50, 50);
      assert.equal(
        JSON.stringify(path[prop].toObject()),
        '{"x":50,"y":50}',
        'Can set property ' + prop + ' correctly.'
      );
    } else {
      path[prop] = properties[i] * 2;
      assert.equal(
        path[prop],
        properties[i] * 2,
        'Can set property ' + prop + ' correctly.'
      );
    }
    if (isOrigin) {
      console.log(path._flagVertices);
      assert.equal(
        path['_flagVertices'],
        true,
        'Set ' + prop + "'s property flag correctly."
      );
    } else {
      assert.equal(
        path['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
        true,
        'Set ' + prop + "'s property flag correctly."
      );
    }
  }

  path._update();
  path.flagReset();

  for (var i = 0; i < Two.Rectangle.Properties.length; i++) {
    var prop = Two.Rectangle.Properties[i];
    var isOrigin = i === 2;
    if (isOrigin) {
      assert.equal(
        path['_flagVertices'],
        false,
        'Reset flag ' + prop + ' correctly.'
      );
    } else {
      assert.equal(
        path['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
        false,
        'Reset flag ' + prop + ' correctly.'
      );
    }
  }

  path.closed = false;
  path._update();

  assert.equal(
    path.vertices[0].equals(path.vertices[path.vertices.length - 1]),
    true,
    'Rectangle has standardized vertex generation when shape is not closed'
  );
});

QUnit.test('Two.Rectangle Object Conversion', function (assert) {
  assert.expect(9);

  // Create original rectangle
  var rectangle = new Two.Rectangle(100, 100, 50, 75);
  rectangle.fill = '#0000ff';
  rectangle.stroke = '#ff00ff';
  rectangle.linewidth = 3;
  rectangle.id = 'my-rectangle';

  // Convert to object
  var obj = rectangle.toObject();

  // Test object has expected properties
  assert.equal(
    typeof obj,
    'object',
    'Two.Rectangle.toObject creates an object'
  );
  assert.equal(obj.width, 50, 'Two.Rectangle.toObject preserves width');
  assert.equal(obj.height, 75, 'Two.Rectangle.toObject preserves height');
  assert.equal(obj.fill, '#0000ff', 'Two.Rectangle.toObject preserves fill');
  assert.equal(obj.id, 'my-rectangle', 'Two.Rectangle.toObject preserves id');

  // Create new rectangle from object
  var newRectangle = Two.Rectangle.fromObject(obj);

  // Test new rectangle matches original
  assert.equal(
    newRectangle.width,
    rectangle.width,
    'Two.Rectangle.fromObject preserves width'
  );
  assert.equal(
    newRectangle.height,
    rectangle.height,
    'Two.Rectangle.fromObject preserves height'
  );
  assert.equal(
    newRectangle.fill,
    rectangle.fill,
    'Two.Rectangle.fromObject preserves fill'
  );

  // Test copy method
  var copiedRectangle = new Two.Rectangle().copy(rectangle);
  copiedRectangle._update();
  assert.deepEqual(
    { ...copiedRectangle.toObject(), id: rectangle.id },
    rectangle.toObject(),
    'Two.Rectangle.copy creates identical rectangle'
  );
});

QUnit.test('Two.RoundedRectangle', function (assert) {
  assert.expect(Two.RoundedRectangle.Properties.length * 4 + 3);

  var width = 50;
  var height = 75;
  var radius = 8;
  var properties = [width, height, radius];

  var path = new Two.RoundedRectangle(0, 0, width, height, radius);

  for (var i = 0; i < Two.RoundedRectangle.Properties.length; i++) {
    var prop = Two.RoundedRectangle.Properties[i];
    assert.equal(
      path[prop],
      properties[i],
      'Can get property ' + prop + ' correctly.'
    );
    path[prop] = properties[i] * 2;
    assert.equal(
      path[prop],
      properties[i] * 2,
      'Can set property ' + prop + ' correctly.'
    );
    assert.equal(
      path['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
      true,
      'Set ' + prop + "'s property flag correctly."
    );
  }

  radius = new Two.Anchor(4, 6);
  path.radius = radius.clone();
  assert.equal(
    radius.equals(path.radius),
    true,
    'Can get and set radius as a vector correctly.'
  );

  path._update();
  path.flagReset();

  for (var i = 0; i < Two.RoundedRectangle.Properties.length; i++) {
    var prop = Two.RoundedRectangle.Properties[i];
    assert.equal(
      path['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
      false,
      'Reset flag ' + prop + ' correctly.'
    );
  }

  assert.equal(path._flagRadius, false, 'Reset flag radius correctly.');

  path.closed = false;
  path._update();

  assert.equal(
    path.vertices[0].equals(path.vertices[path.vertices.length - 1]),
    true,
    'RoundedRectangle has standardized vertex generation when shape is not closed'
  );
});

QUnit.test('Two.RoundedRectangle Object Conversion', function (assert) {
  assert.expect(10);

  // Create original rounded rectangle
  var roundedRect = new Two.RoundedRectangle(100, 100, 50, 75, 8);
  roundedRect.fill = '#0000ff';
  roundedRect.stroke = '#ff00ff';
  roundedRect.linewidth = 3;
  roundedRect.id = 'my-rounded-rect';

  // Convert to object
  var obj = roundedRect.toObject();

  // Test object has expected properties
  assert.equal(
    typeof obj,
    'object',
    'Two.RoundedRectangle.toObject creates an object'
  );
  assert.equal(obj.width, 50, 'Two.RoundedRectangle.toObject preserves width');
  assert.equal(
    obj.height,
    75,
    'Two.RoundedRectangle.toObject preserves height'
  );
  assert.equal(obj.radius, 8, 'Two.RoundedRectangle.toObject preserves radius');
  assert.equal(
    obj.fill,
    '#0000ff',
    'Two.RoundedRectangle.toObject preserves fill'
  );
  assert.equal(
    obj.id,
    'my-rounded-rect',
    'Two.RoundedRectangle.toObject preserves id'
  );

  // Create new rounded rectangle from object
  var newRoundedRect = Two.RoundedRectangle.fromObject(obj);

  // Test new rounded rectangle matches original
  assert.equal(
    newRoundedRect.width,
    roundedRect.width,
    'Two.RoundedRectangle.fromObject preserves width'
  );
  assert.equal(
    newRoundedRect.height,
    roundedRect.height,
    'Two.RoundedRectangle.fromObject preserves height'
  );
  assert.equal(
    newRoundedRect.radius,
    roundedRect.radius,
    'Two.RoundedRectangle.fromObject preserves radius'
  );

  // Test copy method
  var copiedRoundedRect = new Two.RoundedRectangle().copy(roundedRect);
  assert.deepEqual(
    { ...copiedRoundedRect.toObject(), id: roundedRect.id },
    roundedRect.toObject(),
    'Two.RoundedRectangle.copy creates identical rounded rectangle'
  );
});

QUnit.test(
  'Two.RoundedRectangle Vector Radius Construction',
  function (assert) {
    assert.expect(6);

    var width = 100;
    var height = 80;
    var rx = 10;
    var ry = 15;
    var vectorRadius = new Two.Vector(rx, ry);

    var rect = new Two.RoundedRectangle(0, 0, width, height, vectorRadius);

    assert.equal(rect.width, width, 'Width set correctly with Vector radius');
    assert.equal(
      rect.height,
      height,
      'Height set correctly with Vector radius'
    );
    assert.equal(
      rect.radius instanceof Two.Vector,
      true,
      'Radius is Vector instance'
    );
    assert.equal(rect.radius.x, rx, 'Vector radius x value set correctly');
    assert.equal(rect.radius.y, ry, 'Vector radius y value set correctly');

    rect._update();

    var expectedX1 = width / 2 - rx;
    var expectedY1 = -height / 2;
    assert.equal(
      rect.vertices[1].x === expectedX1 && rect.vertices[1].y === expectedY1,
      true,
      'Vertices calculated correctly with Vector radius'
    );
  }
);

QUnit.test('Two.Star', function (assert) {
  assert.expect(Two.Star.Properties.length * 4 + 1);

  var innerRadius = 50;
  var outerRadius = 75;
  var sides = 5;
  var properties = [innerRadius, outerRadius, sides];

  var path = new Two.Star(0, 0, innerRadius, outerRadius, sides);

  for (var i = 0; i < Two.Star.Properties.length; i++) {
    var prop = Two.Star.Properties[i];
    assert.equal(
      path[prop],
      properties[i],
      'Can get property ' + prop + ' correctly.'
    );
    path[prop] = properties[i] * 2;
    assert.equal(
      path[prop],
      properties[i] * 2,
      'Can set property ' + prop + ' correctly.'
    );
    assert.equal(
      path['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
      true,
      'Set ' + prop + "'s property flag correctly."
    );
  }

  path._update();
  path.flagReset();

  for (var i = 0; i < Two.Star.Properties.length; i++) {
    var prop = Two.Star.Properties[i];
    assert.equal(
      path['_flag' + prop.charAt(0).toUpperCase() + prop.slice(1)],
      false,
      'Reset flag ' + prop + ' correctly.'
    );
  }

  path.closed = false;
  path._update();

  assert.equal(
    path.vertices[0].equals(path.vertices[path.vertices.length - 1]),
    true,
    'Star has standardized vertex generation when shape is not closed'
  );
});

QUnit.test('Two.Star Object Conversion', function (assert) {
  assert.expect(10);

  // Create original star
  var star = new Two.Star(100, 100, 50, 75, 5);
  star.fill = '#0000ff';
  star.stroke = '#ff00ff';
  star.linewidth = 3;
  star.id = 'my-star';

  // Convert to object
  var obj = star.toObject();

  // Test object has expected properties
  assert.equal(typeof obj, 'object', 'Two.Star.toObject creates an object');
  assert.equal(obj.innerRadius, 50, 'Two.Star.toObject preserves innerRadius');
  assert.equal(obj.outerRadius, 75, 'Two.Star.toObject preserves outerRadius');
  assert.equal(obj.sides, 5, 'Two.Star.toObject preserves sides');
  assert.equal(obj.fill, '#0000ff', 'Two.Star.toObject preserves fill');
  assert.equal(obj.id, 'my-star', 'Two.Star.toObject preserves id');

  // Create new star from object
  var newStar = Two.Star.fromObject(obj);

  // Test new star matches original
  assert.equal(
    newStar.innerRadius,
    star.innerRadius,
    'Two.Star.fromObject preserves innerRadius'
  );
  assert.equal(
    newStar.outerRadius,
    star.outerRadius,
    'Two.Star.fromObject preserves outerRadius'
  );
  assert.equal(
    newStar.sides,
    star.sides,
    'Two.Star.fromObject preserves sides'
  );

  // Test copy method
  var copiedStar = new Two.Star().copy(star);
  assert.deepEqual(
    { ...copiedStar.toObject(), id: star.id },
    star.toObject(),
    'Two.Star.copy creates identical star'
  );
});
