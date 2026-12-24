// The Inkworks look, after exploraX's open-source Inkworks kit (MIT):
// light grey toon parts, ink feature edges, a constant-width silhouette,
// dashed hidden-line housings. Written to run in the browser and in Node
// (headless-gl, WebGL 1), so no canvas or document is touched here.
import * as THREE from '../vendor/three.module.js';

export { THREE };
export const INK_HEX = '#161b26';
export const HUES = { blue: '#2f7de1', ochre: '#d98e04', red: '#e5482f', grey: '#7b8494' };
export const PALETTE = {
  steel: '#c3ccd8', alloy: '#eef1f5', dark: '#a4afbe', valve: '#dde3ec',
  ceramic: '#ffffff', rubber: '#8f98a7', copper: '#d39a63', glass: '#8dbcf2',
};

const ramp = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]), 3, 1);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

/** Round dot for particles, built from pixels so it also works in Node. */
export const dotTexture = (() => {
  const n = 32, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2);
    const a = Math.max(0, Math.min(1, (n / 2 - 2 - r) / 1.5));
    const i = (y * n + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.round(a * 255);
  }
  const t = new THREE.DataTexture(d, n, n);
  t.needsUpdate = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  return t;
})();

export function toon(hex, extra = {}) {
  return new THREE.MeshToonMaterial({
    color: hex, gradientMap: ramp, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...extra,
  });
}

const outlineVS = `
#include <clipping_planes_pars_vertex>
uniform float uPx;
varying float vZ;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  mvPosition.xyz += n * uPx * max(-mvPosition.z, 0.1);
  #include <clipping_planes_vertex>
  vZ = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
}`;
const outlineFS = `
#include <clipping_planes_pars_fragment>
uniform vec3 uColor;
uniform float uOpacity;
uniform vec3 uFog;
varying float vZ;
void main() {
  #include <clipping_planes_fragment>
  gl_FragColor = vec4(mix(uColor, vec3(0.973, 0.976, 0.984), smoothstep(uFog.x, uFog.y, vZ)), uOpacity);
}`;
/** Distance haze: far things melt into the paper. Shared by every outline. */
export const FOG_U = { value: new THREE.Vector3(100, 200, 0) };
/** Every outline material, so the page can set the pixel width for its canvas size. */
export const OUTLINES = [];
export function outlineMat(clip = null) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(INK_HEX) }, uPx: { value: 0.0022 }, uOpacity: { value: 1 }, uFog: FOG_U },
    vertexShader: outlineVS, fragmentShader: outlineFS, side: THREE.BackSide,
    clipping: !!clip, clippingPlanes: clip, transparent: true,
  });
  OUTLINES.push(m);
  return m;
}
export function setOutlinePx(px) { for (const m of OUTLINES) m.uniforms.uPx.value = px; }

/**
 * A material set for one family of parts: fill, ink edges, outline.
 * Families let one switch (the casing cut, a rotor's blur) act on all their parts.
 */
export function family(hex, { clip = null, opacity = 1, lineOpacity = 0.85, side = THREE.FrontSide } = {}) {
  const fill = toon(hex, { clippingPlanes: clip, side, transparent: opacity < 1, opacity });
  const line = new THREE.LineBasicMaterial({ color: INK_HEX, transparent: true, opacity: lineOpacity, clippingPlanes: clip });
  const outline = outlineMat(clip);
  const fam = {
    fill, line, outline, base: new THREE.Color(hex), lineBase: lineOpacity,
    setOpacity(a) {
      if (fill.transparent !== a < 0.999) { fill.transparent = a < 0.999; fill.needsUpdate = true; } fill.opacity = a; fill.depthWrite = line.depthWrite = outline.depthWrite = a > 0.5;
      line.opacity = lineOpacity * a;
      outline.uniforms.uOpacity.value = a;
      fill.visible = line.visible = outline.visible = a > 0.01;
    },
    tint(hex2, k) { fill.color.copy(fam.base).lerp(new THREE.Color(hex2), k); },
  };
  return fam;
}

