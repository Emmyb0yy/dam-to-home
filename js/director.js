// Chapters, camera moves and the film. Each chapter sets where the camera looks,
// how slow the picture runs, what is opened up, and the words.
// Words: plain verbs, real numbers, no em dashes.
import { THREE } from './look.js';
import { clamp, lerp, ease, easeIO } from './sim.js';

// one meaning per colour, everywhere on the page
export const CHAIN = [
  { key: 'water', name: 'Water', hue: '#2f7de1' }, { key: 'spin', name: 'Spin', hue: '#7b8494' },
  { key: 'field', name: 'Field', hue: '#d98e04' }, { key: 'volts', name: 'Volts', hue: '#e5482f' },
];
// the voltage staircase: [name, volts]
export const STOPS = [['Lake', 0], ['Wheel', 0], ['Generator', 15000], ['Step up', 500000], ['Lines', 500000], ['Street', 7200], ['Home', 240]];

export const LABELS = {
  lake: 'Lake', damTop: 'Concrete dam', spill: 'Spillway', hall: 'Power hall', river: 'River', intake: 'Water goes in', pipe: 'Pipe (penstock)', turbine: 'Wheel (turbine)', genHall: 'Generator', tail: 'Water goes out', concrete: 'Solid concrete',
  spiral: 'Spiral case', gateV: 'Gates', blade: 'Blades', wheelShaft: 'Shaft', magnet: 'Magnets', coil: 'Copper coils', statorRing: 'Steel ring', shaftTop: 'Shaft from the wheel',
  lowIn: '15,000 volts in*', highOut: '500,000 volts out', tankS: 'Transformer', fins: 'Cooling fins', towerA: 'Steel tower', insulA: 'Insulators', wireA: 'Bare wire', sub: 'Substation',
  pole: 'Pole', houseA: 'House', drop: 'Three wires to the house', hvWire: '7,200 volt wire', canHV: '7,200 volts in', canLid: 'Lid', canTank: 'Tank, full of oil', canLV: '240 volts out', bulb: 'Lamp', hook: 'Power comes in',
  coreR: 'Steel core', coreL: 'Steel core', coreOut: 'Steel core', legMid: 'Steel core', hvCoil: 'First coil, thin wire', lvOuter: 'Second coil, wide sheet', lvInner: 'Second coil, inner half',
  capIn: 'Second coil', capHigh: 'First coil', capOut: 'Second coil', capHighW: 'First coil', capOutW: 'Second coil', coreTopR: 'Core, top half', coreBotL: 'Core, bottom half',
};

