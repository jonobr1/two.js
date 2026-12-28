/**
 * Tests Two.js Core Classes Functionality:
 * + Two.Utils ( Underscore Methods )
 * + Two.Events
 * + Two.Vector
 * + Two.Matrix
 * + Two.Collection
 * + Two.Shape
 * + Two.Registry
 * + Two.Texture
 * + Two
 */

QUnit.module('Core');

QUnit.test('Two.Events', function (assert) {
  assert.expect(1);

  var item = new Two.Events();

  item.bind('change', function (message) {
    assert.equal(message, 'hello', 'Bound Two.Events successfully.');
  });
  item.trigger('change', 'hello');
  item.unbind('change');
  item.trigger('change');
});

QUnit.test('Two.Events listen and ignore', function (assert) {
  assert.expect(10);

  var source = new Two.Events();
  var listener = new Two.Events();
  var calls = [];
  var handler = function (value) {
    calls.push({ scope: this, value: value });
  };
  var other = function () {};

  var result;
  try {
    result = listener.listen(source, 'change', handler);
    assert.ok(true, 'Two.Events.listen does not throw.');
  } catch (error) {
    assert.ok(false, 'Two.Events.listen does not throw: ' + error.message);
  }
  assert.equal(result, listener, 'Two.Events.listen returns the listener.');

  source.trigger('change', 1);
  assert.equal(calls.length, 1, 'Two.Events.listen subscribes the handler.');
  assert.equal(
    calls[0] && calls[0].scope,
    listener,
    'Two.Events.listen calls the handler with the listener as scope.'
  );

  // Removing a different handler must keep the listen wrapper intact.
  source.bind('change', other);
  source.unbind('change', other);
  source.trigger('change', 2);
  assert.equal(
    calls[1] && calls[1].scope,
    listener,
    'Removing a different handler keeps the listen scope.'
  );
  assert.equal(
    calls[1] && calls[1].value,
    2,
    'Removing a different handler keeps passing arguments.'
  );

  listener.ignore(source, 'change', handler);
  source.trigger('change', 3);
  assert.equal(calls.length, 2, 'Two.Events.ignore removes the listen wrapper.');

  var collection = new Two.Collection();
  var collectionCalls = [];
  var collectionHandler = function () {
    collectionCalls.push(this);
  };

  collection.listen(source, 'update', collectionHandler);
  source.trigger('update');
  assert.equal(
    collectionCalls.length,
    1,
    'Two.Collection.listen subscribes the handler.'
  );
  assert.equal(
    collectionCalls[0],
    collection,
    'Two.Collection.listen calls the handler with the collection as scope.'
  );

  collection.ignore(source, 'update', collectionHandler);
  source.trigger('update');
  assert.equal(
    collectionCalls.length,
    1,
    'Two.Collection.ignore removes the listen wrapper.'
  );
});

QUnit.test('Two.Vector', function (assert) {
  assert.expect(48);

  var vector = new Two.Anchor();

  assert.equal(vector.x, 0, 'x property defaults to 0.');
  assert.equal(vector.y, 0, 'y property defaults to 0.');

  vector.x = 5;
  vector.y = 5;

  assert.equal(vector.x, 5, 'x property can be set properly.');
  assert.equal(vector.y, 5, 'y property can be set properly.');

  vector.set(10, 10);
  assert.equal(vector.x, 10, 'Two.Vector.set applies x value properly.');
  assert.equal(vector.y, 10, 'Two.Vector.set applies y value properly.');

  vector.copy({ x: 20, y: 20 });
  assert.equal(vector.x, 20, 'Two.Vector.copy applies x value properly.');
  assert.equal(vector.y, 20, 'Two.Vector.copy applies y value properly.');

  vector.clear();
  assert.equal(vector.x, 0, 'Two.Vector.clear applies x value properly.');
  assert.equal(vector.y, 0, 'Two.Vector.clear applies y value properly.');

  vector.set(10, 10);
  var clone = vector.clone();
  assert.ok(
    clone instanceof Two.Vector,
    'Two.Vector.clone returns an instance of Two.Vector.'
  );
  assert.equal(clone.x, vector.x, 'Two.Vector.clone applies x value properly.');
  assert.equal(clone.y, vector.y, 'Two.Vector.clone applies y value properly.');

  vector.add({ x: 5, y: 5 });
  assert.equal(vector.x, 15, 'Two.Vector.add applies x value properly.');
  assert.equal(vector.y, 15, 'Two.Vector.add applies y value properly.');

  vector.addSelf({ x: 5, y: 5 });
  assert.equal(vector.x, 20, 'Two.Vector.addSelf applies x value properly.');
  assert.equal(vector.y, 20, 'Two.Vector.addSelf applies y value properly.');

  vector.sub({ x: 15, y: 15 });
  assert.equal(vector.x, 5, 'Two.Vector.sub applies x value properly.');
  assert.equal(vector.y, 5, 'Two.Vector.sub applies y value properly.');

  vector.subSelf({ x: 5, y: 5 });
  assert.equal(vector.x, 0, 'Two.Vector.subSelf applies x value properly.');
  assert.equal(vector.y, 0, 'Two.Vector.subSelf applies y value properly.');

  vector.set(2.5, 2.5);
  vector.multiplySelf({ x: 2, y: 2 });
  assert.equal(
    vector.x,
    5,
    'Two.Vector.multiplySelf applies x value properly.'
  );
  assert.equal(
    vector.y,
    5,
    'Two.Vector.multiplySelf applies y value properly.'
  );

  vector.multiplyScalar(2);
  assert.equal(
    vector.x,
    10,
    'Two.Vector.multiplyScalar applies x value properly.'
  );
  assert.equal(
    vector.y,
    10,
    'Two.Vector.multiplyScalar applies y value properly.'
  );

  vector.divideScalar(2);
  assert.equal(
    vector.x,
    5,
    'Two.Vector.divideScalar applies x value properly.'
  );
  assert.equal(
    vector.y,
    5,
    'Two.Vector.divideScalar applies y value properly.'
  );

  vector.divideScalar();
  assert.equal(
    vector.x,
    5,
    'Two.Vector.divideScalar applies x value properly.'
  );
  assert.equal(
    vector.y,
    5,
    'Two.Vector.divideScalar applies y value properly.'
  );

  vector.set(1, -1);
  vector.negate();
  assert.equal(vector.x, -1, 'Two.Vector.negate applies x value properly.');
  assert.equal(vector.y, 1, 'Two.Vector.negate applies y value properly.');

  assert.equal(
    vector.dot({ x: 5, y: 5 }),
    0,
    'Two.Vector.dot returns correct result.'
  );

  vector.set(5, 5);
  assert.equal(
    vector.lengthSquared(),
    50,
    'Two.Vector.lengthSquared returns correct result.'
  );
  assert.equal(
    vector.length(),
    Math.sqrt(50),
    'Two.Vector.length returns correct result.'
  );

  vector.normalize();
  assert.equal(
    vector.x,
    5 / Math.sqrt(50),
    'Two.Vector.normalize applies x value properly.'
  );
  assert.equal(
    vector.y,
    5 / Math.sqrt(50),
    'Two.Vector.normalize applies y value properly.'
  );

  vector.set(0, 0);
  clone.set(5, 5);
  assert.equal(
    vector.distanceToSquared(clone),
    50,
    'Two.Vector.distanceToSquared returns correct result.'
  );
  assert.equal(
    vector.distanceTo(clone),
    Math.sqrt(50),
    'Two.Vector.distanceTo, returns correct result.'
  );

  vector.set(1, 1).setLength(5);
  assert.equal(
    vector.x,
    5 / Math.sqrt(2),
    'Two.Vector.setLength applies x value properly.'
  );
  assert.equal(
    vector.y,
    5 / Math.sqrt(2),
    'Two.Vector.setLength applies x value properly.'
  );

  vector.set(1, 1);
  assert.equal(
    vector.equals({ x: 1, y: 1 }),
    true,
    'Two.Vector.equals returns correct result.'
  );

  vector.lerp({ x: 5, y: 5 }, 0.5);
  assert.equal(
    vector.x,
    (5 - 1) * 0.5 + 1,
    'Two.Vector.lerp applies x value properly.'
  );
  assert.equal(
    vector.y,
    (5 - 1) * 0.5 + 1,
    'Two.Vector.lerp applies y value properly.'
  );

  vector.clear();
  assert.equal(
    vector.isZero(),
    true,
    'Two.Vector.isZero returns correct result.'
  );

  vector.set(9, 3);
  vector.rotate(Math.PI / 2);
  assert.equal(
    vector.equals({ x: -2.9999999999999996, y: 9 }),
    true,
    'Two.Vector.rotate applies x, y properly.'
  );
  vector.rotate(Math.PI / 2);
  assert.equal(
    vector.equals({ x: -9, y: -2.999999999999999 }),
    true,
    'Two.Vector.rotate applies x, y properly.'
  );
  vector.rotate(Math.PI / 2);
  assert.equal(
    vector.equals({ x: 2.9999999999999987, y: -9 }),
    true,
    'Two.Vector.rotate applies x, y properly.'
  );
  vector.rotate(Math.PI / 2);
  assert.equal(
    vector.equals({ x: 9, y: 2.9999999999999982 }),
    true,
    'Two.Vector.rotate applies x, y properly.'
  );
});

