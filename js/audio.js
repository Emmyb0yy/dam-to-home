// The sound. A very quiet bed of long low notes, and on top of it only what the
// picture is doing: drops in the pipe, magnets passing, the transformer's hum, the
// switch. No wind, no rush, no swooshes, no recordings.
// The hum is the real one: the steel stretches twice a cycle, so it sings at 120 Hz
// and its multiples. It stops dead when the current turns steady.
import { clamp, TAU, FACTS } from './sim.js';

const HUM = { step: 0.42, lines: 0.12, street: 0.2, inside: 0.55, first: 0.62, field: 0.75, second: 0.7, dc: 0.75, hum: 1, apart: 0.0, home: 0.1, outro: 0.05 };
/** How loud each voice should be now. One rule for the page and the film. */
export function levels(sim, dir) {
  const st = sim.st, id = dir.D.id, f = sim.now().flux, lk = dir.look();
  return { hum: (HUM[id] ?? 0) * (st.dc || !st.playing ? 0 : st.slow > 100 ? 0.45 + 0.55 * f * f : 0.75), gen: lk.gen * (st.playing ? 1 : 0), water: lk.water * (st.playing ? 0.4 + 0.6 * st.load : 0), wheel: st.wheel, theta: st.theta, psi: sim.histNow(), dc: st.dc };
}
export const HARM = [[120, 1], [240, 0.6], [360, 0.34], [480, 0.2], [600, 0.07]];

