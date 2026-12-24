// One long model, left to right: lake, dam, water pipe, wheel, generator, step-up
// transformers, towers, substation, street, house. Not to scale: every stop is drawn
// as big as it needs to be. The river end is cut open along z = 0.
import {
  THREE, HUES, PALETTE, family, part, batch, inkLines, box, cyl, latheY, prism, wirePts, dots, mulberry, merge, mergeEdges, V, FOG_U,
} from './look.js';
import { clamp, lerp, ease, TAU, FACTS } from './sim.js';
import { buildCan } from './can.js';

export const AXIS = { x: 18, z: -3.3 };           // the shaft that joins wheel and generator
const RIVER = -0.6, LAKE = 18;
const slopeY = (x) => 16.5 - 16.5 / 11.3 * (x - 1.2); // downstream face of the dam
// the pipe, lake to wheel (all at z = 0, on the cut)
const PIPE = [[-2.2, 11.2], [0.2, 11], [2.2, 9.6], [6.5, 4.6], [10.4, 0.1], [12.4, -1.5], [14.8, -1.9], [18, -1.9]];
const PIPE_R = 1.2;
const pipeCurve = new THREE.CatmullRomCurve3(PIPE.map(([x, y]) => V(x, y, 0)), false, 'centripetal');
const WHEEL_Y = -1.9;

