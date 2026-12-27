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

  QUnit.test('Imported gradients in user space stay at their place', function (assert) {
    var stops =
      '<stop offset="0.5" stop-color="red" /><stop offset="0.5" stop-color="blue" />';
    var gradients = [
      '<linearGradient id="a" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="0">',
      // The color changes 50 to the right of the center
      '<radialGradient id="a" gradientUnits="userSpaceOnUse" cx="0" cy="40" r="100">',
      '<linearGradient id="a" gradientUnits="userSpaceOnUse" x1="0%" y1="0%" x2="100%" y2="0%">',
    ];
    var shapes = [
      '<rect x="5" y="5" width="70" height="70" FILL />',
      '<circle cx="45" cy="40" r="35" FILL />',
      '<path d="M20 10 H90 V70 H20 Z" FILL />',
      '<polygon points="20,10 90,10 90,70 20,70" FILL />',
      '<g FILL><rect x="20" y="10" width="70" height="60" /></g>',
      // The circle must not use the x of the svg around it
      '<g transform="translate(-10 0)"><svg x="10" width="100" height="100">GRADIENT<circle cx="50" cy="40" r="30" FILL /></svg></g>',
      '<defs><path id="p" d="M20 10 H90 V70 H20 Z" FILL /></defs><g transform="translate(-10 -5)"><use href="#p" x="10" y="5" /></g>',
      '<defs><rect id="p" width="80" height="80" FILL /></defs><g transform="translate(-10 -5)"><use href="#p" x="10" y="5" /></g>',
      '<path d="M-90 -90 H90 V90 H-90 Z" transform="scale(0.5)" FILL />',
    ];

    gradients.forEach(function (gradient) {
      shapes.forEach(function (shape) {
        var two = new Two({
          type: Two.Types.canvas,
          width: 100,
          height: 100,
          ratio: 1,
        });
        // In a scaled shape, the gradient is scaled as well
        var scale = /scale.*FILL/.test(shape) ? 0.5 : 1;
        var defs =
          '<defs>' +
          gradient +
          stops +
          (/linear/.test(gradient) ? '</linearGradient>' : '</radialGradient>') +
          '</defs>';
        var holder = document.createElement('div');
        holder.innerHTML =
          '<svg width="100" height="100">' +
          defs +
          shape.replace('GRADIENT', defs).replace('FILL', 'fill="url(#a)"') +
          '</svg>';
        two.interpret(holder.firstChild);
        two.update();

        function read(x) {
          return Array.prototype.join.call(
            two.renderer.ctx.getImageData(x * scale, 40 * scale, 1, 1).data
          );
        }
        var message = gradient + shape;
        assert.equal(read(46), '255,0,0,255', message + ' before the edge');
        assert.equal(read(54), '0,0,255,255', message + ' after the edge');
      });
    });

    // A rect without a height is not drawn, and does not stop the update
    var two = new Two({ type: Two.Types.canvas, width: 100, height: 100, ratio: 1 });
    var holder = document.createElement('div');
    holder.innerHTML =
      '<svg><defs>' +
      gradients[0] +
      stops +
      '</linearGradient></defs><rect width="40" fill="url(#a)" />' +
      '<rect width="40" height="40" fill="red" /></svg>';
    two.interpret(holder.firstChild);
    two.update();
    assert.equal(
      Array.prototype.join.call(two.renderer.ctx.getImageData(20, 20, 1, 1).data),
      '255,0,0,255',
      'the shape after a rect without a height'
    );

    // Shapes that share a gradient do not change each other's copy
    gradients.forEach(function (gradient) {
      ['svg', 'canvas'].forEach(function (type) {
        var two = new Two({ type: Two.Types[type], width: 100, height: 100 });
        var holder = document.createElement('div');
        holder.innerHTML =
          '<svg width="100" height="100"><defs>' +
          gradient +
          stops +
          (/linear/.test(gradient) ? '</linearGradient>' : '</radialGradient>') +
          '</defs>' +
          '<rect x="10" y="0" width="20" height="20" fill="url(#a)" />' +
          '<rect x="50" y="60" width="20" height="20" fill="url(#a)" />' +
          '<polygon points="0,0 9,0 9,9" fill="url(#a)" /></svg>';
        var fills = two.interpret(holder.firstChild).children.map(function (rect) {
          return rect.fill;
        });
        two.update();

        fills.slice(0, 2).forEach(function (fill, i) {
          var start = fill.left || fill.center;
          var end = fill.right || fill.focal;
          var top = fill.left ? 0 : 40;
          var message = type + gradient + i;
          assert.deepEqual(
            [start.x, start.y, end.x, end.y],
            [
              i ? -60 : -20,
              top - (i ? 70 : 10),
              (fill.left ? 100 : 0) - (i ? 60 : 20),
              top - (i ? 70 : 10),
            ],
            message
          );
        });

        // The polygon uses the original
        fills.forEach(function (fill) {
          fill.stops[0].color = 'lime';
        });
        two.update();
        if (type === 'svg') {
          fills.forEach(function (fill, i) {
            var colors = Array.prototype.map.call(
              fill._renderer.elem.childNodes,
              function (stop) {
                return stop.getAttribute('stop-color');
              }
            );
            assert.deepEqual(colors, ['lime', 'blue'], gradient + i + ' stops');
          });
        }
      });
    });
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