const hz = (n) => 440 * Math.pow(2, (n - 69) / 12), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
/** The film's soundtrack, worked out sample by sample from the film's own frames. */
export function synth({ frames, fps, clicks = [], marks, sr = 48000 }) {
  const end = frames.length / fps, n = Math.ceil(end * sr), L = new Float32Array(n), R = new Float32Array(n);
  let seed = 77; const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const M = marks; // chapter start times, and the switch
  // ---------- bed ----------
  const PAD = [[0, [45, 52, 60]], [M.wheel, [41, 48, 57]], [M.gen, [43, 50, 59]], [M.step, [45, 52, 64]], [M.lines, [48, 55, 64]], [M.street, [41, 53, 60]], [M.first, [45, 52, 60]], [M.second, [43, 50, 59]], [M.off, [41, 53, 57]], [M.apart, [48, 55, 64]], [M.home, [41, 53, 60, 65]], [M.outro + 2, [48, 55, 64, 67]]];
  const bed = (t) => smooth(0, 2, t) * (1 - 0.97 * smooth(M.on - 0.4, M.on + 0.1, t) * (1 - smooth(M.off, M.off + 1.5, t))) * (1 - 0.35 * smooth(M.inside, M.first, t) * (1 - smooth(M.apart, M.apart + 1, t)));
  PAD.forEach(([from, notes], k) => { const to = PAD[k + 1] ? PAD[k + 1][0] : end + 9, a = Math.max(0, Math.floor((from - 1.5) * sr)), b = Math.min(n, Math.floor((to + 1.8) * sr));
    notes.forEach((m, j) => { const f = hz(m), g = 0.011 / (1 + 0.25 * j); let p = 0.1 * j, q = 0.3 * j; for (let i = a; i < b; i++) { const t = i / sr, e = smooth(from - 1.5, from + 1.5, t) * (1 - smooth(to - 1.5, to + 1.5, t)) * bed(t); p += f / sr; q += f * 1.0016 / sr; if (e < 1e-5) continue; const x = Math.sin(TAU * p) + 0.18 * Math.sin(TAU * 2 * p), y = Math.sin(TAU * q) + 0.18 * Math.sin(TAU * 2 * q); L[i] += g * e * (0.75 * x + 0.35 * y); R[i] += g * e * (0.75 * y + 0.35 * x); } }); });
  // ---------- small voices ----------
  const put = (t0, len, pan, fn) => { const k0 = Math.floor(t0 * sr), a = Math.cos(pan * 1.5708) * 1.2, b = Math.sin(pan * 1.5708) * 1.2; for (let i = 0; i < len * sr; i++) { const k = k0 + i; if (k < 0) continue; if (k >= n) break; const x = fn(i / sr); L[k] += x * a; R[k] += x * b; } };
  const drop = (t0, f0, f1, d, g, pan = 0.5) => { let p = 0; put(t0, d * 6, pan, (t) => { p += (f1 + (f0 - f1) * Math.exp(-t / (d * 0.7))) / sr; return Math.sin(TAU * p) * Math.exp(-t / d) * smooth(0, 0.006, t) * g; }); };
  const tok = (t0, f, d, g, pan = 0.5) => put(t0, d * 7, pan, (t) => (Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t / (d * 0.35)) + 0.25 * Math.sin(TAU * f * 5.4 * t) * Math.exp(-t / (d * 0.15))) * Math.exp(-t / d) * smooth(0, 0.002, t) * g);
  const chime = (t0, m, d, g, pan = 0.5) => { const f = hz(m); put(t0, d * 5, pan, (t) => (Math.sin(TAU * f * t) + 0.14 * Math.sin(TAU * f * 2.002 * t) * Math.exp(-t * 4)) * Math.exp(-t / d) * smooth(0, 0.014, t) * g); };
  const clunk = (t0) => { tok(t0, 92, 0.075, 0.30); tok(t0 + 0.004, 410, 0.018, 0.10, 0.42); tok(t0 + 0.055, 640, 0.012, 0.05, 0.58); };
  const at = (t) => frames[Math.min(frames.length - 1, Math.max(0, Math.round(t * fps)))];
  // water: drops in the pipe, more of them the more water runs
  for (let t = 0.6; t < M.gen + 1; ) { const w = Math.max(at(t).water, t < M.water ? 0.18 : 0); if (w > 0.05) drop(t, 190 + 330 * r(), 340 + 520 * r(), 0.03 + 0.05 * r(), (0.012 + 0.022 * r()) * (0.5 + 0.6 * w), 0.15 + 0.7 * r()); t += (0.05 + 0.22 * r()) / Math.max(0.35, w); }
  // follow the frames: a soft knock each quarter turn of the wheel, a tick for every magnet, a touch each time the current flips
  for (let f = 1; f < frames.length; f++) { const a = frames[f - 1], b = frames[f], t = f / fps;
    if (t > M.wheel + 0.5 && t < M.gen + 0.3 && Math.floor(b.wheel / (TAU / 4)) !== Math.floor(a.wheel / (TAU / 4))) tok(t, 74, 0.10, 0.075);
    if (b.gen > 0.3 && Math.floor(b.wheel * FACTS.poles / TAU) !== Math.floor(a.wheel * FACTS.poles / TAU)) { const o = Math.floor(b.wheel * FACTS.poles / TAU) % 2; tok(t, o ? 300 : 236, 0.045, 0.055 * b.gen, o ? 0.66 : 0.34); }
    if (t > M.first + 0.8 && t < M.dc && !b.dc && Math.floor((b.theta + TAU / 4) / (TAU / 2)) !== Math.floor((a.theta + TAU / 4) / (TAU / 2))) tok(t, 156, 0.06, 0.05); }
  // the hum itself, plus the generator's steadier note an octave below
  { const ph = HARM.map(() => 0); let g1 = 0, g2 = 0, p60 = 0, p120 = 0; const k = 1 - Math.exp(-1 / (sr * 0.045)); for (let i = 0; i < n; i++) { const x = i / sr * fps, f0 = Math.min(frames.length - 1, Math.floor(x)), a = frames[f0], b = frames[Math.min(frames.length - 1, f0 + 1)], u = x - f0; g1 += ((a.dc ? 0 : a.hum + (b.hum - a.hum) * u) - g1) * k; g2 += (a.gen + (b.gen - a.gen) * u - g2) * k; let s = 0; if (g1 > 1e-4) HARM.forEach(([f, h], j) => { ph[j] += f / sr; s += Math.sin(TAU * ph[j] + j) * h; }); s *= 0.034 * g1; p60 += 60 / sr; p120 += 180 / sr; s += g2 * 0.02 * (Math.sin(TAU * p60 * 2) + 0.4 * Math.sin(TAU * p120)); L[i] += s; R[i] += s; } }
  // up the stairs, and down again
  [57, 64, 69, 76].forEach((m, i) => chime(M.step + 1.0 + i * 0.2, m, 0.9, 0.034, 0.3 + 0.13 * i)); [72, 64, 57].forEach((m, i) => chime(M.street + 1.3 + i * 0.24, m, 0.9, 0.028, 0.65 - 0.13 * i));
  // the tank comes off
  tok(M.inside + 0.35, 210, 0.09, 0.07); tok(M.inside + 0.8, 150, 0.12, 0.05);
  // the switch: clunk, silence, the lamp's filament ticks as it cools; then clunk, hum, light
  clunk(M.on); tok(M.on + 0.5, 1900, 0.012, 0.022, 0.72); tok(M.on + 1.3, 2150, 0.010, 0.014, 0.72); tok(M.on + 2.7, 1750, 0.010, 0.010, 0.72); clunk(M.off); chime(M.off + 0.22, 76, 1.2, 0.03, 0.7);
  // apart and back together: steel, steel, copper, sheet, sheet
  [[0.9, 330], [1.15, 294], [1.9, 247], [2.4, 392], [2.7, 370]].forEach(([t, f], i) => tok(M.apart + t, f, 0.06, 0.06, 0.3 + 0.1 * i)); [[0.7, 370], [0.95, 392], [1.3, 247], [1.75, 294], [1.95, 330]].forEach(([t, f], i) => tok(M.home + t, f, 0.05, 0.05, 0.7 - 0.1 * i));
  chime(M.home + 3.0, 72, 1.6, 0.036, 0.6); chime(M.home + 3.3, 77, 1.6, 0.03, 0.7);
  [[1.6, 60], [2.2, 64], [2.8, 67], [3.6, 72], [5.2, 76], [6.0, 72]].forEach(([t, m], i) => chime(M.outro + t, m, 1.7, 0.03, 0.35 + 0.3 * (i % 2)));
  for (const c of clicks) tok(c, 1250, 0.006, 0.03);
  // a small room, a fade at each end
  for (const [ch, taps] of [[L, [0.071, 0.113]], [R, [0.083, 0.127]]]) { const dry = ch.slice(); for (const s of taps) { const d = Math.floor(s * sr); let lp = 0; for (let i = d; i < n; i++) { lp += (dry[i - d] - lp) * 0.12; ch[i] += lp * 0.10; } } }
  const lim = (x) => { const a = Math.abs(x); return a < 0.6 ? x : Math.sign(x) * (0.6 + 0.25 * Math.tanh((a - 0.6) / 0.25)); };
  for (let i = 0; i < n; i++) { const t = i / sr, f = 3.9 * smooth(0, 0.5, t) * (1 - smooth(end - 1.4, end - 0.05, t)); L[i] = lim(L[i] * f); R[i] = lim(R[i] * f); }
  return { L, R, sr };
}

