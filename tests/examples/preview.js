/* eslint-env node, es6 */
const http = require('http');
const fs = require('fs').promises;
const os = require('os');
const path = require('path');
const { getExamples, getExampleSource, buildPreviewPackage, loadPackage, buildParticle, getPreviewArgs, twoAssets } = require('./support');

const html = (body) => ({ body, contentType: 'text/html; charset=utf-8' });
const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function getCodePen(preview) {
  const response = await fetch(preview, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) {
    throw new Error(`CodePen preview returned HTTP ${response.status}`);
  }
  let usesLocalTwo = false;
  const source = await response.text();
  const body = source.replace(/(['"])(https:\/\/[^'"\s]+)\1/g, (match, quote, url) => {
    const asset = twoAssets.find((asset) => asset.url.test(url));
    if (!asset) {
      return match;
    }
    usesLocalTwo ||= asset.key === 'esm' || asset.key === 'classic';
    return `${quote}${asset.local}${quote}`;
  });
  if (!usesLocalTwo) {
    throw new Error('This preview has no recognized Two.js import to replace');
  }
  return html(body);
}

async function prepareGallery(tarball, fixParticle) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'two-example-preview-'));
  try {
    const examples = await getExamples();
    const archive = tarball || await buildPreviewPackage(directory);
    const packed = await loadPackage(archive, directory);
    const template = await fs.readFile(path.join(__dirname, 'preview.html'), 'utf8');
    const files = new Map(twoAssets.map(({ key, local }) => [
      local, { body: packed[key], contentType: 'application/javascript' },
    ]));
    const items = await Promise.all(examples.map(async ({ title, href }, index) => {
      const url = `/demo/${index}/`;
      let label = title;
      try {
        const { preview, particle } = getExampleSource(href);
        if (preview) {
          files.set(url, await getCodePen(preview));
        } else {
          const particleFiles = await buildParticle(particle, directory, fixParticle);
          files.set(url, particleFiles['/']);
          files.set('/demo.js', particleFiles['/demo.js']);
          files.set('/demo.css', particleFiles['/demo.css']);
          if (fixParticle) {
            label += ' (compatibility mode)';
          }
        }
      } catch (error) {
        console.error(`${title}: ${error.message}`);
        files.set(url, {
          ...html(`<!doctype html><meta charset="utf-8"><h1>${escapeHtml(title)}</h1><p>${escapeHtml(error.message)}</p>`),
          status: 502,
        });
        label += ' (unavailable)';
      }
      return { title, label, url };
    }));
    const selected = items.find(({ title }) => title === 'Rendering Types') || items[0];
    const options = items.map(({ label, url }) =>
      `<option${url === selected.url ? ' selected' : ''}>${escapeHtml(label)}</option>`
    ).join('\n');
    files.set('/', html(template
      .replace('__EXAMPLES__', () => options)
      .replace('__PACKAGE__', () => escapeHtml(`Two.js ${packed.version} · ${packed.digest}`))
      .replace('__DEFAULT_URL__', selected.url)));
    return files;
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

async function main() {
  const { tarball, fixParticle } = getPreviewArgs('preview:examples', { optionalTarball: true });
  const files = await prepareGallery(tarball, fixParticle);
  const server = http.createServer((request, response) => {
    const entry = request.method === 'GET' && files.get(request.url);
    if (!entry) {
      response.writeHead(404).end('Not found');
      return;
    }
    response.setHeader('Cache-Control', 'no-store');
    if (request.url.startsWith('/demo/')) {
      response.setHeader('Content-Security-Policy', "sandbox allow-scripts; frame-ancestors 'self'");
    }
    if (entry.contentType === 'application/javascript') {
      response.setHeader('Access-Control-Allow-Origin', '*');
    }
    response.writeHead(entry.status || 200, { 'Content-Type': entry.contentType }).end(entry.body);
  });
  server.on('error', (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  server.listen(0, '127.0.0.1', () => {
    console.log(`Two.js demo gallery running at http://127.0.0.1:${server.address().port}/`);
  });
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
