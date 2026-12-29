import { clipShader } from './masks.js';
import { gradientShader } from './gradients.js';

// Six vertices bound each path. Fragment coverage uses its actual contour, so
// changing a transform, color, or vertex never requires a bitmap of the shape.
export function pathShader(textured) {
  return `
// span.z selects the geometry. Positive values describe two stroke rings,
// zero a contour, -1/-2 convex planes, -3 edge pairs, -4 a disc, -5 a
// shaped run and -6 a cell of overlapping discs.
struct Shape {
  rowX: vec4f,
  rowY: vec4f,
  bounds: vec4f,
  fill: vec4f,
  stroke: vec4f,
  span: vec4f,
  style: vec4f,
}
@group(0) @binding(0) var<storage, read> shapes: array<Shape>;
@group(0) @binding(1) var<storage, read> points: array<vec2f>;

${gradientShader}
${clipShader}
${textured ? textureShader : ''}
struct Interpolants {
  @builtin(position) position: vec4f,
  @location(0) local: vec2f,
  @location(1) @interpolate(flat) id: u32,
}
@vertex fn vertex(@builtin(vertex_index) v: u32, @builtin(instance_index) id: u32) -> Interpolants {
  let s = shapes[id];
  let corners = array<vec2f, 6>(vec2f(0,0), vec2f(1,0), vec2f(0,1),
                                 vec2f(0,1), vec2f(1,0), vec2f(1,1));
  let p = mix(s.bounds.xy, s.bounds.zw, corners[v]);
  let local = vec3f(p, 1);
  return Interpolants(vec4f(dot(local,s.rowX.xyz),dot(local,s.rowY.xyz),0,1),p,id);
}

// Nonzero winding and distance to the nearest segment also cover concave stars.
// In local coordinates the union of segment capsules is a round-joined stroke.
fn contour(p: vec2f, first: u32, count: u32) -> f32 {
  var a = points[first + count - 1];
  var distance2 = 1e30;
  var winding = 0i;
  for (var i = 0u; i < count; i++) {
    let b = points[first+i];
    let edge = b-a;
    let offset = p-a;
    let t = clamp(dot(offset,edge) / max(dot(edge,edge),1e-20),0,1);
    let delta = offset-edge*t;
    distance2 = min(distance2,dot(delta,delta));
    let side = edge.x*offset.y - edge.y*offset.x;
    if (a.y <= p.y && b.y > p.y && side > 0) { winding++; }
    if (a.y > p.y && b.y <= p.y && side < 0) { winding--; }
    a = b;
  }
  return select(1.0,-1.0,winding != 0)*sqrt(distance2);
}
fn planes(p: vec2f, first: u32, count: u32, sign: f32) -> f32 {
  var a = points[first+count-1];
  var d = -1e30;
  for (var i=0u; i<count; i++) {
    let b = points[first+i];
    let e = b-a;
    d = max(d,sign*dot(p-a,vec2f(e.y,-e.x))*inverseSqrt(max(dot(e,e),1e-20)));
    a = b;
  }
  return d;
}
// Integrate a locally straight edge over a square pixel. A diagonal edge
// has a triangular coverage tail; a linear fwidth ramp over-softens it.
fn coverage(d: f32, gradient: vec2f) -> f32 {
  let major = max(max(gradient.x,gradient.y),1e-6);
  let minor = min(gradient.x,gradient.y);
  let edge = max(0.5*(major+minor)-abs(d),0);
  let tail = edge*edge / max(2*major*minor,1e-12);
  let fraction = select(tail,clamp(0.5-abs(d)/major,0,0.5),abs(d) <= 0.5*(major-minor));
  return select(fraction,1-fraction,d<0);
}
// Four rotated subpixel positions like 4x MSAA. Evaluate the whole
// winding number per sample so overlaps, holes and stroke joins do not
// leave interior seams. Each lane corresponds to one sample.
const sampleX = vec4f(-0.125,0.375,-0.375,0.125);
const sampleY = vec4f(-0.375,-0.125,0.125,0.375);
fn edgeSamples(p: vec2f, dx: vec2f, dy: vec2f, first: u32, count: u32) -> vec4f {
  let x = p.x + dx.x*sampleX + dy.x*sampleY;
  let y = p.y + dx.y*sampleX + dy.y*sampleY;
  let reach = 0.375*(abs(dx.y)+abs(dy.y));
  var winding = vec4i(0);
  for (var i=first; i<first+count; i+=2) {
    let a = points[i];
    let b = points[i+1];
    if (p.y+reach < min(a.y,b.y) || p.y-reach >= max(a.y,b.y)) { continue; }
    let d = b-a;
    let side = (y-a.y)*d.x - (x-a.x)*d.y;
    let hit = (y >= vec4f(min(a.y,b.y))) & (y < vec4f(max(a.y,b.y))) & (side*sign(d.y) > vec4f(0));
    winding += select(vec4i(0),vec4i(i32(sign(d.y))),hit);
  }
  return select(vec4f(0),vec4f(1),winding != vec4i(0));
}

@fragment fn fragment(in: Interpolants) -> @location(0) vec4f {
  let s = shapes[in.id];
  let first = u32(s.span.x);
  let count = u32(s.span.y);
  let dx = dpdx(in.local);
  let dy = dpdy(in.local);
  var d = 0.0;
  if (s.span.z == -1 || s.span.z == -2) {
    d = planes(in.local,first,count,select(-1.0,1.0,s.span.z == -1));
  } else if (s.span.z >= 0) {
    d = contour(in.local,first,count);
  }
  var od = d-s.rowX.w;
  var id = d+s.rowX.w;
  if (s.span.z > 0) {
    let outerCount = u32(s.span.z);
    od = contour(in.local,first+count,outerCount);
    id = contour(in.local,first+count+outerCount,u32(s.span.w));
  }
  let gradient = abs(vec2f(dpdx(d),dpdy(d)));
  var fill = coverage(d,gradient);
  let inner = coverage(id,abs(vec2f(dpdx(id),dpdy(id))));
  let outer = coverage(od,abs(vec2f(dpdx(od),dpdy(od))));
  var stroke = max(0.0,outer-inner);
  var overlap = max(0.0,fill-inner);
  if (s.span.z == -3) {
    let f = edgeSamples(in.local,dx,dy,first,count);
    let k = edgeSamples(in.local,dx,dy,first+count,u32(s.span.w));
    fill = dot(f,vec4f(0.25));
    stroke = dot(k,vec4f(0.25));
    overlap = dot(f,k)*0.25;
  } else if (s.span.z == -4) {
    let p = in.local-s.span.xy;
    let x = p.x + dx.x*sampleX + dy.x*sampleY;
    let y = p.y + dx.y*sampleX + dy.y*sampleY;
    fill = dot(select(vec4f(0),vec4f(1),x*x+y*y < vec4f(s.span.w*s.span.w)),vec4f(0.25));
  } else if (s.span.z == -6) {
    let x = in.local.x + dx.x*sampleX + dy.x*sampleY;
    let y = in.local.y + dx.y*sampleX + dy.y*sampleY;
    var f = vec4f(0);
    var k = vec4f(0);
    let radius = s.span.w;
    for (var i=first; i<first+count; i++) {
      let cx = x-points[i].x;
      let cy = y-points[i].y;
      let dist = sqrt(cx*cx+cy*cy);
      f = max(f,select(vec4f(0),vec4f(1),dist < vec4f(radius)));
      k = max(k,select(vec4f(0),vec4f(1),abs(dist-radius) < vec4f(s.rowX.w)));
    }
    fill = dot(f,vec4f(0.25));
    stroke = dot(k,vec4f(0.25));
    overlap = dot(f,k)*0.25;
  }
  var fillPaint: vec4f;
  var strokePaint: vec4f;
  ${
    textured
      ? texturedPaint
      : `
  fillPaint = samplePaint(s.fill,in.local);
  strokePaint = samplePaint(s.stroke,in.local);`
  }
  let strokeAlpha = strokePaint.a*s.rowY.w*s.style.y;
  let f = fillPaint.a*s.rowY.w*s.style.x*max(0.0,fill-strokeAlpha*overlap);
  let k = strokeAlpha*stroke;
  return vec4f(fillPaint.rgb*f + strokePaint.rgb*k, f+k) * clipCoverage(in.position.xy,s.style.z);
}
`;
}

