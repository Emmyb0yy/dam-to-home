// Frame-exact demo video of the page. It runs the same numbers,
// director, 3D scene and overlay painter as the page, moves a drawn pointer
// that presses the page's own controls, and pipes frames to ffmpeg.
//
//   xvfb-run -a -s "-screen 0 1280x1024x24" node tools/render-video.mjs landscape
//   xvfb-run -a -s "-screen 0 1280x1024x24" node tools/render-video.mjs portrait
//   STILLS=2,10,20 ... writes PNGs at those seconds instead
//
// Needs ffmpeg, plus the dev packages "gl" and "@napi-rs/canvas".
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createCanvas, ImageData } from '@napi-rs/canvas';
import { makeRenderer } from './gl-node.mjs';
import { registerFonts } from './fonts-node.mjs';
import { createSim } from '../js/sim.js';
import { createScene, poseScene } from '../js/scene.js';
import { createDirector, labelItems, CHAPTERS, TOUR, DC_ON, DC_OFF } from '../js/director.js';
import { paint, paintPaper, layout, PAL } from '../js/overlay.js';
import { levels, synth } from '../js/audio.js';


const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORMAT = process.argv[2] || 'landscape';
const FPS = +(process.env.FPS || 30);
const PART = process.env.PART ? process.env.PART.split('/').map(Number) : null; // 1/4 renders the first quarter
const STILLS = process.env.STILLS ? process.env.STILLS.split(',').map(Number) : null;
const OUT = process.env.OUT || path.join(root, 'media');
registerFonts();

const V = FORMAT === 'portrait' ? { W: 1080, H: 1920, LW: 675, LH: 1200 } : { W: 1920, H: 1080, LW: 1600, LH: 900 };
const SC = V.W / V.LW;

// ---------- the pointer's script ----------
// go: a hit key, at t seconds. Presses land just before the film's own chapter times.
const P = (id, go, act) => ({ t: TOUR.find((q) => q[1] === id)[0] - 0.81, go, id, act });
const SCRIPT = [
  P('water', 'ch:water'), P('wheel', 'ch:wheel'),
  { t: 15.0, go: 'demand', drag: [0.6, 0.95], dur: 1.5 },
  P('gen', 'ch:gen'), P('step', 'ch:step'), P('lines', 'ch:lines'), P('street', 'ch:street'), P('inside', 'stage'), P('first', 'ch:first'), P('field', 'ch:field'), P('second', 'ch:second'), P('dc', 'stage'),
  { t: DC_ON - 0.81, go: 'tg:dc', act: (A) => A.sim.setDC(true) }, { t: DC_OFF - 0.81, go: 'tg:dc', act: (A) => A.sim.setDC(false) },
  { t: 80.62, go: 'stage', id: 'hum' }, P('apart', 'tg:apart'), P('home', 'ch:home'), P('outro', 'stage'),
];
const DURATION = TOUR[TOUR.length - 1][0];
const MOVE = 0.75;

const easeIO = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function drawPointer(ctx, x, y, press) {
  ctx.save(); ctx.translate(x, y); ctx.scale(1 - press * 0.12, 1 - press * 0.12);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 19); ctx.lineTo(4.6, 14.8); ctx.lineTo(8, 22); ctx.lineTo(11, 20.6); ctx.lineTo(7.6, 13.6); ctx.lineTo(13.6, 13.4); ctx.closePath();
  ctx.fillStyle = PAL.ink; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
}
function drawRipple(ctx, x, y, age) {
  if (age < 0 || age > 0.5) return;
  const k = age / 0.5;
  ctx.strokeStyle = `rgba(229,72,47,${(1 - k).toFixed(3)})`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, 6 + 22 * k, 0, Math.PI * 2); ctx.stroke();
}

