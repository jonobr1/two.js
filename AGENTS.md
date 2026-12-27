# AGENTS.md

Guidance for coding agents and AI-assisted contributors working **on** the Two.js repository. [CONTRIBUTING.md](./CONTRIBUTING.md) also applies.

Two.js is a renderer-agnostic 2D drawing API for modern browsers. One scenegraph draws to SVG, Canvas 2D, or WebGL. The published package has no runtime dependencies; keep it that way.

## Setup

Use the Node version in [.nvmrc](./.nvmrc), then:

```sh
npm ci
npx playwright install chromium
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run build` | Bundles `src/two.js` into `build/` with esbuild (`utils/build.js`) |
| `npm run lint` | ESLint **with auto-fix**; use `npx eslint .` to check without editing files |
| `npm run types:check` | Type-checks the `.d.ts` files and `tests/typescript/index.ts` |
| `npm run test:qunit` | Runs the QUnit suite in headless Chromium against `build/`, so run `npm run build` first |
| `npm run test:browser -- --project=chromium` | Builds, then runs the Playwright SVG import tests |
| `node --test tests/*.mjs` | Runs the headless Node tests |
| `npm run fuzz:smoke` | Runs the SVG and geometry fuzzer; see [tests/fuzz](./tests/fuzz/README.md) |
| `npm run dev` | Serves the repository on port 8080; open `/tests/index.html` to run QUnit in a browser. It exits when stdin closes, so keep stdin open if you run it in the background |
| `npm run docs:build` | Builds the documentation site |

CI runs lint, the type check, the docs build, QUnit, the fuzz smoke test, and the Playwright tests in Chromium, Firefox, and WebKit.

## Source layout

- `src/two.js`: the `Two` class, its `make*` factory methods, and the public namespace
- `src/*.js`: core classes. `Element` extends `Events`; `Shape` extends `Element`; `Group`, `Path`, `Text`, and `Points` extend `Shape`
- `src/shapes/`: primitives, which extend `Path` (except `Points`)
- `src/effects/`: gradients, textures, images, sprites, and image sequences
- `src/renderers/`: the SVG, Canvas, and WebGL renderers
- `src/utils/`: shared helpers, SVG import, and hit testing
- `extras/js/` and `extras/jsm/`: optional add-ons (`Arc`, `ZUI`) as a global script and as an ES module; change both together
- `tests/suite/`: QUnit tests, loaded by `tests/index.html` and `tests/noWebGL.html`
- `wiki/`: the documentation site. `wiki/docs/` is generated from JSDoc by `npm run docs:generate`

## Code conventions

- Two-space indentation, semicolons, and `const` over `let`. Use ES modules, and include the `.js` extension in imports.
- Give public API methods JSDoc comments in the existing `@name Two.Class#member` style. They become the API docs.
- Code in `src/` often runs every animation frame. Avoid allocating objects or closures there, cache at module scope, and use plain `for` loops instead of function-based iterators.
- Setters mark `_flag*` fields; the renderers read and reset them on the next update. A new visual property needs its flag handled in all three renderers.
- Factory methods add the object to the scene and return it.
- Pair every `bind` with an `unbind`, and make sure `release()` and `dispose()` clean up anything you add.

To add a class: create the file and its `.d.ts`, export both from `src/two.js` and `src/two.d.ts`, add the file to `utils/source-files.js` so its docs are generated, and add tests.

## Types

The `.d.ts` files next to each source file are written by hand. No script generates them.

- When a public API changes, update its `.d.ts` in the same change.
- Each file holds one `declare module 'two.js/src/...'` block matching its path, with the `import` statements at the end of the block.
- `src/two.d.ts` declares the main `two.js` module. Add new public exports there.
- Add a usage example to `tests/typescript/index.ts`, then run `npm run types:check`.

## Pull requests

- Branch from `dev` and open the pull request against `dev`.
- Fix one problem per pull request, and link its issue if there is one. Check the open pull requests for the same fix first.
- Describe the problem, its cause, and the fix. List the checks you ran, and say which you did not run.
- Add a regression test that fails without the fix. Rendering changes need checking in SVG, Canvas, and WebGL.
- **Do not commit `build/` or `utils/file-sizes.json`.** `npm run build` rewrites them, CI and the publish workflow rebuild them, and the maintainer commits them with releases. Restore them with `git checkout -- build utils/file-sizes.json`.
- Leave regenerated `wiki/docs/` pages, the changelog, and version bumps to the maintainer.
