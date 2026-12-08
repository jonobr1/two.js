/* eslint-env node, es6 */
const { execFile } = require('child_process');
const { createHash } = require('crypto');
const fs = require('fs').promises;
const path = require('path');
const { promisify } = require('util');
const esbuild = require('esbuild');

const run = promisify(execFile);
const repo = path.resolve(__dirname, '../..');
const twoAssets = [
  { key: 'esm', url: /^https:\/\/esm\.sh\/two\.js(?:@[^/?]+)?(?:\?.*)?$/, local: '/two-under-test.js' },
  { key: 'classic', url: /^https:\/\/cdn\.jsdelivr\.net\/npm\/two\.js(?:@[^/]+)?\/build\/two\.js$/, local: '/two-classic.js' },
  { key: 'zui', url: /^https:\/\/cdn\.jsdelivr\.net\/npm\/two\.js(?:@[^/]+)?\/extras\/js\/zui\.js$/, local: '/two-zui.js' },
];
const particleDependencies = new Set([
  'react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime',
]);

function getExampleSource(href) {
  const pen = href.match(/^https:\/\/codepen\.io\/[^/]+\/pen\/([\w-]+)$/);
  if (pen) {
    return { preview: `https://cdpn.io/pen/debug/${pen[1]}` };
  }
  const particle = href.match(/^https:\/\/codesandbox\.io\/s\/.+-([\w]+)$/);
  if (particle) {
    return { particle: particle[1] };
  }
  throw new Error(`Unsupported official example URL ${href}`);
}