// cam: target, az (degrees from +X toward +Z), el, dist. at: place on the staircase
export const CHAPTERS = {
  dam: { pd: 1.5, pt: [14, 6, 0], btn: 'Dam', at: 0, chain: 0, title: 'Where does <em>electricity</em> come from?', sub: 'Modelled on Grand Coulee Dam, the biggest hydropower producer in the United States',
    cam: { target: [10, 7, -1], az: 33, el: 12, dist: 112 }, slow: 1, labels: ['lake', 'damTop', 'spill', 'hall'], look: { fog: 1.3 } },
  water: { pd: 1.42, pt: [10.5, 5, 0], btn: 'Water', at: 0.5, chain: 0, title: 'It starts with <em>falling water</em>', sub: 'The biggest pipes here are about 40 feet wide and carry up to 35,000 cubic feet a second',
    cam: { target: [9.8, 5.6, 0], az: 82, el: 8, dist: 60 }, slow: 1, labels: ['intake', 'pipe', 'turbine', 'genHall', 'tail'], look: { cut: 1, water: 1, fog: 1.4 } },
  wheel: { pd: 1.15, btn: 'Wheel', at: 1, chain: 1, title: 'The water spins a <em>wheel</em>', sub: 'More demand opens the gates wider. The wheel keeps the same steady speed',
    cam: { target: [18.1, -2.5, -3.2], az: 58, el: -15, dist: 12.5 }, slow: 4, labels: ['spiral', 'gateV', 'blade', 'wheelShaft'], look: { cut: 1, water: 1 } },
  gen: { pd: 1.3, btn: 'Generator', at: 2, chain: 2, title: 'Magnets sweep past <em>copper</em>', sub: 'Each passing magnet pushes on the charge inside the copper. That push is voltage',
    cam: { target: [18.0, 3.0, -2.6], az: 74, el: 36, dist: 13 }, slow: 60, labels: ['shaftTop', 'magnet', 'coil', 'statorRing'], look: { cut: 1, gen: 1 } },
  step: { pd: 1.25, btn: 'Step up', at: 3, chain: 3, title: 'Raised to <em>500,000 volts</em>', sub: 'A transformer makes no power. It trades amps for volts',
    cam: { target: [27.6, 4.6, -2.2], az: 52, el: 7, dist: 19 }, slow: 60, labels: ['lowIn', 'tankS', 'highOut'], look: { cut: 1, beads: 1, water: 0 } },
  lines: { pd: 1.3, btn: 'Lines', at: 4, chain: 3, title: 'High volts, <em>small losses</em>', sub: 'More volts need fewer amps, and fewer amps waste less heat. The US loses about 5% on the way to you',
    cam: { target: [68, 6.8, 0], az: 134, el: 7, dist: 30 }, slow: 60, labels: ['towerA', 'insulA', 'wireA'], look: { beads: 1, fog: 1.6 } },
  street: { pd: 1.02, pt: [101.3, 4.9, 1], btn: 'Street', at: 5, chain: 3, title: 'The grey can on the <em>pole</em>', sub: 'Substations cut the voltage to 7,200. This transformer does the last step',
    cam: { target: [100.9, 5.0, 1.0], az: 118, el: -12, dist: 13 }, slow: 60, labels: ['hvWire', 'canHV', 'canTank', 'canLV'], look: {} },
  inside: { pd: 1.1, at: 5.25, chain: 3, title: 'Now look <em>inside</em>', sub: 'Steel and wire, hanging in a tank of oil. Nothing in here spins',
    cam: { target: [100, 6.2, 0.85], az: 70, el: 14, dist: 4.6 }, slow: 240, labels: ['coreL', 'lvOuter'], look: { fog: 0.75, can: { open: 1 } } },
  first: { pd: 1.18, btn: '01 First coil', num: '01', at: 5.35, chain: 3, title: 'Current flips in the <em>first coil</em>', sub: 'It changes direction 120 times a second, and turns the steel into a magnet that flips with it',
    cam: { target: [100, 6.15, 0.85], az: 112, el: 22, dist: 3.7 }, slow: 240, labels: ['hvCoil', 'coreL', 'coreR'], look: { fog: 0.75, can: { open: 1, xray: 1, volt1: 1, field: 0.75 } } },
  field: { pd: 1.22, btn: '02 Field', num: '02', at: 5.5, chain: 2, title: 'The coils <em>never touch</em>', sub: 'Only the magnetic field in the steel links them. It grows, dies and turns round, over and over',
    cam: { target: [100, 6.13, 0.9], az: 88, el: 4, dist: 3.7 }, slow: 240, labels: ['coreOut', 'capHighW', 'capOutW'], look: { fog: 0.75, can: { open: 1, cut: 1, field: 1, volt1: 0.5 } } },
  second: { pd: 1.3, btn: '03 Second coil', num: '03', at: 5.8, chain: 3, title: '30 turns in, <em>1 turn out</em>', sub: 'The changing field pushes on every turn alike. 7,200 volts / 30 = 240 volts, with 30 times the amps',
    cam: { target: [100.05, 6.12, 0.95], az: 62, el: 22, dist: 2.75 }, slow: 240, labels: ['capIn', 'capHigh', 'capOut'], look: { fog: 0.75, can: { open: 1, cut: 1, field: 0.6, volt1: 0.8, volt2: 1 } } },
  dc: { pd: 1.3, pt: [103, 3.5, 3.4], at: 5.8, chain: 2, title: 'Now send in <em>steady</em> current', sub: 'The field stops changing, so nothing pushes on the second coil. The lamp goes out',
    cam: { target: [102.5, 3.15, 3.4], az: 88, el: 4, dist: 16 }, slow: 240, labels: ['coreL', 'bulb'], look: { fog: 1.6, can: { open: 1, cut: 1, field: 1, volt1: 0.5, volt2: 1 } } },
  hum: { pd: 1.18, at: 5.5, chain: 2, title: 'Flip it again and it <em>hums</em>', sub: 'The field makes the steel stretch by about 1 part in 100,000, 120 times a second. Drawn far bigger here',
    cam: { target: [100, 6.15, 0.9], az: 48, el: -14, dist: 3.8 }, slow: 240, labels: ['legMid', 'coreTopR'], look: { fog: 0.75, can: { open: 1, field: 1, hum: 1 } } },
  apart: { pd: 1.32, at: 5.6, chain: 3, title: 'Taken <em>apart</em>', sub: 'Two steel loops, each cut in half to fit through one coil wound in three layers',
    cam: { target: [100, 6.12, 0.85], az: 78, el: 17, dist: 5.6 }, slow: 240, labels: ['coreTopR', 'coreBotL', 'lvOuter', 'hvCoil', 'lvInner'], look: { fog: 0.75, can: { open: 1, e: 1 } } },
  home: { pd: 1.4, pt: [103.6, 3.3, 4.2], btn: 'Home', at: 6, chain: 3, title: 'And the <em>light</em> comes on', sub: '240 volts across the outer two wires, 120 from either one to the middle',
    cam: { target: [104.1, 2.95, 4.4], az: 82, el: 5, dist: 13.4 }, slow: 60, labels: ['canLV', 'drop', 'bulb'], look: { fog: 1.5 } },
  outro: { pd: 1.7, pt: [72, 3, 1], at: 6, chain: 3, title: 'From a river to a <em>lamp</em>', sub: 'Grand Coulee makes more than 21 billion kilowatt hours a year, enough for about 2 million homes',
    cam: { target: [70, 6, 1], az: 38, el: 16, dist: 82 }, slow: 1, labels: [], look: { beads: 0.7, fog: 2.4 } },
};
export const BUTTONS = ['dam', 'water', 'wheel', 'gen', 'step', 'lines', 'street', 'first', 'field', 'second', 'home'];
// the film: [second, chapter, seconds the camera takes to get there]
export const TOUR = [[0, 'dam', 0.01], [6.2, 'water', 3], [13.2, 'wheel', 2.6], [19.6, 'gen', 2.4], [26.4, 'step', 2.6], [32.0, 'lines', 3.6], [39.2, 'street', 3.4], [45.2, 'inside', 2.4], [50.2, 'first', 1.8],
  [56.4, 'field', 1.8], [63.0, 'second', 2.0], [70.4, 'dc', 2.4], [80.6, 'hum', 2.0], [87.0, 'apart', 1.8], [95.4, 'home', 3.0], [101.0, 'outro', 4.6], [110, 'end']];