const textureShader = `
@group(1) @binding(0) var patternSampler: sampler;
@group(1) @binding(1) var fillImage: texture_2d<f32>;
@group(1) @binding(2) var strokeImage: texture_2d<f32>;
@group(1) @binding(3) var textAtlas: texture_2d<f32>;

fn imagePaint(color: vec4f, p: vec2f, image: texture_2d<f32>) -> vec4f {
  if (color.a != -2) { return samplePaint(color,p); }
  let mapping = gradients[u32(color.x)*2];
  let options = gradients[u32(color.x)*2+1];
  let size = vec2f(textureDimensions(image));
  let uv = p*mapping.xy + mapping.zw;
  let edge = min(uv,1-uv)*size;
  let weight = select(select(vec2f(0),vec2f(1),edge >= vec2f(0)),
                      clamp(edge+0.5,vec2f(0),vec2f(1)),options.z > 0);
  let border = select(weight,vec2f(1),options.xy > vec2f(0));
  let limit = 0.5/size;
  let coord = select(clamp(uv,limit,1-limit),uv,options.xy > vec2f(0));
  let pixel = textureSampleLevel(image,patternSampler,coord,0);
  return vec4f(pixel.rgb/max(pixel.a,1e-6),pixel.a*border.x*border.y);
}
`;

const texturedPaint = `
  fillPaint = imagePaint(s.fill,in.local,fillImage);
  strokePaint = imagePaint(s.stroke,in.local,strokeImage);
  if (s.span.z == -5) {
    let size = vec2f(textureDimensions(textAtlas));
    let p = (in.local-s.bounds.xy)*s.style.w+s.span.xy;
    let glyph = textureSampleLevel(textAtlas,patternSampler,p/size,0);
    fill = glyph.a;
    // Monochrome masks are black. Preserve color glyphs such as emoji.
    if (any(glyph.rgb > vec3f(0))) {
      fillPaint = vec4f(glyph.rgb/max(fill,1e-6),fillPaint.a);
    }
    stroke = 0.0;
    if (s.span.w > 0) {
      stroke = textureSampleLevel(textAtlas,patternSampler,(p+vec2f(s.span.w,0))/size,0).a;
    }
    overlap = fill*stroke;
  }
`;