QUnit.test('Bound Two.Vector', function (assert) {
  assert.expect(45);

  var vector = new Two.Anchor();
  vector.bind(Two.Events.Types.change, function () {});

  assert.equal(vector._bound, true, 'Vector is bound.');
  assert.equal(vector.x, 0, 'x property defaults to 0.');
  assert.equal(vector.y, 0, 'y property defaults to 0.');

  vector.x = 5;
  vector.y = 5;

  assert.equal(vector.x, 5, 'x property can be set properly.');
  assert.equal(vector.y, 5, 'y property can be set properly.');

  vector.set(10, 10);
  assert.equal(vector.x, 10, 'Two.Vector.set applies x value properly.');
  assert.equal(vector.y, 10, 'Two.Vector.set applies y value properly.');

  vector.copy({ x: 20, y: 20 });
  assert.equal(vector.x, 20, 'Two.Vector.copy applies x value properly.');
  assert.equal(vector.y, 20, 'Two.Vector.copy applies y value properly.');

  vector.clear();
  assert.equal(vector.x, 0, 'Two.Vector.clear applies x value properly.');
  assert.equal(vector.y, 0, 'Two.Vector.clear applies y value properly.');

  vector.set(10, 10);
  var clone = vector.clone();
  assert.ok(
    clone instanceof Two.Vector,
    'Two.Vector.clone returns an instance of Two.Vector.'
  );
  assert.equal(clone.x, vector.x, 'Two.Vector.clone applies x value properly.');
  assert.equal(clone.y, vector.y, 'Two.Vector.clone applies y value properly.');

  vector.add({ x: 5, y: 5 });
  assert.equal(vector.x, 15, 'Two.Vector.add applies x value properly.');
  assert.equal(vector.y, 15, 'Two.Vector.add applies y value properly.');

  vector.addSelf({ x: 5, y: 5 });
  assert.equal(vector.x, 20, 'Two.Vector.addSelf applies x value properly.');
  assert.equal(vector.y, 20, 'Two.Vector.addSelf applies y value properly.');

  vector.sub({ x: 15, y: 15 });
  assert.equal(vector.x, 5, 'Two.Vector.sub applies x value properly.');
  assert.equal(vector.y, 5, 'Two.Vector.sub applies y value properly.');

  vector.subSelf({ x: 5, y: 5 });
  assert.equal(vector.x, 0, 'Two.Vector.subSelf applies x value properly.');
  assert.equal(vector.y, 0, 'Two.Vector.subSelf applies y value properly.');

  vector.set(2.5, 2.5);
  vector.multiplySelf({ x: 2, y: 2 });
  assert.equal(
    vector.x,
    5,
    'Two.Vector.multiplySelf applies x value properly.'
  );
  assert.equal(
    vector.y,
    5,
    'Two.Vector.multiplySelf applies y value properly.'
  );

  vector.multiplyScalar(2);
  assert.equal(
    vector.x,
    10,
    'Two.Vector.multiplyScalar applies x value properly.'
  );
  assert.equal(
    vector.y,
    10,
    'Two.Vector.multiplyScalar applies y value properly.'
  );

  vector.divideScalar(2);
  assert.equal(
    vector.x,
    5,
    'Two.Vector.divideScalar applies x value properly.'
  );
  assert.equal(
    vector.y,
    5,
    'Two.Vector.divideScalar applies y value properly.'
  );

  vector.divideScalar();
  assert.equal(
    vector.x,
    5,
    'Two.Vector.divideScalar applies x value properly.'
  );
  assert.equal(
    vector.y,
    5,
    'Two.Vector.divideScalar applies y value properly.'
  );

  vector.set(1, -1);
  vector.negate();
  assert.equal(vector.x, -1, 'Two.Vector.negate applies x value properly.');
  assert.equal(vector.y, 1, 'Two.Vector.negate applies y value properly.');

  assert.equal(
    vector.dot({ x: 5, y: 5 }),
    0,
    'Two.Vector.dot returns correct result.'
  );

  vector.set(5, 5);
  assert.equal(
    vector.lengthSquared(),
    50,
    'Two.Vector.lengthSquared returns correct result.'
  );
  assert.equal(
    vector.length(),
    Math.sqrt(50),
    'Two.Vector.length returns correct result.'
  );

  vector.normalize();
  assert.equal(
    vector.x,
    5 / Math.sqrt(50),
    'Two.Vector.normalize applies x value properly.'
  );
  assert.equal(
    vector.y,
    5 / Math.sqrt(50),
    'Two.Vector.normalize applies y value properly.'
  );

  vector.set(0, 0);
  clone.set(5, 5);
  assert.equal(
    vector.distanceToSquared(clone),
    50,
    'Two.Vector.distanceToSquared returns correct result.'
  );
  assert.equal(
    vector.distanceTo(clone),
    Math.sqrt(50),
    'Two.Vector.distanceTo, returns correct result.'
  );

  vector.set(1, 1).setLength(5);
  assert.equal(
    vector.x,
    5 / Math.sqrt(2),
    'Two.Vector.setLength applies x value properly.'
  );
  assert.equal(
    vector.y,
    5 / Math.sqrt(2),
    'Two.Vector.setLength applies x value properly.'
  );

  vector.set(1, 1);
  assert.equal(
    vector.equals({ x: 1, y: 1 }),
    true,
    'Two.Vector.equals returns correct result.'
  );

  vector.lerp({ x: 5, y: 5 }, 0.5);
  assert.equal(
    vector.x,
    (5 - 1) * 0.5 + 1,
    'Two.Vector.lerp applies x value properly.'
  );
  assert.equal(
    vector.y,
    (5 - 1) * 0.5 + 1,
    'Two.Vector.lerp applies y value properly.'
  );

  vector.clear();
  assert.equal(
    vector.isZero(),
    true,
    'Two.Vector.isZero returns correct result.'
  );
});

QUnit.test('Two.Matrix', function (assert) {
  assert.expect(12);

  var matrix = new Two.Matrix();
  var check = true;

  matrix.set(0, 0, 0, 0, 0, 0, 0, 0, 0);

  for (var i = 0; i < matrix.elements.length; i++) {
    var el = matrix.elements[i];
    if (el !== 0) {
      check = false;
      break;
    }
  }

  assert.equal(check, true, 'Two.Matrix.set applies elements properly.');

  matrix.identity();
  var identity = [1, 0, 0, 0, 1, 0, 0, 0, 1];

  check = true;

  for (var i = 0; i < matrix.elements.length; i++) {
    var a = matrix.elements[i];
    var b = identity[i];
    if (a !== b) {
      check = false;
      break;
    }
  }

  assert.equal(check, true, 'Two.Matrix.identity applies elements properly.');

  matrix.set(1, 2, 3, 4, 5, 6, 7, 8, 9);
  matrix.multiply(9, 8, 7, 6, 5, 4, 3, 2, 1);

  var result = [30, 24, 18, 84, 69, 54, 138, 114, 90];

  check = true;

  for (var i = 0; i < matrix.elements.length; i++) {
    var a = matrix.elements[i];
    var b = result[i];
    if (a !== b) {
      check = false;
      break;
    }
  }

  assert.equal(
    check,
    true,
    'Two.Matrix.multiply applies elements properly when multiplied by another matrix.'
  );

  matrix.set(1, 2, 3, 4, 5, 6, 7, 8, 9);
  var vector = matrix.multiply(9, 8, 7);

  result = [46, 118, 190];

  assert.deepEqual(
    vector,
    result,
    'Two.Matrix.multiply applies elements properly when multipled by a vector.'
  );

  matrix.set(1, 1, 1, 1, 1, 1, 1, 1, 1);
  matrix.multiply(9);

  check = true;

  for (var i = 0; i < matrix.elements.length; i++) {
    var el = matrix.elements[i];
    if (el !== 9) {
      check = false;
      break;
    }
  }

  assert.equal(
    check,
    true,
    'Two.Matrix.multiply applies elements properly when multiplied by a scalar.'
  );

  matrix.set(1, 2, 3, 4, 5, 6, 7, 8, 9);

  assert.deepEqual(
    matrix.toTransformArray(),
    [1, 4, 2, 5, 3, 6],
    'Two.Matrix.toTransformArray returns correct result for 6 digit transformation.'
  );
  assert.deepEqual(
    matrix.toTransformArray(true),
    [1, 4, 7, 2, 5, 8, 3, 6, 9],
    'Two.Matrix.toTransformArray returns correct result for 9 digit transformation.'
  );
  assert.deepEqual(
    matrix.toArray(),
    [1, 2, 3, 4, 5, 6],
    'Two.Matrix.toArray returns correct result for 6 digit transformation.'
  );
  assert.deepEqual(
    matrix.toArray(true),
    [1, 2, 3, 4, 5, 6, 7, 8, 9],
    'Two.Matrix.toArray returns correct result for 9 digit transformation.'
  );
  assert.equal(
    matrix.toString(),
    '1 4 2 5 3 6',
    'Two.Matrix.toString returns correct result for 6 digit transformation.'
  );

  var clone = matrix.clone();
  assert.ok(
    clone instanceof Two.Matrix,
    'Two.Matrix.clone returns instance of Two.Matrix.'
  );
  assert.deepEqual(
    clone.elements,
    matrix.elements,
    'Two.Matrix.clone applies elements properly.'
  );
});

QUnit.test('Two.Collection', function (assert) {
  assert.expect(19);

  var poly = new Two.Path([new Two.Anchor(0, 0)]);
  var vector = new Two.Anchor(150, 150);
  var vertices = poly.vertices;
  var removed;

  assert.equal(
    vertices instanceof Two.Collection,
    true,
    'Polyon.vertices is an instance of Two.Collection'
  );

  assert.equal(
    vertices[0].equals(new Two.Anchor(0, 0)),
    true,
    'Two.Collection created with correct items'
  );

  vertices.push(vector);
  assert.equal(
    vertices.length,
    2,
    'Two.Collection.push added one item to the end of vertices collection'
  );

  removed = vertices.pop();
  assert.equal(
    vertices.length,
    1,
    'Two.Collection.pop removed one item from the end of the vertices collection'
  );
  assert.equal(
    removed.equals(vector),
    true,
    'Two.Collection.push removed the correct item'
  );

  // Clear removed to reuse
  removed = null;

  vertices.unshift(vector);
  assert.equal(
    vertices.length,
    2,
    'Two.Collection.unshift added one item to the front of the vertices collection'
  );

  removed = vertices.shift();
  assert.equal(
    vertices.length,
    1,
    'Two.Collection.shift removed one item from the front of the vertices collection'
  );
  assert.equal(
    removed.equals(vector),
    true,
    'Two.Collection.shift removed the correct item'
  );

  // Clear removed to reuse
  removed = null;

  vertices.push(
    new Two.Anchor(1, 1),
    new Two.Anchor(2, 2),
    new Two.Anchor(3, 3),
    new Two.Anchor(4, 4)
  );

  assert.equal(
    vertices.length,
    5,
    'Two.Collection.push adds several items to the end of vertices collection'
  );

  removed = vertices.splice(2, 1, vector);
  assert.equal(
    vertices.length,
    5,
    'Two.Collection.splice adds and removes items from the vertices collection'
  );
  assert.equal(
    removed[0].equals(new Two.Anchor(2, 2)),
    true,
    'Two.Collection.splice remove the correct items from the vertices collection'
  );
  assert.equal(
    vertices[2].equals(vector),
    true,
    'Two.Collection.splice inserts correct item to the middle of the vertices collection'
  );

  var a = new Two.Collection('a', 'b', 'c', 'd', 'e');
  assert.equal(
    a.slice(1, 2)[0],
    'b',
    'Two.Collection.slice does correct beginning / end index selection.'
  );

  a.splice(0, 0, 'z');

  assert.equal(
    a[0],
    'z',
    'Two.Collection.splice correctly inserts properties.'
  );

  var children = new Two.Group.Children('a', 'b', 'c', 'd', 'e');

  var result = children.map(function (v) {
    return v;
  });

  assert.equal(
    result.length,
    5,
    'Two.Collection.map correctly iterates through the necessary items.'
  );

  const emptyCollection = new Two.Collection();

  assert.equal(
    emptyCollection.length,
    0,
    'Two.Collection correctly enumerates properties.'
  );

  assert.equal(
    Object.keys(emptyCollection).length,
    0,
    'Two.Collection correctly Object.keys an empty collection.'
  );

  const included = emptyCollection.filter(() => true);
  console.log(
    included.length,
    0,
    'Two.Collection.filter correctly iterates over items.'
  );

  emptyCollection.push(5, 10, 432, 90);

  assert.equal(
    Object.keys(emptyCollection).length,
    4,
    'Two.Collection correctly Object.keys a populated list collection.'
  );

  assert.equal(
    emptyCollection.find((v) => v === 5),
    5,
    'Two.Collection.find correctly iterates over items.'
  );
});