export function buildWorld() {
  const root = new THREE.Group();
  const cutZ = new THREE.Plane(V(0, 0, -1), 60), clip = [cutZ];
  const D = { side: THREE.DoubleSide };
  const F = {
    dam: family(PALETTE.alloy, { clip, ...D }), rock: family('#d9dee6', { clip, ...D }), hall: family(PALETTE.valve, { clip, ...D }), gate: family(PALETTE.steel, { clip }),
    pipe: family('#cfe0f6', { clip, ...D }), ground: family('#eef1f4'), block: family(PALETTE.valve), steel: family(PALETTE.steel), dark: family(PALETTE.dark),
    wheel: family(PALETTE.steel, D), vane: family(PALETTE.dark), shaft: family(PALETTE.alloy), rim: family(PALETTE.valve),
    north: family('#e0a02e'), south: family('#f3dfb4'), stator: family(PALETTE.valve, D), copper: family(PALETTE.copper), porcelain: family(PALETTE.ceramic),
    wood: family('#cdb79c'), pole: family('#cdb79c'), house: family(PALETTE.ceramic), roof: family(PALETTE.dark), leaf: family('#dfe8dc', { lineOpacity: 0.5 }), other: family('#e4e9f0', { clip, lineOpacity: 0.5 }),
  };
  const glass = (hex, o, c = clip) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: c });
  const waterM = glass(HUES.blue, 0.16), riverM = glass(HUES.blue, 0.2);

  // ---------- dam, rock, lake ----------
  const Z0 = -34, Z1 = 34;
  const damPts = [[-2, -8], [12.5, -8], [12.5, 0], [1.2, 16.5], [1.2, 20], [-2, 20]];
  root.add(batch([prism(damPts, Z0, 8), prism([[-2, -8], [12.5, -8], [12.5, 0], [1.2, 16.5], [-0.4, 17.4], [-2, 16.6]], 8, 32), prism(damPts, 32, Z1)], F.dam));
  { // construction joints down the face, and the spillway's piers, road and falling water
    const l = []; for (let z = -30; z < 8; z += 4) l.push(V(1.2, 20, z), V(1.2, 16.5, z), V(1.22, 16.52, z), V(12.52, 0.02, z)); for (let y = 2; y < 16; y += 3.5) { const x = 1.2 + (16.5 - y) * 11.3 / 16.5 + 0.02; l.push(V(x, y, Z0), V(x, y, 8)); }
    root.add(inkLines(l, { opacity: 0.22, clip }));
    const piers = []; for (let i = 0; i <= 8; i++) piers.push(prism([[-2, 16], [2.6, 14.4], [2.6, 17.5], [1.2, 20], [-2, 20]], 7.7 + i * 3, 8.3 + i * 3)); piers.push(box(2.6, 0.5, 24, -0.5, 20.05, 20));
    root.add(batch(piers, F.dam));
    const w = []; for (let i = 0; i < 8; i++) for (let k = 0; k < 7; k++) { const z = 8.6 + i * 3 + k * 0.38; w.push(V(1.4, 16.4, z), V(12.5 + (k % 3) * 0.4, 0.1 - (k % 2) * 0.4, z)); }
    root.add(inkLines(w, { opacity: 0.5, color: HUES.blue, clip }));
    root.add(new THREE.Mesh(prism([[1.3, 16.6], [12.7, -0.05], [12.9, -0.05], [1.5, 16.75]], 8.3, 31.7), glass(HUES.blue, 0.14)));
    const rail = []; for (let z = Z0 + 1; z < 8; z += 1.5) rail.push(V(-1.8, 20, z), V(-1.8, 20.7, z), V(1, 20, z), V(1, 20.7, z)); rail.push(V(-1.8, 20.7, Z0), V(-1.8, 20.7, 8), V(1, 20.7, Z0), V(1, 20.7, 8)); root.add(inkLines(rail, { opacity: 0.6, clip }));
  }
  const cliff = (z0, z1, s) => [ // two canyon walls, a few flat faces each
    prism([[-24, -12], [40, -12], [40, 3], [33, 9], [20, 13], [9, 23], [-6, 25], [-24, 22]], z0, z1), prism([[-24, -12], [24, -12], [19, 17], [6, 27], [-12, 30], [-24, 27]], z0 + s * 6, z1 + s * 8)];
  root.add(batch([...cliff(-42, -34, -1), ...cliff(34, 42, 1)], F.rock, { edges: 20 }));
  root.add(batch([prism([[-24, -12], [40, -12], [40, -8], [-24, -8]], Z0, Z1)], F.rock));
  root.add(new THREE.Mesh(box(22, LAKE + 8, 68, -13, (LAKE - 8) / 2, 0), waterM), new THREE.Mesh(new THREE.PlaneGeometry(22, 68).rotateX(-Math.PI / 2).translate(-13, LAKE, 0), glass(HUES.blue, 0.14)));
  root.add(new THREE.Mesh(box(15.6, 7.4, 68, 32.2, -4.3, 0), riverM), new THREE.Mesh(new THREE.PlaneGeometry(15.6, 68).rotateX(-Math.PI / 2).translate(32.2, RIVER, 0), glass(HUES.blue, 0.16)));
  { const r = mulberry(5), l = []; for (let i = 0; i < 260; i++) { const lake = i < 130, x = lake ? -23 + 20 * r() : 25 + 14 * r(), z = -33 + 66 * r(), y = (lake ? LAKE : RIVER) + 0.02, w = 0.5 + 1.3 * r(); l.push(V(x, y, z), V(x, y, z + w)); } root.add(inkLines(l, { opacity: 0.35, color: '#2560a8', clip })); }

  // section faces on the cut, light red with hatching, riding with the cut plane
  const sections = new THREE.Group(); root.add(sections);
  { const P = pipeCurve.getSpacedPoints(80), up = [], dn = []; P.forEach((p, i) => { const t = pipeCurve.getTangentAt(i / 80); up.push([p.x - t.y * PIPE_R, p.y + t.x * PIPE_R]); dn.push([p.x + t.y * PIPE_R, p.y - t.x * PIPE_R]); });
    const inD = (a) => a.filter(([x, y]) => x > -2 && x < 12.5 && y < slopeY(Math.max(1.2, x)) + 9);
    const U = inD(up), W = inD(dn), yAt = (a, x) => { let b = a[0]; for (const q of a) if (Math.abs(q[0] - x) < Math.abs(b[0] - x)) b = q; return b[1]; };
    const shapes = [[[-2, yAt(up, -2)], ...U, [12.5, yAt(up, 12.5)], [12.5, 0], [1.2, 16.5], [1.2, 20], [-2, 20]], [[-2, yAt(dn, -2)], ...W, [12.5, yAt(dn, 12.5)], [12.5, -8], [-2, -8]],
      [[-24, -8], [40, -8], [40, -12], [-24, -12]], [[12.5, -8], [24.2, -8], [24.2, -7.6], [12.5, -7.6]], [[23.4, 1.5], [23.8, 1.5], [23.8, 9.6], [23.4, 9.6]], [[23.4, 1.0], [24.2, 1.0], [24.2, -4.0], [23.4, -4.0]]];
    const m = new THREE.MeshBasicMaterial({ color: '#fbeeea', side: THREE.DoubleSide }), hm = [], ol = [];
    for (const s of shapes) { const g = new THREE.ShapeGeometry(new THREE.Shape(s.map(([x, y]) => new THREE.Vector2(x, y)))); sections.add(new THREE.Mesh(g, m)); s.forEach((a, i) => { const b = s[(i + 1) % s.length]; ol.push(V(a[0], a[1], 0.02), V(b[0], b[1], 0.02)); });
      // hatch: 45 degree lines clipped to the outline by even-odd crossings
      for (let c = -60; c < 60; c += 0.9) { const xs = []; s.forEach((a, i) => { const b = s[(i + 1) % s.length], fa = a[1] - a[0] - c, fb = b[1] - b[0] - c; if ((fa > 0) !== (fb > 0)) { const u = fa / (fa - fb); xs.push(a[0] + (b[0] - a[0]) * u); } }); xs.sort((p, q) => p - q); for (let i = 0; i + 1 < xs.length; i += 2) hm.push(V(xs[i], xs[i] + c, 0.015), V(xs[i + 1], xs[i + 1] + c, 0.015)); } }
    sections.add(inkLines(hm, { opacity: 0.3, color: HUES.red }), inkLines(ol, { opacity: 0.95 })); }

  // ---------- power hall ----------
  root.add(batch([box(0.4, 9, 42, 23.6, 5.5, -13), prism([[12.7, 9.6], [24.1, 9.6], [24.1, 10.1], [18.4, 11.2], [12.7, 10.1]], Z0, 8), box(11.3, 0.5, 26.6, 18.15, 1.25, -20.4), box(11.3, 0.5, 7.4, 18.15, 1.25, 4.1), box(0.8, 5, 42, 23.8, -1.5, -13), box(11.7, 0.4, 42, 18.35, -7.8, -13), box(11, 9, 0.3, 18.2, 5.5, 7.8)], F.hall));
  { const l = []; for (let z = -32; z < 8; z += 4) { l.push(V(23.83, 3, z), V(23.83, 8.4, z), V(23.83, 3, z + 2.6), V(23.83, 8.4, z + 2.6), V(23.83, 3, z), V(23.83, 3, z + 2.6), V(23.83, 8.4, z), V(23.83, 8.4, z + 2.6)); for (let y = 4.35; y < 8; y += 1.35) l.push(V(23.83, y, z), V(23.83, y, z + 2.6)); } root.add(inkLines(l, { opacity: 0.55, clip })); }
  // the other units in the row
  for (const z of [-14.5, -25.5]) root.add(batch([cyl(3.1, 3.1, 1.9, AXIS.x, 2.6, z, 40), cyl(1.2, 1.0, 0.8, AXIS.x, 3.9, z, 28), cyl(0.5, 0.5, 0.5, AXIS.x, 4.5, z, 20)], F.other));

  // ---------- pipe, spiral, wheel ----------
  root.add(part(new THREE.TubeGeometry(pipeCurve, 90, PIPE_R, 28), F.pipe, { edges: 0 }));
  { const l = []; for (let i = 1; i < 24; i++) { const u = i / 24, p = pipeCurve.getPointAt(u), t = pipeCurve.getTangentAt(u), nn = V(-t.y, t.x, 0); for (let k = 0; k < 16; k++) { const a = Math.PI + k / 16 * Math.PI, b = Math.PI + (k + 1) / 16 * Math.PI, f = (q) => p.clone().addScaledVector(nn, Math.cos(q) * PIPE_R * 0.995).add(V(0, 0, Math.sin(q) * PIPE_R * 0.995)); l.push(f(a), f(b)); } } root.add(inkLines(l, { opacity: 0.3 })); }
  root.add(batch([box(0.7, 0.3, 3.4, -2.4, 13, 0), box(0.7, 0.3, 3.4, -2.4, 9.4, 0), ...[-1.5, -0.9, -0.3, 0.3, 0.9, 1.5].map((z) => box(0.12, 3.5, 0.1, -2.6, 11.2, z))], F.gate));
  // spiral case: a pipe that wraps the wheel and shrinks as it feeds it. a = 0 at the front (+z), going to +x
  const spR = (u) => lerp(1.2, 0.28, u), spC = (u) => 2.1 + spR(u);
  const spP = (u) => { const a = u * TAU * 0.96; return V(AXIS.x + spC(u) * Math.sin(a), WHEEL_Y, AXIS.z + spC(u) * Math.cos(a)); };
  { const N = 88, M = 20, pos = [], idx = [], rings = []; for (let i = 0; i <= N; i++) { const u = i / N, a = u * TAU * 0.96, r = spR(u), c = spC(u); for (let j = 0; j <= M; j++) { const b = lerp(0.62, TAU - 0.62, j / M) + Math.PI; const rr = c + r * Math.cos(b); pos.push(AXIS.x + rr * Math.sin(a), WHEEL_Y + r * Math.sin(b), AXIS.z + rr * Math.cos(a)); if (i < N && j < M) { const k = i * (M + 1) + j; idx.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1); } if (i % 5 === 0 && j < M) { const f = (jj) => { const q = lerp(0.62, TAU - 0.62, jj / M) + Math.PI, R2 = c + r * Math.cos(q); return V(AXIS.x + R2 * Math.sin(a), WHEEL_Y + r * Math.sin(q), AXIS.z + R2 * Math.cos(a)); }; rings.push(f(j), f(j + 1)); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    F.spiral = family('#cfe0f6', { opacity: 0.32, side: THREE.DoubleSide }); F.spiral.fill.depthWrite = false; root.add(part(g, F.spiral, { edges: 0, outline: false }), inkLines(rings, { opacity: 0.5 })); }
  root.add(batch([-1, 1].map((s) => latheY([[1.72, WHEEL_Y + s * 0.62], [2.3, WHEEL_Y + s * 0.62], [2.3, WHEEL_Y + s * 0.74], [1.72, WHEEL_Y + s * 0.74], [1.72, WHEEL_Y + s * 0.62]], 60).translate(AXIS.x, 0, AXIS.z)), F.wheel, { edges: 40, outline: false }));
  const gates = []; for (let i = 0; i < 20; i++) { const g = new THREE.Group(), a = i / 20 * TAU; g.add(part(new THREE.CylinderGeometry(0.5, 0.5, 1.2, 10).scale(0.56, 1, 0.09), F.vane, { edges: 40 })); g.position.set(AXIS.x + 1.98 * Math.sin(a), WHEEL_Y, AXIS.z + 1.98 * Math.cos(a)); g.userData.a = a; root.add(g); gates.push(g); }
  const spin = new THREE.Group(); spin.position.set(AXIS.x, 0, AXIS.z); root.add(spin);
  { // the wheel: crown, band and 13 curved blades between them
    const y0 = WHEEL_Y; const crown = (s) => [lerp(1.62, 0.3, Math.pow(s, 0.8)), y0 + 0.55 - 1.35 * Math.pow(s, 1.6)], band = (s) => [lerp(1.62, 1.22, ease(s)), y0 - 0.55 - 0.75 * s];
    F.band = family(PALETTE.steel, { opacity: 0.22, side: THREE.DoubleSide }); F.band.fill.depthWrite = false;
    const cr = [], bd = []; for (let i = 0; i <= 12; i++) { cr.push(crown(i / 12)); bd.push(band(i / 12)); }
    spin.add(part(latheY([[0, y0 + 0.75], [1.62, y0 + 0.7], ...cr, [0, cr[12][1] - 0.15]], 60), F.wheel, { edges: 45, outline: false }));
    spin.add(part(latheY([...bd, [1.3, bd[12][1]], [1.72, y0 - 0.7], [1.72, y0 - 0.55], bd[0]], 60), F.band, { edges: 45, outline: false }));
    const bl = []; for (let k = 0; k < 13; k++) { const n = 12, m = 5, pos = [], idx = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const s = i / n, t = j / m, c = crown(s), b = band(s), r = lerp(c[0], b[0], t), y = lerp(c[1], b[1], t), a = k / 13 * TAU + 1.05 * Math.pow(s, 1.25) * (1 - 0.15 * t); pos.push(r * Math.sin(a), y, r * Math.cos(a)); if (i < n && j < m) { const q = i * (m + 1) + j; idx.push(q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); bl.push(g); }
    spin.add(batch(bl, F.wheel, { edges: 60, outline: false }));
    spin.add(batch([cyl(0.42, 0.42, 5.6, 0, 1.6, 0, 32), cyl(0.62, 0.62, 0.25, 0, -0.9, 0, 32), cyl(0.62, 0.62, 0.25, 0, 1.0, 0, 32)], F.shaft));
    const mk = new THREE.MeshBasicMaterial({ color: HUES.red }); for (const [y, h] of [[0.05, 1.4]]) { const m = new THREE.Mesh(box(0.09, h, 0.03, 0, y, 0.425), mk); spin.add(m); }
  }
  // draft tube: down, round the bend, out to the river
  { const c = new THREE.CatmullRomCurve3([V(AXIS.x, -3.3, AXIS.z), V(AXIS.x, -4.6, AXIS.z), V(AXIS.x + 1.4, -5.8, AXIS.z), V(AXIS.x + 4, -6.0, AXIS.z), V(24.6, -5.8, AXIS.z)]); const N = 40, M = 24, fr = c.computeFrenetFrames(N, false), pos = [], idx = [], rg = []; for (let i = 0; i <= N; i++) { const u = i / N, p = c.getPointAt(u), r = 1.25 + 0.45 * u; for (let j = 0; j <= M; j++) { const a = j / M * TAU, f = (q) => p.clone().addScaledVector(fr.normals[i], Math.cos(q) * r).addScaledVector(fr.binormals[i], Math.sin(q) * r), v = f(a); pos.push(v.x, v.y, v.z); if (i < N && j < M) { const k = i * (M + 1) + j; idx.push(k, k + 1, k + M + 1, k + 1, k + M + 2, k + M + 1); } if (i % 6 === 0 && j < M) rg.push(v, f((j + 1) / M * TAU)); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); root.add(part(g, F.spiral, { edges: 0, outline: false }), inkLines(rg, { opacity: 0.45 })); F.draft = c; }

  // ---------- generator: 100 magnets inside a ring of copper ----------
  const GY = 2.95;
  { const nP = FACTS.poles, no = [], so = []; for (let i = 0; i < nP; i++) (i % 2 ? so : no).push(box(0.125, 1.5, 0.3, 0, GY, 2.4).rotateY(i / nP * TAU));
    spin.add(batch(no, F.north, { outline: false }), batch(so, F.south, { outline: false }));
    spin.add(part(latheY([[1.95, GY - 0.7], [2.25, GY - 0.7], [2.25, GY + 0.7], [1.95, GY + 0.7], [1.95, GY - 0.7]], 72), F.rim, { edges: 40 }));
    const sp = []; for (let i = 0; i < 8; i++) sp.push(box(0.16, 0.9, 1.7, 0, GY, 1.2).rotateY(i / 8 * TAU)); sp.push(cyl(0.6, 0.6, 1.1, 0, GY, 0, 32), cyl(0.42, 0.3, 0.7, 0, GY + 1.2, 0, 32)); spin.add(batch(sp, F.rim)); }
  // the ring stands still; its front is cut away so the magnets show
  const SA0 = 0.95, SAL = TAU - 1.55; // the opening looks at the reader
  const gen = new THREE.Group(); gen.position.set(AXIS.x, 0, AXIS.z); root.add(gen);
  gen.add(part(latheY([[2.72, GY - 0.8], [3.12, GY - 0.8], [3.12, GY + 0.8], [2.72, GY + 0.8], [2.72, GY - 0.8]], 72, SA0, SAL), F.stator, { edges: 40 }));
  { const l = []; for (let y = GY - 0.7; y < GY + 0.75; y += 0.14) for (let i = 0; i < 60; i++) { const a = SA0 + SAL * i / 60, b = SA0 + SAL * (i + 1) / 60; l.push(V(3.13 * Math.sin(a), y, 3.13 * Math.cos(a)), V(3.13 * Math.sin(b), y, 3.13 * Math.cos(b))); } gen.add(inkLines(l, { opacity: 0.18 })); }
  const nB = 150, bars = [], barA = []; for (let i = 0; i < nB; i++) { const a = i / nB * TAU, d = ((a - SA0) % TAU + TAU) % TAU; if (d > SAL) continue; barA.push(a); bars.push(merge([box(0.06, 1.95, 0.1, 0, GY, 2.66), box(0.06, 0.12, 0.34, 0, GY + 1.0, 2.78), box(0.06, 0.12, 0.34, 0, GY - 1.0, 2.78)]).rotateY(a)); }
  const barGeo = merge(bars), vPer = bars[0].attributes.position.count, barCol = new Float32Array(barGeo.attributes.position.count * 3); barGeo.setAttribute('color', new THREE.BufferAttribute(barCol, 3));
  F.bar = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: F.copper.fill.gradientMap, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  gen.add(new THREE.Mesh(barGeo, F.bar), new THREE.LineSegments(mergeEdges(bars), F.copper.line));

  // ---------- step-up transformers on the river deck ----------
  function bigUnit(k = 1) { // tank, cooling fins, oil drum, one tall bushing, two short ones
    const g = new THREE.Group(), fins = []; for (let i = 0; i < 9; i++) for (const s of [-1, 1]) fins.push(box(0.07, 1.8, 0.5, -0.95 + i * 0.24, 1.15, s * 1.25));
    g.add(batch([box(2.4, 2.3, 1.9, 0, 1.3, 0), box(2.6, 0.12, 2.1, 0, 2.5, 0), cyl(0.36, 0.36, 1.9, 0, 0, 0, 24).rotateZ(Math.PI / 2).translate(-0.1, 3.35, -0.75), box(0.12, 0.6, 0.12, -0.8, 2.85, -0.75), box(0.12, 0.6, 0.12, 0.6, 2.85, -0.75)], F.steel), batch(fins, F.block, { outline: false }));
    const sh = [[0, 0], [0.26, 0]]; for (let i = 0; i < 12; i++) { const y = 0.12 + i * 0.2, r = 0.3 - i * 0.009; sh.push([r - 0.12, y], [r, y + 0.05], [r - 0.12, y + 0.12]); } sh.push([0.09, 2.6], [0, 2.6]);
    g.add(part(latheY(sh, 22).rotateZ(-0.16).translate(0.75, 2.5, 0.35), F.porcelain, { edges: 45 }), part(cyl(0.2, 0.2, 0.08, 1.19, 5.14, 0.35, 16), F.dark));
    const lo = [[0, 0], [0.13, 0], [0.13, 0.06], [0.08, 0.1], [0.12, 0.2], [0.08, 0.26], [0.12, 0.36], [0.07, 0.42], [0, 0.42]]; g.add(batch([latheY(lo, 16).translate(-0.7, 2.5, 0.35), latheY(lo, 16).translate(-0.2, 2.5, 0.35)], F.porcelain, { edges: 45 }));
    g.scale.setScalar(k); return g; }
  const YZ = [-2.0, -7.0, -12.0], DECK = 1.5;
  root.add(batch([box(7.2, 0.4, 20, 27.6, DECK - 0.2, -7), ...[-15.5, -9.5, -4.5, 1.5].flatMap((z) => [box(0.6, 9.3, 0.8, 30.4, -3.4, z)])], F.block));
  for (const z of YZ) { const u = bigUnit(1.05); u.position.set(27.2, DECK, z); root.add(u); }
  root.add(batch([box(1.9, 0.34, 0.34, 24.9, 4.75, -2.0 + 0.37), ...YZ.map((z) => box(0.34, 0.34, 0.34, 26.0, 4.75, z + 0.37)), box(0.34, 0.34, 10.2, 25.9, 4.75, -6.63), box(0.34, 0.34, 0.34, 26.4, 4.75, -1.63)], F.copper));
  const HVTOP = YZ.map((z) => V(27.2 + 1.19 * 1.05, DECK + 5.2 * 1.05, z + 0.37));

  // ---------- the long lines ----------
  const TX = [46, 60, 74], TH = 11.2, TZ = [-3.4, 0, 3.4], wires = [], lattice = [], legs = [];
  const tower = (x) => { const w = (y) => lerp(1.5, 0.42, clamp(y / 8.4)); const lv = [0, 2.6, 4.8, 6.7, 8.4, 9.7, 11.0]; for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let i = 1; i < lv.length; i++) { const a = V(x + sx * w(lv[i - 1]), lv[i - 1], sz * w(lv[i - 1])), b = V(x + sx * w(lv[i]), lv[i], sz * w(lv[i])); legs.push([a, b]); }
    for (let i = 1; i < lv.length; i++) { const a = w(lv[i - 1]), b = w(lv[i]), ya = lv[i - 1], yb = lv[i]; for (const s of [1, -1]) { lattice.push(V(x - a, ya, s * a), V(x + b, yb, s * b), V(x + a, ya, s * a), V(x - b, yb, s * b), V(x + s * a, ya, -a), V(x + s * b, yb, b), V(x + s * a, ya, a), V(x + s * b, yb, -b), V(x - b, yb, s * b), V(x + b, yb, s * b), V(x + s * b, yb, -b), V(x + s * b, yb, b)); } }
    for (const s of [1, -1]) { legs.push([V(x, 9.7, s * 0.42), V(x, 10.2, s * 3.9)], [V(x, 11.0, s * 0.42), V(x, 10.2, s * 3.9)]); for (let q = 1; q < 6; q++) { const u = q / 6; lattice.push(V(x, lerp(9.7, 10.2, u), s * lerp(0.42, 3.9, u)), V(x, lerp(11, 10.2, u - 0.08), s * lerp(0.42, 3.9, u - 0.08))); } } };
  TX.forEach(tower);
  const rod = (a, b, r, n = 6) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), n); g.translate(0, d.length() / 2, 0); return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())).translate(a.x, a.y, a.z); };
  root.add(batch(legs.map(([a, b]) => rod(a, b, 0.06)), F.steel, { edges: 0 }), inkLines(lattice, { opacity: 0.55 }));
  const HANG = (x, i) => V(x, i === 1 ? 8.6 : 9.1, TZ[i]); const insul = [];
  for (const x of TX) for (let i = 0; i < 3; i++) for (let k = 0; k < 6; k++) insul.push(cyl(0.11, 0.05, 0.1, x, (i === 1 ? 8.65 : 9.15) + k * 0.16, TZ[i], 10));
  root.add(batch(insul, F.porcelain, { edges: 0 }));
  const SUBX = 86, runs = [[], [], []];
  for (let i = 0; i < 3; i++) { const P = [HVTOP[2 - i], ...TX.map((x) => HANG(x, i)), V(SUBX - 3.2, 5.6, TZ[i] * 0.5)]; for (let k = 1; k < P.length; k++) { const w = wirePts(P[k - 1], P[k], k === P.length - 1 ? 0.7 : 1.5, 20); wires.push(...w); runs[i].push(...w); } }
  // ---------- substation: the same machine turned round ----------
  { const u = bigUnit(0.9); u.rotation.y = Math.PI; u.position.set(SUBX, 0.1, 0); root.add(u); root.add(batch([box(4.6, 0.12, 4.6, SUBX, 0.06, 0), box(0.2, 6.2, 0.2, SUBX - 3.2, 3.1, -2.4), box(0.2, 6.2, 0.2, SUBX - 3.2, 3.1, 2.4), box(0.24, 0.24, 5.2, SUBX - 3.2, 6.1, 0)], F.block));
    const f = []; for (let k = -4; k <= 4; k++) { for (const s of [-1, 1]) f.push(V(SUBX + k, 0, s * 3.6), V(SUBX + k, 1.1, s * 3.6)); } for (const s of [-1, 1]) for (const y of [0.4, 0.75, 1.1]) f.push(V(SUBX - 4, y, s * 3.6), V(SUBX + 4, y, s * 3.6)); root.add(inkLines(f, { opacity: 0.45 }));
    for (let i = 0; i < 3; i++) wires.push(...wirePts(V(SUBX - 3.2, 5.6, TZ[i] * 0.5), V(SUBX - 1.07, 4.72, -0.32), 0.15, 8)); }

  // ---------- street ----------
  const PX = [93, 100, 107.5], PH = 9, CANX = 100, K = 0.42;
  const poleG = (x) => [cyl(0.19, 0.13, PH, x, PH / 2, 0, 16), box(0.14, 0.16, 2.2, x, PH - 0.55, 0)]; root.add(batch([PX[0], PX[2]].flatMap(poleG), F.wood), batch(poleG(PX[1]), F.pole));
  root.add(batch(PX.flatMap((x) => [cyl(0.09, 0.06, 0.26, x, PH + 0.12, 0, 12)]), F.porcelain, { edges: 40 }));
  const can = buildCan(); const CAN = V(CANX, 6.15, 0.17 + (1.34 + 0.26) * K); can.root.position.copy(CAN); can.root.scale.setScalar(K); root.add(can.root);
  const low = [];
  { let a = V(SUBX + 0.7, 3.0, 0.3); for (const x of PX) { const b = V(x, PH + 0.26, 0); wires.push(...wirePts(a, b, x === PX[0] ? 0.4 : 0.6)); a = b; } wires.push(...wirePts(a, V(116, PH + 0.1, 0), 0.6));
    let n = V(SUBX + 1.4, 3.0, 0.3); for (const x of PX) { const b = V(x + 0.2, 6.2, 0); wires.push(...wirePts(n, b, 0.5)); n = b; } wires.push(...wirePts(n, V(116, 6, 0), 0.5));
  }
  const canW = new THREE.Group(); root.add(canW); // these part when the can is opened
  const topW = can.root.localToWorld(can.TOP.clone()); can.root.updateMatrixWorld(true); topW.copy(can.TOP).multiplyScalar(K).add(CAN);
  canW.add(inkLines(wirePts(V(CANX, PH + 0.26, 0), topW, -0.12, 10), { opacity: 0.95 }));
  // two houses, a few trees
  const HX = 106.2, HZ = 5.2;
  const houseG = (x, z, s = 1) => { const bx = [box(4.2 * s, 2.6 * s, 3.4 * s, x, 1.3 * s, z)], rf = [prism([[-2.45 * s, 2.55 * s], [2.45 * s, 2.55 * s], [0, 4.3 * s]], -1.95 * s, 1.95 * s).translate(x, 0, z)]; return { bx, rf }; };
  { // the main house: walls with a real window opening on the camera side
    const w = 4.4, h = 2.8, d = 3.6; const wall = (s) => { const sh = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(([a, b]) => new THREE.Vector2(a, b))); if (s) { sh.holes.push(new THREE.Path([[-1.5, 0.9], [0.5, 0.9], [0.5, 2.2], [-1.5, 2.2]].map(([a, b]) => new THREE.Vector2(a, b)))); sh.holes.push(new THREE.Path([[1.0, 0.02], [1.75, 0.02], [1.75, 1.95], [1.0, 1.95]].map(([a, b]) => new THREE.Vector2(a, b)))); } return new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false }); };
    root.add(batch([wall(true).translate(HX, 0, HZ + d / 2 - 0.12), wall(false).translate(HX, 0, HZ - d / 2), box(0.12, h, d - 0.24, HX - w / 2 + 0.06, h / 2, HZ), box(0.12, h, d - 0.24, HX + w / 2 - 0.06, h / 2, HZ), box(0.75, 1.93, 0.05, HX + 1.37, 0.98, HZ + d / 2 - 0.08), box(2.2, 0.08, 0.2, HX - 0.5, 0.88, HZ + d / 2 + 0.05)], F.house));
    root.add(batch([prism([[-2.7, 2.72], [2.7, 2.72], [0, 4.6]], -2.1, 2.1).translate(HX, 0, HZ), box(0.45, 1.2, 0.45, HX - 1.2, 4.1, HZ - 0.6)], F.roof));
    root.add(inkLines([V(HX - 0.5, 0.9, HZ + d / 2 - 0.06), V(HX - 0.5, 2.2, HZ + d / 2 - 0.06), V(HX - 1.5, 1.55, HZ + d / 2 - 0.06), V(HX + 0.5, 1.55, HZ + d / 2 - 0.06)], { opacity: 0.9 }));
    const o = houseG(95, -6.4, 0.95), o2 = houseG(113, -5.6, 1.05); root.add(batch([...o.bx, ...o2.bx], F.house), batch([...o.rf, ...o2.rf], F.roof));
    const wl = []; for (const [x, z, s] of [[95, -6.4, 0.95], [113, -5.6, 1.05]]) for (const dx of [-1.2, 0.6]) { const zz = z + 1.71 * s, q = [[x + dx * s, 1 * s], [x + (dx + 0.9) * s, 1 * s], [x + (dx + 0.9) * s, 1.9 * s], [x + dx * s, 1.9 * s]]; q.forEach((a, i) => { const b = q[(i + 1) % 4]; wl.push(V(a[0], a[1], zz), V(b[0], b[1], zz)); }); } root.add(inkLines(wl, { opacity: 0.8 }));
    const t = [], tr = []; const r = mulberry(3); for (const [x, z] of [[52, -7], [54, 7.5], [66, -8], [67.5, 8], [79, -7.6], [90, -8.4], [98.5, -8], [103, -7], [115, 8], [116, 3.5], [43, 8], [44, -8.6]]) { const s = 0.8 + 0.5 * r(); tr.push(cyl(0.12, 0.1, 0.9 * s, x, 0.45 * s, z, 8)); t.push(new THREE.IcosahedronGeometry(1.0 * s, 1).scale(1, 1.25, 1).translate(x, 1.9 * s, z)); } root.add(batch(t, F.leaf, { edges: 20 }), batch(tr, F.wood, { edges: 0 })); }
  // service drop: hot, neutral, hot from the can to the wall
  const HOOK = V(HX - 2.2, 2.6, HZ - 1.3); for (let i = 0; i < 3; i++) { const p = can.LV[i].p.clone().multiplyScalar(K).add(CAN); low.push(...wirePts(p, HOOK.clone().add(V(0, 0.12 * (i - 1), 0)), 0.5, 22)); }
  const lowL = inkLines(low, { opacity: 0.95 }); canW.add(lowL);
  root.add(inkLines(wires, { opacity: 0.85 }));
  // the lamp
  const lampM = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }), LAMP = V(HX - 0.95, 1.78, HZ + 0.9);
  const lamp = new THREE.Group(); lamp.position.copy(LAMP); root.add(lamp);
  lamp.add(new THREE.Mesh(latheY([[0, -0.2], [0.1, -0.17], [0.15, -0.07], [0.14, 0.02], [0.07, 0.13], [0.06, 0.2], [0, 0.2]], 24), lampM), part(cyl(0.07, 0.06, 0.13, 0, 0.24, 0, 16), F.dark), inkLines([V(0, 0.3, 0), V(0, 0.95, 0)], { opacity: 1 }));
  { const o = new THREE.Mesh(latheY([[0, -0.2], [0.1, -0.17], [0.15, -0.07], [0.14, 0.02], [0.07, 0.13], [0.06, 0.2]], 24), F.dark.outline); lamp.add(o); }
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(4.15, 2.6).translate(HX, 1.45, HZ - 1.6), new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false })); root.add(pane);
  const rays = []; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; rays.push(V(0.27 * Math.cos(a), 0.27 * Math.sin(a), 0.02), V((i % 2 ? 0.4 : 0.48) * Math.cos(a), (i % 2 ? 0.4 : 0.48) * Math.sin(a), 0.02)); } const rayL = inkLines(rays, { opacity: 1, color: HUES.ochre }); lamp.add(rayL);

  // the ground the line stands on: a long slab, like a model on a table
  root.add(batch([box(80, 1.6, 24, 80, -0.8, 0)], F.ground));
  { const l = []; const r = mulberry(9); for (let i = 0; i < 170; i++) { const x = 41 + 78 * r(), z = -11.5 + 23 * r(); l.push(V(x, 0.02, z), V(x + 0.3 + 0.5 * r(), 0.02, z)); } for (const z of [1.9, 3.1]) l.push(V(88, 0.02, z), V(120, 0.02, z)); for (let x = 40; x < 120; x += 0.8) l.push(V(x, -1.6, 12.02), V(x + 0.8, -0.05, 12.02)); root.add(inkLines(l, { opacity: 0.32 })); }

  // ---------- moving things: water and current ----------
  const rnd = mulberry(21), NW = 2300, wat = dots(NW, 5.6, HUES.blue); wat.p = Float32Array.from({ length: NW }, () => rnd()); wat.a = Float32Array.from({ length: NW }, () => rnd() * TAU); wat.r = Float32Array.from({ length: NW }, () => Math.sqrt(rnd())); wat.q = Float32Array.from({ length: NW }, () => rnd()); root.add(wat.pts);
  const table = (c) => { const P = [], T = []; for (let i = 0; i <= 200; i++) { P.push(c.getPointAt(i / 200)); T.push(c.getTangentAt(i / 200)); } return (u) => { const x = clamp(u) * 200, i = Math.min(199, Math.floor(x)); return [tA.lerpVectors(P[i], P[i + 1], x - i), T[i]]; }; }, tA = V(0, 0, 0);
  const pipeT = table(pipeCurve), draftT = table(F.draft);
  function waterAt(p, i, out) { // p: 0 lake, 0.14 pipe mouth, 0.5 spiral, wheel, draft tube, 1 river
    const a = wat.a[i], r = wat.r[i], q = wat.q[i];
    if (p < 0.12) { const u = p / 0.12, k = Math.pow(1 - u, 1.6); return out.set(-2.2 - 15 * k, 11.2 + (Math.sin(a) * 6.2) * k + Math.sin(a) * r * PIPE_R * 0.8 * (1 - k), -Math.abs(Math.cos(a)) * r * (1 + 9 * k)); }
    if (p < 0.5) { const u = (p - 0.12) / 0.38, [c, t] = pipeT(u), h = r * PIPE_R * 0.86; return out.set(c.x - t.y * h * Math.cos(a), c.y + t.x * h * Math.cos(a), -Math.abs(Math.sin(a)) * h); }
    const uEnd = 0.04 + 0.92 * q, len = 0.18 * uEnd; // each drop leaves the spiral somewhere different
    if (p < 0.5 + len) { const u = (p - 0.5) / 0.18, c = spP(u), R2 = spR(u) * 0.78 * r, an = u * TAU * 0.96, h = R2 * Math.cos(a); return out.set(c.x + h * Math.sin(an), c.y + R2 * Math.sin(a), c.z + h * Math.cos(an)); }
    const v = (p - 0.5 - len) / (1 - 0.5 - len), a0 = uEnd * TAU * 0.96;
    if (v < 0.4) { const w = v / 0.4, y0 = Math.sin(a) * r * 0.42; if (w < 0.45) { const e = w / 0.45, R2 = lerp(spC(uEnd) - spR(uEnd) * 0.5, 1.6, e), an = a0 + 0.55 * e; return out.set(AXIS.x + R2 * Math.sin(an), WHEEL_Y + y0, AXIS.z + R2 * Math.cos(an)); }
      const e = (w - 0.45) / 0.55, R2 = lerp(1.55, 0.35 + 0.75 * r, ease(e)), an = a0 + 0.55 + 1.7 * e; return out.set(AXIS.x + R2 * Math.sin(an), WHEEL_Y + y0 * (1 - e) - 1.5 * e * e, AXIS.z + R2 * Math.cos(an)); }
    if (v < 0.75) { const u = (v - 0.4) / 0.35, [c, t] = draftT(u), h = (0.35 + 0.75 * r) * (1 + 0.3 * u), an = a0 + 2.25 + 1.4 * u; return out.set(c.x - t.y * h * Math.sin(an) , c.y + t.x * h * Math.sin(an), c.z + h * Math.cos(an)); }
    const u = (v - 0.75) / 0.25; return out.set(24.6 + 12 * u, -5.8 + (Math.sin(a) * r * 1.2) * (1 - u) + 4.6 * u * q, AXIS.z + Math.cos(a) * r * (1.2 + 3 * u));
  }
  // white water down the spillway
  const NS = 420, sp = dots(NS, 4.2, '#ffffff'); sp.p = Float32Array.from({ length: NS }, () => rnd()); sp.z = Float32Array.from({ length: NS }, () => 8.5 + 3 * Math.floor(rnd() * 8) + 2.6 * rnd()); sp.mat.clippingPlanes = clip; root.add(sp.pts);
  // current on the lines: beads that rock with the cycle, drawn on every wire run
  const NB2 = 330, bead = dots(NB2, 5, HUES.red); root.add(bead.pts);
  const beadPath = runs.map((r) => { const p = [r[0]]; for (let i = 1; i < r.length; i += 2) p.push(r[i]); return new THREE.CatmullRomCurve3(p, false, 'catmullrom', 0).getSpacedPoints(600); });

  const S = { cut: 0 }, tmp = V(0, 0, 0), cA = new THREE.Color(PALETTE.copper), cR = new THREE.Color(HUES.red), cc = new THREE.Color();
  function pose(sim, o) {
    const st = sim.st; Object.assign(S, o);
    const c = ease(S.cut); cutZ.constant = c < 0.001 ? 1e4 : lerp(43, 0, c); sections.position.z = lerp(43, 0, c); sections.visible = c > 0.35;
    // rotor and wheel
    spin.rotation.y = st.wheel;
    for (const g of gates) g.rotation.y = g.userData.a + lerp(0.12, 0.85, 0.25 + 0.75 * st.load);
    // each copper bar reddens as a magnet passes: the push follows the field at that bar
    if (o.gen > 0.01) { const pp = FACTS.poles / 2; for (let i = 0; i < barA.length; i++) { const e = Math.abs(Math.sin(pp * (barA[i] - st.wheel) + 0.4)); cc.copy(cA).lerp(cR, 0.95 * e * e * o.gen); for (let k = i * vPer; k < (i + 1) * vPer; k++) { barCol[k * 3] = cc.r; barCol[k * 3 + 1] = cc.g; barCol[k * 3 + 2] = cc.b; } } }
    else for (let k = 0; k < barCol.length; k += 3) { barCol[k] = cA.r; barCol[k + 1] = cA.g; barCol[k + 2] = cA.b; }
    barGeo.attributes.color.needsUpdate = true;
    F.shaft.tint(HUES.grey, 0.12);
    // water: how many drops shows how far the gates are open
    const wa = clamp(o.water ?? 0); wat.pts.visible = wa > 0.01; wat.mat.opacity = 0.9 * wa; wat.mat.size = wat.base * (o.dpr || 1);
    if (wat.pts.visible) { const on = 0.35 + 0.65 * st.load; for (let i = 0; i < NW; i++) { if (wat.q[(i * 7) % NW] > on) { wat.pos[i * 3 + 1] = -999; continue; } waterAt((wat.p[i] + st.water) % 1, i, tmp); wat.pos[i * 3] = tmp.x; wat.pos[i * 3 + 1] = tmp.y; wat.pos[i * 3 + 2] = tmp.z; } wat.done(); }
    sp.pts.visible = S.cut < 0.9; sp.mat.size = sp.base * (o.dpr || 1); if (sp.pts.visible) { for (let i = 0; i < NS; i++) { const u = (sp.p[i] + st.water * 3.2) % 1, v = u * (0.35 + 0.65 * u); sp.pos[i * 3] = 1.7 + 11.2 * v; sp.pos[i * 3 + 1] = 16.75 - 16.6 * v; sp.pos[i * 3 + 2] = sp.z[i]; } sp.done(); }
    const ba = clamp(o.beads ?? 0); bead.pts.visible = ba > 0.01; bead.mat.opacity = ba; bead.mat.size = bead.base * (o.dpr || 1);
    if (bead.pts.visible) { const per = NB2 / 3; for (let w = 0; w < 3; w++) { const sh = 0.004 * Math.sin(st.theta - w * TAU / 3); for (let k = 0; k < per; k++) { const u = clamp((k + 0.5) / per + sh, 0, 1) * 600, p = beadPath[w][Math.min(600, Math.round(u))], j = (w * per + k) * 3; bead.pos[j] = p.x; bead.pos[j + 1] = p.y; bead.pos[j + 2] = p.z; } } bead.done(); }
    // lamp and window
    const L = st.lamp; lampM.color.set('#eef1f5').lerp(cc.set('#ffc247'), L); pane.material.color.set('#c9d0da').lerp(cc.set('#ffe9b8'), L); rayL.material.opacity = L; rayL.scale.setScalar(0.8 + 0.2 * L);
    canW.visible = (o.can?.open ?? 0) < 0.03; F.pole.setOpacity(1 - 0.96 * ease(o.can?.open ?? 0));
    can.pose(sim, { ...(o.can || {}), dpr: o.dpr });
  }
  const A = (x, y, z) => () => V(x, y, z);
  const anchors = {
    lake: A(-12, LAKE, 4), damTop: A(-0.4, 20.2, -10), spill: A(6, 9.6, 18), hall: A(23.8, 8, -14), river: A(33, RIVER, 6), intake: A(-2.6, 12.4, 0.2),
    pipe: () => pipeCurve.getPointAt(0.55), turbine: A(AXIS.x + 1.4, WHEEL_Y - 0.5, AXIS.z + 1.2), genHall: A(AXIS.x - 1.6, GY + 0.8, AXIS.z + 2.4), tail: A(26.6, -5.4, -2.6), concrete: A(4.4, 1.6, 0.1),
    spiral: () => spP(0.86).add(V(0, 0.4, 0)), gateV: () => V(AXIS.x + 1.98 * Math.sin(0.62), WHEEL_Y + 0.5, AXIS.z + 1.98 * Math.cos(0.62)), blade: A(AXIS.x + 0.3, WHEEL_Y - 1.0, AXIS.z + 1.0), wheelShaft: A(AXIS.x, 0.3, AXIS.z + 0.43),
    magnet: A(AXIS.x + 0.35, GY + 0.72, AXIS.z + 2.5), coil: () => V(AXIS.x + 2.75 * Math.sin(SA0 + 0.25), GY + 0.95, AXIS.z + 2.75 * Math.cos(SA0 + 0.25)), statorRing: () => V(AXIS.x + 3.1 * Math.sin(-0.75), GY + 0.75, AXIS.z + 3.1 * Math.cos(-0.75)), shaftTop: A(AXIS.x, GY + 1.4, AXIS.z),
    lowIn: A(26.4, 4.85, YZ[0] + 0.45), highOut: () => HVTOP[0].clone().add(V(-0.2, -1.3, 0)), tankS: A(27.4, 2.9, YZ[0] + 1.0), fins: A(27.2, 2.3, YZ[0] + 1.6), towerA: A(60, 8.6, 0.5), insulA: A(60, 9.6, 3.4), wireA: () => beadPath[2][300].clone(), sub: A(SUBX, 3, 0.8),
    pole: A(100, 3.5, 0.18), houseA: A(HX + 1, 3.6, HZ + 2.1), drop: () => low[24].clone(), hvWire: A(103, PH - 0.22, 0), bulb: () => LAMP.clone(), hook: () => HOOK.clone(),
  };
  for (const k in can.anchors) anchors[k] = can.anchors[k];
  return { root, pose, anchors, can, F, CAN, K, LAMP, setFog(a, b) { FOG_U.value.set(a, b, 0); } };
}
