/* eslint-env node, browser, es6 */
const fs = require('fs').promises;
const os = require('os');
const path = require('path');
const { chromium, expect } = require('@playwright/test');
const { getExamples, getExampleSource, loadPackage, buildParticle, getPreviewArgs, twoAssets } = require('./support');

const repo = path.resolve(__dirname, '../..');
const particleOrigin = 'http://particle-smoke.test';
const observe = 'window.observeTwoRelease(Two);';
const renderers = ['SVGRenderer', 'CanvasRenderer', 'WebGLRenderer'];

function installProbe() {
  const instances = new Map();
  window.observeTwoRelease = (Two) => {
    const render = Two.prototype.render;
    Two.prototype.render = function () {
      const result = render.apply(this, arguments);
      instances.set(this, this.scene.children.length);
      return result;
    };
    window.twoReleaseVersion = Two.Version.replace(/^v/, '');
  };
  window.renderedTwoTypes = () => Array.from(instances).flatMap(([two, children]) => {
    const element = two.renderer.domElement;
    return element.isConnected && element.clientWidth && element.clientHeight
      ? [{ type: two.type, children }]
      : [];
  });
}

async function checkExample(browser, example, packed, directory, artifacts, fixParticle) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(8000);
  const errors = [];
  const resources = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => resources.push(request.url()));
  page.on('response', (response) => {
    if (response.status() >= 400 && ['script', 'document'].includes(response.request().resourceType())) {
      resources.push(`HTTP ${response.status()} ${response.url()}`);
    }
  });
  const javascript = (body) => ({
    body,
    contentType: 'application/javascript',
    headers: { 'access-control-allow-origin': '*' },
  });
  const twoScripts = {
    esm: javascript(`${packed.esm}\n${observe}`),
    classic: javascript(`${packed.classic}\n${observe}`),
    zui: javascript(packed.zui),
  };
  const screenshot = path.join(artifacts, `${example.title.replace(/[^\w-]+/g, '-')}.png`);
  const waitForRender = (types = [], minimumChildren = 1) => page.waitForFunction((args) => {
    if (window.twoReleaseVersion !== args.version) {
      return false;
    }
    const rendered = window.renderedTwoTypes()
      .filter(({ children }) => children >= args.minimumChildren)
      .map(({ type }) => type);
    return args.types.length ? args.types.every((type) => rendered.includes(type)) : rendered.length > 0;
  }, { version: packed.version.replace(/^v/, ''), types, minimumChildren });
  const drag = async () => {
    await page.mouse.move(640, 400);
    await page.mouse.down();
    await page.mouse.move(700, 460, { steps: 5 });
    await page.mouse.up();
  };

  try {
    await page.addInitScript(installProbe);
    const { preview, particle } = getExampleSource(example.href);
    if (preview) {
      for (const { key, url } of twoAssets) {
        await page.route(url, (route) => route.fulfill(twoScripts[key]));
      }
      const response = await page.goto(preview, { waitUntil: 'domcontentloaded' });
      if (!response || !response.ok()) {
        throw new Error(`CodePen preview returned HTTP ${response && response.status()}`);
      }
      if (example.title === 'Dynamic Vertices') {
        await waitForRender([], 0);
        await drag();
      }
      await waitForRender(example.title === 'Rendering Types' ? renderers : []);
      await page.mouse.move(640, 400);
      if (example.title === 'Advanced Anchors') {
        await expect.poll(() => page.locator('canvas').evaluate((canvas) => {
          const size = Math.min(canvas.width, canvas.height, 320);
          const x = (canvas.width - size) / 2;
          const y = (canvas.height - size) / 2;
          const pixels = canvas.getContext('2d').getImageData(x, y, size, size).data;
          return pixels.some((red, i) => i % 4 === 0 && red === 51
            && pixels[i + 1] === 51 && pixels[i + 2] === 51 && pixels[i + 3] === 255);
        }), { message: 'Advanced Anchors paints the dark C stroke' }).toBe(true);
      }
      if (example.title === 'Animate Strokes') {
        await page.mouse.move(1200, 400);
        await expect(page.locator('svg:not(#fresh) path[stroke="white"]').first()).toBeVisible();
      }
      if (example.title === 'Dynamic Text') {
        await page.keyboard.press('A');
      }
      if (example.title === 'Zoom & Pan UI') {
        await drag();
        await page.mouse.wheel(0, -120);
      }
    } else {
      const files = await buildParticle(particle, directory, fixParticle);
      files[twoAssets[0].local] = twoScripts.esm;
      await page.route(`${particleOrigin}/**`, (route) => {
        const file = files[new URL(route.request().url()).pathname];
        return route.fulfill(file || { status: 404 });
      });
      await page.goto(particleOrigin);
      const count = page.getByRole('spinbutton');
      await count.fill('24');
      await waitForRender([renderers[0]], 24);
      const shape = page.locator('.stage svg path').first();
      const outline = await shape.getAttribute('d');
      await page.getByRole('checkbox', { name: 'Vertices' }).check();
      await expect(shape).not.toHaveAttribute('d', outline);
      const renderer = page.getByLabel('Renderer:');
      for (const type of renderers) {
        await renderer.selectOption(type);
        await waitForRender([type], 24);
      }
    }
    await page.screenshot({ path: screenshot });
    if (errors.length) {
      throw new Error(errors.join('\n'));
    }
    console.log(`PASS ${example.title}`);
    return true;
  } catch (error) {
    await page.screenshot({ path: screenshot, timeout: 2000 }).catch(() => {});
    console.error(`FAIL ${example.title} (${example.href})\n  ${[...new Set([
      ...errors, error.message, ...resources,
    ])].join('\n  ')}`);
    return false;
  } finally {
    await page.context().close();
  }
}

async function main() {
  const { tarball, fixParticle } = getPreviewArgs('test:examples');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'two-examples-'));
  let browser;
  try {
    const [examples, packed] = await Promise.all([
      getExamples(), loadPackage(tarball, directory),
    ]);
    const artifacts = path.join(repo, 'test-results/examples',
      `${packed.version}-${packed.digest}${fixParticle ? '-fix-particle' : ''}`);
    console.log(`Testing ${examples.length} official examples with Two.js ${packed.version}`);
    if (fixParticle) {
      console.log('Using local React mount and vertex initialization fixes in Particle Sandbox');
    }
    browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
    const results = [];
    for (let index = 0; index < examples.length; index += 3) {
      results.push(...await Promise.all(examples.slice(index, index + 3).map(
        (example) => checkExample(browser, example, packed, directory, artifacts, fixParticle)
      )));
    }
    const passed = results.filter(Boolean).length;
    console.log(`${passed}/${examples.length} passed. Screenshots in ${artifacts}`);
    process.exitCode = passed === examples.length ? 0 : 1;
  } finally {
    if (browser) {
      await browser.close();
    }
    await fs.rm(directory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