QUnit.test(
  'Two.Collection mutations preserve child bookkeeping',
  function (assert) {
    const emptyGroup = new Two.Group();
    assert.strictEqual(
      emptyGroup.children.pop(),
      undefined,
      'Empty pop is safe.'
    );
    assert.strictEqual(
      emptyGroup.children.shift(),
      undefined,
      'Empty shift is safe.'
    );

    [-1, 99, undefined].forEach(function (start) {
      const first = new Two.Rectangle();
      const second = new Two.Rectangle();
      const inserted = new Two.Rectangle();
      const group = new Two.Group(first, second);
      const expectedChildren = [first, second];
      expectedChildren.splice(start, 0, inserted);
      const expectedIndex = expectedChildren.indexOf(inserted);

      group.children.splice(start, 0, inserted);

      assert.strictEqual(
        group.children[expectedIndex],
        inserted,
        `Splice start ${start} inserts at the native Array index.`
      );
      assert.deepEqual(
        Array.from(group.children),
        expectedChildren,
        `Splice start ${start} preserves the native Array order.`
      );
      assert.strictEqual(
        inserted.parent,
        group,
        'Inserted child has its parent.'
      );
      assert.strictEqual(
        group.children.ids[inserted.id],
        inserted,
        'Inserted child is indexed by id.'
      );
      assert.ok(group.additions.includes(inserted), 'Inserted child is added.');
      assert.notOk(
        group.subtractions.includes(inserted),
        'Inserted child is not removed.'
      );
    });
  }
);

QUnit.test('Two.Children', function (assert) {
  assert.expect(4);

  var group = new Two.Group();
  var shape = new Two.Shape();

  group.add(shape);
  shape._update(true);

  assert.equal(
    shape.id in group.children.ids,
    true,
    'Two.Children properly adds child elements to list.'
  );

  group.remove(shape);
  group._update(true);
  assert.equal(
    shape.id in group.children.ids,
    false,
    'Two.Children properly removes child element from list.'
  );

  group.add(shape);
  shape.id = 'custom';
  shape._update(true);
  assert.equal(
    shape.id in group.children.ids,
    true,
    'Two.Children properly updates ids map when child id changes.'
  );

  try {
    // Check to be able to add and remove masks freely without errors
    group.mask = new Two.Rectangle(0, 0, 10, 10);
    group.mask = null;
    assert.equal(
      group.mask,
      null,
      'Two.Group properly assigns and unassigns masks.'
    );
  } catch (e) {
    console.error(e);
  }
});

QUnit.test('Two.Shape', function (assert) {
  assert.expect(13);

  var shape = new Two.Shape();
  assert.equal(
    shape.translation.toString(),
    '0, 0',
    'Two.Shape.translation constructed properly.'
  );
  assert.equal(shape.scale, 1, 'Two.Shape.scale constructed properly.');
  assert.equal(shape.rotation, 0, 'Two.Shape.rotation constructed properly.');

  shape.translation.x = 50;
  shape.translation.y = 25;
  shape._update();

  assert.equal(
    shape._matrix.toString(),
    '1 0 0 1 50 25',
    'Two.Shape.translation binds properly.'
  );

  shape.translation = new Two.Anchor(25, 50);
  shape._update();

  assert.equal(
    shape._matrix.toString(),
    '1 0 0 1 25 50',
    'Two.Shape.translation binds properly.'
  );

  shape.translation.x = 0;
  shape.translation.y = 0;
  shape._update();

  assert.equal(
    shape._matrix.toString(),
    '1 0 0 1 0 0',
    'Two.Shape.translation binds properly.'
  );

  shape.scale = 3;
  shape._update();

  assert.equal(
    shape._matrix.toString(),
    '3 0 0 3 0 0',
    'Two.Shape.scale uniform scale works properly.'
  );

  shape.scale = new Two.Anchor(1, 2);
  shape._update();

  assert.equal(
    shape._matrix.toString(),
    '1 0 0 2 0 0',
    'Two.Shape.scale 2 dimension scale works properly.'
  );

  shape.scale.x = 2;
  shape.scale.y = 1;
  shape._update();

  assert.equal(
    shape._matrix.toString(),
    '2 0 0 1 0 0',
    'Two.Shape.scale 2 dimension scale binds properly for event listening.'
  );

  var s = shape.scale;
  shape.scale = 10;
  s.x = 5;
  shape._update();

  assert.equal(
    shape._matrix.toString(),
    '10 0 0 10 0 0',
    'Two.Shape.scale 2 dimension scale unbinds properly.'
  );

  shape.rotation = 3.14;
  shape._update();

  assert.equal(
    shape._matrix.toString(),
    '-9.999988 0.015926 -0.015927 -9.999988 0 0',
    'Two.Shape.rotation works properly.'
  );

  assert.equal(
    shape.worldMatrix.toString(),
    '-9.999988 0.015926 -0.015927 -9.999988 0 0',
    'Two.Shape.worldMatrix locally updates properly.'
  );

  var scene = new Two.Group();

  scene.add(shape);

  scene.position.x = 100;

  scene._update();

  assert.equal(
    shape.worldMatrix.toString(),
    '-9.999988 0.015926 -0.015927 -9.999988 100 0',
    'Two.Shape.worldMatrix properly calculates world matrix.'
  );
});

QUnit.test('Children adding and removing', function (assert) {
  assert.expect(28);

  var group1 = new Two.Group();
  var group2 = new Two.Group();
  var group3 = new Two.Group();

  var poly1 = new Two.Path([new Two.Anchor(0, 0)]);
  var poly2 = new Two.Path([new Two.Anchor(0, 0)]);
  var poly3 = new Two.Path([new Two.Anchor(0, 0)]);
  var poly4 = new Two.Path([new Two.Anchor(0, 0)]);
  var poly5 = new Two.Path([new Two.Anchor(0, 0)]);

  poly1.addTo(group1);
  assert.equal(
    poly1,
    group1.children[0],
    'Can add objects to group (via object)'
  );
  assert.equal(group1, poly1.parent, 'Can add objects to group (via object)');
  assert.ok(
    ~poly1.parent.additions.indexOf(poly1),
    'Can add objects to group (via object)'
  );
  assert.equal(group1.children.length, 1, 'Correct children length');

  group2.add(poly2);
  assert.equal(
    poly2,
    group2.children[0],
    'Can add objects to group (via group)'
  );
  assert.equal(group2, poly2.parent, 'Can add objects to group (via group)');
  assert.ok(
    ~poly2.parent.additions.indexOf(poly2),
    'Can add objects to group (via group)'
  );
  assert.equal(group2.children.length, 1, 'Correct children length');

  group1.add(poly2);
  assert.equal(poly2, group1.children[1], 'Can reassign objects to group');
  assert.equal(group1, poly2.parent, 'Can reassign objects to group');
  assert.ok(
    ~poly2.parent.additions.indexOf(poly2),
    'Can reassign objects to group'
  );
  assert.ok(!~group2.additions.indexOf(poly2), 'Can reassign objects to group');
  assert.equal(group1.children.length, 2, 'Correct children length');
  assert.equal(group2.children.length, 0, 'Correct children length');

  group3.add(group1);
  assert.equal(group1, group3.children[0], 'Can add groups to group');
  assert.equal(group3, group1.parent, 'Can add groups to group');
  assert.ok(~group3.additions.indexOf(group1), 'Can add groups to group');
  assert.equal(group3.children.length, 1, 'Correct children length');

  group1.add(poly3);
  group1.add(poly4);
  group1.add(poly5);
  assert.equal(group1.children.length, 5, 'Correct children length');

  group3.add(group1.children);
  assert.equal(
    group3.children.length,
    6,
    'Can reassign children to another group'
  );
  assert.equal(
    group1.children.length,
    0,
    'Can reassign children to another group'
  );
  assert.equal(
    group1.additions.length,
    0,
    'Can reassign children to another group'
  );
  assert.equal(poly5.parent, group3, 'Can reassign children to another group');
  assert.ok(
    ~poly5.parent.additions.indexOf(poly5),
    'Can reassign children to another group'
  );

  group3.remove(poly4);
  assert.equal(group3.children.length, 5, 'Can remove objects from group');
  assert.equal(group3.additions.length, 5, 'Can remove objects from group');
  assert.equal(poly4.parent, null, 'Can remove objects from group');

  group3.add(void 0);
  assert.ok(true, 'Can safely add undefined stuff to group');
});

QUnit.test('Two.Registry', function (assert) {
  assert.expect(4);

  var registry = new Two.Registry();
  var id = 'foo';
  var val = 'bar';

  registry.add(id, val);
  assert.equal(
    registry.get(id),
    val,
    'Two.Registry registers key values properly.'
  );
  assert.equal(
    registry.contains(id),
    true,
    'Two.Registry.contains found registered value properly.'
  );

  registry.remove(id);
  assert.equal(
    registry.map[id],
    undefined,
    'Two.Registry removes key values properly.'
  );
  assert.equal(
    registry.contains(id),
    false,
    'Two.Registry.contains did not find removed id.'
  );
});

