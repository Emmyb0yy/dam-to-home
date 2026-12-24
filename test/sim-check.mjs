// Checks the numbers behind the drawing: node test/sim-check.mjs
import { createSim, FACTS, TAU } from '../js/sim.js';
import { STOPS, CHAPTERS, TOUR, LABELS } from '../js/director.js';
import { buildCan, LAYERS } from '../js/can.js';
let bad = 0; const ok = (n, c, d = '') => { console.log(`${c ? 'ok  ' : 'FAIL'} ${n} ${d}`); if (!c) bad++; };
const near = (a, b, e) => Math.abs(a - b) <= e;
ok('7,200 to 240 is 30 to 1', FACTS.vIn / FACTS.vOut === FACTS.ratio);
ok('100 poles at 72 rpm give 60 Hz', near(FACTS.poles * FACTS.rpm / 120, FACTS.hz, 1e-9));
const s = createSim({ demand: 1 }); s.setSlow(240, true); for (let i = 0; i < 600; i++) s.step(1 / 60);
ok('full load is 104 A out', near(s.ampsOut(), 104.17, 0.1), s.ampsOut().toFixed(2)); ok('and about 30 times less going in', near(s.ampsOut() / s.ampsIn(), 30, 0.1), (s.ampsOut() / s.ampsIn()).toFixed(2));
// Faraday: volts out follow how fast the field changes, not how big it is
let worst = 0; for (let i = 0; i < 400; i++) { const a = s.now(), th = s.st.theta; s.step(1 / 600); const b = s.now(); worst = Math.max(worst, Math.abs((b.flux - a.flux) / (s.st.theta - th) - (a.vout + b.vout) / 2)); }
ok('volts out = rate of change of the field', worst < 1e-3, worst.toExponential(1));
ok('field peaks when the volts cross zero', (() => { const q = createSim(); q.st.theta = TAU / 4; const n = q.now(); return near(n.flux, 1, 1e-9) && near(n.vout, 0, 1e-9); })());
const f0 = s.now().flux; s.setDC(true); ok('no jump in the field at the switch', near(s.now().flux, f0, 1e-9)); for (let i = 0; i < 360; i++) s.step(1 / 60);
ok('steady current: field stands still, no volts out', s.now().flux > 0.9 && Math.abs(s.now().vout) < 0.01 && s.ampsOut() === 0, s.now().vout.toExponential(1)); ok('and the lamp is out', s.st.lamp < 0.01);
const f1 = s.now().flux; s.setDC(false); ok('no jump switching back', near(s.now().flux, f1, 1e-6)); for (let i = 0; i < 120; i++) s.step(1 / 60); ok('lamp back on', s.st.lamp > 0.99);
ok('the coils never touch', LAYERS.inner[1] < LAYERS.high[0] && LAYERS.high[1] < LAYERS.outer[0]);
const can = buildCan(); can.root.updateMatrixWorld(true); s.st.theta = TAU / 4; can.pose(s, { open: 1, field: 1 });
const all = Object.values(CHAPTERS); ok('every label has words', all.every((c) => (c.labels || []).every((k) => LABELS[k])));
ok('film stops exist, in order', TOUR.every(([t, id], i) => (id === 'end' || CHAPTERS[id]) && (!i || t > TOUR[i - 1][0]))); ok('short enough for X (140 s)', TOUR[TOUR.length - 1][0] <= 140, TOUR[TOUR.length - 1][0] + ' s');
ok('no em dashes', !/\u2014/.test(JSON.stringify([CHAPTERS, LABELS, STOPS])));
console.log(bad ? `${bad} FAILED` : 'all checks pass'); process.exit(bad ? 1 : 0);