async function main() {
  const L = layout(V.LW, V.LH);
  const { renderer, read } = makeRenderer(V.W, V.H);
  const S = createScene();
  const sim = createSim({ demand: 0.6 });
  const dir = createDirector({ sim });
  dir.D.portrait = L.portrait; dir.go('dam', { dur: 0.01 });
  const A = { dir, sim };

  let frame, ctx, glImg, glCtx;
  const fresh = () => { frame = createCanvas(V.W, V.H); ctx = frame.getContext('2d'); glImg = createCanvas(V.W, V.H); glCtx = glImg.getContext('2d'); }; // a canvas keeps every picture ever drawn on it, so start new ones often
  fresh();

  fs.mkdirSync(OUT, { recursive: true });
  const base = FORMAT === 'portrait' ? 'dam-to-home-ig-portrait-1080x1920' : 'dam-to-home-x-landscape-1920x1080';
  const silent = path.join(OUT, base + (PART ? `.part${PART[0]}` : '.silent') + '.mp4');
  let ff = null;
  if (!STILLS && !process.env.AUDIO) {
    ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${V.W}x${V.H}`, '-r', String(FPS), '-i', '-',
      '-c:v', 'libx264', '-preset', PART ? 'veryfast' : 'slow', '-crf', PART ? '12' : '17', '-threads', '2', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', silent], { stdio: ['pipe', 'inherit', 'inherit'] });
  }
  const total = Math.round(DURATION * FPS), f0 = PART ? Math.floor(total * (PART[0] - 1) / PART[1]) : 0, f1 = PART ? Math.floor(total * PART[0] / PART[1]) : total;
  const stillSet = STILLS ? new Set(STILLS.map((s) => Math.round(s * FPS))) : null;
  const lastStill = STILLS ? Math.max(...stillSet) : f1 - 1;
  const pointer = { x: L.W * 0.62, y: L.H * 0.62 };
  const steps = SCRIPT.map((s) => ({ ...s }));
  const audio = [], clicks = [];
  let hits = {};
  // controls sit still, so a dry paint gives the pointer its targets without drawing the frame
  const sc = createCanvas(64, 64).getContext('2d');
  const dryPaint = (d, la) => paint(sc, L, { sim, at: d.D.at, chapterId: d.D.id, typing: d.D.t, labels: [], labelAlpha: la, labelsOn: true, apart: d.D.id === 'apart', soundOn: true });
  {
    hits = paint(sc, L, { sim, at: 0, chapterId: 'dam', typing: 0, labels: [], labelAlpha: 0, labelsOn: true, apart: false, soundOn: true });
  }
  const t0 = Date.now();
  const dt = 1 / FPS;
  let labelAlpha = 0, fit = FORMAT === 'portrait' ? CHAPTERS.dam.pd ?? 1.15 : 1;

  for (let f = 0; f <= lastStill; f++) {
    const T = f / FPS;
    if (f % 6 === 0) { fresh(); if (globalThis.gc) globalThis.gc(); await new Promise(setImmediate); } // frames live outside the JS heap: let them go
    // ---- pointer ----
    let press = 0, ripple = null;
    for (const st of steps) {
      if (T < st.t) continue;
      if (!st.from) st.from = { ...pointer };
      if (st.finished) continue;
      const target = () => {
        if (st.go === 'demand') { const tr = hits.demand && hits.demand.track; return tr ? { x: tr.x + tr.w * sim.st.demand, y: tr.y } : pointer; }
        if (st.go === 'stage') return { x: L.centre[0] + (L.portrait ? 200 : 330), y: L.centre[1] + (L.portrait ? 190 : 210) };
        const r = hits[st.go]; return r ? { x: r.x + r.w * 0.5, y: r.y + r.h * 0.55 } : pointer;
      };
      const k = Math.min(1, (T - st.t) / MOVE);
      if (k < 1 || (!st.drag && !st.orbit)) {
        const tg = target(), e = easeIO(k);
        pointer.x = st.from.x + (tg.x - st.from.x) * e; pointer.y = st.from.y + (tg.y - st.from.y) * e;
      }
      if (k < 1) continue;
      const a = T - st.t - MOVE;
      if (st.drag || st.orbit) {
        press = a > 0 && a < st.dur + 0.25 ? 1 : 0;
        if (!st.started && a >= 0.05) { st.started = true; clicks.push(T); st.o0 = { ...pointer }; st.az0 = dir.D.orbit.az; st.el0 = dir.D.orbit.el; }
        const p = easeIO(Math.max(0, Math.min(1, (a - 0.1) / st.dur)));
        if (st.drag) {
          sim.setDemand(st.drag[0] + (st.drag[1] - st.drag[0]) * p);
          const tr = hits.demand.track; pointer.x = tr.x + tr.w * sim.st.demand; pointer.y = tr.y;
        } else if (st.o0) {
          pointer.x = st.o0.x + st.orbit[0] * p; pointer.y = st.o0.y + st.orbit[1] * p;
          dir.D.orbit.az = st.az0 - st.orbit[0] * p * 0.3; dir.D.orbit.el = st.el0 + st.orbit[1] * p * 0.25;
        }
        if (a > st.dur + 0.4) st.finished = true;
      } else {
        press = a < 0.12 ? Math.sin(Math.PI * a / 0.12) : 0;
        if (!st.done && a >= 0.06) {
          st.done = true; if (st.go !== 'stage') clicks.push(T);
          if (st.act) st.act(A);
          else if (st.id) dir.go(st.id, { dur: TOUR.find((q) => q[1] === st.id)[2] });
        }
        if (st.go !== 'stage') ripple = { x: pointer.x, y: pointer.y, age: a - 0.06 };
        if (a > 0.7) st.finished = true;
      }
    }

    // ---- simulate ----
    sim.step(dt);
    dir.update(dt);
    audio.push(levels(sim, dir));
    if (process.env.AUDIO) { if (f % 5 === 0) hits = dryPaint(dir, 0); continue; }
    const ch = CHAPTERS[dir.D.id];
    S.camera.fov = L.portrait ? 40 : 30;
    fit += ((L.portrait ? ch.pd ?? 1.15 : 1) - fit) * (1 - Math.exp(-dt * 2));
    dir.aim(S.camera, L.W, L.H, L.centre[0], L.centre[1], fit);
    const want = dir.D.k > 0.75 && dir.D.t > 0.4 ? 1 : 0;
    labelAlpha += (want - labelAlpha) * (1 - Math.exp(-dt * (want ? 4 : 14)));

    if (dir.D.t < 0.35) labelAlpha = 0;
    if (stillSet && !stillSet.has(f)) { if (f % 7 === 0) hits = dryPaint(dir, labelAlpha); continue; }
    if (f < f0) { if (f % 5 === 0) hits = dryPaint(dir, labelAlpha); continue; }
    const fovK = 2 * Math.tan(S.camera.fov * Math.PI / 360);
    poseScene(S, sim, dir, { dpr: SC, outlinePx: 1.45 * fovK / L.H });
    renderer.render(S.scene, S.camera);

    // ---- compose ----
    ctx.setTransform(SC, 0, 0, SC, 0, 0);
    paintPaper(ctx, L.W, L.H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    glCtx.putImageData(new ImageData(read(), V.W, V.H), 0, 0);
    ctx.drawImage(glImg, 0, 0);
    ctx.setTransform(SC, 0, 0, SC, 0, 0);
    const labels = labelItems(S.world, ch.labels || [], S.camera, L.W, L.H);
    hits = paint(ctx, L, {
      sim, at: dir.D.at, chapterId: dir.D.id, typing: dir.D.t, labels, labelAlpha, labelsOn: true, touring: false, apart: dir.D.id === 'apart', soundOn: true,
    });
    if (ripple) drawRipple(ctx, ripple.x, ripple.y, ripple.age);
    drawPointer(ctx, pointer.x, pointer.y, press);

    if (STILLS) {
      fs.writeFileSync(`/tmp/st/${FORMAT}-${T.toFixed(1)}.png`, frame.toBuffer('image/png'));
      console.log('still', T.toFixed(1), `${((Date.now() - t0) / 1000).toFixed(0)} s`);
      continue;
    }
    const img = ctx.getImageData(0, 0, V.W, V.H);
    if (!ff.stdin.write(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength))) await new Promise((r) => ff.stdin.once('drain', r));
    if (f % (FPS * 5) === 0) console.log(`[${FORMAT}] ${T.toFixed(1)} s, ${((Date.now() - t0) / 1000).toFixed(0)} s elapsed`);
  }
  if (STILLS) process.exit(0);
  if (process.env.AUDIO) { // AUDIO=1 writes only the soundtrack
    const marks = Object.fromEntries(TOUR.map(([t, id]) => [id, t])); marks.on = DC_ON; marks.off = DC_OFF;
    const { L: l, R: r, sr } = synth({ frames: audio, fps: FPS, clicks: clicks.filter((c) => Math.abs(c - DC_ON) > 0.3 && Math.abs(c - DC_OFF) > 0.3), marks });
    const b = Buffer.alloc(44 + l.length * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + l.length * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(l.length * 4, 40);
    for (let i = 0; i < l.length; i++) { b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, l[i])) * 32767), 44 + i * 4); b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, r[i])) * 32767), 46 + i * 4); }
    fs.writeFileSync(path.join(OUT, 'sound.wav'), b); console.log('sound', (l.length / sr).toFixed(1), 's'); process.exit(0);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  fs.writeFileSync(path.join(OUT, base + (PART ? `.part${PART[0]}` : '') + '.clicks.json'), JSON.stringify(clicks));
  console.log(`[${FORMAT}] wrote ${silent} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