QUnit.test('Two.Texture', async function (assert) {
  assert.expect(7);

  var path = '/tests/images/sequence/00000.png';
  var original;
  var textureLoaded = new window.Promise(function (resolve) {
    original = new Two.Texture(path, resolve);
  });

  var image = document.createElement('img');
  var imageLoaded = new window.Promise(function (resolve, reject) {
    image.onload = resolve;
    image.onerror = reject;
    image.src = path;
  });

  var deferred = new Two.Texture();
  assert.strictEqual(deferred.loaded, false, 'An empty texture is unloaded.');
  deferred.src = path;

  // The two images can load in either order. The registry reuses the original.
  await window.Promise.all([textureLoaded, imageLoaded]);
  assert.strictEqual(original.loaded, true, 'The original texture has loaded.');
  deferred._update();
  assert.strictEqual(
    deferred.image,
    original.image,
    'Setting src reuses the registered image.'
  );
  assert.strictEqual(
    deferred.loaded,
    true,
    'Setting src loads the cached image on update.'
  );

  var fromImage = new Two.Texture(image);
  assert.strictEqual(
    fromImage.src,
    image.src,
    'The texture uses the absolute image URL.'
  );
  assert.strictEqual(
    fromImage.image,
    original.image,
    'Passing a different image with the same URL reuses the registered image.'
  );
  assert.strictEqual(
    fromImage.loaded,
    true,
    'A texture created from the cached image is immediately loaded.'
  );
});

QUnit.test('Two', function (assert) {
  assert.expect(8);

  var selector = QUnit.Utils.getSelector(assert.test);
  var elem = document.querySelector(selector);
  elem.id = assert.test.id + '-container';

  var two = new Two().appendTo(elem);
  assert.equal(
    two.renderer.domElement.parentElement.id,
    elem.id,
    'Two appends to the correct element when `appendTo` invoked.'
  );

  two.update();
  assert.equal(two.frameCount, 1, 'Two increments frameCount correctly.');

  two.play();
  assert.ok(two.playing, 'Two.Utils.setPlaying applied correctly.');
  assert.ok(
    typeof Two.NextFrameId === 'number',
    'requestAnimationFrame runs correctly.'
  );

  two.pause();
  assert.ok(!two.playing, 'Two.pause correctly stops updating.');

  var rectangle = two.makeRectangle(two.width / 2, two.height / 2, 10, 10);

  assert.equal(two.scene.children.length, 1, 'Adds children correctly.');

  two.remove(rectangle);
  assert.equal(two.scene.children.length, 0, 'Removes children correctly');

  two.add(rectangle);
  two.clear();
  assert.equal(two.scene.children.length, 0, 'Clears children correctly');
});

