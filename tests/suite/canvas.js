/**
 * Tests Two.js Canvas Rendering Functionality:
 */

(function () {
  QUnit.module('CanvasRenderer');

  var getRatio = function (v) {
    return Math.round(window.devicePixelRatio);
  };
  var deviceRatio = getRatio(document.createElement('canvas').getContext('2d'));
  var suffix = '@' + deviceRatio + 'x.png';

  QUnit.test('Two.makeLine', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.canvas,
      width: 400,
      height: 400,
      ratio: deviceRatio,
    });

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
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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

  QUnit.test('Two.makeRadialGradient', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.canvas,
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
    var two = new Two({ type: Two.Types.canvas, width: 200, height: 200, ratio: 1 });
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
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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

  QUnit.test('two.makeImage (Mode: crop)', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.canvas,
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

  QUnit.test('Gradients follow the alignment and baseline of text', function (assert) {
    var two = new Two({
      type: Two.Types.canvas,
      width: 200,
      height: 100,
      ratio: 1,
    });
    var text = two.makeText('\u2588\u2588', 100, 50);
    var stops = [
      new Two.Stop(0, 'red'),
      new Two.Stop(0.5, 'red'),
      new Two.Stop(0.5, 'blue'),
      new Two.Stop(1, 'blue'),
    ];
    text.size = 40;
    text.fill = new Two.LinearGradient(0, 0, 1, 0, stops);

    // Counts the pixels of both colors, and where they are
    function measure() {
      two.update();
      var data = two.renderer.ctx.getImageData(0, 0, 200, 100).data;
      var red = 0,
        blue = 0;
      for (var i = 0; i < data.length; i += 4) {
        if (data[i + 3] === 255) {
          red += data[i] === 255 ? 1 : 0;
          blue += data[i + 2] === 255 ? 1 : 0;
        }
      }
      return red > 100 && Math.abs(red - blue) / red < 0.15;
    }

    ['ltr', 'rtl'].forEach(function (direction) {
      text.direction = direction;
      ['left', 'center', 'right'].forEach(function (alignment) {
        text.alignment = alignment;
        assert.ok(measure(), alignment + ', ' + direction);
      });
    });

    text.direction = 'ltr';
    text.alignment = 'center';
    text.fill = new Two.LinearGradient(0, 0, 0, 1, stops);
    ['top', 'middle', 'bottom', 'baseline'].forEach(function (baseline) {
      text.baseline = baseline;
      assert.ok(measure(), baseline);
    });

    text.fill = new Two.RadialGradient(0.5, 0.5, 0.5, [
      new Two.Stop(0, 'red'),
      new Two.Stop(1, 'red'),
    ]);
    text.alignment = 'left';
    two.update();
    var middle = two.renderer.ctx.getImageData(120, 40, 1, 1).data;
    assert.equal(middle[0], 255, 'a radial gradient');
  });

  QUnit.test('two.makeImage (Mode: tile)', function (assert) {
    assert.expect(1);
    assert.done = assert.async(1);

    var two = new Two({
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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
      type: Two.Types.canvas,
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
