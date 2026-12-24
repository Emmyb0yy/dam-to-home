// The page: the numbers, the director, the 3D scene and the overlay,
// wired to the pointer, the keyboard and the clock.
import { THREE } from './look.js';
import { createSim } from './sim.js';
import { createScene, poseScene } from './scene.js';
import { createDirector, labelItems, CHAPTERS, BUTTONS, TOUR, DC_ON, DC_OFF } from './director.js';
import { paint, paintPaper, layout, hitTest } from './overlay.js';
import { createPlayer } from './audio.js';

const $ = (id) => document.getElementById(id);
const paperC = $('paper'), glC = $('gl'), uiC = $('ui'), note = $('note');

// ---------- renderer, with a WebGL 1 fallback ----------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: glC, antialias: true, alpha: true });
} catch (e) {
  try { renderer = new THREE.WebGL1Renderer({ canvas: glC, antialias: true, alpha: true }); }
  catch (e2) { note.textContent = 'This drawing needs WebGL. Turn on hardware acceleration, or open it in Chrome, Safari or Firefox.'; throw e2; }
}
renderer.setClearColor(0x000000, 0);
renderer.localClippingEnabled = true;

const S = createScene();
const sim = createSim({ demand: 0.6 });
const dir = createDirector({ sim });
const player = createPlayer();

const ui = {
  labelsOn: true, soundOn: false, touring: true, tourT: 0, lastChapter: 'second', labelAlpha: 0,
};
let L, dpr = 1, hits = {};

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = innerWidth, H = innerHeight;
  for (const c of [paperC, uiC]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  L = layout(W, H); dir.D.portrait = L.portrait;
  const pc = paperC.getContext('2d'); pc.setTransform(dpr, 0, 0, dpr, 0, 0); paintPaper(pc, W, H);
}
addEventListener('resize', resize);
resize();

// ---------- the film ----------
function startTour() {
  ui.touring = true; ui.tourT = 0; ui.tourStep = 0; sim.setDC(false); sim.setDemand(0.6); sim.st.playing = true;
}
function stopTour() { ui.touring = false; }
function tourTick(dt) {
  if (!ui.touring) return;
  if (sim.st.playing) ui.tourT += dt;
  const t = ui.tourT;
  if (t > 15.6 && t < 17.2) sim.setDemand(0.6 + 0.35 * (t - 15.6) / 1.6);
  sim.setDC(t > DC_ON && t < DC_OFF);
  while (ui.tourStep < TOUR.length && t >= TOUR[ui.tourStep][0]) {
    const [, id, dur] = TOUR[ui.tourStep]; ui.tourStep++;
    if (id === 'end') { ui.touring = false; break; }
    dir.go(id, { dur: ui.tourStep === 1 ? 1.2 : dur });
  }
}

// ---------- actions ----------
function goChapter(id) { stopTour(); if (['first', 'field', 'second'].includes(id)) ui.lastChapter = id; dir.go(id); }
const isApart = () => (dir.D.userApart ?? (CHAPTERS[dir.D.id].look?.can?.e ?? 0)) > 0.5;
function act(key) {
  if (!key) return;
  if (key === 'tour') { ui.touring ? stopTour() : startTour(); return; }
  if (key === 'play') { sim.st.playing = !sim.st.playing; return; }
  if (key === 'tg:sound') { ui.soundOn = !ui.soundOn; player.enable(ui.soundOn); return; }
  if (key === 'tg:labels') { ui.labelsOn = !ui.labelsOn; return; }
  stopTour();
  if (key.startsWith('ch:')) goChapter(key.slice(3));
  else if (key.startsWith('speed:')) sim.setSlow(+key.slice(6));
  else if (key === 'tg:dc') { const on = !sim.st.dc; sim.setDC(on); if (on && !['dc', 'field', 'second', 'first'].includes(dir.D.id)) dir.go('dc'); }
  else if (key === 'tg:apart') { if (isApart()) { dir.go(ui.lastChapter); } else dir.go('apart'); }
}

