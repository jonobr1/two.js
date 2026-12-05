/* global GPUTextureUsage */
import { Renderer as CanvasRenderer } from '../canvas.js';

export const layerShader = `
@group(0) @binding(0) var layer: texture_2d<f32>;
@vertex fn vertex(@builtin(vertex_index) id: u32) -> @builtin(position) vec4f {
  let points = array<vec2f, 3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
  return vec4f(points[id],0,1);
}
@fragment fn fragment(@builtin(position) p: vec4f) -> @location(0) vec4f {
  return textureLoad(layer,vec2i(p.xy),0);
}
`;

// One layer covers adjacent Canvas-only objects at their original position in
// painter order. All layers share one CPU canvas; each has a GPU snapshot.
export class RasterLayer {
  constructor() {
    this.nodes = [];
    this.parents = [];
  }

  reset(before, reason) {
    this.before = before;
    this.reason = reason;
    this.nodes.length = this.parents.length = 0;
    this.left = this.top = Infinity;
    this.right = this.bottom = -Infinity;
  }

  include(node, parent, cache, ratio) {
    this.nodes.push(node);
    this.parents.push(parent);
    if (!cache) {
      this.left = this.top = -Infinity;
      this.right = this.bottom = Infinity;
      return;
    }
    // The contour is valid even when its offset stroke folds. Enclose every
    // possible join in transformed local bounds, plus two antialiasing pixels.
    const m = cache.world;
    const x = (cache.left + cache.right) / 2,
      y = (cache.top + cache.bottom) / 2;
    const radius = cache.layerPadding;
    const rx = (cache.right - cache.left) / 2 + radius,
      ry = (cache.bottom - cache.top) / 2 + radius;
    const cx = (m[0] * x + m[1] * y + m[2]) * ratio,
      cy = (m[3] * x + m[4] * y + m[5]) * ratio;
    const ex = (Math.abs(m[0]) * rx + Math.abs(m[1]) * ry) * ratio + 2;
    const ey = (Math.abs(m[3]) * rx + Math.abs(m[4]) * ry) * ratio + 2;
    this.left = Math.min(this.left, Math.floor(cx - ex));
    this.top = Math.min(this.top, Math.floor(cy - ey));
    this.right = Math.max(this.right, Math.ceil(cx + ex));
    this.bottom = Math.max(this.bottom, Math.ceil(cy + ey));
  }

  upload(ctx, device, pipeline, ratio) {
    const { width, height } = ctx.canvas;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.x = Math.max(0, this.left);
    this.y = Math.max(0, this.top);
    this.width = Math.max(0, Math.min(width, this.right) - this.x);
    this.height = Math.max(0, Math.min(height, this.bottom) - this.y);
    ctx.clearRect(this.x, this.y, this.width, this.height);
    for (let i = 0; i < this.nodes.length; i++) {
      const m = this.parents[i],
        node = this.nodes[i];
      ctx.setTransform(
        ratio * m[0],
        ratio * m[3],
        ratio * m[1],
        ratio * m[4],
        ratio * m[2],
        ratio * m[5],
      );
      const type = CanvasRenderer.Utils.getRendererType(node._renderer.type);
      CanvasRenderer.Utils[type].render.call(node, ctx);
    }
    this.nodes.length = this.parents.length = 0;
    if (!this.width || !this.height) return 0;
    if (
      !this.texture ||
      this.texture.width !== width ||
      this.texture.height !== height
    ) {
      this.dispose();
      this.texture = device.createTexture({
        size: [width, height],
        format: 'rgba8unorm',
        usage:
          GPUTextureUsage.COPY_DST |
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.RENDER_ATTACHMENT,
      });
      this.binding = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: this.texture.createView() }],
      });
    }
    device.queue.copyExternalImageToTexture(
      { source: ctx.canvas, origin: [this.x, this.y] },
      {
        texture: this.texture,
        origin: [this.x, this.y],
        premultipliedAlpha: true,
      },
      [this.width, this.height],
    );
    return this.width * this.height * 4;
  }

  dispose() {
    this.texture?.destroy();
    this.texture = this.binding = null;
    this.nodes.length = this.parents.length = 0;
  }
}
