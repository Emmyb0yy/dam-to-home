// Everything drawn around the model: paper, frame, speed chip, the volts here,
// the voltage staircase, the scope, the chapter card, balloons and controls. One painter for the page
// and the video, so the film is the page itself. Returns hit boxes.
import { CHAPTERS, BUTTONS, CHAIN, STOPS } from './director.js';
import { SPEEDS, speedLabel, fmt, clamp, lerp, TAU, FACTS } from './sim.js';

export const PAL = {
  paper: '#f8f9fb', ink: '#161b26', ink2: '#4a5263', ink3: '#8a93a3', rule: '#cfd6e0', soft: '#e4e9f0',
  blue: '#2f7de1', ochre: '#d98e04', red: '#e5482f', grey: '#7b8494',
};
export const FONT = {
  serif: '"Instrument Serif", Georgia, serif',
  mono: '"IBM Plex Mono", ui-monospace, Menlo, monospace',
  sans: '"IBM Plex Sans Condensed", "Arial Narrow", Arial, sans-serif',
};
export const fontHook = { map: null };
export function font(ctx, size, fam, weight = 400, italic = false) {
  if (fontHook.map) { ctx.font = `${size}px ${fontHook.map(fam, weight, italic)}`; return; }
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${fam}`;
}
function tracked(ctx, text, x, y, track, align = 'left') {
  if ('letterSpacing' in ctx) {
    const prev = ctx.letterSpacing; ctx.letterSpacing = `${track}px`;
    const w = ctx.measureText(text).width;
    const sx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    const pa = ctx.textAlign; ctx.textAlign = 'left'; ctx.fillText(text, sx, y); ctx.textAlign = pa;
    ctx.letterSpacing = prev; return w;
  }
  let w = 0; for (const ch of text) w += ctx.measureText(ch).width + track;
  let cx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
  const pa = ctx.textAlign; ctx.textAlign = 'left';
  for (const ch of text) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + track; }
  ctx.textAlign = pa; return w;
}
function tw(ctx, text, track) { return ctx.measureText(text).width + track * text.length; }
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// ---------- paper ----------
export function paintPaper(ctx, W, H) {
  ctx.fillStyle = PAL.paper; ctx.fillRect(0, 0, W, H);
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 20) {
    ctx.strokeStyle = x % 100 === 0 ? 'rgba(70,110,160,.11)' : 'rgba(70,110,160,.06)';
    ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke();
  }
  for (let y = 0; y <= H; y += 20) {
    ctx.strokeStyle = y % 100 === 0 ? 'rgba(70,110,160,.11)' : 'rgba(70,110,160,.06)';
    ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke();
  }
}

// ---------- layout ----------
export function layout(W, H) {
  const portrait = W / H < 1.05, m = portrait ? 12 : 14, tb = 34;
  if (portrait) {
    const strip = 166, inst = 104, top = m + 176, bot = H - m - tb - strip - inst - 10;
    return { portrait, W, H, m, frame: { x: m, y: m, w: W - 2 * m, h: H - 2 * m }, card: { x: m + 16, y: m + 46, w: Math.min(W - 2 * m - 32, 540) }, big: { x: W - m - 16, y: m + 14 },
      strip: { x: m + 12, y: H - m - tb - strip, w: W - 2 * m - 24, h: strip }, block: { x: m, y: H - m - tb, w: W - 2 * m, h: tb },
      stairs: { x: m + 16, y: bot + 12, w: (W - 2 * m - 32) * 0.5 - 10, h: 72 }, scope: { x: m + 16 + (W - 2 * m - 32) * 0.5 + 10, y: bot + 12, w: (W - 2 * m - 32) * 0.5 - 10, h: 72 },
      centre: [W * 0.5, (top + bot) / 2 + 6], stageB: bot };
  }
  const strip = 88, rw = 232;
  return { portrait, W, H, m, frame: { x: m, y: m, w: W - 2 * m, h: H - 2 * m }, card: { x: m + 18, y: m + 46, w: Math.min(440, W * 0.32) }, big: { x: W - m - 18, y: m + 14 },
    strip: { x: m + 14, y: H - m - tb - strip, w: W - 2 * m - 28, h: strip }, block: { x: m, y: H - m - tb, w: W - 2 * m, h: tb },
    stairs: { x: W - m - 18 - rw, y: m + 66, w: rw, h: 92 }, scope: { x: W - m - 18 - rw, y: m + 206, w: rw, h: 150 },
    centre: [W * 0.535, (H - tb - strip) * 0.5 + 26], stageB: H - m - tb - strip - 10 };
}

// ---------- the painter ----------
const PANEL = 'rgba(248,249,251,0.93)';
const voltsAt = (at) => { // the number at this place on the staircase, sliding in log space between stops
  const i = Math.min(STOPS.length - 2, Math.floor(at)), u = at - i, a = STOPS[i][1], b = STOPS[i + 1][1];
  if (!a && !b) return 0; if (!a) return u < 0.35 ? 0 : b * Math.pow(10, -2.2 * (1 - (u - 0.35) / 0.65));
  if (i === 5) return u < 0.6 ? a : a * Math.pow(b / a, clamp((u - 0.6) / 0.18)); // inside the can it stays 7,200 until the second coil
  return a * Math.pow(b / a, u);
};
const nice = (v) => { if (v < 1) return '0'; const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 2)); return fmt(Math.round(v / p) * p); };
/** ui: { sim, at, chapterId, typing, labels, labelAlpha, touring, apart, labelsOn, soundOn } */
export function paint(ctx, L, ui) {
  const hits = {}, { W, H } = L, sim = ui.sim, st = sim.st, ch = CHAPTERS[ui.chapterId] || CHAPTERS.dam;
  // frame and zone marks
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5; ctx.strokeRect(L.frame.x + 0.75, L.frame.y + 0.75, L.frame.w - 1.5, L.frame.h - 1.5);
  font(ctx, 9, FONT.mono); ctx.fillStyle = PAL.ink3; ctx.textAlign = 'center';
  const nz = L.portrait ? 4 : 8;
  for (let i = 0; i < nz; i++) {
    const x = L.frame.x + (i + 0.5) * L.frame.w / nz; ctx.fillText(String(nz - i), x, L.frame.y - 3); ctx.fillText(String(nz - i), x, H - 3);
    if (i) { const xx = L.frame.x + i * L.frame.w / nz; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(xx, L.frame.y); ctx.lineTo(xx, L.frame.y + 6); ctx.moveTo(xx, H - L.m); ctx.lineTo(xx, H - L.m - 6); ctx.stroke(); }
  }
  ctx.textAlign = 'left';
  { // speed chip
    const label = speedLabel(st.slow); font(ctx, 10, FONT.mono, 600);
    const w = 26 + tw(ctx, label, 1.1) + 10, x = L.frame.x + (L.portrait ? 16 : 18), y = L.frame.y + 14;
    ctx.fillStyle = PAL.ink; rr(ctx, x, y, w, 20, 2); ctx.fill();
    ctx.fillStyle = st.slow < 1.05 ? PAL.red : PAL.blue; ctx.beginPath(); ctx.arc(x + 12, y + 10, 3.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; tracked(ctx, label, x + 22, y + 14, 1.1);
    let px = x + w + 8; const tag = (t) => { font(ctx, 10, FONT.mono, 600); const pw = tw(ctx, t, 1.1) + 16; ctx.fillStyle = PANEL; rr(ctx, px, y, pw, 20, 2); ctx.fill(); ctx.strokeStyle = PAL.red; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fillStyle = PAL.red; tracked(ctx, t, px + 8, y + 14, 1.1); px += pw + 8; };
    if (st.dc) tag('STEADY CURRENT'); if (!st.playing) tag('PAUSED');
  }
  { // the volts here
    const { x, y } = L.big, v = voltsAt(ui.at) * (ui.at > 5.7 ? st.lamp * st.lamp : 1), big = nice(v), S = L.portrait ? 27 : 34;
    font(ctx, S, FONT.mono, 600); const bw = ctx.measureText(big).width; font(ctx, 11, FONT.mono); const star = v > 14000 && v < 16000, uw = ctx.measureText(star ? 'VOLTS*' : 'VOLTS').width;
    ctx.fillStyle = PANEL; ctx.fillRect(x - Math.max(bw + uw + 16, L.portrait ? 0 : 232), y - 2, Math.max(bw + uw + 16, L.portrait ? 0 : 232) + 2, L.portrait ? 30 : 48);
    ctx.textAlign = 'right'; ctx.fillStyle = PAL.ink3; ctx.fillText(star ? 'VOLTS*' : 'VOLTS', x, y + 27); font(ctx, S, FONT.mono, 600); ctx.fillStyle = v < 1 ? PAL.ink3 : PAL.red; ctx.fillText(big, x - uw - 7, y + 27);
    ctx.textAlign = 'left';
  }
  drawStairs(ctx, L, ui); drawScope(ctx, L, ui);
  { // chapter card with typed headline
    const C = L.card, pad = 16, typed = ui.typing ?? 1e9, small = L.portrait && L.W < 520, hs = small ? 28 : L.portrait ? 35 : 36;
    const lines = layoutRich(ctx, (ch.num ? `${ch.num} ` : '') + ch.title, C.w - pad * 2, hs); font(ctx, small ? 14.5 : L.portrait ? 17 : 15.5, FONT.sans);
    const subLines = wrapTracked(ctx, ch.sub, C.w - pad * 2, 0), lh = small ? 18 : L.portrait ? 22 : 20, chipsH = 28;
    const h = pad + lines.length * hs * 1.02 + 8 + subLines.length * lh + chipsH + pad - 6;
    ctx.fillStyle = 'rgba(248,249,251,0.94)'; ctx.fillRect(C.x, C.y, C.w, h); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.strokeRect(C.x + 0.5, C.y + 0.5, C.w - 1, h - 1);
    const accent = CHAIN[ch.chain].hue; ctx.fillStyle = accent; ctx.fillRect(C.x, C.y, C.w, 3);
    let y = C.y + pad + hs * 0.82, budget = typed * 42, first = true;
    for (const ln of lines) { let x = C.x + pad; for (const s of ln) { if (budget <= 0) break; let t = s.t.slice(0, Math.max(0, Math.floor(budget))); budget -= s.t.length;
      if (first && ch.num) { font(ctx, hs, FONT.serif, 400, true); ctx.fillStyle = accent; const nn = t.slice(0, 2); ctx.fillText(nn, x, y); x += ctx.measureText(nn + ' ').width; t = t.slice(3); } first = false;
      font(ctx, hs, FONT.serif, 400, s.em); ctx.fillStyle = s.em ? PAL.red : PAL.ink; ctx.fillText(t, x, y); x += ctx.measureText(t).width; } y += hs * 1.02; }
    const total = lines.flat().reduce((a, s) => a + s.t.length, 0); y += 4; font(ctx, small ? 14.5 : L.portrait ? 17 : 15.5, FONT.sans); ctx.fillStyle = PAL.ink2; let sb = (typed * 42 - total - 4) * 2;
    for (const s of subLines) { if (sb > 0) ctx.fillText(s.slice(0, Math.floor(sb)), C.x + pad, y); sb -= s.length; y += lh; }
    let cx = C.x + pad; const cy = y - 6;
    CHAIN.forEach((p, i) => { font(ctx, 9.5, FONT.mono, 600); const label = p.name.toUpperCase(), w = 20 + tw(ctx, label, 1) + 8, on = i === ch.chain;
      if (on) { ctx.fillStyle = p.hue; ctx.fillRect(cx, cy, w, 18); } ctx.fillStyle = on ? '#fff' : p.hue; ctx.beginPath(); ctx.arc(cx + 9, cy + 9, 3, 0, TAU); ctx.fill(); ctx.fillStyle = on ? '#fff' : PAL.ink3; tracked(ctx, label, cx + 16, cy + 12.5, 1); cx += w + 6; });
    hits.card = { x: C.x, y: C.y, w: C.w, h }; L.cardBottom = C.y + h;
  }
  if (ui.labelsOn && ui.labels && ui.labels.length && ui.labelAlpha > 0.01) drawBalloons(ctx, L, ui.labels, ui.labelAlpha);
  drawStrip(ctx, L, ui, hits); drawTitleBlock(ctx, L);
  return hits;
}

/** The voltage staircase: where the power is now, on a log scale. */
function drawStairs(ctx, L, ui) {
  const B = L.stairs, n = STOPS.length, py = (v) => B.y + B.h - 4 - (v < 1 ? 0 : clamp((Math.log10(v) - 1.6) / 4.25) * (B.h - 14)), sx = (i) => B.x + 8 + (B.w - 16) * i / (n - 1);
  ctx.fillStyle = PANEL; ctx.fillRect(B.x - 4, B.y - 6, B.w + 8, B.h + 30);
  ctx.strokeStyle = PAL.soft; ctx.lineWidth = 1; for (const v of [240, 7200, 500000]) { ctx.beginPath(); ctx.moveTo(B.x, py(v)); ctx.lineTo(B.x + B.w, py(v)); ctx.stroke(); }
  font(ctx, 8.5, FONT.mono); ctx.fillStyle = PAL.ink3; for (const [v, t] of [[500000, '500,000'], [7200, '7,200'], [240, '240']]) ctx.fillText(t, B.x, py(v) - 3);
  const path = (to) => { ctx.beginPath(); ctx.moveTo(sx(0), py(0)); for (let k = 0; k <= 240; k++) { const a = k / 240 * (n - 1); if (a > to) break; ctx.lineTo(sx(a), py(stair(a))); } };
  ctx.lineWidth = 1.4; ctx.strokeStyle = PAL.rule; path(99); ctx.stroke(); ctx.lineWidth = 2.4; ctx.strokeStyle = PAL.red; path(ui.at + 0.01); ctx.stroke();
  for (let i = 0; i < n; i++) { ctx.fillStyle = i <= ui.at + 0.02 ? PAL.ink : PAL.rule; ctx.fillRect(sx(i) - 0.75, B.y + B.h - 1, 1.5, 5); }
  const mx = sx(ui.at), my = py(stair(ui.at) * (ui.at > 5.7 && ui.sim.st.lamp < 0.5 ? 0 : 1)); ctx.fillStyle = PAL.paper; ctx.strokeStyle = PAL.red; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mx, my, 4.6, 0, TAU); ctx.fill(); ctx.stroke();
  const i = Math.round(Math.min(n - 1, ui.at)), nm = ui.at > 5.2 && ui.at < 5.95 ? 'INSIDE THE TRANSFORMER' : STOPS[i][0].toUpperCase(); font(ctx, 9.5, FONT.mono, 600); ctx.fillStyle = PAL.ink; tracked(ctx, 'NOW: ' + nm, B.x, B.y + B.h + 17, 0.9);
}
const stair = (a) => { const i = Math.min(STOPS.length - 2, Math.floor(a)), u = clamp((a - i - 0.35) / 0.3), p = STOPS[i][1] || 40, q = STOPS[i + 1][1] || 40, k = i === 5 ? clamp((a - 5.6) / 0.18) : u; const v = p * Math.pow(q / p, k); return v <= 40.01 ? 0 : v; };

/** Live traces inside the transformer, or the generator's numbers. */
function drawScope(ctx, L, ui) {
  const B = L.scope, sim = ui.sim, st = sim.st, inside = ui.at > 5.2 && ui.at < 5.97, row = (k, v, y, mod) => { font(ctx, 9.5, FONT.mono); ctx.fillStyle = PAL.ink3; ctx.textAlign = 'left'; tracked(ctx, k, B.x, y, 0.8); font(ctx, 11.5, FONT.mono, 600); ctx.fillStyle = PAL.ink; ctx.textAlign = 'right'; ctx.fillText(v + (mod ? '*' : ''), B.x + B.w, y); ctx.textAlign = 'left'; ctx.strokeStyle = PAL.soft; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(B.x, y + 6.5); ctx.lineTo(B.x + B.w, y + 6.5); ctx.stroke(); };
  if (!inside) {
    const near = ui.at < 4.5, rows = near ? [['WHEEL', `${FACTS.rpm} rpm`, 1], ['GRID', L.portrait && L.W < 520 ? '60 cycles/s' : '60 cycles a second', 0], ['GATES', `${Math.round(25 + 75 * st.load)}% open`, 1]] : [['HOMES USE', `${fmt(sim.kw(), 1)} kW`, 0], ['AMPS IN', fmt(sim.ampsIn(), 2), 1], ['AMPS OUT', fmt(sim.ampsOut(), 0), 0]];
    ctx.fillStyle = PANEL; ctx.fillRect(B.x - 4, B.y - 8, B.w + 8, L.portrait ? 84 : 80); let y = B.y + 6; for (const [k, v, m] of rows) { row(k, v, y, m); y += 19; } font(ctx, 9, FONT.mono); ctx.fillStyle = PAL.ink3; ctx.fillText('* modelled, see notes', B.x, y + 1); return;
  }
  const extra = L.portrait ? 0 : 44; ctx.fillStyle = PANEL; ctx.fillRect(B.x - 4, B.y - 8, B.w + 8, B.h + 14 + extra);
  const tr = [['VOLTS IN', 1, PAL.red], ['FIELD', 2, PAL.ochre], ['VOLTS OUT', 3, PAL.red]], th = B.h / 3, x0 = B.x + (L.portrait ? 62 : 70), w = B.x + B.w - x0, n = sim.now(), end = sim.histNow();
  tr.forEach(([nm, k, col], i) => { const cy = B.y + th * (i + 0.5), amp = th * 0.36; font(ctx, 9, FONT.mono, 600); ctx.fillStyle = PAL.ink2; ctx.fillText(nm, B.x, cy + 3);
    ctx.strokeStyle = PAL.rule; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, cy); ctx.lineTo(x0 + w, cy); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 1.8; ctx.beginPath(); let on = false, ly = cy;
    if (sim.hist.length > 3) for (const h of sim.hist) { const x = x0 + (w - 8) * (1 - (end - h[0]) / (TAU * 2)); if (x < x0) continue; const y = cy - clamp(h[k], -1.15, 1.15) * amp; if (on) ctx.lineTo(x, y); else ctx.moveTo(x, y); on = true; ly = y; }
    else for (let q = 0; q <= 60; q++) { const a = q / 60 * TAU * 3, y = cy - (k === 2 ? Math.sin(a) : Math.cos(a)) * amp; if (q) ctx.lineTo(x0 + (w - 8) * q / 60, y); else ctx.moveTo(x0, y); ly = y; }
    ctx.stroke(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x0 + w - 8, ly, 3.2, 0, TAU); ctx.fill(); });
  void n; if (!L.portrait) { row('AMPS IN', st.dc ? 'steady' : fmt(sim.ampsIn(), 2), B.y + B.h + 16, !st.dc); row('AMPS OUT', fmt(sim.ampsOut(), 0), B.y + B.h + 35, false); }
}

// rich text: "<em>x</em>" segments, wrapped to width
function layoutRich(ctx, html, maxW, size) {
  const segs = [];
  html.split(/(<em>.*?<\/em>)/).forEach((s) => { if (!s) return; const em = s.startsWith('<em>'); segs.push({ t: s.replace(/<\/?em>/g, ''), em }); });
  const words = [];
  segs.forEach((s) => s.t.split(/(\s+)/).forEach((w) => { if (w) words.push({ t: w, em: s.em }); }));
  const lines = [[]]; let lw = 0;
  for (const w of words) {
    font(ctx, size, FONT.serif, 400, w.em);
    const ww = ctx.measureText(w.t).width;
    if (lw + ww > maxW && lw > 0 && w.t.trim()) { lines.push([]); lw = 0; }
    if (!lines[lines.length - 1].length && !w.t.trim()) continue;
    const ln = lines[lines.length - 1];
    const last = ln[ln.length - 1];
    if (last && last.em === w.em) last.t += w.t; else ln.push({ ...w });
    lw += ww;
  }
  return lines;
}
function wrapTracked(ctx, text, maxW, track) {
  const out = []; let line = '';
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (tw(ctx, t, track) > maxW && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

function drawBalloons(ctx, L, items, alpha) {
  const vis = items.filter((i) => !i.behind && i.x > -50 && i.x < L.W + 50);
  if (!vis.length) return;
  const midX = vis.reduce((a, i) => a + i.x, 0) / vis.length;
  const top = (L.cardBottom || 0) + 20, bottom = L.stageB - 8;
  const colGap = L.portrait ? 30 : 34;
  const left = [], right = [];
  vis.forEach((i) => (i.x < midX || (vis.length === 1 && i.x < L.W * 0.55) ? left : right).push(i));
  if (!left.length && right.length > 2) left.push(right.shift());
  const place = (arr, side) => {
    arr.sort((a, b) => a.y - b.y);
    arr.forEach((it) => { it.ly = clamp(it.y - 40, side === 'L' && !L.portrait ? Math.max(top, L.m + 60) : top, bottom); });
    for (let k = 1; k < arr.length; k++) arr[k].ly = Math.max(arr[k].ly, arr[k - 1].ly + colGap);
    const over = arr.length ? arr[arr.length - 1].ly - bottom : 0;
    if (over > 0) arr.forEach((it) => { it.ly -= over; });
    const minX = Math.min(...arr.map((i) => i.x)), maxX = Math.max(...arr.map((i) => i.x));
    const reach = L.portrait ? 46 : 80;
    font(ctx, L.portrait ? 13 : 14, FONT.sans, 600);
    arr.forEach((it) => { const lw = ctx.measureText(it.name).width; it.lx = side === 'L' ? Math.max(L.m + 30 + lw, minX - reach - 40) : Math.min(L.W - L.m - (L.portrait ? 24 : 268) - lw, maxX + reach); it.side = side; });
  };
  place(left, 'L'); place(right, 'R');
  ctx.save(); ctx.globalAlpha = alpha;
  for (const it of [...left, ...right]) {
    const bx = it.side === 'L' ? it.lx + 0 : it.lx, by = it.ly;
    // leader
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(bx + (it.side === 'L' ? 10 : -10), by); ctx.lineTo(it.x, it.y); ctx.stroke();
    ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.arc(it.x, it.y, 2.4, 0, Math.PI * 2); ctx.fill();
    // balloon
    ctx.fillStyle = PAL.paper; ctx.beginPath(); ctx.arc(bx, by, 10, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 1.2; ctx.stroke();
    font(ctx, 10, FONT.mono, 600); ctx.fillStyle = PAL.ink; ctx.textAlign = 'center'; ctx.fillText(String(it.n), bx, by + 3.5);
    font(ctx, L.portrait ? 13 : 14, FONT.sans, 600);
    ctx.textAlign = it.side === 'L' ? 'right' : 'left';
    const tx = it.side === 'L' ? bx - 16 : bx + 16;
    const w = ctx.measureText(it.name).width;
    ctx.fillStyle = 'rgba(248,249,251,0.85)'; ctx.fillRect(it.side === 'L' ? tx - w - 3 : tx - 3, by - 10, w + 6, 19);
    ctx.fillStyle = PAL.ink; ctx.fillText(it.name, tx, by + 4.5);
  }
  ctx.restore(); ctx.textAlign = 'left';
}

function seg(ctx, x, y, items, h, hits, prefix, activeKey) {
  let cx = x;
  const out = [];
  items.forEach(([key, label, mono]) => {
    font(ctx, mono ? 11 : 12.5, mono ? FONT.mono : FONT.sans, mono ? 400 : 600);
    const w = ctx.measureText(label).width + seg.pad * 2;
    const on = key === activeKey;
    if (on) { ctx.fillStyle = PAL.ink; ctx.fillRect(cx, y, w, h); }
    ctx.fillStyle = on ? '#fff' : PAL.ink2; ctx.textBaseline = 'middle';
    ctx.fillText(label, cx + seg.pad, y + h / 2 + 0.5); ctx.textBaseline = 'alphabetic';
    hits[prefix + key] = { x: cx, y, w, h };
    out.push(w); cx += w;
  });
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, cx - x - 1, h - 1);
  let sx = x; out.slice(0, -1).forEach((w) => { sx += w; ctx.beginPath(); ctx.moveTo(sx + 0.5, y); ctx.lineTo(sx + 0.5, y + h); ctx.stroke(); });
  return cx - x;
}
seg.pad = 11;
function toggle(ctx, x, y, on, label, h, hits, key) {
  font(ctx, 12.5, FONT.sans, 600);
  const w = 14 + 8 + ctx.measureText(label).width + 12;
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.strokeRect(x + 6.5, y + h / 2 - 6.5, 13, 13);
  if (on) { ctx.fillStyle = PAL.ink; ctx.fillRect(x + 9, y + h / 2 - 4, 8, 8); }
  ctx.fillStyle = PAL.ink; ctx.textBaseline = 'middle'; ctx.fillText(label, x + 26, y + h / 2 + 0.5); ctx.textBaseline = 'alphabetic';
  hits['tg:' + key] = { x, y, w, h };
  return w;
}
function roundBtn(ctx, x, y, r, kind, hits, key, filled) {
  ctx.beginPath(); ctx.arc(x + r, y + r, r, 0, Math.PI * 2);
  ctx.fillStyle = filled ? PAL.ink : PAL.paper; ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = filled ? '#fff' : PAL.ink;
  const cx = x + r, cy = y + r;
  if (kind === 'play') { ctx.beginPath(); ctx.moveTo(cx - 4, cy - 6); ctx.lineTo(cx + 6.5, cy); ctx.lineTo(cx - 4, cy + 6); ctx.closePath(); ctx.fill(); }
  else if (kind === 'pause') { ctx.fillRect(cx - 5, cy - 6, 3.5, 12); ctx.fillRect(cx + 1.5, cy - 6, 3.5, 12); }
  hits[key] = { x, y, w: 2 * r, h: 2 * r };
  return 2 * r;
}
function slider(ctx, x, y, w, frac, hits) {
  font(ctx, 9.5, FONT.mono); ctx.fillStyle = PAL.ink3; tracked(ctx, 'POWER USED', x, y + 9, 1);
  ctx.textAlign = 'right'; ctx.fillText(`${Math.round(frac * 100)}%`, x + w, y + 9); ctx.textAlign = 'left';
  const ty = y + 24; ctx.fillStyle = PAL.rule; ctx.fillRect(x, ty - 1.5, w, 3); ctx.fillStyle = PAL.ink; ctx.fillRect(x, ty - 1.5, w * frac, 3);
  for (let i = 0; i <= 4; i++) { ctx.fillStyle = PAL.ink3; ctx.fillRect(x + w * i / 4 - 0.5, ty + 5, 1, 4); }
  const tx = x + w * frac; ctx.fillStyle = PAL.paper; ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.5; ctx.fillRect(tx - 6, ty - 9, 12, 18); ctx.strokeRect(tx - 6, ty - 9, 12, 18); ctx.fillStyle = PAL.red; ctx.fillRect(tx - 0.75, ty - 5, 1.5, 10);
  hits.demand = { x: x - 6, y: ty - 12, w: w + 12, h: 24, track: { x, w, y: ty } };
}
function drawStrip(ctx, L, ui, hits) {
  const S = L.strip, st = ui.sim.st, h = 30; seg.pad = L.portrait ? clamp((S.w - 268) / 14, 5, 11) : clamp((S.w - 640) / 26, 5, 11);
  ctx.fillStyle = 'rgba(248,249,251,0.9)'; ctx.fillRect(S.x - 6, S.y, S.w + 12, S.h);
  const speeds = SPEEDS.map((s) => [String(s), s === 1 ? 'Real' : `1/${s}`, true]), actS = String(SPEEDS.reduce((a, b) => (Math.abs(Math.log(b / st.slowTarget)) < Math.abs(Math.log(a / st.slowTarget)) ? b : a)));
  const item = (id) => [id, CHAPTERS[id].btn, false], act = BUTTONS.includes(ui.chapterId) ? ui.chapterId : null;
  const togs = (x, y) => { for (const [on, label, key] of [[st.dc, 'Steady current', 'dc'], [ui.apart, 'Take apart', 'apart'], [ui.labelsOn, 'Labels', 'labels'], [ui.soundOn, 'Sound', 'sound']]) x += toggle(ctx, x, y, on, label, h, hits, key); return x; };
  let y = S.y + 6, x = S.x;
  const film = () => { x += roundBtn(ctx, x, y - 1, 16, st.playing ? 'pause' : 'play', hits, 'play', true) + 10; x += seg(ctx, x, y, [['tour', ui.touring ? 'Film \u25cf' : 'Film', false]], h, hits, '', ui.touring ? 'tour' : null) + 10; };
  if (!L.portrait) { film(); seg(ctx, x, y, BUTTONS.map(item), h, hits, 'ch:', act); y += h + 11; x = S.x; x += seg(ctx, x, y, speeds, h, hits, 'speed:', actS) + 18; const sw = Math.min(230, S.w * 0.2); slider(ctx, x, y - 4, sw, st.demand, hits); x += sw + 14; togs(x, y); return; }
  film(); x += seg(ctx, x, y, speeds, h, hits, 'speed:', actS) + 14; slider(ctx, x, y - 4, S.x + S.w - x - 6, st.demand, hits);
  y += h + 9; seg(ctx, S.x, y, BUTTONS.slice(0, 7).map(item), h, hits, 'ch:', act); y += h + 9; seg(ctx, S.x, y, BUTTONS.slice(7).map(item), h, hits, 'ch:', act); y += h + 7; togs(S.x - 6, y);
}
function drawTitleBlock(ctx, L) {
  const B = L.block; ctx.fillStyle = PAL.paper; ctx.fillRect(B.x + 1, B.y, B.w - 2, B.h - 2); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(B.x, B.y + 0.5); ctx.lineTo(B.x + B.w, B.y + 0.5); ctx.stroke();
  const cells = L.portrait ? [['FIG', '06', 40], ['TITLE', 'Electricity, from dam to lamp', B.w - 40 - 110], ['SCALE', 'Not to scale', 110]]
    : [['FIG', '06', 52], ['TITLE', 'Electricity, from a dam to a lamp \u00b7 with the transformer opened up', B.w - 52 - 170 - 130 - 200], ['DRAG', 'Drag to orbit \u00b7 scroll to zoom', 200], ['SCALE', 'Not to scale', 130], ['DWG NO', 'DAM-TO-LAMP-006', 170]];
  let x = B.x; cells.forEach(([k, v, w], i) => { if (i) { ctx.beginPath(); ctx.moveTo(x + 0.5, B.y); ctx.lineTo(x + 0.5, B.y + B.h); ctx.stroke(); } font(ctx, 8.5, FONT.mono); ctx.fillStyle = PAL.ink3; tracked(ctx, k, x + 8, B.y + 11, 0.8); font(ctx, 13.5, FONT.serif); ctx.fillStyle = PAL.ink; ctx.fillText(v, x + 8, B.y + 27); x += w; });
}

/** Which control sits under a point. */
export function hitTest(hits, x, y) {
  for (const [k, r] of Object.entries(hits)) {
    if (k === 'card' || k === 'readouts') continue;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return k;
  }
  return null;
}