/** Live sound for the page, from the same levels. */
export function createPlayer() {
  let ctx = null, N = null, on = false, last = null;
  const start = () => { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A(); const out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
    const osc = (f, g, to) => { const o = ctx.createOscillator(), v = ctx.createGain(); o.frequency.value = f; v.gain.value = g; o.connect(v); v.connect(to); o.start(); };
    const bus = () => { const g = ctx.createGain(); g.gain.value = 0; g.connect(out); return g; }; const hum = bus(), gen = bus(), bed = bus(); HARM.forEach(([f, h]) => osc(f, 0.075 * h, hum)); osc(120, 0.045, gen); osc(180, 0.018, gen); [110, 164.8, 261.6].forEach((f) => { osc(f, 0.010, bed); osc(f * 1.0016, 0.010, bed); }); N = { out, hum, gen, bed }; };
  const tone = (f0, f1, d, g) => { const t = ctx.currentTime, o = ctx.createOscillator(), v = ctx.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + 0.006); v.gain.exponentialRampToValueAtTime(0.0001, t + d * 5); o.connect(v); v.connect(N.out); o.start(t); o.stop(t + d * 5 + 0.05); };
  return {
    enable(v) { on = v; if (v && !ctx) start(); if (!ctx) return; if (v) ctx.resume(); N.out.gain.setTargetAtTime(v ? 1 : 0, ctx.currentTime, 0.08); },
    update(sim, dir) { if (!ctx || !on) return; const l = levels(sim, dir), t = ctx.currentTime; N.hum.gain.setTargetAtTime(l.hum, t, 0.045); N.gen.gain.setTargetAtTime(l.gen, t, 0.1); N.bed.gain.setTargetAtTime(l.dc ? 0 : 1, t, 0.3);
      if (last) { if (l.dc !== last.dc) { tone(140, 70, 0.09, 0.5); tone(520, 380, 0.02, 0.14); } if (l.water > 0.1 && Math.random() < 0.10 * l.water) tone(190 + 330 * Math.random(), 340 + 520 * Math.random(), 0.05, 0.05); if (l.gen > 0.3 && sim.st.slow > 20) { const q = (w) => Math.floor(w * FACTS.poles / TAU); if (q(l.wheel) !== q(last.wheel)) tone(q(l.wheel) % 2 ? 300 : 236, 220, 0.03, 0.10); } }
      last = l; },
  };
}
