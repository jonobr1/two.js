---
title: Two.WebGPURenderer
pageClass: docs
lang: en-US
---

# Two.WebGPURenderer


<div class="extends">

Extends: [Two.Events](/docs/events/)

</div>


Select this renderer with `new Two({ type: Two.Types.webgpu })` on HTTPS or localhost. Solid closed paths draw as ordered instances with shared contour storage, adaptive cubic subdivision, antialiased coverage and premultiplied source-over blending. Editable paths upload changed data. Unchanged scenes retain their previous presentation. Text, images, gradient paint and complex contours can be composed as ordered Canvas raster layers at backing resolution. Masks, render hooks, overdraw and scenes exceeding the layer budget use a single Canvas raster pass. These uploads require an origin-clean canvas. Inspect renderer.stats.mode to identify the active path.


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


The latest frame's mode, rasterization reason, total GPU draw calls, native instance count, uploaded buffer bytes, texture upload count and texture bytes.


</div>










<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/main/src/renderers/webgpu.js#L76">
    webgpu.js:76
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

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/main/src/renderers/webgpu.js#L103">
    webgpu.js:103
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

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/main/src/renderers/webgpu.js#L192">
    webgpu.js:192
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

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/main/src/renderers/webgpu.js#L458">
    webgpu.js:458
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

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/main/src/renderers/webgpu.js#L574">
    webgpu.js:574
  </a>

</div>




</div>
