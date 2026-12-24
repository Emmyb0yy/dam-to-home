// The pole transformer, inside and out. Shell form, as makers build them: one coil,
// two wound steel loops, three concentric layers (low, high, low). Own units: the
// tank is 2.7 across. The page scales it onto the pole.
import {
  THREE, HUES, PALETTE, family, part, batch, ghostFamily, ghost, inkLines, box, cyl, latheY, dots, mulberry, merge, V,
} from './look.js';
import { clamp, lerp, ease, TAU } from './sim.js';

// ---------- shapes ----------
/** Rounded rectangle outline, counter-clockwise, centred, as points. */
export function rrect(hx, hy, r, n = 6) {
  const out = []; r = Math.min(r, hx - 1e-3, hy - 1e-3);
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= n; i++) {
    const a = (a0 + i / n) * Math.PI / 2; out.push([sx * (hx - r) + r * Math.cos(a), sy * (hy - r) + r * Math.sin(a)]);
  }
  return out;
}
/** Distance table along a closed outline, to walk dots round it at an even pace. */
export function walker(pts) {
  const p = [...pts, pts[0]], L = [0];
  for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const total = L[L.length - 1];
  const at = (u) => { u = ((u % 1) + 1) % 1 * total; let i = 1; while (i < L.length - 1 && L[i] < u) i++; const k = (u - L[i - 1]) / Math.max(1e-9, L[i] - L[i - 1]); return [lerp(p[i - 1][0], p[i][0], k), lerp(p[i - 1][1], p[i][1], k), Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0])]; };
  return { total, at };
}
const shape = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
const CORE = { cx: 0.58, hx: 0.56, hy: 1.0, t: 0.3, d: 0.36 }; // each loop: middle, half size, strip thickness, half depth
const COIL = { a: 0.35, b: 0.41, h: 0.64 };                    // the hole the core legs pass through, half height
export const LAYERS = { inner: [0, 0.085], high: [0.11, 0.32], outer: [0.345, 0.43] };
const ringPts = (o) => rrect(COIL.a + o, COIL.b + o, 0.06 + o);
const coilBand = (o0, o1, h) => {
  const s = shape(ringPts(o1)); s.holes.push(new THREE.Path(ringPts(o0).map(([x, y]) => new THREE.Vector2(x, y))));
  return new THREE.ExtrudeGeometry(s, { depth: 2 * h, bevelEnabled: false }).translate(0, 0, -h).rotateX(Math.PI / 2);
};
/** Top or bottom half of a core loop: the strip is cut into two Cs so it can be laced through the coil. */
function halfLoop(top) {
  const o = rrect(CORE.hx, CORE.hy, 0.3, 8), i = rrect(CORE.hx - CORE.t, CORE.hy - CORE.t, 0.07, 5), s = top ? 1 : -1;
  const pick = (a) => { return a.filter(([, y]) => y * s > 0); };
  // outline: along the outside, step in at the cut, back along the inside
  const oo = pick(o), ii = pick(i);
  const pts = top ? [[CORE.hx, 0.004], ...oo, [-CORE.hx, 0.004], [-(CORE.hx - CORE.t), 0.004], ...ii.slice().reverse(), [CORE.hx - CORE.t, 0.004]]
    : [[-CORE.hx, -0.004], ...oo, [CORE.hx, -0.004], [CORE.hx - CORE.t, -0.004], ...ii.slice().reverse(), [-(CORE.hx - CORE.t), -0.004]];
  const g = new THREE.ExtrudeGeometry(shape(pts), { depth: 2 * CORE.d, bevelEnabled: false }).translate(0, 0, -CORE.d);
  // the strip's layers, inked on both faces
  const lam = [];
  for (let k = 1; k < 9; k++) {
    const u = k / 9, r = rrect(CORE.hx - CORE.t * u, CORE.hy - CORE.t * u, lerp(0.3, 0.07, u), 8).filter(([, y]) => y * s > 0);
    const line = top ? [[CORE.hx - CORE.t * u, 0], ...r, [-(CORE.hx - CORE.t * u), 0]] : [[-(CORE.hx - CORE.t * u), 0], ...r, [CORE.hx - CORE.t * u, 0]];
    for (const z of [CORE.d + 0.004, -CORE.d - 0.004]) for (let j = 1; j < line.length; j++) lam.push(V(line[j - 1][0], line[j - 1][1], z), V(line[j][0], line[j][1], z));
  }
  return { g, lam };
}

