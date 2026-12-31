/**
 * Tests Two.js WebGl Rendering Functionality:
 */

(function () {
  QUnit.module('WebGLRenderer');

  var getRatio = function (v) {
    return Math.round(window.devicePixelRatio);
  };
  var deviceRatio = getRatio(document.createElement('canvas').getContext('2d'));
  var suffix = '@' + deviceRatio + 'x.png';

  QUnit.test('Screen-space strokes refresh their texture on zoom', function (assert) {
    const two = new Two({ type: Two.Types.webgl, width: 100, height: 100 });
    const path = two.makeCircle(25, 25, 10);
    const group = two.makeGroup(path);
    path.strokeAttenuation = false;
    path.linewidth = 4;
    two.update();

    const gl = two.renderer.ctx;
    const texImage2D = gl.texImage2D;
    let uploads = 0;
    gl.texImage2D = function () {
      uploads++;
      return texImage2D.apply(this, arguments);
    };

    try {
      group.scale = 2;
      path.linewidth = 4;
      two.update();
      assert.strictEqual(uploads, 1, 'Zoom refreshes the stroke texture');

      group.scale = 2;
      path.linewidth = 4;
      two.update();
      assert.strictEqual(uploads, 1, 'The next identical frame reuses the texture');

      group.translation.x = 10;
      two.update();
      assert.strictEqual(uploads, 1, 'Panning keeps the effective stroke width');
    } finally {
      gl.texImage2D = texImage2D;
    }
  });

  QUnit.test('Two.makeLine', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 400,
      height: 400,
      ratio: deviceRatio,
    }).appendTo(document.body);

    two.makeLine(0, 0, two.width, two.height);

    two.update();

    QUnit.Utils.compare.call(
      assert,
      './images/canvas/line' + suffix,
      two.renderer,
      'Two.makeLine renders properly.'
    );
  });

  QUnit.test('Two.makeRectangle', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 400,
      height: 400,
      ratio: deviceRatio,
    });

    two.makeRectangle(two.width / 2, two.height / 2, 100, 100);

    two.update();

    QUnit.Utils.compare.call(
      assert,
      './images/canvas/rectangle' + suffix,
      two.renderer,
      'Two.makeRectangle renders properly.'
    );
  });

  QUnit.test('Two.makeEllipse', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 400,
      height: 400,
      ratio: deviceRatio,
    });

    two.makeEllipse(two.width / 2, two.height / 2, 100, 100);

    two.update();

    QUnit.Utils.compare.call(
      assert,
      './images/canvas/ellipse' + suffix,
      two.renderer,
      'Two.makeEllipse renders properly.'
    );
  });

  QUnit.test('Two.makeCircle', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 400,
      height: 400,
      ratio: deviceRatio,
    });

    two.makeCircle(two.width / 2, two.height / 2, 50);

    two.update();

    QUnit.Utils.compare.call(
      assert,
      './images/canvas/circle' + suffix,
      two.renderer,
      'Two.makeCircle renders properly.'
    );
  });

  QUnit.test('Two.makePoints', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 400,
      height: 400,
      ratio: 1,
    });

    var points = two.makePoints(200, 200, 220, 200, 180, 200);
    points.size = 10;
    points.noStroke();
    points.fill = '#00AEFF';

    two.update();

    QUnit.Utils.compare.call(
      assert,
      './images/canvas/points' + suffix,
      two.renderer,
      'Two.makePoints renders properly.'
    );
  });

  QUnit.test('Two.makePath', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 400,
      height: 400,
      ratio: deviceRatio,
    });

    var amount = 20;
    var points = [];
    for (var i = 0; i < amount; i++) {
      var pct = i / amount;
      var x = pct * 300 + 50;
      var y = i % 2 ? 25 : 75;
      points.push(new Two.Anchor(x, y));
    }
    two.makePath(points, true);

    two.update();

    QUnit.Utils.compare.call(
      assert,
      './images/canvas/polygon' + suffix,
      two.renderer,
      'Two.makePath renders properly.'
    );
  });

  QUnit.test('Two.makeCurve', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 400,
      height: 400,
      ratio: deviceRatio,
    });

    var amount = 20;
    var points = [];
    for (var i = 0; i < amount; i++) {
      var pct = i / amount;
      var x = pct * 300 + 50;
      var y = i % 2 ? 25 : 75;
      points.push(new Two.Anchor(x, y));
    }
    two.makeCurve(points, true);

    two.update();

    QUnit.Utils.compare.call(
      assert,
      './images/canvas/curve' + suffix,
      two.renderer,
      'Two.makeCurve renders properly.'
    );
  });

  QUnit.test('Two.makeLinearGradient', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 400,
      height: 400,
      ratio: deviceRatio,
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

    QUnit.Utils.compare.call(
      assert,
      './images/canvas/linear-gradient' + suffix,
      two.renderer,
      'Two.makeLinearGradient renders properly.'
    );
  });

  QUnit.test('Two.RadialGradient places its center and focal point', function (assert) {
    var two = new Two({ type: Two.Types.webgl, width: 200, height: 200, ratio: 1 });
    var redAt = function (x, y) {
      var canvas = document.createElement('canvas');
      canvas.width = canvas.height = 200;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(two.renderer.domElement, 0, 0);
      return ctx.getImageData(x, y, 1, 1).data[0];
    };

    var gradient = new Two.RadialGradient(
      0.5,
      0.5,
      0.5,
      [new Two.Stop(0, '#fff'), new Two.Stop(1, '#000')],
      0.75,
      0.5
    );
    var rect = two.makeRectangle(100, 100, 200, 200);
    rect.noStroke();
    rect.fill = gradient;
    two.update();

    // The circle spans x = 0 to 200 and its focal point is at x = 150.
    assert.ok(redAt(150, 100) > 245, 'The first color is at the focal point');
    assert.ok(redAt(2, 100) < 10, 'The last color is on the left edge');
    assert.ok(redAt(197, 100) < 20, 'The last color is on the right edge');
    assert.ok(Math.abs(redAt(75, 100) - 128) < 8, 'Left half way');
    assert.ok(Math.abs(redAt(175, 100) - 128) < 8, 'Right half way');

    gradient.center.set(0.25, 0.5);
    gradient.focal.set(0.25, 0.5);
    gradient.radius = 0.25;
    two.update();

    assert.ok(redAt(50, 100) > 245, 'A moved center is at a quarter');
    assert.ok(redAt(98, 100) < 15, 'A moved circle ends at half');

    rect.height = 50;
    rect.fill = new Two.RadialGradient(0.5, 0.5, 0.5, [
      new Two.Stop(0, '#fff'),
      new Two.Stop(1, '#f00'),
    ], 0.9, 0.5);
    two.update();

    assert.ok(redAt(5, 100) > 245, 'A wide shape is filled on the left');
    assert.ok(redAt(195, 100) > 245, 'A wide shape is filled on the right');
  });

  QUnit.test('Two.makeRadialGradient', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 400,
      height: 400,
      ratio: deviceRatio,
    });

    var gradient = two.makeRadialGradient(
      0.5,
      0.5,
      2,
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

    QUnit.Utils.compare.call(
      assert,
      './images/canvas/radial-gradient' + suffix,
      two.renderer,
      'Two.makeLinearGradient renders properly.'
    );
  });

  QUnit.test('Gradients follow the size of their shape', function (assert) {
    var two = new Two({ type: Two.Types.webgl, width: 200, height: 200, ratio: 1 });
    // The red channel along the middle of the canvas.
    var reds = function () {
      var canvas = document.createElement('canvas');
      canvas.width = canvas.height = 200;
      var ctx = canvas.getContext('2d');
      two.update();
      ctx.drawImage(two.renderer.domElement, 0, 0);
      return Array.prototype.slice.call(arguments).map(function (x) {
        return ctx.getImageData(x, 100, 1, 1).data[0];
      });
    };
    var matches = function (actual, expected, message) {
      assert.ok(
        actual.every(function (value, i) {
          return Math.abs(value - expected[i]) <= 8;
        }),
        message + ': ' + actual.join(', ')
      );
    };
    var stops = function () {
      return [new Two.Stop(0, '#000'), new Two.Stop(1, '#f00')];
    };

    var rect = two.makeRectangle(100, 100, 40, 40);
    rect.noStroke();
    rect.fill = new Two.LinearGradient(0, 0, 1, 0, stops());
    matches(reds(90, 100, 110), [64, 128, 191], 'At its first size');

    rect.width = 160;
    matches(reds(60, 100, 140), [64, 128, 191], 'After a resize');

    rect.width = 40;
    rect.scale = 4;
    matches(reds(60, 100, 140), [64, 128, 191], 'When scaled');

    rect.scale = 1;
    rect.width = 80;
    rect.stroke = 'transparent';
    rect.linewidth = 80;
    matches(reds(80, 100, 120), [64, 128, 191], 'Without its stroke');

    rect.fill = 'red';
    rect.width = 160;
    two.update();
    rect.fill = new Two.LinearGradient(0, 0, 1, 0, stops());
    matches(reds(60, 100, 140), [64, 128, 191], 'Resized with a plain fill');
    rect.remove();

    var path = new Two.Path(
      [
        new Two.Anchor(20, 20),
        new Two.Anchor(180, 20),
        new Two.Anchor(180, 180),
        new Two.Anchor(20, 180),
      ],
      true
    );
    path.noStroke();
    path.fill = new Two.LinearGradient(0, 0, 1, 0, stops());
    two.add(path);
    matches(reds(60, 100, 140), [64, 128, 191], 'Without a centered origin');

    path.fill = new Two.RadialGradient(0.5, 0.5, 0.5, stops());
    matches(reds(60, 100, 140), [128, 0, 128], 'A radial gradient');
    path.vertices[0].x = path.vertices[3].x = 100;
    matches(reds(120, 140, 160), [128, 0, 128], 'A resized radial gradient');
    path.remove();

    var line = two.makeLine(100, 20, 100, 180);
    line.linewidth = 160;
    line.stroke = new Two.LinearGradient(0, 0, 1, 0, stops());
    matches(reds(60, 100, 140), [64, 128, 191], 'A straight line');
    line.remove();

    var text = two.makeText('\u2588\u2588\u2588\u2588', 100, 100, { size: 60 });
    text.fill = new Two.LinearGradient(0, 0, 1, 0, stops());
    matches(reds(100), [128], 'Text');

    var measure = Two.Text.Measure;
    var calls = 0;
    Two.Text.Measure = function () {
      calls++;
      return measure.apply(this, arguments);
    };
    try {
      two.update();
      assert.strictEqual(calls, 0, 'Text is not measured again');
      text.size = 40;
      two.update();
      assert.strictEqual(calls, 1, 'Text is measured after a change');
    } finally {
      Two.Text.Measure = measure;
    }

    text.size = 15;
    two.update();
    text.fill = 'red';
    text.size = 60;
    two.update();
    text.fill = new Two.LinearGradient(0, 0, 1, 0, stops());
    var edge = Two.Text.Measure(text).width / 4;
    matches(reds(100 - edge, 100 + edge), [64, 191], 'Text resized with a plain fill');
    text.remove();

    var points = two.makePoints(50, 50, 100, 100);
    points.fill = new Two.LinearGradient(0, 0, 1, 0, stops());
    two.update();
    assert.ok(
      isFinite(points.getBoundingClientRect().width),
      'Two.Points can be measured'
    );
    points.fill = 'red';
    points.linewidth = 12;
    two.update();
    points.fill = new Two.LinearGradient(0, 0, 1, 0, stops());
    two.update();
    assert.strictEqual(
      points.fill._renderer.box.width,
      12,
      'Points changed with a plain fill'
    );
  });

  QUnit.test('two.makeImage (Simple)', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 200,
      height: 100,
      ratio: deviceRatio,
    });

    var path = '/tests/images/spritesheet.jpg';
    var image = two.makeImage(path, two.width / 2, two.height / 2, 200, 100);
    var texture = image.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      QUnit.Utils.compare.call(
        assert,
        './images/canvas/image-fill' + suffix,
        two.renderer,
        'Two.makeImage renders properly with default fill mode.'
      );
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeImage (Mode: fit)', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 200,
      height: 100,
      ratio: deviceRatio,
    });

    var path = '/tests/images/spritesheet.jpg';
    var image = two.makeImage(
      path,
      two.width / 2,
      two.height / 2,
      200,
      100,
      'fit'
    );
    var texture = image.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      QUnit.Utils.compare.call(
        assert,
        './images/canvas/image-fit' + suffix,
        two.renderer,
        'Two.makeImage renders properly in fit mode.'
      );
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeImage (Mode: fill)', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 200,
      height: 100,
      ratio: deviceRatio,
    });

    var path = '/tests/images/spritesheet.jpg';
    var image = two.makeImage(
      path,
      two.width / 2,
      two.height / 2,
      200,
      100,
      'fill'
    );
    var texture = image.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      QUnit.Utils.compare.call(
        assert,
        './images/canvas/image-fill' + suffix,
        two.renderer,
        'Two.makeImage renders properly in fill mode.'
      );
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('Radial gradients are ellipses on wide and tall paths', function (assert) {
    var two = new Two({
      type: Two.Types.webgl,
      width: 100,
      height: 100,
      ratio: 1,
    });

    function read(points) {
      two.update();
      var canvas = document.createElement('canvas');
      canvas.width = canvas.height = 100;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(two.renderer.domElement, 0, 0);
      return points.map(function (point) {
        var data = ctx.getImageData(point[0], point[1], 1, 1).data;
        return data[3] < 255 ? 'none' : data[0] > data[2] ? 'red' : 'blue';
      });
    }

    var stops = [
      new Two.Stop(0, 'red'),
      new Two.Stop(0.99, 'red'),
      new Two.Stop(1, 'blue'),
    ];
    var rect = two.makeRectangle(50, 50, 90, 30);
    rect.noStroke();
    rect.fill = new Two.RadialGradient(0.5, 0.5, 0.5, stops);
    assert.deepEqual(
      read([[50, 50], [10, 50], [90, 50], [50, 38], [10, 38], [90, 62], [2, 50], [50, 30]]),
      ['red', 'red', 'red', 'red', 'blue', 'blue', 'none', 'none'],
      'wide'
    );

    rect.width = 30;
    rect.height = 90;
    assert.deepEqual(
      read([[50, 50], [50, 10], [50, 90], [38, 50], [38, 10], [62, 90]]),
      ['red', 'red', 'red', 'red', 'blue', 'blue'],
      'tall, after a change'
    );

    // The center of the ellipse is on the left side
    rect.width = 90;
    rect.height = 30;
    rect.fill.center.x = rect.fill.focal.x = 0;
    assert.deepEqual(
      read([[8, 50], [45, 50], [55, 50], [8, 38], [40, 38]]),
      ['red', 'red', 'blue', 'red', 'blue'],
      'with another center'
    );

    rect.fill.units = 'userSpaceOnUse';
    rect.fill.radius = 20;
    assert.deepEqual(
      read([[50, 50], [68, 50], [72, 50]]),
      ['red', 'red', 'blue'],
      'still a circle in user space'
    );
  });

  QUnit.test('two.makeImage (Mode: crop)', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 200,
      height: 100,
      ratio: deviceRatio,
    });

    var path = '/tests/images/spritesheet.jpg';
    var image = two.makeImage(
      path,
      two.width / 2,
      two.height / 2,
      200,
      100,
      'crop'
    );
    var texture = image.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      QUnit.Utils.compare.call(
        assert,
        './images/canvas/image-crop' + suffix,
        two.renderer,
        'Two.makeImage renders properly in crop mode.'
      );
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeImage (Mode: tile)', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 200,
      height: 100,
      ratio: deviceRatio,
    });

    var path = '/tests/images/spritesheet.jpg';
    var image = two.makeImage(
      path,
      two.width / 2,
      two.height / 2,
      200,
      100,
      'tile'
    );
    var texture = image.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      QUnit.Utils.compare.call(
        assert,
        './images/canvas/image-tile' + suffix,
        two.renderer,
        'Two.makeImage renders properly in tile mode.'
      );
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeImage (Mode: stretch)', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 200,
      height: 100,
      ratio: deviceRatio,
    });

    var path = '/tests/images/spritesheet.jpg';
    var image = two.makeImage(
      path,
      two.width / 2,
      two.height / 2,
      200,
      100,
      'stretch'
    );
    var texture = image.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      QUnit.Utils.compare.call(
        assert,
        './images/canvas/image-stretch' + suffix,
        two.renderer,
        'Two.makeImage renders properly in stretch mode.'
      );
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeImage (Mode switching)', function (assert) {
    assert.expect(2);
    assert.done = assert.async(2);

    var two = new Two({
      type: Two.Types.webgl,
      width: 200,
      height: 100,
      ratio: deviceRatio,
    });

    var path = '/tests/images/spritesheet.jpg';
    var image = two.makeImage(
      path,
      two.width / 2,
      two.height / 2,
      200,
      100,
      'fit'
    );
    var texture = image.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      QUnit.Utils.compare.call(
        assert,
        './images/canvas/image-fit' + suffix,
        two.renderer,
        'Two.makeImage renders properly in initial fit mode.',
        function () {
          image.mode = 'fill';
          two.update();

          QUnit.Utils.compare.call(
            assert,
            './images/canvas/image-fill' + suffix,
            two.renderer,
            'Two.Image changes mode properly from fit to fill.'
          );
        }
      );
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();

    QUnit.Utils.addInstanceToTest(assert.test, two);
  });

  QUnit.test('two.makeSprite (Simple)', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 400,
      height: 400,
      ratio: deviceRatio,
    });

    var path = '/tests/images/sequence/00000.png';
    var sprite = two.makeSprite(path, two.width / 2, two.height / 2);
    var texture = sprite.texture;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      QUnit.Utils.compare.call(
        assert,
        './images/canvas/sprite-simple' + suffix,
        two.renderer,
        'Two.makeSprite renders properly.'
      );
    };

    texture.bind(Two.Events.Types.load, loaded);
    texture._update();
  });

  QUnit.test('two.makeImageSequence', function (assert) {
    assert.expect(2);
    assert.done = assert.async(2);

    var two = new Two({
      type: Two.Types.webgl,
      width: 400,
      height: 400,
      ratio: deviceRatio,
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

      QUnit.Utils.compare.call(
        assert,
        './images/canvas/image-sequence-1' + suffix,
        two.renderer,
        'Two.ImageSequence applied the correct texture properly.',
        function () {
          sequence.index = 7;
          texture = sequence.textures[sequence.index];
          texture._flagImage = true;

          texture.bind(Two.Events.Types.load, function () {
            texture.unbind(Two.Events.Types.load);

            two.update();

            QUnit.Utils.compare.call(
              assert,
              './images/canvas/image-sequence-2' + suffix,
              two.renderer,
              'Two.ImageSequence can change index properly.'
            );
          });

          texture._update();
        }
      );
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
  });

  QUnit.test('two.makeSprite', function (assert) {
    assert.expect(2);
    assert.done = assert.async(2);

    var two = new Two({
      type: Two.Types.webgl,
      width: 400,
      height: 400,
      ratio: deviceRatio,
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
    sprite.index = 3;

    var loaded = function () {
      texture.unbind(Two.Events.Types.load, loaded);
      two.update();

      QUnit.Utils.compare.call(
        assert,
        './images/canvas/image-sequence-1' + suffix,
        two.renderer,
        'Two.makeSprite renders properly.',
        function () {
          sprite.index = 7;
          two.update();

          QUnit.Utils.compare.call(
            assert,
            './images/canvas/image-sequence-2' + suffix,
            two.renderer,
            'Two.Sprite changed index properly.'
          );
        }
      );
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
  });

  QUnit.test('Two.makeText', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 400,
      height: 400,
      ratio: deviceRatio,
    });

    var text = two.makeText('Hello World', two.width / 2, two.height / 2);
    text.fill = '#00aeff';
    text.noStroke();

    two.update();

    QUnit.Utils.compare.call(
      assert,
      './images/canvas/text' + suffix,
      two.renderer,
      'Two.makeText renders properly.'
    );
  });

  QUnit.test('Styles', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.webgl,
      width: 400,
      height: 400,
      ratio: deviceRatio,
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

    shape.closed = false;
    shape.curved = true;

    shape.visible = false;
    shape.visible = true;

    two.update();

    QUnit.Utils.compare.call(
      assert,
      './images/canvas/styles' + suffix,
      two.renderer,
      'Styles render properly.'
    );
  });
})();