QUnit.test('Two.Path.fillRule', function (assert) {
  // Two squares in the same direction, one inside of the other.
  var path = new Two.Path(
    [
      new Two.Anchor(0, 0, 0, 0, 0, 0, Two.Commands.move),
      new Two.Anchor(90, 0, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(90, 90, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(0, 90, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(0, 0, 0, 0, 0, 0, Two.Commands.close),
      new Two.Anchor(30, 30, 0, 0, 0, 0, Two.Commands.move),
      new Two.Anchor(60, 30, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(60, 60, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(30, 60, 0, 0, 0, 0, Two.Commands.line),
    ],
    true,
    false,
    true
  );
  path.fill = 'red';
  path.noStroke();

  assert.equal(path.fillRule, 'nonzero', 'nonzero is the default');
  assert.ok(path.contains(45, 45), 'The inner square is inside');

  path.fillRule = 'evenodd';
  assert.notOk(path.contains(45, 45), 'evenodd makes the inner square a hole');
  assert.ok(path.contains(15, 15), 'The area around it stays inside');
  assert.equal(path.clone().fillRule, 'evenodd', 'clone keeps it');
  assert.equal(
    Two.Path.fromObject(JSON.parse(JSON.stringify(path))).fillRule,
    'evenodd',
    'JSON keeps it'
  );

  var types = [Two.Types.canvas, Two.Types.svg];
  if (document.createElement('canvas').getContext('webgl')) {
    types.push(Two.Types.webgl);
  }

  types.forEach(function (type) {
    var two = new Two({ type: type, width: 90, height: 90, ratio: 1 });
    var shape = path.clone(two.scene);
    var mask = path.clone();
    var masked = two.makeRectangle(45, 45, 90, 90);
    var element = two.renderer.domElement;

    var read = function () {
      two.update();
      if (type === Two.Types.svg) {
        return shape._renderer.elem.getAttribute('fill-rule');
      }
      var canvas = document.createElement('canvas');
      var ctx = canvas.getContext('2d');
      ctx.drawImage(element, 0, 0);
      return [15, 45].map(function (n) {
        return ctx.getImageData(n, n, 1, 1).data[3];
      });
    };

    masked.visible = false;
    var isSVG = type === Two.Types.svg;
    assert.deepEqual(read(), isSVG ? 'evenodd' : [255, 0], type + ' evenodd');
    shape.fillRule = 'nonzero';
    assert.deepEqual(read(), isSVG ? 'nonzero' : [255, 255], type + ' nonzero');

    shape.visible = false;
    masked.visible = true;
    masked.fill = 'red';
    masked.noStroke();
    masked.mask = mask;
    mask.position.set(-45, -45);
    if (isSVG) {
      two.update();
      assert.equal(mask._renderer.elem.getAttribute('clip-rule'), 'evenodd');
    } else {
      assert.deepEqual(read(), [255, 0], type + ' masks with evenodd');
    }
    two.release();
  });
});

QUnit.test('SVG fill and clip rules', function (assert) {
  assert.expect(6);
  var done = assert.async();
  var two = new Two({
    width: 400,
    height: 400,
  });
  var d = 'd="M0 0 h90 v90 h-90 z M30 30 h30 v30 h-30 z"';
  var markup =
    '<svg xmlns="http://www.w3.org/2000/svg">' +
    '<defs><clipPath id="holes"><path clip-rule="evenodd" ' + d + '/></clipPath></defs>' +
    '<path ' + d + '/>' +
    '<g fill-rule="evenodd"><path ' + d + '/></g>' +
    '<path style="fill-rule: evenodd" clip-path="url(#holes)" ' + d + '/>' +
    '</svg>';

  var check = function (group, name) {
    var paths = group.getByType(Two.Path);
    assert.deepEqual(
      paths.map(function (path) {
        return path.fillRule;
      }),
      ['nonzero', 'evenodd', 'evenodd'],
      name + ' reads and inherits the fill rule'
    );
    assert.equal(paths[2].mask.fillRule, 'evenodd', name + ' reads the clip rule');
    assert.notOk(paths[1].contains(45, 45), name + ' leaves the hole open');
  };

  var svg = QUnit.Utils.textToDOM(markup)[0];
  check(two.interpret(svg, false, false), 'Two.interpret');

  two.load(markup, function (group) {
    check(group, 'Two.load');
    done();
  });
});

QUnit.test('SVG clip rules of nodes outside of the page', function (assert) {
  var two = new Two({ width: 400, height: 400 });
  var d = 'd="M0 0 h90 v90 h-90 z M30 30 h30 v30 h-30 z"';
  [
    ['', 'style="clip-rule: evenodd"'],
    ['clip-rule="evenodd"', ''],
    ['style="clip-rule: evenodd"', ''],
    ['clip-rule="evenodd"', 'clip-rule="inherit"'],
    ['', 'clip-rule="nonzero" style="clip-rule: evenodd"'],
  ].forEach(function (rules) {
    var svg = new window.DOMParser().parseFromString(
      '<svg xmlns="http://www.w3.org/2000/svg">' +
        '<defs><clipPath id="holes" ' + rules[0] + '><path ' + rules[1] + ' ' + d + '/></clipPath></defs>' +
        '<path clip-path="url(#holes)" ' + d + '/></svg>',
      'image/svg+xml'
    ).documentElement;
    var path = two.interpret(svg, false, false).getByType(Two.Path)[0];
    assert.equal(path.mask.fillRule, 'evenodd', rules.join(' '));
  });
});

QUnit.test('SVG fill and clip rules that are inherited or reused', function (assert) {
  assert.expect(14);
  var done = assert.async();
  var two = new Two({ width: 400, height: 400 });
  var d = 'd="M0 0 h90 v90 h-90 z M30 30 h30 v30 h-30 z"';
  var markup =
    '<svg xmlns="http://www.w3.org/2000/svg">' +
    '<defs><path id="shape" clip-rule="evenodd" ' + d + '/>' +
    '<clipPath id="reused"><use href="#shape" /></clipPath></defs>' +
    '<path fill-rule="nonzero" style="fill-rule: evenodd" ' + d + '/>' +
    '<g fill-rule="evenodd"><path fill-rule="inherit" ' + d + '/></g>' +
    '<g fill-rule="evenodd"><path fill-rule="nonzero" ' + d + '/></g>' +
    '<path clip-path="url(#reused)" ' + d + '/>' +
    '<g fill-rule="evenodd"><g><path ' + d + '/></g></g>' +
    '</svg>';

  var check = function (group, name) {
    var paths = group.getByType(Two.Path);
    assert.equal(paths[0].fillRule, 'evenodd', name + ' prefers the style');
    assert.equal(paths[1].fillRule, 'evenodd', name + ' inherits');
    assert.equal(paths[2].fillRule, 'nonzero', name + ' replaces an inherited rule');
    assert.equal(paths[4].fillRule, 'evenodd', name + ' inherits from a distant group');
  };
  var checkMask = function (group, name) {
    var mask = group.getByType(Two.Path)[3].mask;
    assert.equal(mask.fillRule, 'evenodd', name + ' reads the rule of a reused shape');
  };

  var svg = QUnit.Utils.textToDOM(markup)[0];
  var group = two.interpret(svg, false, false);
  check(group, 'Outside of the page');
  checkMask(group, 'Outside of the page');

  document.body.appendChild(svg);
  try {
    check(two.interpret(svg, false, false), 'In the page');
    svg.querySelector('#shape').removeAttribute('clip-rule');
    var style = document.createElementNS(svg.namespaceURI, 'style');
    style.textContent = '#shape { clip-rule: evenodd; }';
    svg.appendChild(style);
    checkMask(two.interpret(svg, false, false), 'A style sheet');
  } finally {
    svg.remove();
  }

  two.load(markup, function (group) {
    check(group, 'Two.load');
    done();
  });
});

QUnit.test('Two.Path Object Conversion', function (assert) {
  assert.expect(9);

  // Create an original path with some properties
  var path = new Two.Path([new Two.Anchor(0, 0), new Two.Anchor(100, 100)]);
  path.fill = '#ff0000';
  path.stroke = '#00ff00';
  path.linewidth = 5;
  path.opacity = 0.5;
  path.visible = true;
  path.cap = 'round';
  path.join = 'miter';
  path.miter = 10;
  path.id = 'my-path';

  // Convert to object
  var obj = path.toObject();

  // Test object has expected properties
  assert.equal(typeof obj, 'object', 'Two.Path.toObject creates an object');
  assert.equal(obj.vertices.length, 2, 'Two.Path.toObject preserves vertices');
  assert.equal(obj.fill, '#ff0000', 'Two.Path.toObject preserves fill');
  assert.equal(obj.id, 'my-path', 'Two.Path.toObject preserves id');

  // Create new path from object
  var newPath = Two.Path.fromObject(obj);

  // Test new path matches original
  assert.equal(newPath.fill, path.fill, 'Two.Path.fromObject preserves fill');
  assert.equal(
    newPath.stroke,
    path.stroke,
    'Two.Path.fromObject preserves stroke'
  );
  assert.equal(
    newPath.vertices.length,
    path.vertices.length,
    'Two.Path.fromObject preserves vertices length'
  );
  assert.equal(newPath.id, path.id, 'Two.Path.fromObject preserves id');

  // Test copy method
  var copiedPath = new Two.Path().copy(path);
  assert.deepEqual(
    { ...copiedPath.toObject(), id: path.id },
    obj,
    'Two.Path.copy creates identical path'
  );
});

QUnit.test('Two.Path strokeAttenuation', function (assert) {
  assert.expect(4);

  var path = new Two.Path([new Two.Anchor(0, 0), new Two.Anchor(100, 100)]);

  path.strokeAttenuation = true;
  assert.equal(
    path.strokeAttenuation,
    true,
    'Can get property strokeAttenuation correctly.'
  );
  assert.equal(
    path._strokeAttenuation,
    true,
    'Can set property strokeAttenuation correctly.'
  );

  path.strokeAttenuation = false;
  assert.equal(
    path.strokeAttenuation,
    false,
    'Can set property strokeAttenuation to false correctly.'
  );
  assert.equal(
    path._strokeAttenuation,
    false,
    'Can get property strokeAttenuation false correctly.'
  );
});

QUnit.test('Two.Group Object Conversion', function (assert) {
  assert.expect(6);

  // Create original group with children
  var group = new Two.Group();
  var circle = new Two.Circle(0, 0, 50);
  var rect = new Two.Rectangle(100, 100, 50, 50);
  group.add(circle, rect);
  group.id = 'my-group';

  // Convert to object
  var obj = group.toObject();

  // Test object has expected properties
  assert.equal(typeof obj, 'object', 'Two.Group.toObject creates an object');
  assert.equal(obj.children.length, 2, 'Two.Group.toObject preserves children');
  assert.equal(obj.id, 'my-group', 'Two.Group.toObject preserves id');

  // Create new group from object
  var newGroup = Two.Group.fromObject(obj);

  // Test new group matches original
  assert.equal(
    newGroup.children.length,
    group.children.length,
    'Two.Group.fromObject preserves children length'
  );
  assert.equal(newGroup.id, group.id, 'Two.Group.fromObject preserves id');

  // Test child types are preserved
  assert.ok(
    newGroup.children[0] instanceof Two.Circle,
    'Two.Group.fromObject preserves child types'
  );

  // TODO: Implement
  // // Test copy method
  // var copiedGroup = new Two.Group().copy(group);
  // copiedGroup._update();
  // assert.deepEqual(
  //   copiedGroup.toObject(),
  //   group.toObject(),
  //   'Two.Group.copy creates identical group'
  // );
});

QUnit.test('Two.Shape transforms survive Object Conversion', function (assert) {
  var shapes = {
    Shape: function () {
      return new Two.Shape();
    },
    Path: function () {
      return new Two.Path([new Two.Anchor(0, 0), new Two.Anchor(10, 10)]);
    },
    Text: function () {
      return new Two.Text('Hello', 0, 0);
    },
    Points: function () {
      return new Two.Points([new Two.Vector(0, 0), new Two.Vector(10, 10)]);
    },
    Circle: function () {
      return new Two.Circle(0, 0, 5);
    },
    Ellipse: function () {
      return new Two.Ellipse(0, 0, 5, 3);
    },
    Polygon: function () {
      return new Two.Polygon(0, 0, 5, 6);
    },
    Rectangle: function () {
      return new Two.Rectangle(0, 0, 10, 10);
    },
    RoundedRectangle: function () {
      return new Two.RoundedRectangle(0, 0, 10, 10, 2);
    },
    Star: function () {
      return new Two.Star(0, 0, 5, 10, 5);
    },
    ArcSegment: function () {
      return new Two.ArcSegment(0, 0, 2, 5, 0, Math.PI);
    },
    Group: function () {
      return new Two.Group([new Two.Rectangle(0, 0, 10, 10)]);
    },
  };
  var names = Object.keys(shapes);

  assert.expect(names.length * 3 + 1);

  var transform = function (shape) {
    shape._update();
    return {
      translation: { x: shape.translation.x, y: shape.translation.y },
      rotation: shape.rotation,
      scale:
        shape.scale instanceof Two.Vector
          ? { x: shape.scale.x, y: shape.scale.y }
          : shape.scale,
      skewX: shape.skewX,
      skewY: shape.skewY,
      matrix: shape.matrix.toArray(true),
      manual: !!shape.matrix.manual,
    };
  };
  var roundTrip = function (name, shape) {
    var obj = JSON.parse(JSON.stringify(shape.toObject()));
    return Two[name].fromObject(obj);
  };

  names.forEach(function (name) {
    var shape = shapes[name]();
    shape.translation.set(12, 34);
    shape.rotation = 0.75;
    shape.scale = new Two.Vector(2, 3);
    shape.skewX = 0.1;
    shape.skewY = 0.2;

    assert.equal(
      shape.toObject().rotation,
      0.75,
      'Two.' + name + '.toObject preserves rotation'
    );
    assert.deepEqual(
      transform(roundTrip(name, shape)),
      transform(shape),
      'Two.' +
        name +
        '.fromObject preserves translation, rotation, scale and skew'
    );

    shape = shapes[name]();
    shape.matrix.manual = true;
    shape.matrix.set(1, 2, 3, 4, 5, 6, 0, 0, 1);

    assert.deepEqual(
      transform(roundTrip(name, shape)),
      transform(shape),
      'Two.' + name + '.fromObject preserves a manual matrix'
    );
  });

  var group = new Two.Group();
  var rect = new Two.Rectangle(0, 0, 10, 10);
  rect.translation.set(56, 78);
  rect.rotation = 1.5;
  rect.scale = 4;
  group.add(rect);

  assert.deepEqual(
    transform(roundTrip('Group', group).children[0]),
    transform(rect),
    'Two.Group.fromObject preserves the transforms of its children'
  );
});

QUnit.test('Two.Group strokeAttenuation', function (assert) {
  assert.expect(4);

  var group = new Two.Group();

  group.strokeAttenuation = true;
  assert.equal(
    group.strokeAttenuation,
    true,
    'Can get property strokeAttenuation correctly.'
  );
  assert.equal(
    group._strokeAttenuation,
    true,
    'Can set property strokeAttenuation correctly.'
  );

  group.strokeAttenuation = false;
  assert.equal(
    group.strokeAttenuation,
    false,
    'Can set property strokeAttenuation to false correctly.'
  );
  assert.equal(
    group._strokeAttenuation,
    false,
    'Can get property strokeAttenuation false correctly.'
  );
});

QUnit.test('Two.Group.getBoundingClientRect(shallow)', function (assert) {
  assert.expect(6);

  const group = new Two.Group();

  for (let i = 0; i < 3; i++) {
    const x = i * 100;
    const width = 100;
    const height = 50;
    const child = new Two.Rectangle(x, 0, width, height);
    group.add(child);
  }

  const rect = group.getBoundingClientRect(true);
  assert.equal(
    rect.top,
    -25.5,
    'Two.Group.getBoundingClientRect(shallow) correctly calculates top property.'
  );
  assert.equal(
    rect.bottom,
    25.5,
    'Two.Group.getBoundingClientRect(shallow) correctly calculates bottom property.'
  );
  assert.equal(
    rect.left,
    -50.5,
    'Two.Group.getBoundingClientRect(shallow) correctly calculates left property.'
  );
  assert.equal(
    rect.right,
    250.5,
    'Two.Group.getBoundingClientRect(shallow) correctly calculates right property.'
  );
  assert.equal(
    rect.width,
    301,
    'Two.Group.getBoundingClientRect(shallow) correctly calculates width property.'
  );
  assert.equal(
    rect.height,
    51,
    'Two.Group.getBoundingClientRect(shallow) correctly calculates height property.'
  );
});

QUnit.test('Two.Group.center and corner without visible bounds', function (assert) {
  assert.expect(16);

  const isFiniteVector = function (vector) {
    return isFinite(vector.x) && isFinite(vector.y);
  };

  for (const method of ['center', 'corner']) {
    // Empty group with a mask
    const empty = new Two.Group();
    empty.mask = new Two.Rectangle(0, 0, 10, 10);
    empty[method]();
    assert.ok(
      isFiniteVector(empty.mask.translation),
      `Two.Group.${method} keeps the mask translation finite on an empty group.`
    );
    assert.deepEqual(
      [empty.mask.translation.x, empty.mask.translation.y],
      [0, 0],
      `Two.Group.${method} does not move the mask of an empty group.`
    );

    // Group whose children are all hidden
    const hidden = new Two.Rectangle(10, 20, 5, 5);
    hidden.visible = false;
    const hiddenGroup = new Two.Group(hidden);
    hiddenGroup[method]();
    assert.ok(
      isFiniteVector(hidden.translation),
      `Two.Group.${method} keeps hidden children translations finite.`
    );
    assert.deepEqual(
      [hidden.translation.x, hidden.translation.y],
      [10, 20],
      `Two.Group.${method} leaves hidden-only children in place.`
    );

    // Group that only holds an effect, which bounds ignore
    const effectGroup = new Two.Group();
    effectGroup.add(new Two.LinearGradient());
    effectGroup.mask = new Two.Rectangle(0, 0, 10, 10);
    effectGroup[method]();
    assert.ok(
      isFiniteVector(effectGroup.mask.translation),
      `Two.Group.${method} keeps the mask translation finite on an effect-only group.`
    );

    // Mixed visible and hidden children still orient to the visible bounds
    const visible = new Two.Rectangle(100, 100, 20, 20);
    const invisible = new Two.Rectangle(-500, -500, 20, 20);
    invisible.visible = false;
    const mixed = new Two.Group(visible, invisible);
    mixed[method]();
    assert.ok(
      isFiniteVector(visible.translation) && isFiniteVector(invisible.translation),
      `Two.Group.${method} keeps translations finite for mixed children.`
    );
    const rect = mixed.getBoundingClientRect(true);
    if (method === 'center') {
      assert.ok(
        Math.abs(rect.left + rect.width / 2) < 1e-9 &&
          Math.abs(rect.top + rect.height / 2) < 1e-9,
        'Two.Group.center centers the visible children of a mixed group.'
      );
    } else {
      assert.ok(
        Math.abs(rect.left) < 1e-9 && Math.abs(rect.top) < 1e-9,
        'Two.Group.corner corners the visible children of a mixed group.'
      );
    }
  }

  // Hidden children must not change the result for visible ones
  const reference = new Two.Group(new Two.Rectangle(100, 100, 20, 20));
  reference.center();
  const withHidden = new Two.Rectangle(-500, -500, 20, 20);
  withHidden.visible = false;
  const compared = new Two.Group(new Two.Rectangle(100, 100, 20, 20), withHidden);
  compared.center();
  assert.equal(
    compared.children[0].translation.x,
    reference.children[0].translation.x,
    'Two.Group.center ignores hidden children when computing x.'
  );
  assert.equal(
    compared.children[0].translation.y,
    reference.children[0].translation.y,
    'Two.Group.center ignores hidden children when computing y.'
  );
});

QUnit.test('Two.Text Object Conversion', function (assert) {
  assert.expect(9);

  var text = new Two.Text('Hello, World!', 100, 100);
  text.fill = '#ff0000';
  text.stroke = '#00ff00';
  text.size = 20;
  text.id = 'my-text';

  var obj = text.toObject();

  assert.equal(typeof obj, 'object', 'Two.Text.toObject creates an object');
  assert.equal(obj.value, 'Hello, World!', 'Two.Text.toObject preserves value');
  assert.equal(obj.fill, '#ff0000', 'Two.Text.toObject preserves fill');
  assert.equal(obj.stroke, '#00ff00', 'Two.Text.toObject preserves stroke');
  assert.equal(obj.size, 20, 'Two.Text.toObject preserves size');
  assert.equal(obj.id, 'my-text', 'Two.Text.toObject preserves id');

  var newText = Two.Text.fromObject(obj);

  assert.equal(
    newText.value,
    text.value,
    'Two.Text.fromObject preserves value'
  );
  assert.equal(newText.fill, text.fill, 'Two.Text.fromObject preserves fill');

  var copiedText = new Two.Text().copy(text);
  assert.deepEqual(
    { ...copiedText.toObject(), id: text.id },
    text.toObject(),
    'Two.Text.copy creates identical text'
  );
});

QUnit.test('Two.RadialGradient.copy', function (assert) {
  assert.expect(5);

  var stops = [new Two.Stop(0, '#ff0000'), new Two.Stop(1, '#0000ff')];
  var gradient = new Two.RadialGradient(10, 20, 30, stops, 40, 50);
  var copied = new Two.RadialGradient().copy(gradient);

  assert.equal(copied.center.x, 10, 'copy keeps center.x');
  assert.equal(copied.center.y, 20, 'copy keeps center.y');
  assert.equal(copied.radius, 30, 'copy keeps radius');
  assert.equal(copied.focal.x, 40, 'copy keeps focal.x');
  assert.equal(copied.focal.y, 50, 'copy keeps focal.y');
});

QUnit.test('Two.Texture Object Conversion', function (assert) {
  assert.expect(14);

  var src = '/tests/images/sequence/00000.png';

  var texture = new Two.Texture(src);
  texture.id = 'my-texture';

  var restored = Two.Texture.fromObject(texture.toObject());
  assert.ok(
    restored instanceof Two.Texture,
    'Two.Texture.fromObject returns a Two.Texture'
  );
  assert.equal(restored.src, texture.src, 'Two.Texture.fromObject preserves src');
  assert.equal(restored.id, texture.id, 'Two.Texture.fromObject preserves id');

  var path = new Two.Path([new Two.Anchor(0, 0), new Two.Anchor(10, 10)]);
  path.fill = new Two.Texture(src);
  path.stroke = new Two.Texture(src);

  var newPath = Two.Path.fromObject(path.toObject());
  assert.ok(
    newPath.fill instanceof Two.Texture,
    'Two.Path.fromObject restores a texture fill as a Two.Texture'
  );
  assert.ok(
    newPath.stroke instanceof Two.Texture,
    'Two.Path.fromObject restores a texture stroke as a Two.Texture'
  );
  assert.equal(
    newPath.fill.src,
    path.fill.src,
    'Two.Path.fromObject preserves the texture fill src'
  );

  var text = new Two.Text('Hello', 0, 0);
  text.fill = new Two.Texture(src);

  var newText = Two.Text.fromObject(text.toObject());
  assert.ok(
    newText.fill instanceof Two.Texture,
    'Two.Text.fromObject restores a texture fill as a Two.Texture'
  );

  var group = new Two.Group();
  var child = new Two.Path([new Two.Anchor(0, 0), new Two.Anchor(10, 10)]);
  child.fill = new Two.Texture(src);
  group.add(child);

  var newGroup = Two.Group.fromObject(group.toObject());
  assert.ok(
    newGroup.children[0].fill instanceof Two.Texture,
    'Two.Group.fromObject restores a nested texture fill as a Two.Texture'
  );

  var image = new Two.Image(src, 0, 0, 10, 10);
  var newImage = Two.Image.fromObject(image.toObject());
  assert.ok(
    newImage.texture instanceof Two.Texture,
    'Two.Image.fromObject restores its texture as a Two.Texture'
  );
  assert.equal(
    newImage.texture.src,
    image.texture.src,
    'Two.Image.fromObject preserves the texture src'
  );

  var sprite = new Two.Sprite('/tests/images/spritesheet.jpg', 0, 0, 4, 4);
  var newSprite = Two.Sprite.fromObject(sprite.toObject());
  assert.ok(
    newSprite.texture instanceof Two.Texture,
    'Two.Sprite.fromObject restores its texture as a Two.Texture'
  );

  var sequence = new Two.ImageSequence(
    [
      '/tests/images/sequence/00000.png',
      '/tests/images/sequence/00001.png',
    ],
    0,
    0
  );
  var newSequence = Two.ImageSequence.fromObject(sequence.toObject());
  assert.equal(
    newSequence.textures.length,
    2,
    'Two.ImageSequence.fromObject preserves the number of textures'
  );
  assert.ok(
    newSequence.textures[0] instanceof Two.Texture &&
      newSequence.textures[1] instanceof Two.Texture,
    'Two.ImageSequence.fromObject restores its textures as Two.Texture instances'
  );
  assert.equal(
    newSequence.textures[1].src,
    sequence.textures[1].src,
    'Two.ImageSequence.fromObject preserves the texture src values'
  );
});

QUnit.test('Two.Text strokeAttenuation', function (assert) {
  assert.expect(4);

  var text = new Two.Text('Hello, World!', 100, 100);

  text.strokeAttenuation = true;
  assert.equal(
    text.strokeAttenuation,
    true,
    'Can get property strokeAttenuation correctly.'
  );
  assert.equal(
    text._strokeAttenuation,
    true,
    'Can set property strokeAttenuation correctly.'
  );

  text.strokeAttenuation = false;
  assert.equal(
    text.strokeAttenuation,
    false,
    'Can set property strokeAttenuation to false correctly.'
  );
  assert.equal(
    text._strokeAttenuation,
    false,
    'Can get property strokeAttenuation false correctly.'
  );
});

QUnit.test('Two.Path samples and trims line segments by distance', function (assert) {
  var line = new Two.Line(0, 0, 100, 0);
  var reversed = new Two.Line(100, 0, 0, 0);
  var zero = new Two.Line(17, -6, 17, -6);
  var split = new Two.Path([
    new Two.Anchor(0, 0),
    new Two.Anchor(50, 0),
    new Two.Anchor(100, 0),
  ]);

  assert.equal(line.getPointAt(0.25).x, 25, 'Quarter of the line is x=25.');
  assert.equal(line.getPointAt(0.75).x, 75, 'Three quarters of the line is x=75.');
  assert.equal(split.getPointAt(0.25).x, 25, 'A collinear anchor does not change the point.');
  assert.equal(reversed.getPointAt(0.25).x, 75, 'Distance is measured from the reversed start.');
  assert.equal(zero.getPointAt(0.25).x, 17, 'A zero-length line still returns its anchor.');

  line.beginning = 0.25;
  line.ending = 0.75;
  line._update();
  assert.equal(line._renderer.vertices[0].x, 25, 'Rendered trim starts a quarter into the line.');
  assert.equal(line._renderer.vertices[1].x, 75, 'Rendered trim ends three quarters into the line.');
});

QUnit.test('Two.Path measures line and close commands without curve handles', function (assert) {
  var commands = Two.Commands;
  var move = new Two.Anchor(0, 0, 0, 0, 20, 50, commands.move);
  var curveEnd = new Two.Anchor(100, 0, 0, 0, 0, -100, commands.curve);
  var lineEnd = new Two.Anchor(200, 0, 0, 0, 0, 0, commands.line);
  var curve = new Two.Path([move, curveEnd], false, false, true);
  var mixed = new Two.Path([move.clone(), curveEnd.clone(), lineEnd], false, false, true);
  var expectedLength = curve.length + 100;
  var mixedPoint = mixed.getPointAt((curve.length + 25) / mixed.length);
  var curveOnlyPoint = curve.getPointAt(0.5);
  var mixedCurvePoint = mixed.getPointAt(curve.length * 0.5 / mixed.length);

  assert.ok(Math.abs(mixed.length - expectedLength) < 1e-8, 'The line contributes exactly its endpoint distance.');
  assert.ok(Math.abs(mixedPoint.x - 125) < 1e-8 && mixedPoint.y === 0, 'A curve handle cannot pull a line off its axis.');
  assert.ok(Math.abs(mixedCurvePoint.x - curveOnlyPoint.x) < 1e-8 &&
    Math.abs(mixedCurvePoint.y - curveOnlyPoint.y) < 1e-8, 'The adjacent curve is sampled as before.');

  var start = new Two.Anchor(0, 0, 0, 50, 0, 0, commands.move);
  var end = new Two.Anchor(100, 0, 0, 0, 0, 50, commands.line);
  var implicit = new Two.Path([start, end], true, false, true);
  var explicit = new Two.Path([start.clone(), end.clone(),
    new Two.Anchor(100, 0, 0, 0, 0, 0, commands.close)], false, false, true);
  assert.equal(implicit.length, 200, 'A straight implicit close does not use curve controls.');
  assert.equal(explicit.length, 200, 'An explicit close does not use curve controls.');
  assert.equal(implicit.getPointAt(0.625).x, 75, 'Straight implicit close is sampled by distance.');
  assert.equal(explicit.getPointAt(0.625).x, 75, 'Explicit close is sampled by distance.');
});

QUnit.test('Two.Path closed length / getPointAt', function (assert) {
  assert.expect(19);

  // Closed 100x100 square (Two.Rectangle centers on origin: corners at
  // (-50,-50), (50,-50), (50,50), (-50,50)). Perimeter includes the
  // closing edge (last vertex -> first vertex).
  var square = new Two.Rectangle(0, 0, 100, 100);
  square._update();
  square._updateLength();

  assert.equal(
    square.length,
    400,
    'Closed path length includes the closing segment (perimeter, not open length).'
  );

  // getPointAt(0) === getPointAt(1): a closed path is a loop.
  var atZero = square.getPointAt(0);
  var atOne = square.getPointAt(1);
  assert.ok(
    Math.abs(atZero.x - atOne.x) < 0.001 && Math.abs(atZero.y - atOne.y) < 0.001,
    'getPointAt(0) === getPointAt(1) for a closed path.'
  );

  // Quarter-boundary samples walk the perimeter in drawing order:
  // (-50,-50) -> (50,-50) -> (50,50) -> (-50,50) -> back to (-50,-50).
  var quarterExpected = [
    [0, -50, -50],
    [0.25, 50, -50],
    [0.5, 50, 50],
    [0.75, -50, 50],
    [1, -50, -50],
  ];
  quarterExpected.forEach(function (entry) {
    var t = entry[0],
      ex = entry[1],
      ey = entry[2];
    var p = square.getPointAt(t);
    assert.ok(
      Math.abs(p.x - ex) < 0.001 && Math.abs(p.y - ey) < 0.001,
      'getPointAt(' + t + ') lands at (' + ex + ',' + ey + '), not a repeat/wrong-order vertex.'
    );
  });

  // Exact segment boundaries do not jump when sampled at boundary +/- epsilon.
  var eps = 1e-6;
  var before = square.getPointAt(0.25 - eps);
  var at = square.getPointAt(0.25);
  var after = square.getPointAt(0.25 + eps);
  assert.ok(
    Math.abs(before.x - at.x) < 0.01 &&
      Math.abs(before.y - at.y) < 0.01 &&
      Math.abs(after.x - at.x) < 0.01 &&
      Math.abs(after.y - at.y) < 0.01,
    'getPointAt is continuous across a segment boundary (no jump at t=0.25).'
  );

  // Closed curved shape (Two.Ellipse): getPointAt(0) === getPointAt(1) too.
  var ellipse = new Two.Ellipse(0, 0, 50, 30);
  ellipse._update();
  ellipse._updateLength();
  var ep0 = ellipse.getPointAt(0);
  var ep1 = ellipse.getPointAt(1);
  assert.ok(
    Math.abs(ep0.x - ep1.x) < 0.001 && Math.abs(ep0.y - ep1.y) < 0.001,
    'getPointAt(0) === getPointAt(1) for a closed curved shape (Ellipse).'
  );

  // Control: an open path (Line) must be unaffected by the closed-path fix.
  var line = new Two.Line(0, 0, 100, 0);
  line._update();
  line._updateLength();

  assert.equal(
    line.length,
    100,
    'Open path length is unaffected by the closed-path fix.'
  );

  var lineEnd = line.getPointAt(1);
  assert.ok(
    Math.abs(lineEnd.x - 100) < 0.001 && Math.abs(lineEnd.y - 0) < 0.001,
    'Open path getPointAt(1) still resolves to its last vertex.'
  );

  // Changing `closed` after `length` has already been read invalidates
  // the cache (maintainer feedback item 7).
  var toggled = new Two.Path(
    [
      new Two.Anchor(0, 0, 0, 0, 0, 0, Two.Commands.move),
      new Two.Anchor(100, 0, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(100, 100, 0, 0, 0, 0, Two.Commands.line),
    ],
    false,
    false,
    true
  );
  toggled._update();
  var openLength = toggled.length;
  toggled.closed = true;
  var closedLength = toggled.length;
  assert.equal(openLength, 200, 'Open triangle-leg length before toggling closed.');
  assert.ok(
    Math.abs(closedLength - (200 + Math.sqrt(2) * 100)) < 0.001,
    'Toggling `closed` to true re-invalidates the length cache and includes the new closing edge.'
  );

  // Empty and single-vertex paths must not crash (Two.Points reuses
  // `_updateLength`, which can see zero vertices).
  var single = new Two.Path(
    [new Two.Anchor(5, 5, 0, 0, 0, 0, Two.Commands.move)],
    true,
    false,
    true
  );
  single._update();
  assert.equal(single.length, 0, 'Single-vertex closed path has zero length and does not crash.');

  var empty = new Two.Points([]);
  empty._update();
  assert.equal(empty.length, 0, 'Empty Two.Points does not crash _updateLength.');

  // Compound path (multiple M's): only the FINAL subpath is implicitly
  // closed via the `closed` boolean; an earlier subpath's own explicit
  // Commands.close vertex (from `interpret(svg)`) closes to ITS OWN `M`,
  // not global vertex 0.
  var compound = new Two.Path(
    [
      new Two.Anchor(0, 0, 0, 0, 0, 0, Two.Commands.move),
      new Two.Anchor(10, 0, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(10, 10, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(0, 10, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(0, 0, 0, 0, 0, 0, Two.Commands.close),
      new Two.Anchor(100, 100, 0, 0, 0, 0, Two.Commands.move),
      new Two.Anchor(110, 100, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(110, 110, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(100, 110, 0, 0, 0, 0, Two.Commands.line),
    ],
    true,
    false,
    true
  );
  compound._update();
  compound._updateLength();
  assert.equal(
    compound.length,
    80,
    'Compound path: explicit-closed subpath 1 (perimeter 40) + implicit-closed subpath 2 (perimeter 40) = 80.'
  );

  var compoundMid = compound.getPointAt(0.5);
  assert.ok(
    Math.abs(compoundMid.x - 0) < 0.001 && Math.abs(compoundMid.y - 0) < 0.001,
    'getPointAt(0.5) on a compound path lands at the end of subpath 1, not bleeding into subpath 2.'
  );

  // Trimming (`ending`) a closed path must not implicitly close the
  // partial render with a straight chord back to the start (maintainer
  // feedback item 6).
  var trimmed = new Two.Rectangle(0, 0, 100, 100);
  trimmed.ending = 0.5;
  trimmed._update();
  assert.notOk(
    trimmed._renderer.closed,
    'A trimmed (ending < 1) closed path reports renderer.closed = false, so renderers skip the implicit close.'
  );

  trimmed.ending = 1;
  trimmed._update();
  assert.ok(
    trimmed._renderer.closed,
    'A fully-drawn (ending = 1) closed path reports renderer.closed = true.'
  );
});

QUnit.test('Two.Path closed beginning / ending trims', function (assert) {
  assert.expect(25);

  var tolerance = 0.001;

  function pointMatches(a, b) {
    return (
      !!a &&
      !!b &&
      Math.abs(a.x - b.x) < tolerance &&
      Math.abs(a.y - b.y) < tolerance
    );
  }

  function vectorMatches(a, b) {
    return pointMatches(a, b);
  }

  // A beginning inside the implicit closing edge must retain the remainder
  // of that edge instead of leaving the renderer with only a move point.
  var rectangle = new Two.Rectangle(0, 0, 100, 100);
  rectangle.beginning = 0.875;
  rectangle.ending = 1;
  rectangle._update();

  var rectangleVertices = rectangle._renderer.vertices;
  var rectangleStart = rectangleVertices[0];
  var rectangleEnd = rectangleVertices[1];
  var expectedRectangleStart = rectangle.getPointAt(0.875);
  var expectedRectangleEnd = rectangle.getPointAt(1);

  assert.equal(
    rectangleVertices.length,
    2,
    'Beginning inside a straight closing edge retains its start and destination.'
  );
  assert.equal(
    rectangleStart && rectangleStart.command,
    Two.Commands.move,
    'The trimmed closing edge begins with a move command.'
  );
  assert.equal(
    rectangleEnd && rectangleEnd.command,
    Two.Commands.line,
    'The straight closing edge retains a line destination.'
  );
  assert.ok(
    pointMatches(rectangleStart, expectedRectangleStart),
    'The rendered beginning matches getPointAt(0.875).'
  );
  assert.ok(
    pointMatches(rectangleEnd, expectedRectangleEnd),
    'The rendered closing-edge destination matches getPointAt(1).'
  );
  assert.notOk(
    rectangle._renderer.closed,
    'The trimmed straight closing edge remains an open renderer path.'
  );

  // When ending lands inside an implicit closing Bezier, the appended
  // destination must remain a curve and the departure handle on the last
  // real anchor must be projected to the split point.
  var endingEllipse = new Two.Ellipse(0, 0, 50, 30);
  endingEllipse.beginning = 0;
  endingEllipse.ending = 0.875;
  endingEllipse._update();

  var endingVertices = endingEllipse._renderer.vertices;
  var endingPoint = endingEllipse.getPointAt(0.875);
  var endingDestination = endingVertices[endingVertices.length - 1];
  var endingDeparture = endingVertices[endingVertices.length - 2];
  var originalDeparture =
    endingEllipse.vertices[endingEllipse.vertices.length - 1];
  var expectedDepartureRight = originalDeparture.controls.right
    .clone()
    .multiplyScalar(endingPoint.t);

  assert.equal(
    endingDestination && endingDestination.command,
    Two.Commands.curve,
    'Ending inside a closing Bezier appends a curve destination, not a line.'
  );
  assert.ok(
    pointMatches(endingDestination, endingPoint),
    'The closing Bezier endpoint matches getPointAt(0.875).'
  );
  assert.ok(
    endingDestination &&
      vectorMatches(endingDestination.controls.left, endingPoint.controls.left),
    'The split endpoint retains its incoming Bezier control.'
  );
  assert.ok(
    endingDeparture &&
      vectorMatches(endingDeparture.controls.right, expectedDepartureRight),
    'The final real anchor projects its outgoing control to the split point.'
  );
  assert.notOk(
    endingEllipse._renderer.closed,
    'Ending inside a closing Bezier produces an open renderer path.'
  );

  // Beginning inside the same closing Bezier is the symmetric case: emit a
  // move at the split point followed by an explicit curve to vertex zero.
  var beginningEllipse = new Two.Ellipse(0, 0, 50, 30);
  beginningEllipse.beginning = 0.875;
  beginningEllipse.ending = 1;
  beginningEllipse._update();

  var beginningVertices = beginningEllipse._renderer.vertices;
  var beginningPoint = beginningEllipse.getPointAt(0.875);
  var beginningDestination = beginningEllipse.getPointAt(1);
  var beginningStart = beginningVertices[0];
  var beginningEnd = beginningVertices[1];
  var originalDestination = beginningEllipse.vertices[0];
  var expectedDestinationLeft = originalDestination.controls.left
    .clone()
    .multiplyScalar(1 - beginningPoint.t);

  assert.equal(
    beginningVertices.length,
    2,
    'Beginning inside a closing Bezier retains the remaining curved segment.'
  );
  assert.equal(
    beginningStart && beginningStart.command,
    Two.Commands.move,
    'The remaining closing Bezier starts with a move command.'
  );
  assert.equal(
    beginningEnd && beginningEnd.command,
    Two.Commands.curve,
    'The remaining closing Bezier ends with an explicit curve command.'
  );
  assert.ok(
    pointMatches(beginningStart, beginningPoint),
    'The curved renderer beginning matches getPointAt(0.875).'
  );
  assert.ok(
    pointMatches(beginningEnd, beginningDestination),
    'The remaining curve ends at getPointAt(1).'
  );
  assert.ok(
    beginningStart &&
      vectorMatches(beginningStart.controls.right, beginningPoint.controls.right),
    'The split beginning retains its outgoing Bezier control.'
  );
  assert.ok(
    beginningEnd &&
      vectorMatches(beginningEnd.controls.left, expectedDestinationLeft),
    'The destination projects its incoming control from the split point.'
  );
  assert.notOk(
    beginningEllipse._renderer.closed,
    'Beginning inside a closing Bezier produces an open renderer path.'
  );

  // Both ends can lie inside the virtual closing segment. This is useful for
  // moving-window animations where beginning and ending advance together.
  var windowEllipse = new Two.Ellipse(0, 0, 50, 30);
  windowEllipse.beginning = 0.8;
  windowEllipse.ending = 0.9;
  windowEllipse._update();

  var windowVertices = windowEllipse._renderer.vertices;
  var windowStart = windowVertices[0];
  var windowEnd = windowVertices[1];

  assert.equal(
    windowVertices.length,
    2,
    'A trim window inside the closing Bezier has two renderer vertices.'
  );
  assert.ok(
    windowStart &&
      windowEnd &&
      windowStart.command === Two.Commands.move &&
      windowEnd.command === Two.Commands.curve,
    'A closing-Bezier trim window is represented as move then curve.'
  );
  assert.ok(
    pointMatches(windowStart, windowEllipse.getPointAt(0.8)) &&
      pointMatches(windowEnd, windowEllipse.getPointAt(0.9)),
    'Both trim-window endpoints match getPointAt.'
  );
  assert.ok(
    windowStart &&
      windowEnd &&
      windowStart.controls.right.length() > 0 &&
      windowEnd.controls.left.length() > 0,
    'A closing-Bezier trim window preserves non-zero curve controls.'
  );

  // Renderer endpoints must agree with getPointAt on both sides of the seam
  // where the final real segment transitions to the virtual closing segment.
  var seamEpsilon = 1e-6;
  var seamSamples = [0.75 - seamEpsilon, 0.75, 0.75 + seamEpsilon];
  var endingContinuous = seamSamples.every(function (t) {
    var shape = new Two.Ellipse(0, 0, 50, 30);
    shape.ending = t;
    shape._update();
    var vertices = shape._renderer.vertices;
    return pointMatches(vertices[vertices.length - 1], shape.getPointAt(t));
  });
  assert.ok(
    endingContinuous,
    'Ending remains continuous across the start of the closing Bezier.'
  );

  var beginningContinuous = seamSamples.every(function (t) {
    var shape = new Two.Ellipse(0, 0, 50, 30);
    shape.beginning = t;
    shape.ending = 1;
    shape._update();
    return pointMatches(shape._renderer.vertices[0], shape.getPointAt(t));
  });
  assert.ok(
    beginningContinuous,
    'Beginning remains continuous across the start of the closing Bezier.'
  );
});

QUnit.test('Two.Path trims both ends inside one curve', function (assert) {
  function curve(relative) {
    var start = new Two.Anchor(0, 0, 0, 0, 30, 80, 'M');
    var end = new Two.Anchor(100, 0, -20, -90, 0, 0, 'C');
    if (!relative) {
      end.controls.left.set(80, -90);
      end.controls.right.set(100, 0);
    }
    start.relative = end.relative = relative;
    return new Two.Path([start, end], false, false, true);
  }

  // Halfway along the rendered piece lies halfway between the trimmed `t`s.
  function check(path, beginning, ending, label) {
    path.beginning = beginning;
    path.ending = ending;
    path._update();

    var vertices = path._renderer.vertices;
    var from = path.getPointAt(beginning, new Two.Anchor()).t;
    var to = path.getPointAt(ending, new Two.Anchor()).t;
    var t = (from + to) / 2;
    var a = vertices[0];
    var b = vertices[1];
    var right = a.controls.right.clone();
    var left = b.controls.left.clone();
    if (a.relative) {
      right.addSelf(a);
      left.addSelf(b);
    }

    ['x', 'y'].forEach(function (axis) {
      var full = axis === 'x' ? [0, 30, 80, 100] : [0, 80, -90, 0];
      var expected = Two.Utils.getComponentOnCubicBezier.apply(null, [t].concat(full));
      var actual = Two.Utils.getComponentOnCubicBezier(
        0.5, a[axis], right[axis], left[axis], b[axis]);
      assert.ok(Math.abs(actual - expected) < 1e-3,
        label + ' ' + beginning + ' to ' + ending + ' on ' + axis);
    });
    assert.equal(vertices.length, 2, label + ' renders one curve.');
  }

  [true, false].forEach(function (relative) {
    var label = relative ? 'Relative' : 'Absolute';
    check(curve(relative), 0.2, 0.7, label);
    check(curve(relative), 0.3, 0.4, label);
  });
});

QUnit.test('Two.Path compound explicit close length', function (assert) {
  assert.expect(7);

  // Mirrors the intermediate Commands.close anchor emitted by interpret-svg:
  // its coordinate remains at the current point because renderers ignore a
  // Z coordinate and close back to the most recent M themselves.
  var compound = new Two.Path(
    [
      new Two.Anchor(0, 0, 0, 0, 0, 0, Two.Commands.move),
      new Two.Anchor(10, 0, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(10, 10, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(0, 10, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(0, 10, 0, 0, 0, 0, Two.Commands.close),
      new Two.Anchor(100, 100, 0, 0, 0, 0, Two.Commands.move),
      new Two.Anchor(110, 100, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(110, 110, 0, 0, 0, 0, Two.Commands.line),
      new Two.Anchor(100, 110, 0, 0, 0, 0, Two.Commands.line),
    ],
    true,
    false,
    true
  );
  compound._update();

  assert.equal(
    compound.length,
    80,
    'Explicit-closed subpath 1 and implicit-closed subpath 2 both contribute their full perimeters.'
  );
  assert.ok(
    pointMatches(compound.getPointAt(0.5), { x: 0, y: 0 }),
    'The halfway point is the first subpath start reached by its explicit close.'
  );
  assert.ok(
    pointMatches(compound.getPointAt(0.5625), { x: 105, y: 100 }),
    'Traversal resumes at the second subpath without measuring the move between subpaths.'
  );

  compound.beginning = 0;
  compound.ending = 0.4375;
  compound._update();
  var endingVertices = compound._renderer.vertices;
  var endingVertex = endingVertices[endingVertices.length - 1];
  assert.equal(
    endingVertex.command,
    Two.Commands.line,
    'Ending inside an explicit close materializes a line instead of an early Z.'
  );
  assert.ok(
    pointMatches(endingVertex, compound.getPointAt(0.4375)),
    'The explicit-close renderer endpoint matches getPointAt.'
  );

  compound.beginning = 0.4375;
  compound.ending = 0.5;
  compound._update();
  var closingVertices = compound._renderer.vertices;
  assert.ok(
    closingVertices.length === 2 &&
      closingVertices[0].command === Two.Commands.move &&
      closingVertices[1].command === Two.Commands.line,
    'A trim window inside an explicit close is represented as move then line.'
  );
  assert.ok(
    pointMatches(closingVertices[0], compound.getPointAt(0.4375)) &&
      pointMatches(closingVertices[1], compound.getPointAt(0.5)),
    'Both explicit-close trim-window endpoints match getPointAt.'
  );

  function pointMatches(a, b) {
    return (
      !!a &&
      !!b &&
      Math.abs(a.x - b.x) < 0.001 &&
      Math.abs(a.y - b.y) < 0.001
    );
  }
});
