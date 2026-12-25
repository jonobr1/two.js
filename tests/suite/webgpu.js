/* eslint-env es6 */
(function () {
  QUnit.module('WebGPURenderer');

  function test(name, run) {
    // The automated software WebGPU run sets requireWebGPU, so a browser that
    // silently loses its adapter fails instead of skipping this module.
    const required = !!window.requireWebGPU;
    (navigator.gpu || required ? QUnit.test : QUnit.skip)(name, async function (assert) {
      if (!(await navigator.gpu?.requestAdapter())) {
        assert.ok(!required, 'No hardware adapter is available in this browser.');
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

  test('Edited contours and hierarchy around cached text', async function (assert, two) {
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
    assert.equal(two.renderer.stats.mode, 'native');
    assert.equal(two.renderer.stats.textureUploads, 1);
    assert.deepEqual(
      await pixel(two, 13, 33),
      [0, 255, 0, 255],
      'Text preserves earlier paths',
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

  test('Interleaved dashed paths batch in order and execute hooks once', async function (assert, two) {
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
    middle.dashes = [2, 2];
    const top = two.makeRectangle(50, 50, 10, 10);
    top.fill = '#00f';
    top.noStroke();
    two.render();
    assert.equal(two.renderer.stats.mode, 'native');
    assert.equal(two.renderer.stats.draws, 1);
    assert.equal(two.renderer.stats.textureUploads, 0);
    assert.deepEqual(await pixel(two, 10, 10), [255, 0, 0, 255]);
    assert.deepEqual(await pixel(two, 35, 35), [0, 255, 0, 255]);
    assert.deepEqual(await pixel(two, 50, 50), [0, 0, 255, 255]);
    let called = 0;
    middle._renderer.onBeforeRender = () => {
      called++;
    };
    two.render();
    assert.equal(two.renderer.stats.mode, 'native');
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
    assert.equal(two.renderer.stats.mode, 'native');
    assert.equal(two.renderer.stats.textureUploads, 0);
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

  test('A shared gradient updates across dashed and solid paths', async function (assert, two) {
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
    assert.equal(r.stats.mode, 'native');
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
    assert.equal(r.stats.mode, 'native');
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

  test('One decoded sheet supports independent frame indices on the same texture across a dashed path', async function (assert, two) {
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
    middle.dashes = [2, 2];
    const b = two.makeSprite(texture, 47, 50, 2, 2);
    b.index = 3;
    two.render();
    assert.equal(r.stats.mode, 'native');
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
    assert.equal(two.renderer.stats.mode, 'native');
    assert.deepEqual(await pixel(two, 75, 75), [0, 0, 255, 255]);
  });

  test('Self-intersecting contour and GPU overdraw transition', async function (assert, two) {
    const r = await two.renderer.ready;
    const bow = two.makePath(10, 10, 30, 30, 10, 30, 30, 10, false);
    bow.fill = '#0f0';
    bow.noStroke();
    const rect = two.makeRectangle(75, 75, 10, 10);
    rect.fill = '#f00';
    rect.noStroke();
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.equal(r.stats.textureBytes, 0, 'Self-intersections need no bitmap');
    assert.deepEqual(await pixel(two, 20, 13), [0, 255, 0, 255]);
    assert.deepEqual(
      await pixel(two, 75, 75),
      [255, 0, 0, 255],
      'The next path draws in order',
    );
    r.overdraw = true;
    bow.remove();
    rect.position.x = 55;
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.equal(r.stats.textureUploads, 0);
    assert.deepEqual(
      await pixel(two, 75, 75),
      [255, 0, 0, 255],
      'Overdraw starts from the previous presentation',
    );
    assert.deepEqual(await pixel(two, 55, 75), [255, 0, 0, 255]);
    r.overdraw = false;
    two.render();
    assert.equal(
      (await pixel(two, 75, 75))[3],
      0,
      'Disabling overdraw clears the trail even on an idle frame',
    );
    assert.deepEqual(await pixel(two, 55, 75), [255, 0, 0, 255]);
  });

  test('Nested masks follow group transforms, animate and release cleanly', async function (assert, two) {
    const r = await two.renderer.ready;
    const rect = two.makeRectangle(0, 0, 80, 80);
    rect.fill = '#f00';
    rect.noStroke();
    const group = two.makeGroup(rect);
    group.position.set(50, 50);
    group.mask = new Two.Rectangle(0, 0, 40, 70);
    rect.mask = new Two.Circle(0, 0, 26);
    const outside = two.makeRectangle(90, 10, 8, 8);
    outside.noStroke();
    outside.fill = '#00f';
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.equal(r.stats.textureUploads, 0);
    assert.deepEqual(await pixel(two, 50, 50), [255, 0, 0, 255]);
    assert.equal(
      (await pixel(two, 72, 50))[3],
      0,
      'Ancestor intersects the inner mask',
    );
    assert.equal(
      (await pixel(two, 50, 80))[3],
      0,
      'Inner circle clips its child',
    );
    assert.equal(
      (await pixel(two, 90, 10))[2],
      255,
      'Later sibling is not clipped',
    );
    two.render();
    assert.equal(r.stats.draws, 0);
    rect.mask.position.x = -20;
    two.render();
    assert.equal(
      (await pixel(two, 65, 50))[3],
      0,
      'Changing only the clip invalidates the frame',
    );
    group.mask = null;
    two.render();
    assert.equal((await pixel(two, 20, 50))[3], 255);
    rect.mask = null;
    two.render();
    assert.equal((await pixel(two, 65, 50))[3], 255);
    r.setSize(100, 100, 2);
    const a = new Two.Rectangle(-20, 0, 12, 12);
    const b = new Two.Rectangle(20, 0, 12, 12);
    group.mask = new Two.Group([a, b]);
    two.render();
    assert.equal((await pixel(two, 60, 100))[3], 255);
    assert.equal((await pixel(two, 140, 100))[3], 255);
    assert.equal(
      (await pixel(two, 100, 100))[3],
      0,
      'Group masks union disjoint children at DPR 2',
    );
  });

  test('Open paths keep separate fill and stroke edges, cap styles and mutable dashes', async function (assert, two) {
    const r = await two.renderer.ready;
    const p = new Two.Path(
      [new Two.Anchor(20, 20), new Two.Anchor(80, 20), new Two.Anchor(80, 80)],
      false,
    );
    p.fill = '#0f0';
    p.stroke = '#00f';
    p.linewidth = 10;
    p.cap = 'butt';
    p.join = 'bevel';
    two.add(p);
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.equal((await pixel(two, 17, 20))[3], 0);
    assert.equal((await pixel(two, 67, 30))[1], 255);
    assert.equal(
      (await pixel(two, 50, 50))[2],
      0,
      'The implicit closing edge has no stroke',
    );
    assert.equal((await pixel(two, 83, 16))[3], 0, 'Bevel corner');
    p.cap = 'square';
    p.join = 'miter';
    two.render();
    assert.equal((await pixel(two, 16, 16))[2], 255);
    assert.equal((await pixel(two, 83, 16))[2], 255, 'Miter corner');
    p.cap = 'round';
    two.render();
    assert.equal((await pixel(two, 16, 20))[2], 255);
    assert.equal((await pixel(two, 15, 15))[3], 0);
    p.noFill();
    p.cap = 'butt';
    p.dashes = [10, 5, 5];
    two.render();
    assert.equal(
      (await pixel(two, 32, 20))[3],
      0,
      'Odd dash array is repeated',
    );
    assert.equal((await pixel(two, 37, 20))[2], 255);
    p.dashes[0] = 15;
    two.render();
    assert.equal(
      (await pixel(two, 32, 20))[2],
      255,
      'In-place edit updates geometry',
    );
    p.dashes.offset = -5;
    two.render();
    assert.equal((await pixel(two, 22, 20))[3], 0, 'Negative phase wraps');
    p.dashes = [0, 10];
    p.dashes.offset = 0;
    p.cap = 'round';
    two.render();
    assert.equal(
      (await pixel(two, 30, 20))[2],
      255,
      'Round zero-length dash is a dot',
    );
    assert.equal(r.stats.textureUploads, 0);
  });

  test('A compound path preserves holes and long contours without a raster upload', async function (assert, two) {
    const r = await two.renderer.ready;
    const vertices = [];
    for (const [radius, sign] of [
      [40, 1],
      [18, -1],
    ]) {
      for (let i = 0; i < 150; i++) {
        const a = (sign * 2 * Math.PI * i) / 150;
        vertices.push(
          new Two.Anchor(
            50 + radius * Math.cos(a),
            50 + radius * Math.sin(a),
            0,
            0,
            0,
            0,
            i ? 'L' : 'M',
          ),
        );
      }
      vertices.push(new Two.Anchor(0, 0, 0, 0, 0, 0, 'Z'));
    }
    const path = new Two.Path(vertices, false, false, true);
    path.noStroke();
    path.fill = '#f00';
    two.add(path);
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.equal((await pixel(two, 50, 50))[3], 0);
    assert.equal((await pixel(two, 50, 20))[0], 255);
    assert.equal((await pixel(two, 50, 5))[3], 0);
    assert.equal(r.stats.textureUploads, 0);
  });

  test('Point size, attenuation and overlap preserve a single painted cloud', async function (assert, two) {
    const r = await two.renderer.ready;
    const p = two.makePoints(0, 0, 1, 0);
    p.position.set(40, 40);
    p.fill = '#00f';
    p.stroke = 'none';
    p.size = 12;
    p.scale = 2;
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.equal(r.stats.draws, 1);
    assert.equal(
      (await pixel(two, 31, 40))[3],
      0,
      'Default size stays in screen pixels',
    );
    p.sizeAttenuation = true;
    two.render();
    assert.equal((await pixel(two, 31, 40))[2], 255);
    p.opacity = 0.5;
    p.stroke = '#f00';
    p.linewidth = 2;
    two.render();
    assert.ok(
      Math.abs((await pixel(two, 40, 40))[3] - 128) <= 1,
      'Overlapping dots get alpha once',
    );
    assert.equal((await pixel(two, 27, 40))[0], 255);
    p.opacity = 1;
    p.stroke = 'none';
    p.vertices[0].x = 20;
    two.render();
    assert.equal((await pixel(two, 80, 40))[2], 255);
    assert.equal(r.stats.textureUploads, 0);
  });

  async function ink(two, x, y, w, h) {
    const r = two.renderer;
    await r._device.queue.onSubmittedWorkDone();
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(r.domElement, -x, -y);
    const pixels = ctx.getImageData(0, 0, w, h).data;
    const channels = [0, 0, 0, 0];
    for (let i = 0; i < pixels.length; i++) channels[i % 4] += pixels[i];
    return channels;
  }

  test('Text runs share a page across motion, paint edits, masks, resize and removal', async function (assert, two) {
    const r = await two.renderer.ready;
    const a = two.makeText('Two', 25, 20),
      b = two.makeText('Two', 25, 75);
    for (const t of [a, b]) {
      t.size = 18;
      t.fill = '#f00';
      t.noStroke();
    }
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.equal(r.stats.residentTextures, 1);
    assert.equal(r.stats.textureUploads, 1);
    assert.ok(
      r.stats.textureBytes < 40000,
      'Only the shaped text region is uploaded',
    );
    assert.equal(r.stats.draws, 1);
    assert.ok((await ink(two, 0, 0, 50, 40))[0] > 0);
    a.position.x = 75;
    a.fill = '#00f';
    two.render();
    assert.equal(r.stats.textureUploads, 0);
    assert.equal((await ink(two, 0, 0, 50, 40))[3], 0);
    assert.ok((await ink(two, 50, 0, 50, 40))[2] > 0);
    a.value = 'GPU';
    a.decoration = 'underline';
    a.stroke = '#0f0';
    a.linewidth = 2;
    two.render();
    assert.equal(r.stats.textureUploads, 1);
    assert.ok((await ink(two, 50, 0, 50, 40))[1] > 0);
    a.mask = new Two.Rectangle(15, 0, 30, 40);
    two.render();
    assert.equal((await ink(two, 45, 0, 30, 40))[3], 0);
    assert.ok((await ink(two, 75, 0, 25, 40))[3] > 0);
    two.render();
    assert.equal(r.stats.draws, 0);
    r.setSize(100, 100, 2);
    two.render();
    assert.ok((await ink(two, 0, 100, 100, 100))[0] > 0);
    two.remove(a, b);
    two.render();
    assert.equal(r.stats.residentTextures, 0);
    const rect = two.makeRectangle(50, 50, 90, 90);
    rect.fill = '#00f';
    rect.noStroke();
    const letters = new Two.Text('Hi', 0, 0);
    letters.size = 24;
    rect.mask = letters;
    two.render();
    assert.equal(r.stats.mode, 'native');
    const total = (await ink(two, 0, 0, 200, 200))[3];
    assert.ok(
      total > 0 && total < 255 * 80 * 80,
      'Text as a clip covers only glyph pixels',
    );
    assert.equal((await pixel(two, 35, 35))[3], 0);
  });

  test('Texture fills and strokes share sources on non-rectangular paths with clipping', async function (assert, two) {
    const r = await two.renderer.ready;
    const red = new Two.Texture(await decodeSheet(['#f00'], 1));
    const blue = new Two.Texture(await decodeSheet(['#00f'], 1));
    red.repeat = blue.repeat = 'repeat';
    const p = two.makeCircle(50, 50, 28);
    p.fill = red;
    p.stroke = blue;
    p.linewidth = 6;
    p.mask = new Two.Rectangle(0, -15, 80, 30);
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.equal(r.stats.residentTextures, 2);
    assert.deepEqual(await pixel(two, 50, 35), [255, 0, 0, 255], 'Red fill');
    assert.deepEqual(await pixel(two, 50, 22), [0, 0, 255, 255], 'Blue stroke');
    assert.equal((await pixel(two, 50, 60))[3], 0);
    two.render();
    assert.equal(r.stats.draws, 0);
    p.fill = blue;
    p.stroke = red;
    p.mask = null;
    two.render();
    assert.equal(r.stats.textureUploads, 0);
    assert.deepEqual(
      await pixel(two, 50, 60),
      [0, 0, 255, 255],
      'Swapped fill',
    );
    assert.deepEqual(
      await pixel(two, 50, 22),
      [255, 0, 0, 255],
      'Swapped stroke',
    );
  });

  test('Repeated and reflected stops, CSS colors and independent paint opacity', async function (assert, two) {
    const r = await two.renderer.ready;
    const g = new Two.LinearGradient(0, 0, 10, 0, [
      new Two.Stop(0, '#f00'),
      new Two.Stop(1, '#00f'),
    ]);
    g.units = 'userSpaceOnUse';
    const rect = two.makeRectangle(50, 50, 80, 80);
    rect.fill = g;
    rect.stroke = 'color(srgb 0 1 0)';
    rect.linewidth = 6;
    rect.fillOpacity = 0.5;
    rect.strokeOpacity = 0.25;
    g.spread = 'repeat';
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.deepEqual(await pixel(two, 52, 50), await pixel(two, 62, 50));
    assert.deepEqual(await pixel(two, 52, 50), await pixel(two, 42, 50));
    assert.ok(Math.abs((await pixel(two, 52, 50))[3] - 128) <= 1);
    const edge = await pixel(two, 8, 50);
    assert.ok(edge[1] === 255 && Math.abs(edge[3] - 64) <= 1);
    g.spread = 'reflect';
    two.render();
    assert.deepEqual(await pixel(two, 52, 50), await pixel(two, 67, 50));
    assert.ok((await pixel(two, 62, 50))[2] > 180);
    rect.fillOpacity = 1;
    rect.strokeOpacity = 0;
    two.render();
    assert.equal((await pixel(two, 52, 50))[3], 255);
    assert.equal((await pixel(two, 8, 50))[3], 0);
    assert.equal(r.stats.textureUploads, 0);
  });

  test('Group trim boundaries restore complete paths and preserve paint order', async function (assert, two) {
    const r = await two.renderer.ready;
    const a = two.makeLine(10, 20, 90, 20),
      b = two.makeLine(10, 70, 90, 70);
    for (const line of [a, b]) {
      line.stroke = '#f00';
      line.linewidth = 6;
    }
    const group = two.makeGroup(a, b);
    group.beginning = 0.25;
    group.ending = 0.75;
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.equal((await pixel(two, 20, 20))[3], 0);
    assert.equal((await pixel(two, 80, 20))[0], 255);
    assert.equal((await pixel(two, 20, 70))[0], 255);
    assert.equal((await pixel(two, 80, 70))[3], 0);
    group.beginning = 0;
    group.ending = 1;
    two.render();
    assert.equal((await pixel(two, 20, 20))[0], 255);
    assert.equal((await pixel(two, 80, 70))[0], 255);
    assert.equal(r.stats.textureBytes, 0);
  });

  test('Masks and text recover after loss without stale GPU bindings', async function (assert, two) {
    const r = await two.renderer.ready;
    const t = two.makeText('Hi', 50, 50);
    t.size = 32;
    t.mask = new Two.Rectangle(-20, 0, 40, 80);
    two.render();
    const before = await ink(two, 0, 0, 100, 100);
    assert.ok(before[3] > 0);
    const lost = new Promise((resolve) => r.on('devicelost', resolve));
    r._device.destroy();
    await lost;
    await r.ready;
    assert.equal(r.stats.mode, 'native');
    assert.equal(r.stats.textureUploads, 1);
    assert.deepEqual(await ink(two, 0, 0, 100, 100), before);
    assert.equal((await ink(two, 50, 0, 50, 100))[3], 0);
  });

  test('Fractional text motion has a bounded set of reusable glyphs', async function (assert, two) {
    const r = await two.renderer.ready;
    const t = two.makeText('Text', 30, 50);
    for (let i = 0; i < 12; i++) {
      t.position.x = 30 + i / 4;
      two.render();
      if (i >= 4)
        assert.equal(
          r.stats.textureUploads,
          0,
          'Previously shaped phase reused',
        );
    }
    assert.equal(r.stats.residentTextures, 1);
    assert.ok((await ink(two, 0, 0, 100, 100))[3] > 0);
  });

  // An unresolvable color sends the whole frame through Canvas.
  function forceCanvas(two) {
    const shape = two.makeRectangle(97, 97, 2, 2);
    shape.fill = 'not-a-color';
    shape.noStroke();
    return shape;
  }

  test('Canvas fallback renders the scene and returns to native drawing', async function (assert, two) {
    const r = await two.renderer.ready;
    const rect = two.makeRectangle(50, 50, 40, 40);
    rect.fill = '#f00';
    rect.noStroke();
    const invalid = forceCanvas(two);
    two.render();
    assert.equal(r.stats.mode, 'canvas-raster');
    assert.equal(r.stats.reason, 'unsupported paint or storage limit');
    assert.deepEqual(await pixel(two, 50, 50), [255, 0, 0, 255]);
    rect.position.x = 25;
    two.render();
    assert.deepEqual(await pixel(two, 15, 50), [255, 0, 0, 255]);
    assert.equal((await pixel(two, 60, 50))[3], 0);
    invalid.remove();
    rect.fill = '#00f';
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.equal(r.stats.reason, '');
    assert.deepEqual(await pixel(two, 15, 50), [0, 0, 255, 255]);
  });

  test('A mask moved during Canvas fallback stays moved in native drawing', async function (assert, two) {
    const r = await two.renderer.ready;
    const rect = two.makeRectangle(50, 50, 100, 100);
    rect.fill = '#f00';
    rect.noStroke();
    const mask = two.makeRectangle(25, 50, 40, 100);
    two.makeGroup(rect).mask = mask;
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.equal((await pixel(two, 25, 50))[3], 255);
    const invalid = forceCanvas(two);
    mask.position.x = 75;
    two.render();
    assert.equal(r.stats.mode, 'canvas-raster');
    invalid.remove();
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.equal((await pixel(two, 25, 50))[3], 0);
    assert.equal((await pixel(two, 75, 50))[3], 255);
  });

  test('Canvas fallback follows smoothing changes and resizes', async function (assert, two) {
    const r = await two.renderer.ready;
    const source = document.createElement('canvas');
    source.width = 2;
    source.height = 1;
    const ctx = source.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 1, 1);
    ctx.fillStyle = '#fff';
    ctx.fillRect(1, 0, 1, 1);
    const texture = new Two.Texture(source);
    texture.scale = 40;
    const rect = two.makeRectangle(50, 50, 80, 40);
    rect.fill = texture;
    rect.noStroke();
    forceCanvas(two);
    const seam = async () => {
      two.render();
      assert.equal(r.stats.mode, 'canvas-raster');
      return [(await pixel(two, 45, 50))[0], (await pixel(two, 55, 50))[0]];
    };
    const smooth = await seam();
    assert.ok(smooth[0] > 0 && smooth[1] < 255, 'Linear filtering by default');
    r.smoothing = false;
    assert.deepEqual(await seam(), [0, 255], 'Nearest filtering');
    r.setSize(100, 100, 1);
    assert.deepEqual(await seam(), [0, 255], 'Nearest filtering after a resize');
    r.smoothing = true;
    assert.deepEqual(await seam(), smooth, 'Linear filtering again');
  });

  test('Canvas fallback runs each render hook as often as the Canvas renderer', async function (assert, two) {
    await two.renderer.ready;
    const canvas = new Two({
      type: Two.Types.canvas,
      width: 100,
      height: 100,
      ratio: 1,
    });
    function build(instance) {
      const log = [];
      const watch = (name, object) => {
        object._renderer.onBeforeRender = () => log.push(name + ' before');
        object._renderer.onAfterRender = () => log.push(name + ' after');
      };
      const paint = instance.makeLinearGradient(
        -10,
        0,
        10,
        0,
        new Two.Stop(0, '#f00'),
        new Two.Stop(1, '#00f'),
      );
      const shapes = [];
      for (let i = 0; i < 4; i++) {
        // One shape is unsupported, with shared paint on both sides of it.
        const shape =
          i === 2 ? forceCanvas(instance) : instance.makeRectangle(20 * i + 10, 20, 10, 10);
        if (i !== 2) shape.fill = paint;
        shape.noStroke();
        watch('shape ' + i, shape);
        shapes.push(shape);
      }
      const group = instance.makeGroup(...shapes);
      const mask = instance.makeRectangle(50, 50, 100, 100);
      group.mask = mask;
      watch('group', group);
      watch('mask', mask);
      watch('paint', paint);
      let moves = 0;
      const before = shapes[0]._renderer.onBeforeRender;
      const hook = (shapes[0]._renderer.onBeforeRender = () => {
        before();
        moves++;
        shapes[0].position.x += 1;
      });
      return { log, shape: shapes[0], hook, moves: () => moves };
    }
    try {
      const expected = build(canvas),
        actual = build(two);
      for (let frame = 1; frame <= 3; frame++) {
        canvas.render();
        two.render();
        assert.equal(two.renderer.stats.mode, 'canvas-raster');
        assert.equal(actual.moves(), frame, 'One step per frame');
        assert.equal(actual.shape.position.x, 10 + frame);
        assert.strictEqual(actual.shape._renderer.onBeforeRender, actual.hook, 'The hook is restored');
        assert.deepEqual(
          actual.log.splice(0).sort(),
          expected.log.splice(0).sort(),
        );
      }
    } finally {
      canvas.dispose();
    }
  });

  test('Overlapping opaque points keep the edge coverage of one point', async function (assert, two) {
    const r = await two.renderer.ready;
    const cloud = (...coordinates) => {
      const p = two.makePoints(...coordinates);
      p.position.set(30.3, 50.2);
      p.size = 30.5;
      p.fill = '#000';
      p.stroke = 'none';
      return p;
    };
    const total = async () => (await ink(two, 0, 0, 100, 100))[3];
    let points = cloud(0, 0);
    two.render();
    const single = await total();
    points.remove();
    // Tiny offsets keep every vertex in the drawn range.
    points = cloud(0, 0, 0.001, 0, 0.002, 0, 0.003, 0);
    two.render();
    assert.equal(r.stats.mode, 'native');
    assert.equal(points._renderer.collection.length, 4);
    assert.ok(
      Math.abs((await total()) - single) < single * 0.002,
      'Four coincident points cover the same area as one',
    );
    points.remove();
    cloud(0, 0, 40, 0);
    two.render();
    assert.equal(r.stats.instances, 2, 'Separate points draw as single discs');
    assert.ok(Math.abs((await total()) - 2 * single) < single * 0.002);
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
