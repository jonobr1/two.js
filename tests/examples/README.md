# Smoke-test the official examples

From the repository root, build and pack the release candidate, then give the tarball to the smoke test.

```sh
npm ci
npx playwright install chromium
npm run build
release_dir=$(mktemp -d)
tarball=$(npm pack --pack-destination "$release_dir" --silent)
npm run test:examples -- "$release_dir/$tarball"
```

The runner reads the Official Examples section of [the gallery source](../../wiki/examples/README.md).
It opens the live CodePen previews in headless Chromium and replaces their Two.js imports with
the tarball's browser builds. It also rebuilds Particle Sandbox from the files in its public
CodeSandbox embed using its declared React dependencies and the same Two.js tarball.
It checks that the requested Two.js version renders a nonempty scene, reports uncaught
page errors, and saves screenshots in a versioned folder under `test-results/examples/`.
The folder name includes a tarball digest so different builds with the same version get their own screenshots.
Rendering Types and Particle Sandbox exercise SVG, Canvas 2D, and WebGL.
The tests also check the visible strokes in Advanced Anchors and Animate Strokes and
verify that toggling Vertices changes the particle outlines.
The runner needs network access to the example hosts, their CDNs, and the npm registry.

To compare a failure with an earlier release, pack the published version and run the same check.

```sh
baseline=$(npm pack two.js@latest --pack-destination "$release_dir" --silent)
npm run test:examples -- "$release_dir/$baseline"
```

Particle Sandbox calls `ReactDOM.render` with React 19 and reads uninitialized vertex origins.
Append `--fix-particle` to test with a local `createRoot` mount and give each particle
an editable path with a saved origin for each vertex. The default run exercises the source
as served by CodeSandbox. The earlier `--particle-create-root` flag is an alias.

## Try the demos interactively

Start the local gallery with the same tarball.

```sh
npm run preview:examples -- "$release_dir/$tarball" --fix-particle
```

Open the printed localhost URL and choose a demo. The gallery serves the tarball's Two.js bundles
to the interactive examples. Keep the terminal process running while you use the gallery.
The optional flag enables the local Particle Sandbox fixes.