export function buildCan() {
  const root = new THREE.Group();
  // the front right quarter of the coil comes away: keep x < cx or z < cz (world planes, set in pose)
  const px = new THREE.Plane(V(-1, 0, 0), 9), pz = new THREE.Plane(V(0, 0, -1), 9), clip = [px, pz];
  const cutF = (f) => { f.fill.clipIntersection = f.line.clipIntersection = f.outline.clipIntersection = true; return f; };
  const F = {
    tank: family(PALETTE.steel, { side: THREE.DoubleSide }), lid: family(PALETTE.valve), hv: family(PALETTE.ceramic), lidHv: family(PALETTE.ceramic), stud: family(PALETTE.dark),
    core: family('#cbd3de'),
    inner: cutF(family(PALETTE.alloy, { clip, side: THREE.DoubleSide })), high: cutF(family(PALETTE.copper, { clip, side: THREE.DoubleSide })), outer: cutF(family(PALETTE.alloy, { clip, side: THREE.DoubleSide })),
    frame: family(PALETTE.dark), lead: family(PALETTE.copper),
  };

  // ---------- tank, lid, bushings ----------
  const R = 1.34, H0 = -1.55, H1 = 1.55;
  const tank = new THREE.Group(), lid = new THREE.Group(); root.add(tank, lid);
  tank.add(part(latheY([[0, H0], [R - 0.05, H0], [R, H0 + 0.05], [R, H1 - 0.05], [R + 0.05, H1 - 0.05], [R + 0.05, H1], [R - 0.03, H1], [R - 0.03, H0 + 0.05], [0, H0 + 0.05]], 64), F.tank, { edges: 35 }));
  tank.add(batch([box(0.5, 0.22, 0.34, 0, 0.95, -R - 0.12), box(0.5, 0.22, 0.34, 0, -0.95, -R - 0.12), box(0.12, 0.3, 0.16, R + 0.05, 1.1, 0), box(0.12, 0.3, 0.16, -R - 0.05, 1.1, 0)], F.tank));
  // three low-voltage bushings on the front: hot, neutral, hot
  const LV = [-0.42, 0, 0.42].map((a) => { const s = Math.sin(a), c = Math.cos(a); return { a, p: V(s * (R + 0.42), 0.98, c * (R + 0.42)), q: V(s * (R - 0.1), 0.98, c * (R - 0.1)) }; });
  tank.add(batch(LV.map(({ a }) => latheY([[0, 0], [0.1, 0], [0.1, 0.06], [0.07, 0.07], [0.09, 0.12], [0.07, 0.14], [0.085, 0.19], [0.06, 0.21], [0, 0.21]], 20).rotateX(Math.PI / 2).translate(0, 0.98, R).rotateY(a)), F.hv, { edges: 40 }));
  tank.add(batch(LV.map(({ a }) => box(0.075, 0.13, 0.22, 0, 0.98, R + 0.31).rotateY(a)), F.stud));
  // rating, as crews stencil it on the can: 25 kVA
  lid.add(part(latheY([[0, H1 + 0.1], [R - 0.05, H1 - 0.02], [R + 0.08, H1 - 0.02], [R + 0.08, H1 + 0.06], [R - 0.1, H1 + 0.1], [0.35, H1 + 0.27], [0, H1 + 0.28]], 64), F.lid, { edges: 35 }));
  const shed = [[0, 0], [0.2, 0], [0.2, 0.1]]; for (let i = 0; i < 5; i++) { const y = 0.14 + i * 0.17; shed.push([0.13, y], [0.25 - i * 0.012, y + 0.05], [0.13, y + 0.1]); } shed.push([0.1, 1.02], [0.1, 1.1], [0, 1.1]);
  lid.add(part(latheY(shed, 28).translate(0, H1 + 0.22, 0), F.lidHv, { edges: 40 }), part(cyl(0.045, 0.045, 0.24, 0, H1 + 1.42, 0, 12), F.lidHv));
  const TOP = V(0, H1 + 1.52, 0);

  // ---------- core: two wound loops, each in two halves ----------
  const loops = [];
  for (const sx of [-1, 1]) for (const top of [true, false]) {
    const g = new THREE.Group(), { g: geo, lam } = halfLoop(top);
    g.add(part(geo, F.core, { edges: 30 }), inkLines(lam, { opacity: 0.3 }));
    g.position.x = sx * CORE.cx; root.add(g); loops.push({ g, sx, top });
  }
  // clamps that hang the works in the tank
  const frame = new THREE.Group(); root.add(frame);
  frame.add(batch([box(2.2, 0.14, 0.06, 0, 1.09, 0.3), box(2.2, 0.14, 0.06, 0, 1.09, -0.3), box(2.2, 0.14, 0.06, 0, -1.09, 0.3), box(2.2, 0.14, 0.06, 0, -1.09, -0.3)], F.frame));

  // ---------- coil: low, high, low ----------
  const layer = {};
  const mk = (key, fam, h) => { const [o0, o1] = LAYERS[key], g = new THREE.Group(); g.add(part(coilBand(o0, o1, h), fam, { edges: 40 })); root.add(g); layer[key] = g; return g; };
  mk('inner', F.inner, COIL.h); mk('high', F.high, COIL.h - 0.05); mk('outer', F.outer, COIL.h);
  // the high-voltage wire: rings of ink round the copper
  { const o = LAYERS.high[1] + 0.003, r = ringPts(o), pts = [], n = 44, h = COIL.h - 0.05; for (let k = 1; k < n; k++) { const y = -h + 2 * h * k / n; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; pts.push(V(a[0], y, a[1]), V(b[0], y, b[1])); } }
    const l = inkLines(pts, { opacity: 0.42, clip }); l.material.clipIntersection = true; layer.high.add(l); F.highLine = l.material; }
  // cut faces: sheet edges for the low-voltage layers, wire ends for the high-voltage one
  const caps = {};
  for (const key of ['inner', 'high', 'outer']) {
    const g = new THREE.Group(); const [o0, o1] = LAYERS[key], h = key === 'high' ? COIL.h - 0.05 : COIL.h, w = o1 - o0;
    const paper = new THREE.MeshBasicMaterial({ color: key === 'high' ? '#fbf3e8' : '#ffffff', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const wire = new THREE.MeshBasicMaterial({ color: key === 'high' ? PALETTE.copper : PALETTE.dark, side: THREE.DoubleSide });
    const face = new THREE.Group(); face.add(new THREE.Mesh(new THREE.PlaneGeometry(w, 2 * h), paper));
    const bits = [], ol = [];
    if (key === 'high') { const nc = 6, nr = 34, r = Math.min(w / nc, 2 * h / nr) * 0.43; for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) { const x = -w / 2 + (i + 0.5) * w / nc, y = -h + (j + 0.5) * 2 * h / nr; bits.push(new THREE.CircleGeometry(r, 10).translate(x, y, 0.002)); for (let q = 0; q < 10; q++) { const a = q / 10 * TAU, b = (q + 1) / 10 * TAU; ol.push(V(x + r * Math.cos(a), y + r * Math.sin(a), 0.003), V(x + r * Math.cos(b), y + r * Math.sin(b), 0.003)); } } }
    else for (let i = 0; i < 3; i++) { const x = -w / 2 + (i + 0.5) * w / 3; bits.push(new THREE.PlaneGeometry(w / 3 * 0.55, 2 * h * 0.97).translate(x, 0, 0.002)); for (const s of [-1, 1]) ol.push(V(x + s * w / 3 * 0.275, -h * 0.97, 0.003), V(x + s * w / 3 * 0.275, h * 0.97, 0.003)); }
    for (const [a, b, c, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) ol.push(V(a * w / 2, b * h, 0.003), V(c * w / 2, d * h, 0.003));
    const gm = new THREE.BufferGeometry(); { const pos = []; for (const b of bits) pos.push(...b.toNonIndexed().attributes.position.array); gm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); }
    face.add(new THREE.Mesh(gm, wire), inkLines(ol, { opacity: 0.85 }));
    const f2 = face.clone(); face.position.set(COIL.a + (o0 + o1) / 2, 0, 0.004); f2.rotation.y = Math.PI / 2; f2.position.set(0.004, 0, COIL.b + (o0 + o1) / 2);
    g.add(face, f2); layer[key].add(g); caps[key] = { g, wire, base: new THREE.Color(wire.color) };
  }
  // leads: thin wire up to the lid, broad straps to the front bushings
  const leads = new THREE.Group(); root.add(leads);
  const tube = (pts, r) => merge([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, r, 10), new THREE.SphereGeometry(r, 10, 8).translate(pts[pts.length - 1].x, pts[pts.length - 1].y, pts[pts.length - 1].z)]);
  leads.add(batch([tube([V(0, 0.6, -0.66), V(0, 1.15, -0.7), V(0, 1.38, -0.35), V(0, 1.72, 0)], 0.026)], F.lead, { edges: 0 }));
  leads.add(batch([tube([V(-0.3, 0.6, 0.8), V(-0.36, 0.85, 0.95), LV[0].q], 0.05), tube([V(0, 0.6, 0.82), V(0, 0.85, 1.0), LV[1].q], 0.05), tube([V(0.3, 0.6, 0.8), V(0.36, 0.85, 0.95), LV[2].q], 0.05)], F.inner2 = family(PALETTE.dark), { edges: 0 }));

  // ---------- the field: arrows that grow, shrink and turn round with it ----------
  const loopWalk = walker(rrect(CORE.hx - CORE.t / 2, CORE.hy - CORE.t / 2, 0.18, 6)), arrows = [];
  const aMat = new THREE.MeshBasicMaterial({ color: HUES.ochre }), aLine = new THREE.LineBasicMaterial({ color: '#7a4d00' });
  const cone = new THREE.ConeGeometry(0.075, 0.2, 14).rotateZ(-Math.PI / 2), coneE = new THREE.EdgesGeometry(cone, 40);
  const field = new THREE.Group(); root.add(field);
  for (const sx of [-1, 1]) for (let i = 0; i < 16; i++) {
    const [x, y, a] = loopWalk.at((i + 0.5) / 16), g = new THREE.Group();
    // up through the middle on both sides, back down the outside
    const rev = sx < 0 ? 0 : Math.PI;
    g.add(new THREE.Mesh(cone, aMat), new THREE.LineSegments(coneE, aLine)); g.position.set(sx * CORE.cx + x, y, CORE.d + 0.045); g.userData = { a: a + rev };
    field.add(g); arrows.push(g);
  }
  // ---------- current: dots that rock back and forth round each winding ----------
  const rnd = mulberry(11);
  const mkDots = (o, n, hex, size, rows, h) => { const w = walker(ringPts(o)), d = dots(n, size, hex); d.seed = Array.from({ length: n }, (_, i) => [((i % (n / rows)) + 0.5 * (Math.floor(i / (n / rows)) % 2)) / (n / rows), -h + 2 * h * (Math.floor(i / (n / rows)) + 0.5) / rows]); d.walk = w; return d; };
  const cur1 = mkDots(LAYERS.high[1] + 0.02, 24 * 11, HUES.red, 4.4, 11, COIL.h - 0.06), cur2 = mkDots(LAYERS.outer[1] + 0.03, 18 * 5, HUES.red, 8, 5, COIL.h - 0.08);
  root.add(cur1.pts, cur2.pts);

  // ---------- pose ----------
  const S = { open: 0, cut: 0, e: 0, xray: 0 };
  const wp = new THREE.Vector3(), ws = new THREE.Vector3(), q = new THREE.Quaternion();
  let push = 0, lastTh = 0;
  function pose(sim, o = {}) {
    Object.assign(S, o);
    const n = sim.now(), st = sim.st;
    const open = ease(S.open), e1 = ease(S.e * 1.9), e2 = ease(S.e * 1.9 - 0.9);
    // tank drops away, lid lifts
    tank.position.y = -3.6 * open; lid.position.y = 1.35 * open + 0.7 * e1; F.tank.setOpacity(1 - 0.0 * open); tank.visible = open < 0.985; { const a = 1 - ease(open * 2.2 - 1.2); F.lid.setOpacity(a); F.lidHv.setOpacity(a); lid.visible = a > 0.01; }
    leads.visible = S.e < 0.03 && open > 0.02; frame.visible = S.e < 0.5; frame.position.y = 0; F.frame.setOpacity(1 - e1);
    // core halves slide out, then the layers part
    for (const l of loops) { l.g.position.y = (l.top ? 1 : -1) * 0.95 * e1; l.g.position.x = l.sx * (CORE.cx + 0.5 * e1); }
    layer.outer.position.x = -1.55 * e2; layer.inner.position.x = 1.45 * e2; layer.high.position.x = 0;
    // the hum: the steel really stretches about a hundred thousandth; drawn far larger, only when asked
    const hum = 1 + 0.022 * (S.hum || 0) * n.flux * n.flux; for (const l of loops) l.g.scale.set(1, hum, 1);
    // cut quarter
    root.getWorldPosition(wp); root.getWorldScale(ws);
    const c = ease(S.cut) * (1 - e1), off = lerp(1.1, 0, c) * ws.x; px.constant = wp.x + off; pz.constant = wp.z + off;
    if (c < 0.002) { px.constant = 1e4; pz.constant = 1e4; }
    for (const k in caps) caps[k].g.visible = c > 0.985;
    // colour: ochre for the field in the steel, red for the push in the coils
    const f = Math.abs(n.flux), show = S.field ?? 0, v1 = (S.volt1 ?? 0) * Math.abs(n.vin), v2 = (S.volt2 ?? 0) * Math.min(1, Math.abs(n.vout));
    F.core.tint(HUES.ochre, 0.55 * f * show);
    F.high.tint(HUES.red, 0.55 * v1); F.inner.tint(HUES.red, 0.6 * v2); F.outer.tint(HUES.red, 0.6 * v2);
    for (const k of ['inner', 'outer']) caps[k].wire.color.copy(caps[k].base).lerp(new THREE.Color(HUES.red), 0.85 * v2); caps.high.wire.color.copy(caps.high.base).lerp(new THREE.Color(HUES.red), 0.7 * v1);
    F.outer.setOpacity(1 - 0.93 * S.xray); F.highLine.opacity = 0.42;
    // arrows
    field.visible = show > 0.02 && S.e < 0.02 && open > 0.3;
    for (const g of arrows) { const m = clamp(Math.abs(n.flux) * 1.05) * show; g.visible = m > 0.05; g.scale.setScalar(0.35 + 0.95 * m); g.rotation.z = g.userData.a + (n.flux < 0 ? Math.PI : 0); }
    // dots rock with the current (steady current just runs one way)
    if (st.dc) push += 0.09 * Math.max(0, st.psi - lastTh); lastTh = st.dc ? st.psi : 0;
    const s1 = st.dc ? push : 0.05 * Math.sin(st.theta), s2 = st.dc ? 0 : -0.075 * Math.sin(st.theta);
    const put = (d, sh, a) => { d.pts.visible = a > 0.02; d.mat.opacity = a; d.mat.size = d.base * (o.dpr || 1) * (S.dotK || 1); if (a <= 0.02) return; for (let i = 0; i < d.n; i++) { const [x, z] = d.walk.at(d.seed[i][0] + sh); const hid = c > 0.5 && x > -0.01 && z > -0.01; d.pos[i * 3] = hid ? 0 : x; d.pos[i * 3 + 1] = hid ? -99 : d.seed[i][1]; d.pos[i * 3 + 2] = hid ? 0 : z; } d.done(); };
    const base = (1 - ease(S.e * 6)) * open;
    put(cur1, s1, (S.volt1 ?? 0) * base * (S.xray > 0.3 ? 1 : 0)); put(cur2, s2, (S.volt2 ?? 0) * base * clamp(st.load * 1.6) * (st.dc ? clamp(Math.abs(n.vout) * 1.4) : 1) * (1 - S.xray));
  }
  const L = (x, y, z, par) => () => { const v = V(x, y, z); if (par) { v.multiply(par.scale).add(par.position); } return root.localToWorld(v); };
  const anchors = {
    canHV: L(0, H1 + 1.1, 0.12, lid), canLid: L(0.7, H1 + 0.2, 0.6, lid), canTank: L(-0.8, 0.1, 1.06, tank), canLV: L(LV[2].p.x, 0.98, LV[2].p.z, tank),
    coreR: L(0.4, 0.85, CORE.d, loops[2].g), coreL: L(-0.42, 0.85, CORE.d, loops[0].g), coreOut: L(0.41, -0.2, CORE.d, loops[3].g),
    hvCoil: L(-0.3, 0.25, COIL.b + 0.32, layer.high), lvOuter: L(-0.42, -0.2, COIL.b + 0.42, layer.outer), lvInner: L(0.0, 0.3, COIL.b + 0.08, layer.inner),
    capIn: L(0.01, 0.42, COIL.b + 0.045), capHigh: L(0.01, 0.1, COIL.b + 0.22), capOut: L(0.01, -0.25, COIL.b + 0.39), capHighW: L(COIL.a + 0.21, 0.0, 0.01), capOutW: L(COIL.a + 0.39, -0.35, 0.01),
    coreTopR: L(0.2, 0.9, CORE.d, loops[2].g), coreBotL: L(-0.2, -0.9, CORE.d, loops[1].g), mid: L(0, 0, 0),
    legMid: L(-0.43, -0.45, CORE.d, loops[1].g),
  };
  return { root, pose, anchors, F, S, TOP, LV, parts: { tank, lid, layer, loops } };
}