export const DC_ON = 73.6, DC_OFF = 80.0;

const D2R = Math.PI / 180;
const camSpec = (c, id) => ({ t: new THREE.Vector3(...c.target), az: c.az, el: c.el, ld: Math.log(c.dist), id });
const CAN0 = { open: 0, cut: 0, e: 0, xray: 0, field: 0, volt1: 0, volt2: 0, hum: 0 };
const LOOK0 = { cut: 0, water: 0, gen: 0, beads: 0, fog: 1 };

export function createDirector({ sim }) {
  const D = {
    id: 'dam', t: 0, from: camSpec(CHAPTERS.dam.cam), to: camSpec(CHAPTERS.dam.cam), k: 1, dur: 1.6, bump: 0,
    orbit: { az: 0, el: 0, zoom: 0 }, look: { ...LOOK0, can: { ...CAN0 } }, at: 0, userApart: null, userOpen: null,
    now: { t: new THREE.Vector3(...CHAPTERS.dam.cam.target), az: CHAPTERS.dam.cam.az, el: CHAPTERS.dam.cam.el, ld: Math.log(CHAPTERS.dam.cam.dist) }, clock: 0,
  };
  function go(id, { dur, keepSpeed = false } = {}) {
    const ch = CHAPTERS[id]; if (!ch) return;
    D.from = { t: D.now.t.clone(), az: D.now.az + D.orbit.az, el: D.now.el + D.orbit.el, ld: D.now.ld + D.orbit.zoom };
    D.orbit = { az: 0, el: 0, zoom: 0 };
    D.to = camSpec(D.portrait && ch.pt ? { ...ch.cam, target: ch.pt } : ch.cam);
    const da = ((D.to.az - D.from.az + 540) % 360) - 180; D.to.az = D.from.az + da;
    // long trips pull back on the way, so the camera travels instead of cutting through things
    const trip = D.from.t.distanceTo(D.to.t), wide = Math.exp(Math.max(D.from.ld, D.to.ld));
    D.bump = clamp(Math.log(1 + trip / (wide * 0.9)) * 0.75, 0, 1.1); D.lift = clamp(trip * 0.10, 0, 5);
    D.k = 0; D.dur = dur ?? clamp(1.4 + trip * 0.03 + Math.abs(D.to.ld - D.from.ld) * 0.5, 1.4, 4);
    D.id = id; D.t = 0; D.userApart = null; D.userOpen = null;
    if (!keepSpeed) sim.setSlow(ch.slow);
  }
  const toward = (o, k, want, f) => { o[k] += (want - o[k]) * f; if (Math.abs(want - o[k]) < 4e-4) o[k] = want; };
  function update(dt) {
    D.clock += dt; D.t += dt; D.k = Math.min(1, D.k + dt / D.dur);
    const e = easeIO(D.k), arc = Math.sin(Math.PI * e);
    D.now.t.lerpVectors(D.from.t, D.to.t, e); D.now.t.y += (D.lift || 0) * arc;
    D.now.az = lerp(D.from.az, D.to.az, e); D.now.el = lerp(D.from.el, D.to.el, e) + 6 * arc * D.bump; D.now.ld = lerp(D.from.ld, D.to.ld, e) + D.bump * arc;
    const L = CHAPTERS[D.id].look || {}, want = { ...LOOK0, ...L }, wc = { ...CAN0, ...(L.can || {}) };
    if (D.userApart !== null) { wc.e = D.userApart; if (D.userApart) wc.open = 1; }
    const f = 1 - Math.exp(-dt * 2.4), slowF = 1 - Math.exp(-dt * 1.7);
    for (const k in LOOK0) toward(D.look, k, want[k], k === 'water' ? f * 1.4 : f);
    for (const k in CAN0) {
      // parts go back in order: the works close up before the tank comes up round them
      let w = wc[k]; if (k === 'open' && !w && D.look.can.e > 0.06) w = 1; if (k === 'e' && w && D.look.can.open < 0.8) w = 0;
      toward(D.look.can, k, w, k === 'e' ? slowF : k === 'open' ? f * 1.1 : f * 1.2);
    }
    toward(D, 'at', CHAPTERS[D.id].at, f);
  }
  const dist = () => Math.exp(D.now.ld + D.orbit.zoom);
  /** Point the camera; cx, cy is where the target should sit on screen. */
  function aim(camera, W, H, cx, cy, distMul = 1) {
    const az = (D.now.az + D.orbit.az + 2.0 * Math.sin(D.clock * 0.24)) * D2R, el = clamp(D.now.el + D.orbit.el, -70, 85) * D2R, d = dist() * distMul, t = D.now.t;
    camera.position.set(t.x + d * Math.cos(el) * Math.cos(az), Math.max(t.y + d * Math.sin(el), D.look.cut > 0.4 ? -20 : 0.4), t.z + d * Math.cos(el) * Math.sin(az));
    camera.lookAt(t); camera.near = Math.max(0.05, d * 0.03); camera.far = d * 7 + 120; camera.aspect = W / H;
    camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H); camera.updateProjectionMatrix();
  }
  return { D, go, update, aim, dist, look: () => D.look, chapter: () => CHAPTERS[D.id] };
}
/** Screen positions of the current labels. */
const tmp = new THREE.Vector3();
export function labelItems(world, keys, camera, W, H) {
  return keys.map((k, i) => { tmp.copy(world.anchors[k]()).project(camera); return { n: i + 1, key: k, name: LABELS[k] || k, x: (tmp.x * 0.5 + 0.5) * W, y: (-tmp.y * 0.5 + 0.5) * H, behind: tmp.z > 1 }; });
}
