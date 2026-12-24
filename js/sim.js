// The numbers behind the drawing: one clock, one phase angle, one demand.
// Shared by the page, the video renderer and the check script. No DOM, no three.js.
//
// PUBLISHED (sources in README.md)
//   Grand Coulee Dam: 550 ft high, 6,809 MW, more than 21 billion kWh a year, a pipe
//   for every generator, the largest about 40 ft across and up to 35,000 cubic feet
//   a second, 805 MW from one of the biggest units, 500,000 volts out.
//   Pole transformer: 7,200 V in, 240 V out (30 to 1), centre-tapped to 120 V.
//   US grid 60 Hz. Transformer hum 120 Hz.
// MODELLED (starred on the page)
//   Generator 15,000 V and 72 rpm, how fast the dots move, how long the field takes
//   to settle on steady current, the small current the core needs with no load.
export const FACTS = {
  hz: 60, vIn: 7200, vOut: 240, ratio: 30, kva: 25, eff: 0.9895, // efficiency: US minimum for 25 kVA at half load
  vLine: 500000, vGen: 15000, rpm: 72, poles: 100,
};
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const easeIO = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const TAU = Math.PI * 2;
export const SPEEDS = [1, 60, 240];

const DC_LEVEL = 0.92;  // modelled: where the field settles on steady current
const DC_TAU = 1.15;    // modelled: how long it takes, in radians of the 60 Hz cycle
const MAG = 0.06;       // modelled: the no-load current that only makes the field, share of full load

export function createSim(opts = {}) {
  const st = {
    playing: true, slow: 1, slowTarget: 1,
    theta: 0,         // phase of the 60 Hz cycle, radians, shown motion
    wheel: 0,         // turbine, shaft and rotor angle, radians, shown motion
    water: 0,         // water travelled, in trips from lake to river, shown motion
    demand: opts.demand ?? 0.6, load: opts.demand ?? 0.6, // asked for, and what the gates have reached
    dc: false, psi: 0, phi0: 0, // steady current: time since the switch, field at the switch
    lamp: 1, time: 0,
  };
  const hist = []; let histPsi = 0; // the scope's memory: [cycle time, volts in, field, volts out]

  /** Everything in the transformer at this instant, each -1 to 1 of its own peak. */
  function now() {
    if (st.dc) {
      const k = Math.exp(-st.psi / DC_TAU);
      return { vin: 0.5, flux: DC_LEVEL + (st.phi0 - DC_LEVEL) * k, vout: (DC_LEVEL - st.phi0) / DC_TAU * k };
    }
    return { vin: Math.cos(st.theta), flux: Math.sin(st.theta), vout: Math.cos(st.theta) };
  }
  function setDC(on) {
    if (on === st.dc) return;
    const f = now().flux;
    if (on) { st.phi0 = f; st.psi = 0; st.dc = true; }
    else { st.dc = false; const a = Math.asin(clamp(f, -1, 1)); st.theta = Math.ceil((st.theta - a) / TAU) * TAU + a; } // pick the cycle up where the field is
  }
  function step(dt) {
    st.time += dt;
    const k = 1 - Math.exp(-dt * 2.6), ls = Math.log(st.slow), lt = Math.log(st.slowTarget);
    st.slow = Math.abs(lt - ls) < 1e-3 ? st.slowTarget : Math.exp(ls + (lt - ls) * k);
    st.load += (st.demand - st.load) * (1 - Math.exp(-dt * 1.6));
    st.lamp += ((st.dc ? 0 : 1) - st.lamp) * (1 - Math.exp(-dt * (st.dc ? 5 : 7)));
    if (!st.playing) return;
    const s = dt / st.slow, dth = TAU * FACTS.hz * s;
    st.theta += dth; if (st.dc) st.psi += dth;
    st.wheel = (st.wheel + FACTS.rpm / 60 * TAU * s) % (TAU * 1000);
    st.water += (0.05 + 0.13 * st.load) * s;
    histPsi += dth;
    if (dth < 0.7) { const n = now(); hist.push([histPsi, n.vin, n.flux, n.vout]); while (hist.length && hist[0][0] < histPsi - TAU * 2.05) hist.shift(); }
    else hist.length = 0;
  }
  return {
    st, step, now, setDC, hist, histNow: () => histPsi,
    setDemand(x) { st.demand = clamp(x); },
    setSlow(x, now2 = false) { st.slowTarget = x; if (now2) st.slow = x; },
    /** Amps in the pole transformer: rms, from the load and the published ratio and efficiency. */
    kw: () => (st.dc ? 0 : st.load * FACTS.kva),
    ampsOut: () => (st.dc ? 0 : st.load * FACTS.kva * 1000 / FACTS.vOut),
    ampsIn: () => Math.hypot(st.load * FACTS.kva * 1000 / FACTS.vIn, MAG * FACTS.kva * 1000 / FACTS.vIn),
  };
}
export function speedLabel(slow) {
  if (slow < 1.05) return 'REAL SPEED';
  const s = slow >= 100 ? Math.round(slow / 10) * 10 : Math.round(slow);
  return `SHOWN AT 1/${s} SPEED`;
}
export const fmt = (n, d = 0) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