/** A solid part: toon mesh + ink feature edges + silhouette outline. */
export function part(geo, fam, { edges = 30, outline = true } = {}) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, fam.fill));
  if (edges) g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, edges), fam.line));
  if (outline) g.add(new THREE.Mesh(geo, fam.outline));
  return g;
}

/** Hidden-line ghost: barely-there fill + dashed ink edges. */
export function ghostFamily(clip = null, dash = 0.045) {
  const fill = new THREE.MeshBasicMaterial({ color: 0x6b8ab0, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: clip });
  const line = new THREE.LineDashedMaterial({ color: INK_HEX, transparent: true, opacity: 0.45, dashSize: dash, gapSize: dash * 0.8, clippingPlanes: clip });
  return { fill, line, setOpacity(a) { fill.opacity = 0.05 * a; line.opacity = 0.45 * a; fill.visible = line.visible = a > 0.01; } };
}
export function ghost(geo, gf, threshold = 30) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, gf.fill));
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, threshold), gf.line);
  l.computeLineDistances(); g.add(l);
  return g;
}

// ---------- geometry helpers ----------
export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** Upright cylinder, y is its middle. */
export const cyl = (r0, r1, h, x = 0, y = 0, z = 0, seg = 24, open = false) => new THREE.CylinderGeometry(r1, r0, h, seg, 1, open).translate(x, y, z);
/** Lathe around the Y axis from [r, y] points. */
export const latheY = (pts, seg = 48, phi0 = 0, phiLen = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, phi0, phiLen);
/** Extrude an [x, y] outline along z. */
export function prism(pts, z0, z1) {
  return new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: z1 - z0, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, z0);
}
/** One geometry from many (positions and normals only), so a whole family is one draw call. */
export function merge(list) {
  const src = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of src) n += g.attributes.position.array.length;
  const p = new Float32Array(n), q = new Float32Array(n); let o = 0;
  for (const g of src) { if (!g.attributes.normal) g.computeVertexNormals(); p.set(g.attributes.position.array, o); q.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(p, 3)); m.setAttribute('normal', new THREE.BufferAttribute(q, 3));
  return m;
}
/** Ink edges of many geometries, worked out one by one so joints stay clean. */
export function mergeEdges(list, angle = 30) {
  const e = list.map((g) => new THREE.EdgesGeometry(g, angle).attributes.position.array);
  const p = new Float32Array(e.reduce((a, b) => a + b.length, 0)); let o = 0;
  for (const a of e) { p.set(a, o); o += a.length; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(p, 3)); return m;
}
/** Many geometries, one family: fill, ink edges, outline. */
export function batch(list, fam, { edges = 30, outline = true } = {}) {
  const g = new THREE.Group(), geo = merge(list);
  g.add(new THREE.Mesh(geo, fam.fill));
  if (edges) g.add(new THREE.LineSegments(mergeEdges(list, edges), fam.line));
  if (outline) g.add(new THREE.Mesh(geo, fam.outline));
  return g;
}
/** Plain ink lines from a flat list of points, two by two. */
export function inkLines(pts, { opacity = 0.7, color = INK_HEX, clip = null } = {}) {
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, clippingPlanes: clip }));
}
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** A wire that sags between two points. */
export function wirePts(a, b, sag, n = 18) {
  const out = []; let last = null;
  for (let i = 0; i <= n; i++) { const u = i / n, p = a.clone().lerp(b, u); p.y -= sag * 4 * u * (1 - u); if (last) out.push(last, p); last = p; }
  return out;
}
/** A cloud of dots placed by hand each frame. */
export function dots(n, size, hex) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const mat = new THREE.PointsMaterial({ size, sizeAttenuation: false, map: dotTexture, color: hex, transparent: true, depthWrite: false, alphaTest: 0.05 });
  const pts = new THREE.Points(geo, mat); pts.renderOrder = 4; pts.frustumCulled = false;
  return { n, pts, mat, pos: geo.attributes.position.array, base: size, done() { geo.attributes.position.needsUpdate = true; } };
}
/** A small seeded random, so every load and the video look the same. */
export function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
