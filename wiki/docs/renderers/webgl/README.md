---
title: Two.WebGLRenderer
pageClass: docs
lang: en-US
---

# Two.WebGLRenderer


<div class="extends">

Extends: [Two.Events](/docs/events/)

</div>


This class is used by [Two]() when constructing with `type` of `Two.Types.webgl`. It takes Two.js' scenegraph and renders it to a `<canvas />` through the WebGL api.


<div class="meta">
  <custom-button text="Source" type="source" href="https://github.com/jonobr1/two.js/blob/v0.8.26/src/renderers/webgl.js" />
</div>


<carbon-ads />


### Constructor


| Argument | Description |
| ---- | ----------- |
|  parameters  | This object is inherited when constructing a new instance of [Two](). |
|  parameters.domElement  | The `<canvas />` to draw to. If none given a new one will be constructed. |
|  parameters.offscreenElement  | The offscreen two dimensional `<canvas />` to render each element on WebGL texture updates. |
|  parameters.antialias  | Determines whether the canvas should clear render with antialias on. |



<div class="global function ">

## 

<h2 class="longname" aria-hidden="true"><a href="#"><span class="prefix">// * @type {(gl: any, programs: any) => any}</span><span class="shortname"></span></a></h2>












<div class="params">

| Argument | Description |
| ---- | ----------- |
|  gl  |  |
|  programs  |  |
</div>








<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/v0.8.26/src/renderers/webgl.js#L84">
    webgl.js:84
  </a>

</div>




</div>



<div class="static member ">

## Utils

<h2 class="longname" aria-hidden="true"><a href="#Utils"><span class="prefix">Two.WebGLRenderer.</span><span class="shortname">Utils</span></a></h2>










<div class="properties">


A massive object filled with utility functions and properties to render Two.js objects to a `<canvas />` through the WebGL API.


</div>










<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/v0.8.26/src/renderers/webgl.js#L1859">
    webgl.js:1859
  </a>

</div>




</div>



<div class="instance member ">

## domElement

<h2 class="longname" aria-hidden="true"><a href="#domElement"><span class="prefix">Two.WebGLRenderer.</span><span class="shortname">domElement</span></a></h2>










<div class="properties">


The `<canvas />` associated with the Two.js scene.


</div>










<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/v0.8.26/src/renderers/webgl.js#L1739">
    webgl.js:1739
  </a>

</div>




</div>



<div class="instance member ">

## scene

<h2 class="longname" aria-hidden="true"><a href="#scene"><span class="prefix">Two.WebGLRenderer.</span><span class="shortname">scene</span></a></h2>










<div class="properties">


The root group of the scenegraph.


</div>










<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/v0.8.26/src/renderers/webgl.js#L1750">
    webgl.js:1750
  </a>

</div>




</div>



<div class="instance member ">

## overdraw

<h2 class="longname" aria-hidden="true"><a href="#overdraw"><span class="prefix">Two.WebGLRenderer.</span><span class="shortname">overdraw</span></a></h2>










<div class="properties">


Determines whether the canvas clears the background each draw call.


</div>










<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/v0.8.26/src/renderers/webgl.js#L1776">
    webgl.js:1776
  </a>

</div>




</div>



<div class="instance member ">

## ctx

<h2 class="longname" aria-hidden="true"><a href="#ctx"><span class="prefix">Two.WebGLRenderer.</span><span class="shortname">ctx</span></a></h2>










<div class="properties">


Associated two dimensional context to render on the `<canvas />`.


</div>










<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/v0.8.26/src/renderers/webgl.js#L1783">
    webgl.js:1783
  </a>

</div>




</div>



<div class="instance member ">

## programs

<h2 class="longname" aria-hidden="true"><a href="#programs"><span class="prefix">Two.WebGLRenderer.</span><span class="shortname">programs</span></a></h2>










<div class="properties">


Associated WebGL programs to render all elements from the scenegraph.


</div>










<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/v0.8.26/src/renderers/webgl.js#L1801">
    webgl.js:1801
  </a>

</div>




</div>



<div class="instance function ">

## dispose

<h2 class="longname" aria-hidden="true"><a href="#dispose"><span class="prefix">Two.WebGLRenderer.</span><span class="shortname">dispose</span></a></h2>




<div class="returns">

__Returns__: Two.WebGLRenderer


The renderer itself.


</div>












<div class="description">

Release scene textures, buffers, programs, shaders, and event listeners while preserving the canvas and its WebGL context.

</div>





<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/v0.8.26/src/renderers/webgl.js#L1865">
    webgl.js:1865
  </a>

</div>




</div>



<div class="instance function ">

## setSize

<h2 class="longname" aria-hidden="true"><a href="#setSize"><span class="prefix">Two.WebGLRenderer.</span><span class="shortname">setSize</span></a></h2>








<div class="fires">

__Triggers__:

+ `event:resize`

</div>





<div class="params">

| Argument | Description |
| ---- | ----------- |
|  width  | The new width of the renderer. |
|  height  | The new height of the renderer. |
|  ratio  | The new pixel ratio (pixel density) of the renderer. Defaults to calculate the pixel density of the user's screen. |
</div>




<div class="description">

Change the size of the renderer.

</div>





<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/v0.8.26/src/renderers/webgl.js#L1907">
    webgl.js:1907
  </a>

</div>




</div>



<div class="instance function ">

## render

<h2 class="longname" aria-hidden="true"><a href="#render"><span class="prefix">Two.WebGLRenderer.</span><span class="shortname">render</span></a></h2>















<div class="description">

Render the current scene to the `<canvas />`.

</div>





<div class="meta">

  <a class="lineno" target="_blank" rel="noopener noreferrer" href="https://github.com/jonobr1/two.js/blob/v0.8.26/src/renderers/webgl.js#L1959">
    webgl.js:1959
  </a>

</div>




</div>


