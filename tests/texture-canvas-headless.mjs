import assert from 'node:assert/strict';
import { test } from 'node:test';
import Two from '../src/two.js';

const { Texture } = Two;

class CanvasMock {
  constructor() {
    this.nodeName = 'CANVAS';
    this.tagName = 'CANVAS';
    this.width = 2;
    this.height = 2;
    this.id = '';
  }
  get [Symbol.toStringTag]() {
    return 'HTMLCanvasElement';
  }
}

test('textures from the same canvas reuse one registry entry', () => {
  Texture.ImageRegistry.map = {};
  const canvas = new CanvasMock();
  const first = new Texture(canvas);
  const second = new Texture(canvas);

  assert.equal(first.image, canvas);
  assert.equal(second.image, canvas);
  assert.equal(first.src, second.src);
  assert.equal(Object.keys(Texture.ImageRegistry.map).length, 1);
  assert.equal(Texture.ImageRegistry.get(first.src), canvas);
});

test('canvas registry entries are independent of the canvas id attribute', () => {
  Texture.ImageRegistry.map = {};
  const canvas = new CanvasMock();
  const first = new Texture(canvas);
  canvas.id = first.id;
  const second = new Texture(canvas);

  assert.equal(second.image, canvas);
  assert.equal(second.src, first.src);
  assert.equal(Object.keys(Texture.ImageRegistry.map).length, 1);
});

test('textures from different canvases keep separate registry entries', () => {
  Texture.ImageRegistry.map = {};
  const firstCanvas = new CanvasMock();
  const secondCanvas = new CanvasMock();
  const first = new Texture(firstCanvas);
  const second = new Texture(secondCanvas);

  assert.notEqual(first.src, second.src);
  assert.equal(Texture.ImageRegistry.get(first.src), firstCanvas);
  assert.equal(Texture.ImageRegistry.get(second.src), secondCanvas);
  assert.equal(Object.keys(Texture.ImageRegistry.map).length, 2);
});

test('creating a texture from a registered canvas source reuses the canvas', () => {
  Texture.ImageRegistry.map = {};
  const canvas = new CanvasMock();
  const first = new Texture(canvas);
  const second = new Texture(first.src);

  assert.equal(second.image, canvas);
  assert.equal(second.src, first.src);
  assert.equal(Object.keys(Texture.ImageRegistry.map).length, 1);
});
