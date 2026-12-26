/**
 * Compares the pixels of the renderers with each other, and imported SVG with
 * what the browser draws for the same markup.
 */

(function () {
  const instances = [];

  QUnit.module('Renderer parity', {
    afterEach: function () {
      instances.splice(0).forEach(function (two) {
        two.dispose();
      });
    },
  });

  const SIZE = 100;
  const LIMIT = 4;

  function getPixels(source) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.drawImage(source, 0, 0, SIZE, SIZE);
    return ctx.getImageData(0, 0, SIZE, SIZE).data;
  }

  function getMarkupPixels(markup) {
    const image = new window.Image();
    image.src = 'data:image/svg+xml,' + encodeURIComponent(markup);
    return image.decode().then(function () {
      return getPixels(image);
    });
  }

  // Antialiasing differs between rasterizers. A pixel only counts as different
  // when it is outside the range of colors around it in the other image.
  function countOutside(a, b) {
    let amount = 0;
    for (let y = 1; y < SIZE - 1; y++) {
      for (let x = 1; x < SIZE - 1; x++) {
        for (let c = 0; c < 3; c++) {
          const value = a[(y * SIZE + x) * 4 + c];
          let min = 255;
          let max = 0;
          for (let v = y - 1; v <= y + 1; v++) {
            for (let u = x - 1; u <= x + 1; u++) {
              const near = b[(v * SIZE + u) * 4 + c];
              min = Math.min(min, near);
              max = Math.max(max, near);
            }
          }
          if (value < min - 24 || value > max + 24) {
            amount++;
            break;
          }
        }
      }
    }
    return amount;
  }

  function assertSame(assert, actual, expected, message) {
    assert.ok(
      expected.some(function (value) {
        return value < 255;
      }),
      message + ' draws something'
    );
    const amount =
      countOutside(actual, expected) + countOutside(expected, actual);
    assert.ok(amount <= LIMIT, message + ': ' + amount + ' pixels differ');
  }

  function getInstance(type) {
    const two = new Two({ type: type, width: SIZE, height: SIZE, ratio: 1 });
    instances.push(two);
    return two;
  }

  const scenes = {
    'Fills and strokes': function (two) {
      two.makeRectangle(25, 25, 30, 20).fill = 'red';
      const circle = two.makeCircle(70, 30, 18);
      circle.fill = 'blue';
      circle.stroke = 'orange';
      circle.linewidth = 6;
      const star = two.makeStar(50, 72, 22, 10, 5);
      star.fill = 'green';
      star.noStroke();
    },
    'Open curves with caps and dashes': function (two) {
      const curve = two.makeCurve(15, 20, 40, 60, 60, 20, 85, 50, true);
      curve.noFill();
      curve.linewidth = 8;
      curve.cap = 'round';
      const line = two.makeLine(10, 85, 90, 85);
      line.linewidth = 6;
      line.dashes = [12, 8];
    },
    'Nested transforms': function (two) {
      const shape = two.makeRectangle(10, 5, 30, 14);
      shape.fill = 'purple';
      shape.rotation = 0.4;
      const inner = two.makeGroup(shape);
      inner.scale = 1.5;
      inner.translation.set(5, 10);
      const outer = two.makeGroup(inner);
      outer.translation.set(40, 35);
      outer.rotation = 0.5;
    },
    Opacity: function (two) {
      const a = two.makeRectangle(35, 50, 40, 60);
      const b = two.makeRectangle(65, 50, 40, 60);
      a.fill = 'red';
      b.fill = 'blue';
      a.noStroke();
      b.noStroke();
      a.opacity = 0.5;
      two.makeGroup(b).opacity = 0.4;
    },
    'Group mask': function (two) {
      const shape = two.makeRectangle(50, 50, 80, 80);
      shape.fill = 'teal';
      two.makeGroup(shape).mask = two.makeRectangle(50, 50, 50, 30);
    },
    'Linear gradient': function (two) {
      const shape = two.makeRectangle(50, 50, 80, 80);
      shape.noStroke();
      shape.fill = two.makeLinearGradient(
        -40,
        0,
        40,
        0,
        new Two.Stop(0, 'red'),
        new Two.Stop(1, 'blue'),
      );
      shape.fill.units = 'userSpaceOnUse';
    },
  };

  Object.keys(scenes).forEach(function (name) {
    QUnit.test(name + ' match in every renderer', function (assert) {
      const svg = getInstance(Two.Types.svg);
      scenes[name](svg);
      svg.update();
      const markup = new window.XMLSerializer().serializeToString(
        svg.renderer.domElement,
      );

      return getMarkupPixels(markup).then(function (expected) {
        [Two.Types.canvas, Two.Types.webgl].forEach(function (type) {
          const two = getInstance(type);
          scenes[name](two);
          for (let frame = 1; frame < 3; frame++) {
            two.update();
            assertSame(
              assert,
              getPixels(two.renderer.domElement),
              expected,
              type + ', frame ' + frame,
            );
          }
        });
      });
    });
  });

  const imports = {
    'Basic shapes':
      '<rect x="5" y="5" width="35" height="25" fill="red"/>' +
      '<rect x="55" y="5" width="35" height="25" rx="8" ry="8" fill="blue"/>' +
      '<circle cx="25" cy="55" r="15" fill="green"/>' +
      '<ellipse cx="70" cy="55" rx="22" ry="12" fill="orange"/>' +
      '<polygon points="10,95 30,75 50,95" fill="purple"/>' +
      '<line x1="60" y1="80" x2="90" y2="92" stroke="black" stroke-width="5"/>',
    'Path commands':
      '<path d="M10 10 H40 V30 L25 45 Z" fill="red"/>' +
      '<path d="m55 15 c10 -20 30 20 35 5 v25 h-35 z" fill="blue"/>' +
      '<path d="M10 75 C20 50 40 100 50 75 S80 100 90 75" fill="none" stroke="green" stroke-width="6"/>',
    'Groups and inherited styles':
      '<g transform="translate(20 10)"><g fill="teal">' +
      '<path d="M0 0 H50 V30 H0 Z"/></g>' +
      '<path d="M10 45 H60 V75 H10 Z" fill="teal" stroke="black" stroke-width="4"/></g>',
  };

  Object.keys(imports).forEach(function (name) {
    QUnit.test(name + ' import as the browser draws them', function (assert) {
      const markup =
        '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">' +
        imports[name] +
        '</svg>';

      return getMarkupPixels(markup).then(function (expected) {
        const two = getInstance(Two.Types.canvas);
        const holder = document.createElement('div');
        holder.innerHTML = markup;
        two.interpret(holder.firstChild);
        two.update();
        assertSame(assert, getPixels(two.renderer.domElement), expected, name);
      });
    });
  });
})();
