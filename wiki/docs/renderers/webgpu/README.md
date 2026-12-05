---
title: Two.WebGPURenderer
pageClass: docs
lang: en-US
---

# Two.WebGPURenderer


<div class="extends">

Extends: [Two.Events](/docs/events/)

</div>


Select this renderer with `new Two({ type: Two.Types.webgpu })` on HTTPS or localhost. Solid closed paths draw as ordered instances with shared contour storage, adaptive cubic subdivision, antialiased coverage and premultiplied source-over blending. Editable paths upload changed data. Unchanged scenes retain their previous presentation. Decoded images and sprite sheets on unstroked rectangles share source textures. Moving images and changing sprite frames update instance data. Canvas image sources are refreshed once per source per rendered frame. Linear and radial gradient fills and strokes on native paths use retained parameter and color-stop buffers. Changing a stop or focal point updates these buffers. Text and complex contours can be composed as ordered Canvas raster layers at backing resolution. Masks, render hooks, overdraw and scenes exceeding the layer budget use a single Canvas raster pass. These uploads require an origin-clean canvas. Inspect renderer.stats.mode to identify the active path.


<div class="meta">
  <custom-button text="Source" type="source" href="https://github.com/jonobr1/two.js/blob/main/src/renderers/webgpu.js" />
</div>


<carbon-ads />


### Constructor


| Argument | Description |
| ---- | ----------- |
|  parameters  | Renderer options passed by Two. |
|  parameters.domElement  | The output canvas. |



<div class="instance member ">

## stats

<h2 class="longname" aria-hidden="true"><a href="#stats"><span class="prefix">Two.WebGPURenderer.</span><span class="shortname">stats</span></a></h2>










<div class="properties">


The latest frame's mode, rasterization reason, total GPU draw calls, native instance count, uploaded buffer bytes, texture upload count and texture bytes. residentTextures and residentTextureBytes count native source textures retained after this frame.


</div>










<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/main/src/renderers/webgpu.js#L82">
    webgpu.js:82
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

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/main/src/renderers/webgpu.js#L113">
    webgpu.js:113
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

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/main/src/renderers/webgpu.js#L207">
    webgpu.js:207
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

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/main/src/renderers/webgpu.js#L505">
    webgpu.js:505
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

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/main/src/renderers/webgpu.js#L682">
    webgpu.js:682
  </a>

</div>




</div>