// ---------- pointer ----------
let drag = null;
uiC.addEventListener('pointerdown', (e) => {
  const x = e.offsetX, y = e.offsetY;
  const k = hitTest(hits, x, y);
  uiC.setPointerCapture(e.pointerId);
  if (k === 'demand') { stopTour(); drag = { kind: 'demand' }; setDemandAt(x); return; }
  if (k) { act(k); return; }
  drag = { kind: 'orbit', x, y, az: dir.D.orbit.az, el: dir.D.orbit.el };
  uiC.classList.add('drag');
});
uiC.addEventListener('pointermove', (e) => {
  const x = e.offsetX, y = e.offsetY;
  if (!drag) { uiC.classList.toggle('btn', !!hitTest(hits, x, y)); return; }
  if (drag.kind === 'demand') setDemandAt(x);
  else {
    if (Math.abs(x - drag.x) + Math.abs(y - drag.y) > 4) stopTour();
    dir.D.orbit.az = drag.az - (x - drag.x) * 0.3;
    dir.D.orbit.el = Math.max(-60, Math.min(60, drag.el + (y - drag.y) * 0.25));
  }
});
const endDrag = () => { drag = null; uiC.classList.remove('drag'); };
uiC.addEventListener('pointerup', endDrag);
uiC.addEventListener('pointercancel', endDrag);
uiC.addEventListener('wheel', (e) => {
  e.preventDefault(); stopTour();
  dir.D.orbit.zoom = Math.max(-1.2, Math.min(1.6, dir.D.orbit.zoom + e.deltaY * 0.0012));
}, { passive: false });
function setDemandAt(x) {
  const tr = hits.demand && hits.demand.track; if (!tr) return;
  sim.setDemand((x - tr.x) / tr.w);
}
addEventListener('keydown', (e) => {
  if (e.key === ' ') { e.preventDefault(); act('play'); }
  else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const i = Math.max(0, BUTTONS.indexOf(dir.D.id));
    const j = (i + (e.key === 'ArrowRight' ? 1 : -1) + BUTTONS.length) % BUTTONS.length;
    goChapter(BUTTONS[j]);
  } else if (e.key === 'f' || e.key === 'F') act('tour');
  else if (e.key === 'd' || e.key === 'D') act('tg:dc');
  else if (e.key === 'a' || e.key === 'A') act('tg:apart');
  else if (e.key === 'l' || e.key === 'L') act('tg:labels');
});

// ---------- loop ----------
const ctx = uiC.getContext('2d');
let last = performance.now(), first = true;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  tourTick(dt);
  sim.step(dt);
  dir.update(sim.st.playing || !ui.touring ? dt : 0);
  const W = L.W, H = L.H;
  S.camera.fov = L.portrait ? 40 : 30;
  const ch = CHAPTERS[dir.D.id];
  dir.aim(S.camera, W, H, L.centre[0], L.centre[1], L.portrait ? (dir.D.fit = (dir.D.fit ?? 1) + ((ch.pd ?? 1.15) - (dir.D.fit ?? 1)) * (1 - Math.exp(-dt * 2))) : 1);
  const fovK = 2 * Math.tan(S.camera.fov * Math.PI / 360);
  poseScene(S, sim, dir, { dpr, outlinePx: 1.35 * fovK / H });
  renderer.render(S.scene, S.camera);
  player.update(sim, dir);

  const want = dir.D.k > 0.75 && dir.D.t > 0.4 ? 1 : 0;
  ui.labelAlpha += (want - ui.labelAlpha) * (1 - Math.exp(-dt * (want ? 4 : 14)));
  if (dir.D.t < 0.35) ui.labelAlpha = 0;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  hits = paint(ctx, L, {
    sim, at: dir.D.at, chapterId: dir.D.id, typing: dir.D.t, labels: labelItems(S.world, ch.labels || [], S.camera, W, H),
    labelAlpha: ui.labelAlpha, labelsOn: ui.labelsOn, touring: ui.touring, apart: isApart(), soundOn: ui.soundOn,
  });
  if (first) { first = false; note.remove(); }
  requestAnimationFrame(frame);
}
startTour();
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(frame));
