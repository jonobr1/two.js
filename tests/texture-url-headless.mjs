import assert from 'node:assert/strict';
import { test } from 'node:test';
import Two from '../src/two.js';

const { Texture } = Two;

class ImageMock {
  set src(value) {
    this._src = value;
    queueMicrotask(() => this.onload?.());
  }
  get src() {
    return this._src;
  }
}

test('headless texture paths remain unchanged and use the image cache', () => {
  Two.Utils.polyfill({}, ImageMock);
  for (const path of ['./image.png', '/tmp/image.png', 'https://example.com/a.png']) {
    assert.equal(Texture.getAbsoluteURL(path), path);
  }
  const first = new Texture('./image.png');
  const second = new Texture('./image.png');
  assert.equal(first.image, second.image);
  assert.equal(first.image.src, './image.png');
});

test('headless textures keep their paths after a DOM shim is installed', (t) => {
  assert.equal(globalThis.document, undefined);
  Two.Utils.polyfill({}, ImageMock);

  const path = './local-texture.png';
  const first = new Texture(path);

  t.after(() => {
    delete globalThis.document;
  });
  globalThis.document = {
    baseURI: 'file:///shim/',
    characterSet: 'UTF-8',
  };

  const second = new Texture(path);
  assert.equal(second.src, path);
  assert.equal(second.image.src, path);
  assert.equal(second.image, first.image);
});
