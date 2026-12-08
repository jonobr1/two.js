/**
 * Tests Two.js Utilities related to getBoundingClientRect methods:
 * + polygon._matrix transformations
 * + Two.getComputedMatrix
 */

(function () {
  QUnit.module('getBoundingClientRect');

  QUnit.test('Two.Path.getBoundingClientRect', function (assert) {
    assert.expect(5);
    // assert.done = assert.async(4);

    (function () {
      var two = new Two({
        width: 400,
        height: 400,
      });

      var answer = {
        top: 134.671853,
        left: 134.671853,
        right: 265.328146,
        bottom: 265.328146,
        width: 130.656293,
        height: 130.656293,
      };
      var shape = two.makeRectangle(200, 200, 100, 100);
      shape.rotation = Math.PI / 8;
      shape.noStroke().fill = 'rgb(60, 209, 201)';

      var box = two.makeRectangle(
        answer.left + answer.width / 2,
        answer.top + answer.height / 2,
        answer.width,
        answer.height
      );
      box.noFill();

      two.update();

      var rect = shape.getBoundingClientRect();
      for (let prop in rect) {
        var value = rect[prop];
        rect[prop] = Two.Utils.toFixed(value);
      }
      var a1 = JSON.stringify(answer);
      var a2 = JSON.stringify(rect);

      assert.equal(
        a1,
        a2,
        true,
        'Two.Path.getBoundingClientRect properly calculates rotated shapes.'
      );

      QUnit.Utils.addElemToTest(assert.test, [two.renderer.domElement]);
    })();

    (function () {
      var two = new Two({
        width: 400,
        height: 400,
      });

      var answer = {
        top: 129.671853,
        left: 129.671853,
        right: 270.328146,
        bottom: 270.328146,
        width: 140.656293,
        height: 140.656293,
      };
      var shape = two.makeRectangle(200, 200, 50, 50);
      shape.rotation = Math.PI / 8;
      shape.fill = 'rgb(60, 209, 201)';
      shape.stroke = '#ccc';
      shape.linewidth = 5;
      shape.scale = 2;

      var box = two.makeRectangle(
        answer.left + answer.width / 2,
        answer.top + answer.height / 2,
        answer.width,
        answer.height
      );
      box.noFill();

      two.update();

      var rect = shape.getBoundingClientRect();
      for (let prop in rect) {
        var value = rect[prop];
        rect[prop] = Two.Utils.toFixed(value);
      }
      var a1 = JSON.stringify(answer);
      var a2 = JSON.stringify(rect);

      assert.equal(
        a1,
        a2,
        true,
        'Two.Path.getBoundingClientRect properly calculates scaled shapes.'
      );

      QUnit.Utils.addElemToTest(assert.test, [two.renderer.domElement]);
    })();

    (function () {
      var two = new Two({
        width: 400,
        height: 400,
      });

      var answer = {
        top: 150,
        left: 150,
        right: 250,
        bottom: 250,
        width: 100,
        height: 100,
      };
      var shape = two.makeCircle(200, 200, 50);
      shape.fill = 'rgb(60, 209, 201)';
      shape.linewidth = 0;

      var box = two.makeRectangle(
        answer.left + answer.width / 2,
        answer.top + answer.height / 2,
        answer.width,
        answer.height
      );
      box.noFill();

      two.update();

      var rect = shape.getBoundingClientRect();
      for (let prop in rect) {
        var value = rect[prop];
        rect[prop] = Two.Utils.toFixed(value);
      }
      var a1 = JSON.stringify(answer);
      var a2 = JSON.stringify(rect);

      assert.equal(
        a1,
        a2,
        true,
        'Two.Path.getBoundingClientRect properly calculates circles.'
      );

      QUnit.Utils.addElemToTest(assert.test, [two.renderer.domElement]);
    })();

    (function () {
      var two = new Two({
        width: 400,
        height: 400,
      });

      var answer = {
        top: 150,
        left: 150,
        right: 249.999999,
        bottom: 249.999999,
        width: 99.999998,
        height: 99.999998,
      };
      var shape = two.makeCircle(200, 200, 50);
      shape.fill = 'rgb(60, 209, 201)';
      shape.linewidth = 0;
      shape.rotation = Math.PI / 4;

      var box = two.makeRectangle(
        answer.left + answer.width / 2,
        answer.top + answer.height / 2,
        answer.width,
        answer.height
      );
      box.noFill();

      two.update();

      var rect = shape.getBoundingClientRect();
      for (let prop in rect) {
        var value = rect[prop];
        rect[prop] = Two.Utils.toFixed(value);
      }
      var a1 = JSON.stringify(answer);
      var a2 = JSON.stringify(rect);

      assert.equal(
        a1,
        a2,
        true,
        'Two.Path.getBoundingClientRect properly calculates rotated circles (projected).'
      );

      QUnit.Utils.addElemToTest(assert.test, [two.renderer.domElement]);
    })();

    (function () {
      var two = new Two({
        width: 400,
        height: 400,
      });

      var shape = two.makeText('Hello World', 200, 200);
      var angle = Math.PI / 8;
      shape.rotation = angle;
      shape.noStroke().fill = 'rgb(60, 209, 201)';

      // Font metrics vary by platform. Rotate the browser's measured box.
      var ctx = document.createElement('canvas').getContext('2d');
      ctx.font = shape.size + 'px ' + shape.family;
      var metrics = ctx.measureText(shape.value);
      var width = metrics.width;
      var height = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
      var rotatedWidth = width * Math.cos(angle) + height * Math.sin(angle);
      var rotatedHeight = width * Math.sin(angle) + height * Math.cos(angle);
      var answer = {
        top: 200 - rotatedHeight / 2,
        left: 200 - rotatedWidth / 2,
        right: 200 + rotatedWidth / 2,
        bottom: 200 + rotatedHeight / 2,
        width: rotatedWidth,
        height: rotatedHeight,
      };

      var box = two.makeRectangle(
        answer.left + answer.width / 2,
        answer.top + answer.height / 2,
        answer.width,
        answer.height
      );
      box.noFill();

      two.update();

      var rect = shape.getBoundingClientRect();
      assert.ok(
        QUnit.Utils.shapeEquals(answer, rect),
        'Two.Text.getBoundingClientRect properly calculates rotated text bounds.'
      );

      QUnit.Utils.addElemToTest(assert.test, [two.renderer.domElement]);
    })();
  });

  QUnit.test('Two.Text.getBoundingClientRect without a 2d context', function (assert) {
    assert.expect(3);

    // Like jsdom without the canvas package, where getContext returns null.
    var two = new Two({
      type: Two.Types.canvas,
      width: 400,
      height: 400,
    });
    var getContext = HTMLCanvasElement.prototype.getContext;
    var warn = console.warn;
    var warnings = 0;

    HTMLCanvasElement.prototype.getContext = function () {
      return null;
    };
    console.warn = function () {
      warnings++;
    };

    try {
      var text = two.makeText('Hello', 200, 200, { size: 20, leading: 24 });
      text.noStroke();

      var rect = text.getBoundingClientRect(true);
      assert.deepEqual(
        [rect.width, rect.height],
        [5 * 20 * Two.Text.Ratio, 24],
        'Two.Text.getBoundingClientRect approximates the size of the text.'
      );
      assert.ok(warnings > 0, 'Two.Text warns that it is approximating.');

      text.fill = new Two.LinearGradient(0, -0.5, 0, 0.5, [
        new Two.Stop(0, 'red'),
        new Two.Stop(1, 'blue'),
      ]);
      two.update();
      assert.ok(
        text.fill._renderer.effect,
        'Two.Text renders gradients with objectBoundingBox units.'
      );
    } finally {
      HTMLCanvasElement.prototype.getContext = getContext;
      console.warn = warn;
    }

    QUnit.Utils.addElemToTest(assert.test, [two.renderer.domElement]);
  });

  QUnit.test('Two.getComputedMatrix', function (assert) {
    assert.expect(2);
    // assert.done = assert.async(1);

    (function () {
      var two = new Two({
        width: 400,
        height: 400,
      });

      two.renderer.domElement.style.border = '1px solid blue';

      var parentGroup = two.makeGroup();
      parentGroup.scale = 2;
      parentGroup.translation.set(two.width / 2, two.height / 2);
      parentGroup.rotation = Math.PI / 8;

      var group = two.makeGroup();
      group.scale = 2;
      group.translation.set(50, 0);
      group.rotation = Math.PI / 8;

      var shape = two.makeRectangle(0, 0, 50, 50);
      shape.fill = 'black';
      shape.stroke = 'yellow';
      shape.linewidth = 2;

      parentGroup.add(group);
      group.add(shape);

      var answer = {
        top: 95.846993,
        left: 149.966591,
        right: 434.809287,
        bottom: 380.689688,
        width: 284.842695,
        height: 284.842695,
      };

      var bBox = group.getBoundingClientRect();
      var rect = two.makeRectangle(
        bBox.left + bBox.width / 2,
        bBox.top + bBox.height / 2,
        bBox.width,
        bBox.height
      );
      rect.noFill().stroke = 'orangered';

      var bBoxClose = shape.getBoundingClientRect();
      var rectClose = two.makeRectangle(
        bBoxClose.left + bBoxClose.width / 2,
        bBoxClose.top + bBoxClose.height / 2,
        bBoxClose.width,
        bBoxClose.height
      );
      rectClose.noFill().stroke = 'green';

      two.update();

      for (var prop in bBox) {
        bBox[prop] = Two.Utils.toFixed(bBox[prop]);
        bBoxClose[prop] = Two.Utils.toFixed(bBoxClose[prop]);
      }

      var a1 = JSON.stringify(answer);
      var a2 = JSON.stringify(bBox);
      var a3 = JSON.stringify(bBoxClose);

      assert.equal(
        a1,
        a2,
        true,
        'Two.Path.getBoundingClientRect properly calculates parent’s Two.Group.getBoundingClientRect.'
      );
      assert.equal(
        a1,
        a3,
        true,
        'Two.Path.getBoundingClientRect properly calculates child’s Two.Group.getBoundingClientRect.'
      );

      QUnit.Utils.addElemToTest(assert.test, [two.renderer.domElement]);
    })();
  });
})();
