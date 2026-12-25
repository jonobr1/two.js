---
title: Two.WebGPURenderer
pageClass: docs
lang: en-US
---

# Two.WebGPURenderer


<div class="extends">

Extends: [Two.Events](/docs/events/)

</div>


Select WebGPU with `new Two({ type: Two.Types.webgpu })` on HTTPS or localhost. Await `two.renderer.ready` before the first explicit draw. An adapter and an origin-clean source are required for texture uploads.

Paths, curves, holes, dashes, trims and points use GPU coverage in scene order. Masks follow the transforms of the shape or group they clip. Solid colors, linear and radial gradients, and image patterns can paint both fills and strokes. Gradients support pad, repeat and reflect.

The browser shapes text into cached glyph runs. WebGPU applies paint, transforms, opacity and clipping to those runs. Images and sprites share decoded textures. Live video and canvas sources update once per source per rendered frame. Unchanged scenes can skip submission unless overdraw is active.

Inspect `two.renderer.stats.mode` and `two.renderer.stats.reason` after rendering. A scene that exceeds geometry, storage or texture limits, or uses an unsupported paint, can require a Canvas raster pass. Failure to acquire WebGPU rejects `ready`.


<div class="meta">
  <custom-button text="Source" type="source" href="https://github.com/jonobr1/two.js/blob/dev/src/renderers/webgpu.js" />
</div>


<carbon-ads />


### Constructor


| Argument | Description |
| ---- | ----------- |
|  parameters  | Renderer options passed by Two. |
|  parameters.domElement  | The output canvas. |
|  parameters.overdraw  | Keep the previous frame under the current drawing. |
|  parameters.smoothing  | Use linear filtering for images. |



<div class="instance member ">

## stats

<h2 class="longname" aria-hidden="true"><a href="#stats"><span class="prefix">Two.WebGPURenderer.</span><span class="shortname">stats</span></a></h2>










<div class="properties">


The latest frame's mode, rasterization reason, total GPU draw calls, native instance count, uploaded buffer bytes, texture upload count and texture bytes. residentTextures and residentTextureBytes include retained images and text atlas pages. A native frame can upload texture data without rasterizing the scene.


</div>










<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/dev/src/renderers/webgpu.js#L87">
    webgpu.js:87
  </a>

</div>




</div>



<div class="instance member ">

## ready

<h2 class="longname" aria-hidden="true"><a href="#ready"><span class="prefix">Two.WebGPURenderer.</span><span class="shortname">ready</span></a></h2>










<div class="properties">


Resolves to this renderer when the device and pipeline are ready. Initialization failures reject this promise, set renderer.error and emit an error event. After an unexpected device loss the renderer replaces this promise, emits devicelost, and redraws when the replacement device is ready.


</div>










<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/dev/src/renderers/webgpu.js#L123">
    webgpu.js:123
  </a>

</div>




</div>



<div class="instance function ">

## setSize

<h2 class="longname" aria-hidden="true"><a href="#setSize"><span class="prefix">Two.WebGPURenderer.</span><span class="shortname">setSize</span></a></h2>















<div class="description">

Resize the canvas and invalidate its presentation and pixel-dependent geometry.

</div>





<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/dev/src/renderers/webgpu.js#L214">
    webgpu.js:214
  </a>

</div>




</div>



<div class="instance function ">

## render

<h2 class="longname" aria-hidden="true"><a href="#render"><span class="prefix">Two.WebGPURenderer.</span><span class="shortname">render</span></a></h2>















<div class="description">

Render the scene. A request made during device initialization is replayed with the latest scene when ready.

</div>





<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/dev/src/renderers/webgpu.js#L633">
    webgpu.js:633
  </a>

</div>




</div>



<div class="instance function ">

## dispose

<h2 class="longname" aria-hidden="true"><a href="#dispose"><span class="prefix">Two.WebGPURenderer.</span><span class="shortname">dispose</span></a></h2>















<div class="description">

Unconfigure the canvas and destroy this renderer's buffers and device. Two.dispose calls this automatically.

</div>





<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/dev/src/renderers/webgpu.js#L819">
    webgpu.js:819
  </a>

</div>




</div>
