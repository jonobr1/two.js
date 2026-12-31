/**
 * Tests Two.js Svg Rendering Functionality:
 */

(function () {
  QUnit.module('SVGRenderer');

  QUnit.test('Repeating scalar values leaves rendered attributes alone', function (assert) {
    const two = new Two({ width: 100, height: 100 });
    const path = two.makeCircle(25, 25, 10);
    const text = two.makeText('Test', 50, 50);
    const points = two.makePoints(80, 80, 90, 90);

    path.linewidth = 4;
    path.opacity = 0.5;
    path.fillOpacity = 0.75;
    path.fill = '#f00';
    text.size = 20;
    text.strokeOpacity = 0.75;
    text.stroke = '#000';
    points.size = 3;
    two.update();

    const observer = new MutationObserver(function () {});
    observer.observe(two.renderer.domElement, {
      attributes: true,
      subtree: true,
    });

    for (let i = 0; i < 3; i++) {
      path.linewidth = 4;
      path.opacity = 0.5;
      path.fillOpacity = 0.75;
      path.radius = 10;
      path.closed = 1;
      path.rotation = 0;
      path.scale = 1;
      path.fill = '#f00';
      path.ending = 1;
      text.size = 20;
      text.strokeOpacity = 0.75;
      text.stroke = '#000';
      points.size = 3;
      two.update();
    }

    assert.strictEqual(
      observer.takeRecords().length,
      0,
      'No attributes were rewritten'
    );

    path.linewidth = 6;
    assert.strictEqual(path.linewidth, 6, 'The first linewidth write takes effect');
    path.linewidth = 6;
    path.opacity = 0.25;
    assert.strictEqual(path.opacity, 0.25, 'The first opacity write takes effect');
    path.opacity = 0.25;
    two.update();

    assert.deepEqual(
      observer
        .takeRecords()
        .map(function (record) {
          return record.attributeName;
        })
        .sort(),
      ['fill-opacity', 'stroke-opacity', 'stroke-width'],
      'A repeated assignment preserves the pending changes'
    );
    assert.strictEqual(path.renderer.elem.getAttribute('stroke-width'), '6');
    assert.strictEqual(path.renderer.elem.getAttribute('stroke-opacity'), '0.25');
    observer.disconnect();
  });

  QUnit.test('Screen-space strokes update when their parent is scaled', function (assert) {
    const two = new Two({ width: 100, height: 100 });
    const path = two.makeCircle(25, 25, 10);
    const group = two.makeGroup(path);
    path.strokeAttenuation = false;
    path.linewidth = 4;
    two.update();

    const element = path.renderer.elem;
    assert.strictEqual(element.getAttribute('stroke-width'), '4');
    group.scale = 2;
    two.update();
    assert.strictEqual(element.getAttribute('stroke-width'), '2');

    const observer = new MutationObserver(function () {});
    observer.observe(element, { attributes: true });
    group.scale = 2;
    path.linewidth = 4;
    two.update();
    assert.strictEqual(observer.takeRecords().length, 0);
    observer.disconnect();
  });

  QUnit.test('Hidden groups defer child updates until shown', function (assert) {
    const two = new Two({ type: Two.Types.svg, width: 100, height: 100 });
    const path = two.makeCircle(25, 25, 10);
    const group = two.makeGroup(path);
    two.update();

    group.visible = false;
    two.update();
    const element = group.renderer.elem;
    const child = path.renderer.elem;
    assert.strictEqual(element.getAttribute('display'), 'none');
    assert.strictEqual(group._flagVisible, false);

    const observer = new MutationObserver(function () {});
    observer.observe(element, { attributes: true, childList: true, subtree: true });
    const added = new Two.Circle(50, 50, 10);
    group.add(added);
    const originalTransform = child.getAttribute('transform');
    for (let i = 0; i < 3; i++) {
      group.visible = false;
      path.linewidth = i + 2;
      path.translation.x += 5;
      two.update();
    }
    assert.strictEqual(observer.takeRecords().length, 0, 'The hidden subtree is untouched');
    observer.disconnect();

    group.visible = true;
    two.update();
    assert.strictEqual(element.getAttribute('display'), 'inline');
    assert.strictEqual(child.getAttribute('stroke-width'), '4');
    assert.notStrictEqual(child.getAttribute('transform'), originalTransform);
    assert.strictEqual(added.renderer.elem.parentNode, element);
  });

  QUnit.test('Gradient setters skip repeats and keep paint bindings', function (assert) {
    const two = new Two({ width: 100, height: 100 });
    const stop = new Two.Stop(0, '#f00', 0.5);
    const gradient = two.makeLinearGradient(0, 0, 100, 0, stop);
    const path = two.makeCircle(25, 25, 10);
    path.fill = gradient;
    two.update();

    const observer = new MutationObserver(function () {});
    observer.observe(two.renderer.domElement, {
      attributes: true,
      subtree: true,
    });
    stop.opacity = 0.5;
    gradient.spread = 'pad';
    two.update();
    assert.strictEqual(observer.takeRecords().length, 0);

    path.fill = gradient;
    two.update();
    assert.ok(observer.takeRecords().some(function (record) {
      return record.target === path.renderer.elem && record.attributeName === 'fill';
    }), 'Reassigning the same gradient still refreshes the fill');

    stop.opacity = 0.25;
    two.update();
    assert.strictEqual(
      gradient.renderer.elem.querySelector('stop').getAttribute('stop-opacity'),
      '0.25'
    );
    observer.disconnect();
  });

  QUnit.test('A radial gradient renders an initial radius of zero', function (assert) {
    const two = new Two({ width: 100, height: 100 });
    const gradient = two.makeRadialGradient(0, 0, 0, new Two.Stop(0, '#f00'));
    two.makeCircle(25, 25, 10).fill = gradient;
    two.update();
    assert.strictEqual(gradient.renderer.elem.getAttribute('r'), '0');
  });

  QUnit.test('A paused image sequence waits for its selected texture', function (assert) {
    const two = new Two({ width: 100, height: 100 });
    const first = new Two.Texture(document.createElement('canvas'));
    const second = new Two.Texture();
    const sequence = two.makeImageSequence([first, second]);
    two.update();

    sequence.index = 1;
    two.update();
    assert.strictEqual(sequence.fill, second);

    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 12;
    second.image = canvas;
    two.update();
    two.update();
    assert.strictEqual(sequence.width, 24);
    assert.strictEqual(sequence.height, 12);

    const observer = new MutationObserver(function () {});
    observer.observe(sequence.renderer.elem, { attributeFilter: ['fill'] });
    sequence.index = 1;
    two.update();
    assert.strictEqual(observer.takeRecords().length, 0);
    observer.disconnect();
  });

  QUnit.test('Stopping and replacing textures refresh the selected image sequence frame', function (assert) {
    const two = new Two({ width: 100, height: 100 });
    const [first, second, replacement] = [20, 40, 60].map(function (width) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = width / 2;
      return new Two.Texture(canvas);
    });
    const sequence = two.makeImageSequence([first, second]);
    sequence.index = 1;
    two.update();
    assert.strictEqual(sequence.fill, second);

    sequence.stop();
    two.update();
    assert.strictEqual(sequence.index, 0);
    assert.strictEqual(sequence.fill, first);
    assert.strictEqual(sequence.width, 20);
    assert.strictEqual(sequence.height, 10);

    sequence.textures = [replacement, second];
    two.update();
    assert.strictEqual(sequence.fill, replacement);
    assert.strictEqual(sequence.width, 60);
    assert.strictEqual(sequence.height, 30);
    assert.strictEqual(
      sequence.renderer.elem.getAttribute('fill'),
      'url(#' + replacement.id + ')'
    );
  });

  QUnit.test('Two.makeLine', function (assert) {
    assert.expect(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var line = two.makeLine(0, 0, two.width, two.height);

    two.update();

    var elem = two.renderer.domElement.querySelector('#' + line.id);

    assert.equal(
      elem.getAttribute('d'),
      'M 0 0 L 400 400 ',
      'Two.makeLine applies d attribute properly.'
    );

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('Two.makeRectangle', function (assert) {
    assert.expect(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var rect = two.makeRectangle(two.width / 2, two.height / 2, 100, 100);

    two.update();

    var elem = two.renderer.domElement.querySelector('#' + rect.id);

    assert.equal(
      elem.getAttribute('d'),
      'M -50 -50 L 50 -50 L 50 50 L -50 50 Z ',
      'Two.makeRectangle applies d attribute properly.'
    );

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('Two.makeEllipse', function (assert) {
    assert.expect(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var ellipse = two.makeEllipse(two.width / 2, two.height / 2, 100, 100);

    two.update();

    var elem = two.renderer.domElement.querySelector('#' + ellipse.id);

    assert.equal(
      elem.getAttribute('d'),
      'M 100 0 C 100 55.228474 55.228474 100 0 100 C -55.228475 100 -100 55.228474 -100 0 C -100.000001 -55.228475 -55.228475 -100 -0.000001 -100 C 55.228474 -100.000001 100 -55.228475 100 0 Z ',
      'Two.makeEllipse applies d attribute properly.'
    );

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('Two.makeCircle', function (assert) {
    assert.expect(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var circle = two.makeCircle(two.width / 2, two.height / 2, 50);

    two.update();

    var elem = two.renderer.domElement.querySelector('#' + circle.id);

    assert.equal(
      elem.getAttribute('d'),
      'M 50 0 C 50 27.614237 27.614237 50 0 50 C -27.614238 50 -50 27.614237 -50 0 C -50.000001 -27.614238 -27.614238 -50 -0.000001 -50 C 27.614237 -50.000001 50 -27.614238 50 0 Z ',
      'Two.makeCircle applies d attribute properly.'
    );

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('Imported shapes only inherit what SVG passes on', function (assert) {
    function check(connected, markup, expected) {
      var two = new Two({ type: Two.Types.svg, width: 100, height: 100 });
      var holder = document.createElement('div');
      holder.innerHTML = '<svg width="100" height="100">' + markup + '</svg>';
      if (connected) {
        document.body.appendChild(holder);
      }
      var shape = two.interpret(holder.firstChild);
      if (connected) {
        document.body.removeChild(holder);
      }

      var opacity = 1;
      while (shape.children) {
        opacity *= shape.opacity;
        shape = shape.children[0];
      }
      var message = markup + (connected ? ' in the page' : ' outside of the page');
      assert.equal(shape.linewidth, expected.linewidth || 1, message + ', width');
      assert.equal(
        Math.round(opacity * shape.opacity * 100) / 100,
        expected.opacity || 1,
        message + ', opacity'
      );
      assert.equal(shape.fillOpacity, expected.fillOpacity || 1, message + ', fill');
      assert.equal(!!shape.mask, !!expected.mask, message + ', mask');
    }

    [true, false].forEach(function (connected) {
      var rect = '<rect width="20" height="20" stroke="red" />';
      check(connected, '<g stroke-width="3"><g><g>' + rect + '</g></g></g>', {
        linewidth: 3,
      });
      check(
        connected,
        '<g stroke-width="3"><g stroke-width="5">' + rect + '</g></g>',
        { linewidth: 5 }
      );
      check(connected, '<g opacity="0.4"><g>' + rect + '</g></g>', {
        opacity: 0.4,
      });
      check(connected, '<g style="opacity: 0.4">' + rect + '</g>', {
        opacity: 0.4,
      });
      check(connected, '<g fill-opacity="0.5"><g>' + rect + '</g></g>', {
        fillOpacity: 0.5,
      });
      check(
        connected,
        '<defs><clipPath id="clip"><circle r="5" /></clipPath></defs>' +
          '<g clip-path="url(#clip)">' + rect + '</g>',
        {}
      );
    });
  });

  QUnit.test('Two.makePoints', function (assert) {
    assert.expect(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var points = two.makePoints(200, 200, 205, 200, 195, 200);

    two.update();

    var elem = two.renderer.domElement.querySelector('#' + points.id);
    assert.equal(
      elem.getAttribute('d'),
      'M 200 199.5 a 0.5 0.5 0 1 0 0.001 0 ZM 205 199.5 a 0.5 0.5 0 1 0 0.001 0 ZM 195 199.5 a 0.5 0.5 0 1 0 0.001 0 Z',
      'Two.makePoints applies d attribute properly.'
    );

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('Two.makePath', function (assert) {
    assert.expect(2);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var amount = 20;
    var points = [];
    for (var i = 0; i < amount; i++) {
      var pct = i / amount;
      var x = pct * 300 + 50;
      var y = i % 2 ? 25 : 75;
      points.push(new Two.Anchor(x, y));
    }
    var poly = two.makePath(points, true);
    var path = two.makePath();

    two.update();

    var elem = two.renderer.domElement.querySelector('#' + poly.id);
    assert.equal(
      elem.getAttribute('d'),
      'M -142.5 25 L -127.5 -25 L -112.5 25 L -97.5 -25 L -82.5 25 L -67.5 -25 L -52.5 25 L -37.5 -25 L -22.5 25 L -7.5 -25 L 7.5 25 L 22.5 -25 L 37.5 25 L 52.5 -25 L 67.5 25 L 82.5 -25 L 97.5 25 L 112.5 -25 L 127.5 25 L 142.5 -25 ',
      'Two.makePath applies d attribute properly.'
    );

    elem = two.renderer.domElement.querySelector('#' + path.id);
    assert.equal(
      elem.getAttribute('transform'),
      'matrix(1 0 0 1 0 0)',
      'Two.makePath applies transform attribute properly.'
    );

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('Two.makeCurve', function (assert) {
    assert.expect(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var amount = 20;
    var points = [];
    for (var i = 0; i < amount; i++) {
      var pct = i / amount;
      var x = pct * 300 + 50;
      var y = i % 2 ? 25 : 75;
      points.push(new Two.Anchor(x, y));
    }
    var curve = two.makeCurve(points, true);

    two.update();

    var elem = two.renderer.domElement.querySelector('#' + curve.id);

    assert.equal(
      elem.getAttribute('d'),
      'M -142.5 25 C -142.5 25 -144.726506 -25 -127.5 -25 C -110.273495 -25 -129.726506 24.999999 -112.5 25 C -95.273495 25 -114.726506 -25 -97.5 -25 C -80.273495 -25 -99.726506 24.999999 -82.5 25 C -65.273495 25 -84.726506 -25 -67.5 -25 C -50.273495 -25 -69.726506 24.999999 -52.5 25 C -35.273495 25 -54.726506 -25 -37.5 -25 C -20.273495 -25 -39.726506 24.999999 -22.5 25 C -5.273495 25 -24.726506 -25 -7.5 -25 C 9.726505 -25 -9.726506 24.999999 7.5 25 C 24.726505 25 5.273494 -25 22.5 -25 C 39.726505 -25 20.273494 24.999999 37.5 25 C 54.726505 25 35.273494 -25 52.5 -25 C 69.726505 -25 50.273494 24.999999 67.5 25 C 84.726505 25 65.273494 -25 82.5 -25 C 99.726505 -25 80.273494 24.999999 97.5 25 C 114.726505 25 95.273494 -25 112.5 -25 C 129.726505 -25 110.273494 24.999999 127.5 25 C 144.726505 25 142.5 -25 142.5 -25 ',
      'The d attribute set properly.'
    );

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('Two.makeLinearGradient', function (assert) {
    assert.expect(8);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var gradient = two.makeLinearGradient(
      0,
      -two.height / 2,
      0,
      two.height / 2,
      new Two.Gradient.Stop(0, 'rgb(255, 100, 100)'),
      new Two.Gradient.Stop(1, 'rgb(100, 100, 255)')
    );

    var rect = two.makeRectangle(
      two.width / 2,
      two.height / 2,
      two.width / 4,
      two.height / 4
    );
    rect.fill = gradient;

    two.update();

    var elem = two.renderer.domElement.querySelector('#' + gradient.id);

    assert.equal(
      elem.tagName,
      'linearGradient',
      'Two.LinearGradient renders as a <linear-gradient /> tag.'
    );
    assert.equal(
      parseFloat(elem.getAttribute('x1')),
      0,
      'The x1 attribute applied properly.'
    );
    assert.equal(
      parseFloat(elem.getAttribute('y1')),
      -200,
      'The y1 attribute applied properly.'
    );
    assert.equal(
      parseFloat(elem.getAttribute('x2')),
      0,
      'The x2 attribute applied properly.'
    );
    assert.equal(
      parseFloat(elem.getAttribute('y2')),
      200,
      'The y2 attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('spreadMethod'),
      'pad',
      'The spreadMethod attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('gradientUnits'),
      'objectBoundingBox',
      'The gradientUnits attribute applied properly.'
    );
    assert.equal(
      elem.innerHTML,
      '<stop offset="0%" stop-color="rgb(255, 100, 100)" stop-opacity="1"></stop><stop offset="100%" stop-color="rgb(100, 100, 255)" stop-opacity="1"></stop>',
      'The innerHTML applied properly.'
    );

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('Two.makeRadialGradient', function (assert) {
    assert.expect(9);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var gradient = two.makeRadialGradient(
      0,
      0,
      two.width / 2,
      new Two.Gradient.Stop(0, 'rgb(255, 100, 100)'),
      new Two.Gradient.Stop(1, 'rgb(100, 100, 255)')
    );

    var rect = two.makeRectangle(
      two.width / 2,
      two.height / 2,
      two.width / 4,
      two.height / 4
    );
    rect.fill = gradient;

    two.update();

    var elem = two.renderer.domElement.querySelector('#' + gradient.id);

    assert.equal(
      elem.tagName,
      'radialGradient',
      'Two.RadialGradient renders as a <radial-gradient /> tag.'
    );
    assert.equal(
      parseFloat(elem.getAttribute('cx')),
      0,
      'The cx attribute applied properly.'
    );
    assert.equal(
      parseFloat(elem.getAttribute('cy')),
      0,
      'The cy attribute applied properly.'
    );
    assert.equal(
      parseFloat(elem.getAttribute('fx')),
      0,
      'The fx attribute applied properly.'
    );
    assert.equal(
      parseFloat(elem.getAttribute('fy')),
      0,
      'The fy attribute applied properly.'
    );
    assert.equal(
      parseFloat(elem.getAttribute('r')),
      200,
      'The r attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('spreadMethod'),
      'pad',
      'The spreadMethod attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('gradientUnits'),
      'objectBoundingBox',
      'The gradeintUnits attribute applied properly.'
    );
    assert.equal(
      elem.innerHTML,
      '<stop offset="0%" stop-color="rgb(255, 100, 100)" stop-opacity="1"></stop><stop offset="100%" stop-color="rgb(100, 100, 255)" stop-opacity="1"></stop>',
      'The innerHTML applied properly.'
    );

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeImage (Simple)', function (assert) {
    assert.expect(2);
    assert.done = assert.async(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var path = '/tests/images/spritesheet.jpg';
    var image = two.makeImage(path, two.width / 2, two.height / 2, 150, 100);
    var texture = image.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      var elem = two.renderer.domElement.querySelector('#' + image.id);
      var id = texture.id;

      assert.equal(
        'url(#' + id + ')',
        elem.getAttribute('fill'),
        'Two.Image applied the correct texture properly.'
      );
      assert.equal(image.mode, 'fill', 'Two.Image uses default fill mode.');
      assert.done();
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();
    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeImage (Mode: fit)', function (assert) {
    assert.expect(2);
    assert.done = assert.async(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var path = '/tests/images/spritesheet.jpg';
    var image = two.makeImage(
      path,
      two.width / 2,
      two.height / 2,
      150,
      100,
      'fit'
    );
    var texture = image.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      var elem = two.renderer.domElement.querySelector('#' + image.id);
      var id = texture.id;

      assert.equal(
        'url(#' + id + ')',
        elem.getAttribute('fill'),
        'Two.Image applied the correct texture properly in fit mode.'
      );
      assert.equal(
        image.mode,
        'fit',
        'Two.Image mode property is set correctly to fit.'
      );
      assert.done();
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();
    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeImage (Mode: fill)', function (assert) {
    assert.expect(2);
    assert.done = assert.async(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var path = '/tests/images/spritesheet.jpg';
    var image = two.makeImage(
      path,
      two.width / 2,
      two.height / 2,
      150,
      100,
      'fill'
    );
    var texture = image.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      var elem = two.renderer.domElement.querySelector('#' + image.id);
      var id = texture.id;

      assert.equal(
        'url(#' + id + ')',
        elem.getAttribute('fill'),
        'Two.Image applied the correct texture properly in fill mode.'
      );
      assert.equal(
        image.mode,
        'fill',
        'Two.Image mode property is set correctly to fill.'
      );
      assert.done();
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();
    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeImage (Mode: crop)', function (assert) {
    assert.expect(2);
    assert.done = assert.async(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var path = '/tests/images/spritesheet.jpg';
    var image = two.makeImage(
      path,
      two.width / 2,
      two.height / 2,
      150,
      100,
      'crop'
    );
    var texture = image.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      var elem = two.renderer.domElement.querySelector('#' + image.id);
      var id = texture.id;

      assert.equal(
        'url(#' + id + ')',
        elem.getAttribute('fill'),
        'Two.Image applied the correct texture properly in crop mode.'
      );
      assert.equal(
        image.mode,
        'crop',
        'Two.Image mode property is set correctly to crop.'
      );
      assert.done();
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();
    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeImage (Mode: tile)', function (assert) {
    assert.expect(2);
    assert.done = assert.async(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var path = '/tests/images/spritesheet.jpg';
    var image = two.makeImage(
      path,
      two.width / 2,
      two.height / 2,
      150,
      100,
      'tile'
    );
    var texture = image.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      var elem = two.renderer.domElement.querySelector('#' + image.id);
      var id = texture.id;

      assert.equal(
        'url(#' + id + ')',
        elem.getAttribute('fill'),
        'Two.Image applied the correct texture properly in tile mode.'
      );
      assert.equal(
        image.mode,
        'tile',
        'Two.Image mode property is set correctly to tile.'
      );
      assert.done();
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();
    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeImage (Mode switching)', function (assert) {
    assert.expect(3);
    assert.done = assert.async(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var path = '/tests/images/spritesheet.jpg';
    var image = two.makeImage(
      path,
      two.width / 2,
      two.height / 2,
      150,
      100,
      'fit'
    );
    var texture = image.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      var elem = two.renderer.domElement.querySelector('#' + image.id);
      var id = texture.id;

      assert.equal(
        'url(#' + id + ')',
        elem.getAttribute('fill'),
        'Two.Image applied the correct texture properly in initial fit mode.'
      );
      assert.equal(
        image.mode,
        'fit',
        'Two.Image initial mode property is set correctly to fit.'
      );

      // Change mode and verify
      image.mode = 'fill';
      two.update();

      assert.equal(
        image.mode,
        'fill',
        'Two.Image mode property changes correctly from fit to fill.'
      );
      assert.done();
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();
    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeSprite (Simple)', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var path = '/tests/images/sequence/00000.png';
    var sprite = two.makeSprite(path, two.width / 2, two.height / 2);
    var texture = sprite.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      var elem = two.renderer.domElement.querySelector('#' + sprite.id);
      var id = texture.id;

      assert.equal(
        'url(#' + id + ')',
        elem.getAttribute('fill'),
        'Two.Sprite applied the correct texture properly.'
      );
      assert.done();
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();
    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeImageSequence', function (assert) {
    assert.expect(2);
    assert.done = assert.async(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var paths = [];
    for (var i = 0; i < 30; i++) {
      paths.push('/tests/images/sequence/' + QUnit.Utils.digits(i, 5) + '.png');
    }
    var sequence = two.makeImageSequence(
      paths,
      two.width / 2,
      two.height / 2,
      2
    );
    sequence.index = 3;
    var texture = sequence.textures[sequence.index];

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);

      two.update();

      var elem = two.renderer.domElement.querySelector('#' + sequence.id);
      var id = sequence.textures[sequence.index].id;

      assert.equal(
        'url(#' + id + ')',
        elem.getAttribute('fill'),
        'Two.ImageSequence applied the correct texture properly.'
      );

      sequence.index = 7;
      id = sequence.textures[sequence.index].id;

      two.update();

      assert.equal(
        'url(#' + id + ')',
        elem.getAttribute('fill'),
        'Two.ImageSequence can change index properly.'
      );

      assert.done();
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();

    two.renderer.domElement.style.cursor = 'pointer';
    two.renderer.domElement.addEventListener(
      'click',
      function () {
        if (two.playing) {
          two.pause();
        } else {
          sequence.loop = true;
          sequence.play();
          two.play();
        }
      },
      false
    );

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeSprite', function (assert) {
    assert.expect(2);
    assert.done = assert.async(1);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var path = '/tests/images/spritesheet.jpg';
    var sprite = two.makeSprite(
      path,
      two.width / 2,
      two.height / 2,
      4,
      4,
      2,
      false
    );
    var texture = sprite.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      assert.ok(true, 'Two.Sprite created properly.');

      sprite.index = 10;
      two.update();

      var elem = texture._renderer.elem;
      var statement = [
        elem.getAttribute('x'),
        elem.getAttribute('y'),
        elem.getAttribute('width'),
        elem.getAttribute('height'),
      ].join(',');

      assert.equal(
        statement,
        '-640,-640,1025,1025',
        'Two.Sprite changed index properly.'
      );
      assert.done();
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();

    two.renderer.domElement.style.cursor = 'pointer';
    two.renderer.domElement.addEventListener(
      'click',
      function () {
        if (two.playing) {
          two.pause();
        } else {
          sprite.loop = true;
          sprite.play();
          two.play();
        }
      },
      false
    );

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('Two.makeGroup', function (assert) {
    assert.expect(2);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var group = two.makeGroup();
    group.className = 'hello world';
    two.update();

    var elem = two.renderer.domElement.querySelector('#' + group.id);

    assert.equal(elem.tagName, 'g', 'Two.Group renders as a <g/> tag.');
    assert.equal(
      elem.getAttribute('class'),
      'hello world',
      'The class attribute applied properly.'
    );

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('Two.makeText', function (assert) {
    assert.expect(17);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var text = two.makeText('Hello World', two.width / 2, two.height / 2);
    text.fill = '#00aeff';
    text.noStroke();

    text.className = 'hello world';

    two.update();

    var elem = two.renderer.domElement.querySelector('#' + text.id);

    assert.equal(elem.tagName, 'text', 'Two.Text renders as a <text /> tag.');
    assert.equal(
      elem.getAttribute('transform'),
      'matrix(1 0 0 1 200 200)',
      'The transform attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('font-family'),
      'sans-serif',
      'The font-family attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('font-size'),
      '13',
      'The font-size proeprty applied properly'
    );
    assert.equal(
      elem.getAttribute('line-height'),
      '17',
      'The line-height attribute applied properly'
    );
    assert.equal(
      elem.getAttribute('text-anchor'),
      'middle',
      'The text-anchor attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('dominant-baseline'),
      'middle',
      'The dominant-baseline attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('font-style'),
      'normal',
      'The font-style attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('font-weight'),
      '500',
      'The font-weight attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('text-decoration'),
      'none',
      'The text-decoration attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('fill'),
      '#00aeff',
      'The fill attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('stroke-width'),
      '0',
      'The stroke-width attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('opacity'),
      '1',
      'The opacity attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('visibility'),
      'visible',
      'The visibility attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('class'),
      'hello world',
      'The class attribute applied properly.'
    );
    assert.equal(
      elem.getAttribute('direction', 'ltr'),
      'ltr',
      'The direction attribute applied properly.'
    );
    assert.equal(
      elem.innerHTML,
      text.value,
      'The value attribute applied properly.'
    );

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('Styles', function (assert) {
    assert.expect(9);

    var two = new Two({
      width: 400,
      height: 400,
    });

    var shape = two.makeRectangle(two.width / 2, two.height / 2, 50, 50);

    shape.rotation = Math.PI / 2;
    shape.scale = 0.5;

    shape.fill = 'lightcoral';
    shape.stroke = '#333';
    shape.linewidth = 10;
    shape.opacity = 0.5;
    shape.join = 'miter';
    shape.cap = 'butt';
    shape.miter = 10;
    shape.className = 'pretty';

    shape.closed = false;
    shape.curved = true;

    shape.visible = false;
    shape.visible = true;

    // Update Rendering
    two.update();

    var elem = two.renderer.domElement.querySelector('#' + shape.id);
    var matrix = elem.getAttribute('transform');
    assert.equal(
      matrix.match(/matrix\((.*)\)/)[1],
      shape._matrix.toString(),
      'Two.Shape._matrix gets and sets properly.'
    );

    assert.equal(
      elem.getAttribute('fill'),
      shape.fill,
      'Two.Shape.fill gets and sets properly.'
    );
    assert.equal(
      elem.getAttribute('stroke'),
      shape.stroke,
      'Two.Shape.stroke gets and sets properly.'
    );
    assert.equal(
      elem.getAttribute('stroke-linejoin'),
      shape.join,
      'Two.Shape.join gets and sets properly.'
    );
    assert.equal(
      elem.getAttribute('stroke-linecap'),
      shape.cap,
      'Two.Shape.cap gets and sets properly.'
    );
    assert.equal(
      elem.getAttribute('visibility'),
      'visible',
      'Two.Shape.visible gets and sets properly.'
    );
    assert.equal(
      elem.getAttribute('stroke-miterlimit'),
      shape.miter,
      'Two.Shape.miter gets and sets properly.'
    );
    assert.equal(
      elem.getAttribute('class'),
      shape.className,
      'Two.Shape.className gets and sets properly.'
    );
    assert.ok(
      elem.getAttribute('stroke-opacity') == shape.opacity &&
        elem.getAttribute('fill-opacity') == shape.opacity,
      'Two.Shape.opacity gets and sets properly.'
    );

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });
})();
