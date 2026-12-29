/* eslint-env es6 */
import { Renderer as CanvasRenderer } from '../canvas.js';

// Keep browser shaping (kerning, ligatures, bidi, fallback fonts) intact by
// caching whole runs. The GPU applies paints, transforms, clipping and alpha.
// Neighboring cells hold fill and stroke coverage, never the scene background.
export class TextAtlas {
  constructor() {
    this.pages = [];
    this.runs = new Map();
    this.invalidate = () => this.clear();
  }

  clear() {
    this.pages.length = 0;
    this.runs.clear();
  }

  dispose() {
    this.clear();
    document.fonts?.removeEventListener('loadingdone', this.invalidate);
    document.fonts?.removeEventListener('loadingerror', this.invalidate);
    this.measure = null;
  }

  prune(frame) {
    for (let i = this.pages.length - 1; i >= 0; i--) {
      const page = this.pages[i];
      if (page.frame === frame) continue;
      for (const key of page.keys) this.runs.delete(key);
      this.pages.splice(i, 1);
    }
  }

  allocate(width, height, limit) {
    let page = this.pages[this.pages.length - 1];
    if (page && page.x + width > page.canvas.width) {
      page.y += page.row;
      page.x = page.row = 0;
    }
    if (
      !page ||
      width > page.canvas.width ||
      page.y + height > page.canvas.height
    ) {
      if (width > limit || height > limit) return null;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(512, width);
      canvas.height = Math.max(512, height);
      page = {
        canvas,
        ctx: canvas.getContext('2d'),
        x: 0,
        y: 0,
        row: 0,
        keys: [],
      };
      this.pages.push(page);
    }
    return page;
  }

  shape(renderer, node, scale, half, phase = 0) {
    if (!this.measure) {
      this.measure = document.createElement('canvas').getContext('2d');
      document.fonts?.addEventListener('loadingdone', this.invalidate);
      document.fonts?.addEventListener('loadingerror', this.invalidate);
    }
    const font = [
      node.style,
      node.weight,
      node.size + 'px/' + node.leading + 'px',
      node.family,
    ].join(' ');
    const align =
      CanvasRenderer.Utils.alignments[node.alignment] || node.alignment;
    const baseline =
      CanvasRenderer.Utils.baselines[node.baseline] || node.baseline;
    const direction = node.direction;
    const resolution = Math.max(1, Math.ceil(scale - 1e-6));
    const dashes = node.dashes;
    const key = JSON.stringify([
      node.value,
      phase,
      font,
      align,
      baseline,
      direction,
      resolution,
      node.decoration,
      half,
      dashes,
      dashes.offset,
    ]);
    let run = this.runs.get(key);
    if (!run) {
      const style = {
        font,
        textAlign: align,
        textBaseline: baseline,
        direction,
      };
      const ctx = this.measure;
      Object.assign(ctx, style);
      const metrics = ctx.measureText(node.value);
      const pad = 2 + Math.ceil(half * 2 * resolution);
      const decorated = /^(underline|strikethrough)$/.test(node.decoration);
      const underline = node.decoration === 'underline';
      const decorationWidth = Math.max(Math.floor(node.size / 15), 1);
      const end =
        (align === 'end' && direction !== 'rtl') ||
        (align === 'start' && direction === 'rtl') ||
        align === 'right';
      const x = end
        ? -metrics.width
        : align === 'center'
          ? -metrics.width / 2
          : 0;
      const y =
        (underline ? metrics.actualBoundingBoxDescent : 0) +
        (baseline === 'top' ? 1 : baseline === 'bottom' ? -1 : 0) *
          node.size *
          (underline ? 1 : 0.5);
      const left =
        Math.floor(
          Math.min(-metrics.actualBoundingBoxLeft, decorated ? x : 0) *
            resolution,
        ) - pad;
      const top =
        Math.floor(
          Math.min(
            -metrics.actualBoundingBoxAscent,
            decorated ? y - decorationWidth : 0,
          ) * resolution,
        ) - pad;
      const width =
        Math.ceil(
          Math.max(
            metrics.actualBoundingBoxRight,
            decorated ? x + metrics.width : 0,
          ) * resolution,
        ) +
        pad -
        left;
      const height =
        Math.ceil(
          Math.max(
            metrics.actualBoundingBoxDescent,
            decorated ? y + decorationWidth : 0,
          ) * resolution,
        ) +
        pad -
        top;
      const extent = half ? width * 2 : width;
      const page = this.allocate(
        extent,
        height,
        renderer._device.limits.maxTextureDimension2D,
      );
      if (!page) return null;
      run = {
        page,
        x: page.x,
        y: page.y,
        width,
        height,
        left: (left - phase) / resolution,
        top: top / resolution,
        right: (left + width - phase) / resolution,
        bottom: (top + height) / resolution,
        stroke: half ? width : 0,
        resolution,
      };
      const c = page.ctx;
      c.save();
      c.beginPath();
      c.rect(page.x, page.y, extent, height);
      c.clip();
      c.setTransform(
        resolution,
        0,
        0,
        resolution,
        page.x - left + phase,
        page.y - top,
      );
      Object.assign(c, style);
      c.fillStyle = c.strokeStyle = '#000';
      c.setLineDash(dashes);
      c.lineDashOffset = dashes.offset || 0;
      c.fillText(node.value, 0, 0);
      if (decorated) {
        c.lineWidth = decorationWidth;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + metrics.width, y);
        c.stroke();
      }
      if (half) {
        c.lineWidth = half * 2;
        c.strokeText(node.value, width / resolution, 0);
      }
      c.restore();
      const rect = page.dirty || { x: page.x, y: page.y, right: 0, bottom: 0 };
      rect.x = Math.min(rect.x, page.x);
      rect.right = Math.max(rect.right, page.x + extent);
      rect.bottom = Math.max(rect.bottom, page.y + height);
      page.dirty = rect;
      page.x += extent;
      page.row = Math.max(page.row, height);
      page.keys.push(key);
      this.runs.set(key, run);
    }
    run.page.frame = renderer._frame;
    return run;
  }

  collect(renderer, node, cache, scale, half) {
    const m = cache.world;
    // At a one-to-one pixel mapping keep up to four horizontal positions
    // per run. Reusing the browser's subpixel hinting avoids filtering the
    // same glyph twice. Arbitrary transforms use the continuous UV mapping.
    cache.hinted =
      m[1] === 0 &&
      m[3] === 0 &&
      m[0] === m[4] &&
      m[0] > 0 &&
      Number.isInteger(scale);
    const origin = Math.round(m[2] * renderer.ratio * 4) / 4;
    const phase = cache.hinted ? origin - Math.floor(origin) : 0;
    const run = this.shape(renderer, node, scale, half, phase);
    if (!run) return null;
    const page = run.page;
    const canvas = page.canvas;
    const entry = renderer._images.useSource(
      canvas,
      canvas.width,
      canvas.height,
      false,
      renderer._frame,
    );
    if (page.dirty) {
      entry.dirty = renderer._images.changed = true;
      entry.region = page.dirty;
    }
    cache.run = run;
    return entry;
  }

  uploaded(images) {
    for (const page of this.pages) {
      // Mask-only pages have no GPU texture yet. Keep their occupied range
      // until the page is used in a visible draw.
      if (images.entries.has(page.canvas)) page.dirty = null;
      else
        page.dirty = {
          x: 0,
          y: 0,
          right: page.canvas.width,
          bottom: page.y + page.row,
        };
    }
  }
}
