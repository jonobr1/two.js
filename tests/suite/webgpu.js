/* eslint-env es6 */
(function () {
  QUnit.module('WebGPURenderer');

  function test(name, run) {
    (navigator.gpu ? QUnit.test : QUnit.skip)(name, async function (assert) {
      if (!(await navigator.gpu.requestAdapter())) {
        assert.ok(true, 'No hardware adapter is available in this browser.');
        return;
      }
      const canvas = document.createElement('canvas');
      const two = new Two({
        type: Two.Types.webgpu,
        domElement: canvas,
        width: 100,
        height: 100,
        ratio: 1,
      });
      try {
        await run(assert, two);
      } finally {
        two.dispose();
      }
    });
  }

  async function pixel(two, x, y) {
    await two.renderer._device.queue.onSubmittedWorkDone();
    const target = document.createElement('canvas');
    target.width = two.renderer.domElement.width;
    target.height = two.renderer.domElement.height;
    const ctx = target.getContext('2d');
    ctx.drawImage(two.renderer.domElement, 0, 0);
    return Array.from(ctx.getImageData(x, y, 1, 1).data);
  }

  test('Readiness, painter order, shared contours, idle and resize', async function (assert, two) {
    const rect = two.makeRectangle(20, 20, 20, 20);
    rect.fill = '#ff0000';
    rect.noStroke();
    const top = two.makeRectangle(20, 20, 20, 20);
    top.fill = '#0000ff';
    top.opacity = 0.5;
    top.noStroke();
    two.update();
    const renderer = await two.renderer.ready;
    assert.ok(
      renderer instanceof Two.WebGPURenderer,
      'Explicit WebGPU with a supplied canvas',
    );
    assert.equal(renderer.stats.mode, 'native');
    assert.equal(renderer.stats.instances, 2);
    assert.equal(renderer.stats.draws, 1);
    assert.equal(renderer.stats.textureUploads, 0);
    const overlap = await pixel(two, 20, 20);
    assert.ok(
      Math.abs(overlap[0] - 127) <= 1 &&
        Math.abs(overlap[2] - 128) <= 1 &&
        overlap[3] === 255,
      'Premultiplied source-over',
    );
    two.render();
    assert.equal(
      renderer.stats.bufferBytes,
      0,
      'Clean frames upload zero bytes',
    );
    assert.equal(renderer.stats.draws, 0);
    top.position.x = 60;
    two.render();
    assert.deepEqual(
      await pixel(two, 20, 20),
      [255, 0, 0, 255],
      'Moving an instance preserves its neighbor',
    );
    renderer.setSize(100, 100, 2);
    two.render();
    assert.deepEqual(
      await pixel(two, 40, 40),
      [255, 0, 0, 255],
      'DPR resize invalidates the backing store',
    );
    two.remove(rect, top);
    two.render();
    assert.equal(
      (await pixel(two, 40, 40))[3],
      0,
      'The last removal clears the frame',
    );
  });

  test('Edited contours, hierarchy and transitions to and from Canvas paint', async function (assert, two) {
    await two.renderer.ready;
    const paths = [];
    for (let i = 0; i < 2; i++) {
      const path = new Two.Path(
        [new Two.Anchor(0, 0), new Two.Anchor(20, 0), new Two.Anchor(0, 20)],
        true,
      );
      path.fill = '#00ff00';
      path.noStroke();
      path.position.set(10 + i * 40, 10);
      paths.push(path);
    }
    const group = two.makeGroup(...paths);
    two.render();
    assert.deepEqual(await pixel(two, 13, 13), [0, 255, 0, 255]);
    paths[0].vertices[1].x = 45;
    two.render();
    assert.equal(two.renderer.stats.textureUploads, 0);
    assert.equal(
      (await pixel(two, 40, 12))[1],
      255,
      'Editing a shared contour updates its visible geometry',
    );
    assert.equal(
      (await pixel(two, 80, 12))[3],
      0,
      'Other instance retains its original geometry',
    );
    group.position.y = 20;
    two.render();
    assert.equal((await pixel(two, 13, 13))[3], 0);
    assert.equal((await pixel(two, 13, 33))[1], 255);
    const text = two.makeText('hello', 40, 65);
    two.render();
    assert.equal(two.renderer.stats.mode, 'hybrid');
    assert.equal(two.renderer.stats.textureUploads, 1);
    assert.deepEqual(
      await pixel(two, 13, 33),
      [0, 255, 0, 255],
      'The raster pass preserves earlier paths',
    );
    text.remove();
    paths[0].fill = '#f00';
    two.render();
    assert.equal(two.renderer.stats.mode, 'native');
    assert.deepEqual(
      await pixel(two, 13, 33),
      [255, 0, 0, 255],
      'Re-entry refreshes GPU data',
    );
  });

  test('Interleaved Canvas layers maintain order and restore native scissoring', async function (assert, two) {
    await two.renderer.ready;
    const base = two.makeRectangle(50, 50, 90, 90);
    base.fill = '#f00';
    base.noStroke();
    const grad = two.makeLinearGradient(
      -10,
      0,
      10,
      0,
      new Two.Stop(0, '#0f0'),
      new Two.Stop(1, '#0f0'),
    );
    const middle = two.makeRectangle(50, 50, 40, 40);
    middle.fill = grad;
    middle.noStroke();
    middle.dashes = [2, 2]; // Keep this interleaved path on a Canvas layer.
    const top = two.makeRectangle(50, 50, 10, 10);
    top.fill = '#00f';
    top.noStroke();
    two.render();
    assert.equal(two.renderer.stats.mode, 'hybrid');
    assert.equal(two.renderer.stats.draws, 3);
    assert.deepEqual(await pixel(two, 10, 10), [255, 0, 0, 255]);
    assert.deepEqual(await pixel(two, 35, 35), [0, 255, 0, 255]);
    assert.deepEqual(await pixel(two, 50, 50), [0, 0, 255, 255]);
    let called = 0;
    middle._renderer.onBeforeRender = () => {
      called++;
    };
    two.render();
    assert.equal(two.renderer.stats.mode, 'canvas-raster');
    assert.equal(called, 1, 'A render hook is called once');
    assert.deepEqual(await pixel(two, 50, 50), [0, 0, 255, 255]);
  });

  test('Point ranges, path trims and dash offsets update visible pixels', async function (assert, two) {
    await two.renderer.ready;
    const points = two.makePoints(15, 20, 35, 20, 55, 20, 75, 20);
    points.size = 10;
    points.fill = '#0f0';
    points.stroke = 'none';
    const line = two.makeLine(10, 60, 90, 60);
    line.linewidth = 6;
    line.stroke = '#00f';
    two.render();
    assert.equal((await pixel(two, 15, 20))[1], 255);
    assert.equal((await pixel(two, 15, 60))[2], 255);
    points.beginning = line.beginning = 0.2;
    points.ending = line.ending = 0.8;
    two.render();
    assert.equal((await pixel(two, 15, 20))[3], 0);
    assert.equal((await pixel(two, 35, 20))[1], 255);
    assert.equal((await pixel(two, 75, 20))[3], 0);
    assert.equal((await pixel(two, 15, 60))[3], 0);
    assert.equal((await pixel(two, 50, 60))[2], 255);
    assert.equal((await pixel(two, 85, 60))[3], 0);
    line.beginning = 0;
    line.ending = 1;
    line.dashes = [10, 10];
    two.render();
    assert.equal((await pixel(two, 15, 60))[2], 255);
    assert.equal((await pixel(two, 25, 60))[3], 0);
    line.dashes.offset = 10;
    two.render();
    assert.equal((await pixel(two, 15, 60))[3], 0);
    assert.equal((await pixel(two, 25, 60))[2], 255);
  });

  async function compareGradientPixels(assert, two, reference, samples, label) {
    reference.render();
    two.render();
    await two.renderer._device.queue.onSubmittedWorkDone();
    const surface = document.createElement('canvas');
    surface.width = two.renderer.domElement.width;
    surface.height = two.renderer.domElement.height;
    const ctx = surface.getContext('2d');
    ctx.drawImage(two.renderer.domElement, 0, 0);
    for (const [x, y] of samples) {
      const actual = ctx.getImageData(x, y, 1, 1).data;
      const expected = reference.renderer.ctx.getImageData(x, y, 1, 1).data;
      // Compare premultiplied channels so unpremultiplication noise at low
      // alpha does not outweigh the actual contribution to the composited pixel.
      const close = actual.every((v, i) =>
        i === 3
          ? Math.abs(v - expected[i]) <= 2
          : Math.abs(v * actual[3] - expected[i] * expected[3]) <= 3 * 255,
      );
      assert.ok(
        close,
        label + ' at ' + [x, y] + ': ' + actual + ' vs ' + expected,
      );
    }
  }

  test('Linear gradient edits share stops and update only paint data', async function (assert, two) {
    const r = await two.renderer.ready;
    const reference = new Two({
      type: Two.Types.canvas,
      width: 100,
      height: 100,
      ratio: 1,
    });
    function setup(scene) {
      const stops = [
        new Two.Stop(1, '#0040ff'),
        new Two.Stop(0, '#ff2000'),
        new Two.Stop(0.5, 'rgba(16,160,32,0.5)'),
        new Two.Stop(0.5, '#ffffff'),
      ];
      const gradient = new Two.LinearGradient(-20, 0, 20, 0, stops);
      gradient.units = 'userSpaceOnUse';
      for (const y of [25, 75]) {
        const path = scene.makeRectangle(50, y, 70, 30);
        path.fill = gradient;
        path.noStroke();
      }
      return gradient;
    }
    const paints = [setup(two), setup(reference)];
    const points = [
      [20, 25],
      [38, 25],
      [49, 25],
      [50, 25],
      [65, 75],
      [80, 75],
    ];
    try {
      await compareGradientPixels(
        assert,
        two,
        reference,
        points,
        'Unsorted and coincident stops',
      );
      assert.equal(r.stats.mode, 'native');
      assert.equal(r.stats.draws, 1);
      two.render();
      assert.equal(r.stats.draws, 0);
      assert.equal(r.stats.bufferBytes, 0);
      for (const g of paints) {
        g.stops[2].offset = 0.25;
        g.stops[2].color = '#17c3cc';
      }
      await compareGradientPixels(
        assert,
        two,
        reference,
        points,
        'Edited shared stop',
      );
      assert.equal(r.stats.textureBytes, 0);
      assert.equal(r.stats.bufferBytes, 20, 'One shared stop updated');
      for (const g of paints)
        g.stops.splice(0, 4, new Two.Stop(0.3, '#20cc30'));
      await compareGradientPixels(
        assert,
        two,
        reference,
        points,
        'Single stop',
      );
      for (const g of paints) g.stops.splice(0, 1);
      await compareGradientPixels(
        assert,
        two,
        reference,
        points,
        'Empty stops',
      );
    } finally {
      reference.dispose();
    }
  });

  test('Two-circle radial gradients retain their stops as the focal point moves', async function (assert, two) {
    const r = await two.renderer.ready;
    const reference = new Two({
      type: Two.Types.canvas,
      width: 100,
      height: 100,
      ratio: 1,
    });
    function setup(scene) {
      const path = scene.makeRectangle(50, 50, 96, 96);
      const g = new Two.RadialGradient(0, 0, 23, [
        new Two.Stop(0, '#ec176f'),
        new Two.Stop(0.4, '#17c5aa'),
        new Two.Stop(1, '#173cdd'),
      ]);
      g.units = 'userSpaceOnUse';
      path.fill = g;
      path.noStroke();
      return g;
    }
    const paints = [setup(two), setup(reference)];
    const points = [
      [17, 50],
      [39, 50],
      [51, 50],
      [57, 48],
      [67, 46],
      [75, 62],
      [30, 15],
    ];
    try {
      for (const x of [0, 12, 23, 32]) {
        for (const g of paints) g.focal.x = x;
        await compareGradientPixels(
          assert,
          two,
          reference,
          points,
          'Focal x = ' + x,
        );
        assert.equal(r.stats.textureUploads, 0);
        if (x)
          assert.equal(
            r.stats.bufferBytes,
            32,
            'Only the radial parameter record changed',
          );
      }
      for (const g of paints) {
        g.radius = 0;
        g.focal.clear();
      }
      await compareGradientPixels(
        assert,
        two,
        reference,
        points,
        'Zero-radius concentric gradient',
      );
    } finally {
      reference.dispose();
    }
  });

  test('Bounding-box gradient fill and stroke keep their mapping across native paint transitions', async function (assert, two) {
    const r = await two.renderer.ready;
    const reference = new Two({
      type: Two.Types.canvas,
      width: 100,
      height: 100,
      ratio: 1,
    });
    function setup(scene) {
      const earlier = scene.makeRectangle(10, 10, 8, 8);
      earlier.fill = new Two.LinearGradient(0, 0, 1, 1, [
        new Two.Stop(0, '#fff'),
      ]);
      earlier.noStroke();
      const rect = scene.makeRectangle(52, 50, 44, 30);
      rect.fill = new Two.RadialGradient(
        0.35,
        0.4,
        0.6,
        [new Two.Stop(0, '#e62d92'), new Two.Stop(1, '#2712e8')],
        0.65,
        0.5,
      );
      rect.stroke = new Two.LinearGradient(0, 0.5, 1, 0.5, [
        new Two.Stop(0, '#ee1122'),
        new Two.Stop(1, '#11ee44'),
      ]);
      rect.linewidth = 6;
      rect.rotation = 0.13;
      return { earlier, rect };
    }
    const nodes = [setup(two), setup(reference)];
    const points = [
      [50, 50],
      [60, 54],
      [31, 48],
      [73, 53],
    ];
    try {
      await compareGradientPixels(
        assert,
        two,
        reference,
        points,
        'Bounding-box fill and stroke',
      );
      for (const { earlier } of nodes) earlier.fill = '#fff';
      await compareGradientPixels(
        assert,
        two,
        reference,
        points,
        'Compacted gradient records',
      );
      assert.equal(r.stats.mode, 'native');
      for (const { rect } of nodes) rect.fill = '#904020';
      await compareGradientPixels(
        assert,
        two,
        reference,
        points,
        'Solid fill and gradient stroke',
      );
      const lost = new Promise((resolve) => r.on('devicelost', resolve));
      r._device.destroy();
      await lost;
      await r.ready;
      await compareGradientPixels(
        assert,
        two,
        reference,
        points,
        'Recreated gradient buffer',
      );
    } finally {
      reference.dispose();
    }
  });

  test('A shared gradient invalidates both native and raster paint, including after fallback', async function (assert, two) {
    const r = await two.renderer.ready;
    const grad = new Two.LinearGradient(-10, 0, 10, 0, [
      new Two.Stop(0, '#f00'),
    ]);
    grad.units = 'userSpaceOnUse';
    for (const x of [25, 75]) {
      const rect = two.makeRectangle(x, 50, 25, 25);
      rect.fill = grad;
      rect.noStroke();
      if (x === 75) rect.dashes = [2, 2];
    }
    two.render();
    assert.equal(r.stats.mode, 'hybrid');
    assert.deepEqual(await pixel(two, 75, 50), [255, 0, 0, 255]);
    let changes = 0;
    grad.on('change', () => changes++);
    grad.stops[0].color = '#00f';
    two.render();
    assert.equal(changes, 1, 'Two emits one change for the shared edit');
    assert.deepEqual(await pixel(two, 25, 50), [0, 0, 255, 255]);
    assert.deepEqual(await pixel(two, 75, 50), [0, 0, 255, 255]);
    two.scene.children[0].dashes = [2, 2];
    two.render();
    assert.equal(r.stats.mode, 'canvas-raster');
    grad.stops[0].color = '#0f0';
    two.scene.children[0].dashes = [];
    two.render();
    assert.deepEqual(await pixel(two, 25, 50), [0, 255, 0, 255]);
    assert.deepEqual(await pixel(two, 75, 50), [0, 255, 0, 255]);
    grad.right.copy(grad.left);
    two.render();
    assert.equal(
      (await pixel(two, 25, 50))[3],
      0,
      'A zero-length linear axis paints nothing',
    );
  });

  test('Sprite frames preserve independent offsets on a shared sheet', async function (assert, two) {
    await two.renderer.ready;
    const sheet = document.createElement('canvas');
    sheet.width = 32;
    sheet.height = 16;
    const ctx = sheet.getContext('2d');
    ctx.fillStyle = '#f00';
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#00f';
    ctx.fillRect(16, 0, 16, 16);
    const a = two.makeSprite(new Two.Texture(sheet), 25, 50, 2, 1);
    const b = two.makeSprite(new Two.Texture(sheet), 75, 50, 2, 1);
    b.index = 1;
    two.render();
    assert.deepEqual(await pixel(two, 25, 50), [255, 0, 0, 255]);
    assert.deepEqual(await pixel(two, 75, 50), [0, 0, 255, 255]);
    a.index = 1;
    b.index = 0;
    two.render();
    assert.deepEqual(await pixel(two, 25, 50), [0, 0, 255, 255]);
    assert.deepEqual(await pixel(two, 75, 50), [255, 0, 0, 255]);
  });

  function sheetCanvas(colors, columns, side = 12) {
    const source = document.createElement('canvas');
    source.width = columns * side;
    source.height = Math.ceil(colors.length / columns) * side;
    const ctx = source.getContext('2d');
    colors.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(
        (i % columns) * side,
        Math.floor(i / columns) * side,
        side,
        side,
      );
    });
    return source;
  }

  async function decodeSheet(colors, columns) {
    const image = document.createElement('img');
    image.src = sheetCanvas(colors, columns).toDataURL();
    await image.decode();
    return image;
  }

  test('Decoded images share GPU storage, preserve order and release unused sources', async function (assert, two) {
    const r = await two.renderer.ready;
    const red = await decodeSheet(['#f00'], 1);
    const blue = await decodeSheet(['#00f'], 1);
    const shared = new Two.Texture(red);
    const a = two.makeImage(shared, 30, 50, 24, 24);
    const b = two.makeImage(new Two.Texture(red), 40, 50, 24, 24);
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.equal(r.stats.textureUploads, 1);
    assert.equal(r.stats.textureBytes, 12 * 12 * 4);
    assert.equal(r.stats.residentTextures, 1);
    assert.equal(r.stats.draws, 1);
    two.render();
    assert.equal(r.stats.textureBytes, 0);
    assert.equal(r.stats.bufferBytes, 0);
    assert.equal(r.stats.draws, 0);
    b.position.x = 65;
    two.render();
    assert.equal(r.stats.textureBytes, 0);
    assert.ok(r.stats.bufferBytes > 0);
    assert.deepEqual(await pixel(two, 65, 50), [255, 0, 0, 255]);
    b.texture = new Two.Texture(blue);
    b.position.x = 32;
    b.opacity = 0.5;
    two.render();
    assert.equal(r.stats.residentTextures, 2);
    assert.equal(r.stats.textureUploads, 1);
    const mix = await pixel(two, 30, 50);
    assert.ok(
      Math.abs(mix[0] - 127) <= 1 &&
        Math.abs(mix[2] - 128) <= 1 &&
        mix[3] === 255,
    );
    a.remove();
    two.render();
    assert.equal(r.stats.residentTextureBytes, 12 * 12 * 4);
    b.remove();
    two.render();
    assert.equal(r.stats.residentTextures, 0);
    assert.equal((await pixel(two, 30, 50))[3], 0);
    two.add(a);
    two.render();
    assert.equal(
      r.stats.textureUploads,
      1,
      'Reattach reacquires evicted source',
    );
    assert.deepEqual(await pixel(two, 30, 50), [255, 0, 0, 255]);
  });

  test('One decoded sheet supports independent frame indices on the same texture across a raster layer', async function (assert, two) {
    const r = await two.renderer.ready;
    const sheet = await decodeSheet(['#f00', '#0f0', '#00f', '#ff0'], 2);
    const texture = new Two.Texture(sheet);
    const a = two.makeSprite(texture, 35, 50, 2, 2);
    const middle = two.makeRectangle(40, 50, 8, 8);
    middle.fill = new Two.LinearGradient(-4, 0, 4, 0, [
      new Two.Stop(0, '#fff'),
      new Two.Stop(1, '#fff'),
    ]);
    middle.noStroke();
    middle.dashes = [2, 2]; // Keep this interleaved path on a Canvas layer.
    const b = two.makeSprite(texture, 47, 50, 2, 2);
    b.index = 3;
    two.render();
    assert.equal(r.stats.mode, 'hybrid');
    assert.equal(r.stats.residentTextures, 1);
    assert.equal(r.stats.draws, 3);
    assert.deepEqual(await pixel(two, 34, 50), [255, 0, 0, 255]);
    assert.deepEqual(await pixel(two, 39, 50), [255, 255, 255, 255]);
    assert.deepEqual(await pixel(two, 42, 50), [255, 255, 0, 255]);
    middle.remove();
    a.index = 2;
    b.index = 1;
    two.render();
    assert.equal(r.stats.draws, 1);
    assert.equal(r.stats.textureBytes, 0);
    assert.deepEqual(await pixel(two, 35, 50), [0, 0, 255, 255]);
    assert.deepEqual(await pixel(two, 47, 50), [0, 255, 0, 255]);
    const lost = new Promise((resolve) => r.on('devicelost', resolve));
    r._device.destroy();
    await lost;
    await r.ready;
    assert.equal(
      r.stats.textureUploads,
      1,
      'Shared sheet reuploaded on replacement device',
    );
    assert.deepEqual(await pixel(two, 35, 50), [0, 0, 255, 255]);
  });

  test('Live canvas sources refresh once per frame and resize cleanly', async function (assert, two) {
    const r = await two.renderer.ready;
    const source = sheetCanvas(['#f00'], 1);
    const texture = new Two.Texture(source);
    two.makeImage(texture, 25, 50, 20, 20);
    two.makeImage(texture, 75, 50, 20, 20);
    two.render();
    assert.equal(r.stats.textureUploads, 1);
    assert.deepEqual(await pixel(two, 25, 50), [255, 0, 0, 255]);
    source.width = 24;
    const ctx = source.getContext('2d');
    ctx.fillStyle = '#0f0';
    ctx.fillRect(0, 0, 24, 12);
    two.render();
    assert.equal(r.stats.textureUploads, 1);
    assert.equal(r.stats.textureBytes, 24 * 12 * 4);
    assert.deepEqual(await pixel(two, 75, 50), [0, 255, 0, 255]);
  });

  test('Image modes, direct source reload and solid paint transitions', async function (assert, two) {
    const r = await two.renderer.ready;
    const source = await decodeSheet(['#f00', '#00f'], 2);
    const texture = new Two.Texture(source);
    const node = two.makeImage(texture, 50, 50, 40, 40, 'fit');
    two.render();
    assert.deepEqual(await pixel(two, 40, 50), [255, 0, 0, 255]);
    assert.equal((await pixel(two, 40, 32))[3], 0);
    node.mode = 'stretch';
    two.render();
    assert.deepEqual(await pixel(two, 40, 32), [255, 0, 0, 255]);
    const reload = new Promise((resolve) =>
      source.addEventListener('load', resolve, { once: true }),
    );
    source.src = sheetCanvas(['#0f0', '#ff0'], 2).toDataURL();
    await reload;
    two.render();
    assert.equal(r.stats.textureUploads, 1);
    assert.deepEqual(await pixel(two, 40, 32), [0, 255, 0, 255]);
    node.fill = '#00f';
    two.render();
    assert.equal(r.stats.residentTextures, 0);
    assert.deepEqual(await pixel(two, 50, 50), [0, 0, 255, 255]);
    node.fill = texture;
    two.render();
    assert.deepEqual(await pixel(two, 40, 50), [0, 255, 0, 255]);
  });

  test('Non-repeating sprite edges use both sheet filtering and shape coverage', async function (assert, two) {
    await two.renderer.ready;
    const image = await decodeSheet(['#2000cc', '#0f0'], 2);
    const sprite = two.makeSprite(new Two.Texture(image), 45.25, 50.375, 2, 1);
    two.render();

    // Canvas pattern filters differ between engines. Measure geometric
    // coverage independently and apply the source filter's two texel weights.
    const reference = document.createElement('canvas').getContext('2d');
    const left = sprite.position.x - sprite.width / 2;
    const top = sprite.position.y - sprite.height / 2;
    reference.fillRect(left, top, sprite.width, sprite.height);
    const shapeAlpha = reference.getImageData(44, 44, 1, 1).data[3];
    const actual = await pixel(two, 44, 44);
    // The pixel centre is 0.125 inside the sheet. Bilinear interpolation
    // weights the opaque edge texel by 0.625 and transparent black by 0.375.
    assert.ok(
      Math.abs(shapeAlpha - 255 * 0.625) <= 2,
      'The shape covers five eighths of the test pixel',
    );
    assert.ok(
      Math.abs(actual[3] - shapeAlpha * 0.625) <= 2,
      'Edge alpha includes the transparent texel outside the sheet',
    );
    sprite.scale = 2;
    two.renderer.setSize(100, 100, 2);
    two.render();
    assert.equal(
      two.renderer.stats.textureBytes,
      0,
      'Zoom and DPR changes reuse source pixels',
    );
    assert.deepEqual(await pixel(two, 90, 100), [32, 0, 204, 255]);
  });

  test('Device loss redraws the retained scene with a replacement device', async function (assert, two) {
    const renderer = await two.renderer.ready;
    const p = two.makeRectangle(40, 40, 15, 15);
    p.fill = '#00f';
    p.noStroke();
    two.render();
    const initial = renderer.ready;
    const lost = new Promise((resolve) => renderer.on('devicelost', resolve));
    renderer._device.destroy();
    await lost;
    assert.notStrictEqual(renderer.ready, initial);
    await renderer.ready;
    assert.deepEqual(await pixel(two, 40, 40), [0, 0, 255, 255]);
  });

  test('A text paint callback can change a later native shape', async function (assert, two) {
    await two.renderer.ready;
    const text = two.makeText('A', 20, 20);
    const gradient = new Two.LinearGradient(0, 0, 10, 0, [
      new Two.Stop(0, '#fff'),
      new Two.Stop(1, '#000'),
    ]);
    text.fill = gradient;
    const rect = two.makeRectangle(75, 75, 12, 12);
    rect.fill = '#f00';
    rect.noStroke();
    let calls = 0;
    gradient._renderer.onBeforeRender = () => {
      calls++;
      rect.fill = '#00f';
    };
    two.render();
    assert.equal(calls, 1);
    assert.equal(two.renderer.stats.mode, 'canvas-raster');
    assert.deepEqual(await pixel(two, 75, 75), [0, 0, 255, 255]);
  });

  test('Cropped exceptional contour and an overdraw transition', async function (assert, two) {
    const r = await two.renderer.ready;
    const bow = two.makePath(10, 10, 30, 30, 10, 30, 30, 10, false);
    bow.fill = '#0f0';
    bow.noStroke();
    const rect = two.makeRectangle(75, 75, 10, 10);
    rect.fill = '#f00';
    rect.noStroke();
    two.render();
    assert.equal(r.stats.mode, 'hybrid');
    assert.ok(
      r.stats.textureBytes > 0 && r.stats.textureBytes < 100 * 100 * 4,
      'Upload covers only the exceptional contour',
    );
    assert.deepEqual(await pixel(two, 20, 13), [0, 255, 0, 255]);
    assert.deepEqual(
      await pixel(two, 75, 75),
      [255, 0, 0, 255],
      'Subsequent native draw is outside the scissor',
    );
    r.overdraw = true;
    bow.remove();
    rect.position.x = 55;
    two.render();
    assert.deepEqual(
      await pixel(two, 75, 75),
      [255, 0, 0, 255],
      'Overdraw starts from the previous presentation',
    );
    assert.deepEqual(await pixel(two, 55, 75), [255, 0, 0, 255]);
  });

  test('An incompatible supplied canvas rejects readiness', async function (assert, two) {
    await two.renderer.ready;
    const canvas = document.createElement('canvas');
    canvas.getContext('2d');
    const r = new Two.WebGPURenderer({ domElement: canvas });
    try {
      await assert.rejects(r.ready, /WebGPU context/);
      assert.equal(r.stats.mode, 'error');
      assert.ok(r.error instanceof Error);
    } finally {
      r.dispose();
    }
  });

  test('Disposal during adapter initialization', async function (assert, two) {
    const ready = two.renderer.ready;
    two.dispose();
    assert.strictEqual(await ready, two.renderer);
    assert.strictEqual(two.renderer.dispose(), two.renderer);
    assert.strictEqual(two.renderer.render(), two.renderer);
  });
})();
