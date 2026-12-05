import { gradientShader } from './gradients.js';

// Six vertices bound each path. Fragment coverage uses its actual contour, so
// changing a transform, color, or vertex never requires a bitmap of the shape.
export function pathShader(gradients) {
  return `
struct Shape {
  rowX: vec4f,
  rowY: vec4f,
  bounds: vec4f,
  fill: vec4f,
  stroke: vec4f,
  span: vec4f,
}
@group(0) @binding(0) var<storage, read> shapes: array<Shape>;
@group(0) @binding(1) var<storage, read> points: array<vec2f>;

${gradients ? gradientShader : ''}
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
fn coverage(d: f32) -> f32 {
  let gradient = abs(vec2f(dpdx(d), dpdy(d)));
  let major = max(max(gradient.x,gradient.y),1e-6);
  let minor = min(gradient.x,gradient.y);
  let edge = max(0.5*(major+minor)-abs(d),0);
  let tail = edge*edge / max(2*major*minor,1e-12);
  let fraction = select(tail,clamp(0.5-abs(d)/major,0,0.5),abs(d) <= 0.5*(major-minor));
  return select(fraction,1-fraction,d<0);
}
@fragment fn fragment(in: Interpolants) -> @location(0) vec4f {
  let s = shapes[in.id];
  let first = u32(s.span.x);
  let count = u32(s.span.y);
  var d: f32;
  if (s.span.z < 0) {
    d = planes(in.local,first,count,select(-1.0,1.0,s.span.z == -1));
  } else {
    d = contour(in.local,first,count);
  }
  var od = d-s.rowX.w;
  var id = d+s.rowX.w;
  if (s.span.z > 0) {
    let outerCount = u32(s.span.z);
    od = contour(in.local,first+count,outerCount);
    id = contour(in.local,first+count+outerCount,u32(s.span.w));
  }
  let fill = coverage(d);
  let inner = coverage(id);
  let outer = coverage(od);
  let fillPaint = ${gradients ? 'samplePaint(s.fill,in.local)' : 's.fill'};
  let strokePaint = ${gradients ? 'samplePaint(s.stroke,in.local)' : 's.stroke'};
  let stroke = strokePaint.a*s.rowY.w;
  // Canvas paints the fill first, then the stroke. Integrate their overlap
  // before applying source-over to earlier shapes in the render target.
  let f = fillPaint.a*s.rowY.w*(fill-stroke*(fill-inner));
  let k = stroke*(outer-inner);
  return vec4f(fillPaint.rgb*f + strokePaint.rgb*k, f+k);
}
`;
}
