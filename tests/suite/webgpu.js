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