async function getExamples() {
  const gallery = await fs.readFile(path.join(repo, 'wiki/examples/README.md'), 'utf8');
  const section = gallery.split(/^### Official Examples\s*$/m)[1];
  const examples = section && Array.from(
    section.split(/^### /m)[0].matchAll(/<example-card\s+title="([^"]+)"\s+href="([^"]+)"/g),
    ([, title, href]) => ({ title, href })
  );
  if (!examples || !examples.length) {
    throw new Error('No official examples found in wiki/examples/README.md');
  }
  return examples;
}

async function buildPreviewPackage(directory) {
  console.log('Building Two.js for the local gallery…');
  await run('npm', ['run', 'build'], { cwd: repo });
  const { stdout } = await run('npm', ['pack', '--pack-destination', directory, '--json'], { cwd: repo });
  const [{ filename }] = JSON.parse(stdout);
  return path.join(directory, filename);
}

async function loadPackage(tarball, directory) {
  const archive = await fs.readFile(tarball);
  const digest = createHash('sha256').update(archive).digest('hex').slice(0, 12);
  await run('tar', ['-xf', tarball, '-C', directory]);
  const read = (file) => fs.readFile(path.join(directory, 'package', file), 'utf8');
  const { name, version, main, module } = JSON.parse(await read('package.json'));
  if (name !== 'two.js') {
    throw new Error(`Expected a Two.js npm tarball, got ${name}`);
  }
  const [esm, classic, zui] = await Promise.all([
    read(module), read(main), read('extras/js/zui.js'),
  ]);
  return { version, digest, esm, classic, zui };
}

function getPreviewArgs(command, { optionalTarball = false } = {}) {
  const args = process.argv.slice(2);
  const flag = args[args.length - 1];
  const fixParticle = flag === '--fix-particle' || flag === '--particle-create-root';
  if (fixParticle) args.pop();

  const [tarball, ...rest] = args;
  if ((!tarball && !optionalTarball) || tarball?.startsWith('--') || rest.length) {
    const input = optionalTarball ? '[<npm tarball>]' : '<npm tarball>';
    throw new Error(`Usage: npm run ${command} -- ${input} [--fix-particle]`);
  }
  return { tarball: tarball && path.resolve(tarball), fixParticle };
}

function particleSources(directory, entry, app, css) {
  const sources = new Map([
    ['index.js', { contents: entry, loader: 'jsx' }],
    ['./App', { contents: app, loader: 'jsx' }],
    ['./main.css', { contents: css, loader: 'css' }],
  ]);
  const namespace = 'particle-sandbox';
  return {
    name: namespace,
    setup(build) {
      build.onResolve({ filter: /^particle:index\.js$/ }, ({ kind }) => {
        if (kind === 'entry-point') return { path: 'index.js', namespace };
      });
      build.onResolve({ filter: /.*/, namespace }, ({ path: specifier, kind }) => {
        if (specifier === 'two.js') {
          return { path: twoAssets[0].local, external: true };
        }
        if (sources.has(specifier)) {
          return { path: specifier, namespace };
        }
        if (particleDependencies.has(specifier)) {
          return build.resolve(specifier, { kind, resolveDir: directory });
        }
        // Only the known demo modules and React dependencies can be bundled.
        return { errors: [{ text: `Unsupported Particle Sandbox import: ${specifier}` }] };
      });
      build.onLoad({ filter: /.*/, namespace }, ({ path: specifier }) => sources.get(specifier));
    },
  };
}

async function buildParticle(id, directory, fixParticle) {
  const response = await fetch(`https://codesandbox.io/embed/${id}`, {
    headers: { 'User-Agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    throw new Error(`CodeSandbox embed returned HTTP ${response.status}`);
  }
  const data = (await response.text()).match(/window\.__SANDBOX_DATA__\s*=\s*(\{.*?\});\s*<\/script>/s);
  if (!data) {
    throw new Error('CodeSandbox embed did not include project source');
  }
  const { modules, directories } = JSON.parse(data[1]);
  const source = directories.find(({ title }) => title === 'src').shortid;
  const publicFiles = directories.find(({ title }) => title === 'public').shortid;
  const read = (folder, name) => {
    const file = modules.find(({ title, directory_shortid }) =>
      title === name && directory_shortid === folder
    );
    if (!file || typeof file.code !== 'string') {
      throw new Error(`Missing CodeSandbox source file ${name}`);
    }
    return file.code;
  };
  const { dependencies } = JSON.parse(read(null, 'package.json'));
  const reactPackages = ['react', 'react-dom'].map((name) => {
    const version = dependencies[name];
    if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(version)) {
      throw new Error(`Expected a pinned ${name} version, got ${version}`);
    }
    return `${name}@${version}`;
  });
  let entry = read(source, 'index.js');
  let app = read(source, 'App.js');
  if (fixParticle) {
    const legacyMount = /import ReactDOM from "react-dom";([\s\S]*?)ReactDOM\.render\(([\s\S]*?),\s*rootElement\s*\);/;
    entry = entry.replace(legacyMount,
      'import { createRoot } from "react-dom/client";$1createRoot(rootElement).render($2);');

    const clone = 'var path = ref.clone();';
    // Use editable paths so shape primitives do not regenerate their vertices.
    app = app.replace(clone, `var path = Two.Path.prototype.clone.call(ref);
    path.vertices.forEach((vertex) => {
      vertex.origin = new Two.Vector().copy(vertex);
    });`);
  }
  await run('npm', ['install', '--prefix', directory, '--cache', path.join(directory, 'cache'),
    '--ignore-scripts', '--no-audit', '--no-fund', '--no-package-lock', '--no-save',
    ...reactPackages]);
  const result = await esbuild.build({
    absWorkingDir: directory,
    entryPoints: ['particle:index.js'],
    outfile: 'demo.js',
    bundle: true,
    format: 'esm',
    jsx: 'automatic',
    plugins: [particleSources(directory, entry, app, read(source, 'main.css'))],
    write: false,
  });
  const html = read(publicFiles, 'index.html').replace('</body>',
    '<link rel="stylesheet" href="/demo.css"><script type="module" src="/demo.js"></script></body>');
  return {
    '/': { body: html, contentType: 'text/html' },
    '/demo.js': {
      body: result.outputFiles.find(({ path }) => path.endsWith('.js')).text,
      contentType: 'application/javascript',
    },
    '/demo.css': {
      body: result.outputFiles.find(({ path }) => path.endsWith('.css')).text,
      contentType: 'text/css',
    },
  };
}

module.exports = { getExamples, getExampleSource, buildPreviewPackage, loadPackage, buildParticle, getPreviewArgs, twoAssets };
