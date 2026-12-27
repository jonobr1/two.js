---
name: two-js
description: Draw and animate 2D vector graphics with the two.js library (npm "two.js"). Use when a project imports two.js, or when asked for two.js shapes, motion graphics, SVG import, or server-rendered images. Not for contributing to the two.js repository itself.
---

# two.js

two.js keeps a scenegraph of shapes and draws it with SVG, Canvas 2D, or WebGL. You create shapes once, change their properties, and two.js redraws them. Written for v0.8.

Check anything not covered here in the type definitions at `node_modules/two.js/src/**/*.d.ts` or at https://two.js.org/docs/two/. Do not guess method names.

## Start

```js
import Two from 'two.js';

const two = new Two({ fullscreen: true, autostart: true }).appendTo(document.body);

const square = two.makeRectangle(two.width / 2, two.height / 2, 100, 100);
square.fill = 'tomato';
square.noStroke();

two.bind('update', (frameCount, timeDelta) => {
  square.rotation += timeDelta * 0.001;
});
```

Sizing: use `fullscreen: true` for the window, `fitted: true` for the parent element, or `width` and `height`.

## Choose a renderer

Pass `type` to the constructor. The scene code is the same for all three.

| `type` | Use it for |
| --- | --- |
| `Two.Types.svg` (default) | Up to a few hundred shapes, sharp scaling, and DOM events or CSS on shapes through `shape.renderer.elem` (set after the first render) |
| `Two.Types.canvas` | Many shapes whose geometry changes, PNG export, and Node |
| `Two.Types.webgl` | Many shapes or sprites that mostly move and rotate |

WebGL draws each path and text to a texture first. Changing translation or rotation reuses that texture. Changing scale, vertices, or fill redraws and uploads it again. The shape counts are rules of thumb, so measure your own scene.

To draw into your own element, pass `domElement`. An `<svg>` or `<canvas>` picks the matching renderer; for WebGL on your own canvas, also pass `type: Two.Types.webgl`.

## Scenegraph

- `two.scene` is the root group. The `two.make*` methods add to it. Shapes made with `new Two.Circle(...)` are not drawn until you call `two.add(shape)` or `group.add(shape)`.
- `two.makeGroup(a, b)` moves shapes into a group. Children use the group's coordinates, and transforms on the group apply to all of them.
- Later children draw on top.
- The origin is the top left and y points down. A shape's `translation` (also `position`) is its **center**, including for rectangles.
- `rotation` is in radians. `scale` is a number or a `Two.Vector`.

```js
const planet = two.makeCircle(0, 0, 40);
const moon = two.makeCircle(90, 0, 10);
const system = two.makeGroup(planet, moon);
system.translation.set(200, 200);
system.rotation = Math.PI / 4; // the moon orbits the planet
```

## Animate

- With `autostart: true` or `two.play()`, two.js runs the frame loop and fires `update` before each draw. `two.pause()` stops it.
- Without a loop, nothing you change appears until you call `two.update()`.
- `timeDelta` is in milliseconds and is `0` on the first frame. Multiply speeds by it so that motion doesn't depend on the frame rate.
- `path.beginning` and `path.ending` (0 to 1) trim a stroke, which gives a draw-on effect.
- For custom shapes, `two.makePath(x1, y1, x2, y2, ..., open)` takes a final boolean: `true` leaves the path open. To deform a path, change `path.vertices[i].x` and `.y`. They are relative to the path's center.

```js
const line = two.makePath(50, 200, 150, 100, 250, 200, true);
line.noFill();
line.linewidth = 8;
line.ending = 0;

two.bind('update', () => {
  line.ending = Math.min(line.ending + 0.01, 1);
});
```

## Import SVG

`two.load()` accepts a URL or SVG text, removes scripts and stylesheets, and returns a group. It does **not** add the group to the scene.

```js
two.load('/logo.svg', (group) => {
  group.center();
  group.translation.set(two.width / 2, two.height / 2);
  two.add(group);
  two.update();
}, {
  onError: (error) => console.error(error),
});
```

- Styles must be attributes or inline styles; `<style>` rules are dropped. External images need `allowExternalImages: true`.
- `two.interpret(svgElement)` reads an SVG element already in the page and **does** add it to the scene. It does not sanitize, so use it only for markup you trust.

The [SVG import guide](https://github.com/jonobr1/two.js/blob/dev/wiki/svg-import/README.md) lists the supported elements.

## Render in Node

Install `canvas` (node-canvas) next to `two.js`. Only the canvas renderer works without a browser.

```js
const fs = require('fs');
const { createCanvas, Image } = require('canvas');
const Two = require('two.js');

const canvas = createCanvas(400, 400);
Two.Utils.polyfill(canvas, Image);

const two = new Two({ width: 400, height: 400, domElement: canvas });
const square = two.makeRectangle(200, 200, 150, 150);
square.fill = 'tomato';

for (let i = 0; i < 3; i++) {
  square.rotation = (i / 3) * Math.PI;
  two.render();
  fs.writeFileSync(`frame-${i}.png`, canvas.toBuffer('image/png'));
}
```

- Set each frame's state yourself and call `two.render()`. Don't use `autostart` or `fullscreen`.
- `two.load()` and `two.interpret()` need a browser DOM. For SVG input, run two.js in a headless browser.

## Clean up

- Remove one shape for good: `shape.remove()`, then `two.release(shape)`.
- Remove the whole drawing: `two.dispose()`. It stops the loop, removes the resize listener and the element two.js created, and can't be undone. An element you passed as `domElement` stays in the page.

## Use with React

In React 19 or later, prefer the official [react-two.js](https://github.com/jonobr1/react-two.js) package, which provides two.js shapes as components. Read [its skill](https://github.com/jonobr1/react-two.js/blob/main/skills/react-two.js/SKILL.md) before using it.

With an earlier React, or to manage the instance yourself, create it in an effect and dispose of it in the cleanup, so Strict Mode's second mount works:

```jsx
useEffect(() => {
  const two = new Two({ fitted: true, autostart: true }).appendTo(ref.current);
  // build the scene
  return () => two.dispose();
}, []);
```

## Common mistakes

- Creating shapes inside `update`. The scene grows every frame. Create them once and change them.
- Placing a rectangle by its top-left corner. `x` and `y` are its center.
- Using degrees. `rotation` is in radians.
- Changing properties with no loop running and not calling `two.update()`.
- Calling `two.unbind('update')` to remove one handler. That removes all of them; pass the same function you bound to remove only that one.
- Expecting an outline-only shape. Shapes start with a white fill and a black stroke; call `noFill()` or `noStroke()`.
