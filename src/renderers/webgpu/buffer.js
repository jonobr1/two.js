/* eslint-env es6 */
/* global GPUBufferUsage */
// Seven vec4s per instance. Both path and image shaders use two matrix rows,
// bounds, two paints (or UV data), a geometry span and style parameters.
export const instanceStride = 28;

// A CPU mirror allows buffer growth without reading back from the GPU.
// Join nearby writes. Widely separated dirty objects keep separate ranges.
export class StorageBuffer {
  constructor() {
    this.data = new Float32Array(256);
    this.ranges = [];
    this.buffer = null;
  }

  reserve(length) {
    if (length <= this.data.length) return;
    let capacity = this.data.length;
    while (capacity < length) capacity *= 2;
    const next = new Float32Array(capacity);
    next.set(this.data);
    this.data = next;
  }

  dirty(start, end) {
    const ranges = this.ranges,
      last = ranges.length - 1;
    if (last >= 0 && start <= ranges[last] + 128)
      ranges[last] = Math.max(ranges[last], end);
    else ranges.push(start, end);
  }

  upload(device, used) {
    let bytes = 0;
    const size = Math.min(
      this.data.byteLength,
      device.limits.maxStorageBufferBindingSize,
      device.limits.maxBufferSize,
    );
    if (!this.buffer || this.buffer.size < size) {
      this.buffer?.destroy();
      this.buffer = device.createBuffer({
        size,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      });
      this.ranges.length = 0;
      if (used) this.ranges.push(0, used);
    }
    for (let i = 0; i < this.ranges.length; i += 2) {
      const start = this.ranges[i],
        length = this.ranges[i + 1] - start;
      device.queue.writeBuffer(
        this.buffer,
        start * 4,
        this.data,
        start,
        length,
      );
      bytes += length * 4;
    }
    this.ranges.length = 0;
    return bytes;
  }

  dispose() {
    this.buffer?.destroy();
    this.buffer = null;
    this.ranges.length = 0;
  }
}
