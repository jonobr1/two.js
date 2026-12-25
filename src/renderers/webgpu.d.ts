declare module 'two.js/src/renderers/webgpu' {
  export class Renderer extends Events {
    constructor(params?: {
      domElement?: HTMLCanvasElement;
      overdraw?: boolean;
      smoothing?: boolean;
    });
    domElement: HTMLCanvasElement;
    scene: Group;
    width: number;
    height: number;
    ratio: number;
    overdraw: boolean;
    smoothing: boolean;
    ready: Promise<Renderer>;
    error: Error | null;
    readonly stats: {
      mode: 'pending' | 'error' | 'native' | 'canvas-raster';
      reason: string;
      draws: number;
      instances: number;
      bufferBytes: number;
      textureUploads: number;
      textureBytes: number;
      residentTextures: number;
      residentTextureBytes: number;
    };
    setSize(width: number, height: number, ratio?: number): this;
    render(): this;
    dispose(): this;
  }
  import { Events } from 'two.js/src/events';
  import { Group } from 'two.js/src/group';
}
