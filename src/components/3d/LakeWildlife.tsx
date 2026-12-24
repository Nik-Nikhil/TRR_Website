// src/pages/Players/LakeWildlife.tsx
import { useEffect, useRef } from "react";

const TAU = Math.PI * 2;

// The grass slope along the bottom of the lake (picture pixels, 1920 x 1080), so fish, ducks
// and ripples on the left stay in the water instead of drifting over the grass.
const SHORE_PX: [number, number][] = [[275, 994], [318, 1003], [530, 1029], [706, 1047], [850, 1056], [980, 1080], [1920, 1100]];
function shoreY(xf: number): number {
  const x = xf * 1920;
  if (x <= SHORE_PX[0][0]) return SHORE_PX[0][1] / 1080;
  for (let i = 1; i < SHORE_PX.length; i++) {
    const [x1, y1] = SHORE_PX[i];
    const [x0, y0] = SHORE_PX[i - 1];
    if (x <= x1) return (y0 + (y1 - y0) * ((x - x0) / (x1 - x0))) / 1080;
  }
  return 1.02;
}

/* ---- fish models ---- */

type Species = { top: string; bottom: string; fin: string; mark: string; spots: boolean; stripe: boolean };
// Three soft species, so the lake does not turn into a rainbow.
const SPECIES: Species[] = [
  { top: "#e08a4c", bottom: "#fff1dc", fin: "#f0b27a", mark: "#ffffff", spots: true, stripe: false },  // koi
  { top: "#8aa3b2", bottom: "#e8f0f4", fin: "#b9ccd6", mark: "#33444f", spots: true, stripe: false },  // trout
  { top: "#cfa24a", bottom: "#fff0b8", fin: "#e3c070", mark: "#a8741a", spots: true, stripe: false },  // golden carp
];
const SPOTS: [number, number, number][] = [[-0.25, -0.14, 0.1], [0.05, -0.2, 0.08], [-0.55, -0.08, 0.09], [0.3, -0.1, 0.07], [-0.8, -0.02, 0.06]];

/**
 * A fish in side view, facing right, body about 1.8s long plus the tail. Scaled by `dir` to face
 * left, tilted by `ang`, with the tail swung by `wag`.
 */
function drawFishModel(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, ang: number, dir: number, s: number,
  sp: Species, wag = 0,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.rotate(ang);

  // tail
  ctx.save();
  ctx.rotate(wag);
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-0.75 * s, 0);
  ctx.quadraticCurveTo(-1.15 * s, -0.1 * s, -1.7 * s, -0.6 * s);
  ctx.quadraticCurveTo(-1.4 * s, 0, -1.7 * s, 0.6 * s);
  ctx.quadraticCurveTo(-1.15 * s, 0.1 * s, -0.75 * s, 0);
  ctx.fill();
  ctx.restore();

  // dorsal fin
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(0.35 * s, -0.32 * s);
  ctx.quadraticCurveTo(0, -0.85 * s, -0.55 * s, -0.24 * s);
  ctx.closePath();
  ctx.fill();

  // body
  ctx.shadowColor = "rgba(255,210,170,.45)";
  ctx.shadowBlur = 5;
  const g = ctx.createLinearGradient(0, -0.45 * s, 0, 0.45 * s);
  g.addColorStop(0, sp.top);
  g.addColorStop(0.55, sp.top);
  g.addColorStop(1, sp.bottom);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(s, 0.04 * s);
  ctx.quadraticCurveTo(0.55 * s, -0.55 * s, -0.8 * s, -0.12 * s);
  ctx.lineTo(-0.8 * s, 0.12 * s);
  ctx.quadraticCurveTo(0.5 * s, 0.5 * s, s, 0.04 * s);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  // markings
  if (sp.spots) {
    ctx.fillStyle = sp.mark;
    SPOTS.forEach(([sx, sy, sr]) => {
      ctx.beginPath();
      ctx.arc(sx * s, sy * s, sr * s, 0, TAU);
      ctx.fill();
    });
  }

  // sheen, gill, pectoral fin
  ctx.fillStyle = "rgba(255,255,255,.3)";
  ctx.beginPath();
  ctx.ellipse(0.1 * s, -0.22 * s, 0.6 * s, 0.07 * s, -0.08, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,.25)";
  ctx.lineWidth = 0.05 * s;
  ctx.beginPath();
  ctx.arc(0.2 * s, 0.02 * s, 0.3 * s, -0.9, 0.9);
  ctx.stroke();
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.ellipse(0.3 * s, 0.18 * s, 0.28 * s, 0.1 * s, 0.6, 0, TAU);
  ctx.fill();

  // eye
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(0.72 * s, -0.08 * s, 0.1 * s, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#10151b";
  ctx.beginPath();
  ctx.arc(0.75 * s, -0.08 * s, 0.055 * s, 0, TAU);
  ctx.fill();

  ctx.restore();
}

/**
 * A small, calm food chain on the lake: a couple of dragonflies and midges hover over the water,
 * a few fish stalk them and leap to eat them, two ducks paddle along leaving wakes, and a few
 * butterflies and fireflies drift over the meadow. No birds. Eaten insects come back after a while.
 * Everything is drawn in the stage's own coordinates.
 */
export default function LakeWildlife() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0, h = 0, raf = 0, k = 1, now = 0;
    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
    // lake area, as fractions of the stage (the picture's waterline is at ~0.857)
    const lake = () => ({ x0: w * 0.145, x1: w * 0.97, y0: h * 0.87, y1: h * 0.985 });
    // how deep fish may swim at a given x: the left end of the lake is shallow (grass slope below)
    const band = (x: number): [number, number] => {
      const lo = h * 0.873;
      const hi = Math.max(lo + h * 0.008, Math.min(h * 0.935, shoreY(x / w) * h - h * 0.025));
      return [lo, hi];
    };

    /* ---- ripples and droplets ---- */
    type Ripple = { x: number; y: number; r: number; max: number };
    type Drop = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number };
    let ripples: Ripple[] = [];
    let drops: Drop[] = [];
    const addRipple = (x: number, y: number, max = 44) => ripples.push({ x, y, r: 2, max });
    const splash = (x: number, y: number, n: number) => {
      for (let i = 0; i < n; i++) {
        drops.push({ x, y, vx: rand(-1.2, 1.2) * k, vy: -rand(1.2, 3) * k, life: 0, max: rand(25, 45), size: rand(0.9, 1.6) * k });
      }
      addRipple(x, y, 40);
      addRipple(x, y, 24);
    };

    /* ---- insects ---- */
    type Insect = {
      kind: "dragonfly" | "midge"; hx: number; hy: number; ph: number; s: number; seg: number; segN: number;
      x: number; y: number; alive: boolean; held: boolean; born: number; respawn: number;
    };
    let insects: Insect[] = [];
    // each insect keeps its own slice of the lake, so they are spread from the left shore to the right
    const relocate = (it: Insect) => {
      const L = lake();
      const span = (L.x1 - L.x0 - 80) / it.segN;
      it.hx = L.x0 + 40 + (it.seg + rand(0.1, 0.9)) * span;
      it.hy = (it.kind === "dragonfly" ? rand(0.8, 0.87) : rand(0.84, 0.87)) * h;
      it.x = it.hx;
      it.y = it.hy;
    };
    const eat = (it: Insect) => {
      it.alive = false;
      it.held = false;
      it.respawn = now + rand(7000, 12000);
    };

    /* ---- fish ---- */
    type Fish = {
      x: number; y: number; vx: number; size: number; ph: number; seg: number; segN: number; sp: number;
      state: "swim" | "stalk" | "leap";
      wait: number; stalkFrames: number;
      target: Insect | null; tx: number;
      x0: number; y0: number; dx: number; hgt: number; t: number; frames: number; caught: boolean;
    };
    let fishes: Fish[] = [];
    const makeFish = (seg: number, segN: number): Fish => {
      const L = lake();
      const span = (L.x1 - L.x0 - 120) / segN;
      const x = L.x0 + 60 + (seg + rand(0.15, 0.85)) * span;
      const [lo, hi] = band(x);
      return {
        x, y: rand(lo, hi), seg, segN, sp: seg % SPECIES.length,
        vx: (Math.random() < 0.5 ? 1 : -1) * rand(0.12, 0.3) * k, size: rand(7, 10) * k, ph: rand(0, 6.28),
        state: "swim", wait: rand(120, 500), stalkFrames: 0, target: null, tx: 0,
        x0: 0, y0: 0, dx: 0, hgt: 0, t: 0, frames: 50, caught: false,
      };
    };
    const startLeap = (f: Fish) => {
      f.x0 = f.x;
      f.y0 = f.y;
      f.t = 0;
      f.caught = false;
      f.state = "leap";
    };
    const planHunt = (f: Fish) => {
      const maxH = h * 0.075;
      let best: Insect | null = null;
      let bd = Infinity;
      insects.forEach(it => {
        if (!it.alive || it.held) return;
        const rise = f.y - it.y;
        if (rise < 8 * k || rise > maxH) return;
        const d = Math.abs(it.x - f.x);
        if (d < bd && d < w * 0.35) { bd = d; best = it; }
      });
      if (best) {
        const it: Insect = best;
        it.held = true;
        f.target = it;
        f.dx = (it.x >= f.x ? 1 : -1) * rand(34, 52) * k;
        f.tx = it.x - f.dx / 2;
        f.hgt = f.y - it.y + 3 * k;
        f.frames = Math.round(rand(40, 50));
        f.stalkFrames = 0;
        f.state = "stalk";
      } else {
        f.wait = rand(200, 520);
      }
    };
    const updateFish = (f: Fish, step: number) => {
      if (f.state === "swim") {
        const L = lake();
        f.x += f.vx * step;
        if (f.x < L.x0 + 40 || f.x > L.x1 - 40) f.vx *= -1;
        const [lo, hi] = band(f.x);
        f.y = clamp(f.y + Math.sin(now / 2500 + f.ph) * 0.05 * step, lo, hi);
        f.wait -= step;
        if (f.wait <= 0) planHunt(f);
        return;
      }
      if (f.state === "stalk") {
        f.stalkFrames += step;
        const tgt = f.target;
        if (!tgt || !tgt.alive || f.stalkFrames > 600) {
          if (tgt) tgt.held = false;
          f.target = null;
          f.state = "swim";
          f.wait = rand(200, 450);
          return;
        }
        const d = f.tx - f.x;
        f.x += clamp(d, -1.8 * k * step, 1.8 * k * step);
        const [lo, hi] = band(f.x);
        f.y = clamp(f.y, lo, hi);
        if (Math.abs(d) < 3) startLeap(f);
        return;
      }
      // leap
      f.t += step / f.frames;
      if (f.target && !f.caught && f.t >= 0.5) {
        eat(f.target);
        f.caught = true;
      }
      if (f.t >= 1) {
        const L = lake();
        f.x = clamp(f.x0 + f.dx, L.x0 + 40, L.x1 - 40);
        f.y = f.y0;
        f.state = "swim";
        f.vx = (f.dx > 0 ? 1 : -1) * rand(0.12, 0.3) * k;
        f.wait = rand(300, 700);
        f.target = null;
        splash(f.x, f.y, 5);
      }
    };

    /* ---- ducks ---- */
    type Duck = {
      x: number; y: number; dir: 1 | -1; speed: number; size: number; ph: number; male: boolean;
      dip: number; dipT: number; nextDip: number;
    };
    let ducks: Duck[] = [];
    const makeDuck = (seg: number, segN: number): Duck => {
      const L = lake();
      const span = (L.x1 - L.x0 - 200) / segN;
      return {
        x: L.x0 + 100 + (seg + rand(0.2, 0.8)) * span,
        y: h * (0.884 + 0.012 * (seg % 3)),
        dir: Math.random() < 0.5 ? 1 : -1,
        speed: rand(0.12, 0.2) * k, size: rand(9, 11) * k, ph: rand(0, 6.28), male: seg % 2 === 0,
        dip: 0, dipT: 0, nextDip: rand(300, 900),
      };
    };
    const updateDuck = (d: Duck, step: number) => {
      const L = lake();
      d.x += d.dir * d.speed * step * (1 - d.dip * 0.8);
      if (d.x < L.x0 + 60) d.dir = 1;
      else if (d.x > L.x1 - 60) d.dir = -1;
      d.nextDip -= step;
      if (d.dipT <= 0 && d.nextDip <= 0) {
        d.dipT = 70;
        d.nextDip = rand(400, 1100);
      }
      if (d.dipT > 0) {
        d.dipT -= step;
        d.dip = Math.sin(Math.PI * clamp(1 - d.dipT / 70, 0, 1));
        if (d.dipT <= 0) {
          d.dip = 0;
          addRipple(d.x + d.dir * d.size * 1.1, d.y + 2 * k, 24);
        }
      }
    };
    const drawDuck = (d: Duck, time: number) => {
      const s = d.size;
      const male = d.male;
      ctx.save();
      ctx.translate(d.x, d.y + Math.sin(time / 900 + d.ph) * 0.5 * k);
      ctx.scale(d.dir, 1);

      // reflection
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = male ? "#3a4a55" : "#4a3a2c";
      ctx.beginPath();
      ctx.ellipse(0.1 * s, 0.65 * s, s, 0.2 * s, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      // everything above the waterline
      ctx.save();
      ctx.beginPath();
      ctx.rect(-3 * s, -3 * s, 6 * s, 3.42 * s);
      ctx.clip();

      ctx.fillStyle = male ? "#8a9199" : "#6e5238";
      ctx.beginPath(); // tail
      ctx.moveTo(-0.8 * s, -0.1 * s);
      ctx.lineTo(-1.35 * s, -0.5 * s);
      ctx.lineTo(-0.7 * s, 0.2 * s);
      ctx.closePath();
      ctx.fill();

      const body = ctx.createLinearGradient(0, -0.45 * s, 0, 0.55 * s);
      body.addColorStop(0, male ? "#b9bfc5" : "#a98558");
      body.addColorStop(1, male ? "#8a9199" : "#6e5238");
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(0, 0.05 * s, s, 0.5 * s, 0, 0, TAU);
      ctx.fill();
      if (male) {
        ctx.fillStyle = "#7a4a2e"; // chestnut breast
        ctx.beginPath();
        ctx.ellipse(0.7 * s, 0, 0.4 * s, 0.42 * s, 0, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = male ? "#7d848c" : "#5e4630"; // folded wing
      ctx.beginPath();
      ctx.ellipse(-0.15 * s, -0.05 * s, 0.6 * s, 0.28 * s, -0.1, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#4a7bb8"; // wing patch
      ctx.beginPath();
      ctx.ellipse(-0.35 * s, 0.03 * s, 0.18 * s, 0.06 * s, 0, 0, TAU);
      ctx.fill();

      // neck and head, ducking down to feed
      const hx = (1.0 + 0.3 * d.dip) * s;
      const hy = (-0.78 + 1.1 * d.dip) * s;
      const headCol = male ? "#2a7a58" : "#8a6a48";
      ctx.strokeStyle = headCol;
      ctx.lineWidth = 0.34 * s;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0.75 * s, -0.25 * s);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.fillStyle = headCol;
      ctx.beginPath();
      ctx.arc(hx, hy, 0.3 * s, 0, TAU);
      ctx.fill();
      ctx.fillStyle = male ? "#d9b83a" : "#d9892f";
      ctx.beginPath();
      ctx.moveTo(hx + 0.22 * s, hy - 0.08 * s);
      ctx.lineTo(hx + 0.7 * s, hy + 0.06 * s);
      ctx.lineTo(hx + 0.22 * s, hy + 0.16 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#0b0b0d";
      ctx.beginPath();
      ctx.arc(hx + 0.1 * s, hy - 0.07 * s, 0.05 * s, 0, TAU);
      ctx.fill();
      ctx.restore();

      // ring where the body meets the water
      ctx.strokeStyle = "rgba(255,236,210,.3)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0.42 * s, 1.15 * s, 0.12 * s, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    };

    /* ---- fireflies and butterflies on the meadow ---- */
    type Glow = { hx: number; hy: number; ph: number; s: number };
    let fireflies: Glow[] = [];
    type Butterfly = { hx: number; hy: number; ph: number; s: number; c1: string; c2: string };
    let butterflies: Butterfly[] = [];
    // two soft colours only
    const BUTTERFLY_COLORS: [string, string][] = [["#f2c27a", "#c9803a"], ["#a9d2f0", "#5a86b8"]];

    const drawButterfly = (b: Butterfly, time: number) => {
      const x = b.hx + Math.sin(time / 1800 + b.ph) * 50 * k + Math.sin(time / 530 + b.ph * 2) * 6;
      const y = b.hy + Math.sin(time / 1300 + b.ph * 1.3) * 26 * k + Math.sin(time / 260 + b.ph) * 3;
      const s = b.s;
      const fw = 0.25 + 0.75 * Math.abs(Math.sin(time / 110 + b.ph));
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.cos(time / 1800 + b.ph) * 0.3);
      [1, -1].forEach(side => {
        ctx.save();
        ctx.scale(side * fw, 1);
        ctx.fillStyle = b.c1;
        ctx.beginPath();
        ctx.ellipse(0.7 * s, -0.4 * s, 0.7 * s, 0.55 * s, 0.4, 0, TAU);
        ctx.fill();
        ctx.fillStyle = b.c2;
        ctx.beginPath();
        ctx.ellipse(0.55 * s, 0.35 * s, 0.5 * s, 0.4 * s, -0.3, 0, TAU);
        ctx.fill();
        ctx.restore();
      });
      ctx.fillStyle = "#2a2230";
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.12 * s, 0.6 * s, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      k = Math.max(0.75, h / 1000);
      const small = w < 640;

      const spawn = (kind: Insect["kind"], count: number, sMin: number, sMax: number) =>
        Array.from({ length: count }, (_, i) => {
          const it: Insect = {
            kind, s: rand(sMin, sMax) * k, seg: i, segN: count, hx: 0, hy: 0, ph: rand(0, 6.28),
            x: 0, y: 0, alive: true, held: false, born: 0, respawn: 0,
          };
          relocate(it);
          return it;
        });
      insects = [...spawn("dragonfly", small ? 1 : 2, 5, 7), ...spawn("midge", small ? 3 : 6, 1.1, 1.6)];
      const fishCount = small ? 2 : 3;
      fishes = Array.from({ length: fishCount }, (_, i) => makeFish(i, fishCount));
      const duckCount = small ? 1 : 2;
      ducks = Array.from({ length: duckCount }, (_, i) => makeDuck(i, duckCount));
      fireflies = Array.from({ length: small ? 3 : 6 }, () => ({
        hx: rand(0.02, 0.4) * w, hy: rand(0.6, 0.88) * h, ph: rand(0, 6.28), s: rand(1.4, 2.2),
      }));
      butterflies = Array.from({ length: small ? 1 : 2 }, (_, i) => {
        const [c1, c2] = BUTTERFLY_COLORS[i % BUTTERFLY_COLORS.length];
        return { hx: rand(0.03, 0.3) * w, hy: rand(0.78, 0.92) * h, ph: rand(0, 6.28), s: rand(3.5, 4.5) * k, c1, c2 };
      });
      ripples = [];
      drops = [];
    };

    const drawDragonfly = (it: Insect, alpha: number) => {
      const heading = Math.cos(now / 2300 + it.ph) * 0.35;
      const s = it.s;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(it.x, it.y);
      ctx.rotate(heading);
      ctx.shadowColor = "#7ee8e0";
      ctx.shadowBlur = 4;
      ctx.fillStyle = "rgba(200,255,250,.5)";
      const flap = 0.35 + 0.65 * Math.abs(Math.sin(now / 38 + it.ph));
      [-1, 1].forEach(side => {
        [0.1, 0.9].forEach(off => {
          ctx.beginPath();
          ctx.ellipse(s * off * 0.5, side * s * 0.9 * flap, s * 0.9, s * 0.22, side * 0.35, 0, TAU);
          ctx.fill();
        });
      });
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "#1c6f78";
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-s * 1.8, 0);
      ctx.lineTo(s * 0.9, 0);
      ctx.stroke();
      ctx.fillStyle = "#2cc5c9";
      ctx.beginPath();
      ctx.arc(s * 0.95, 0, s * 0.28, 0, TAU);
      ctx.fill();
      ctx.restore();
    };

    let last = performance.now();
    const draw = (time: number) => {
      now = time;
      const step = Math.min(Math.max(time - last, 0) / 16.67, 3);
      last = time;
      ctx.clearRect(0, 0, w, h);

      /* ---------- update ---------- */
      insects.forEach(it => {
        if (!it.alive) {
          if (time >= it.respawn) {
            it.alive = true;
            it.held = false;
            it.born = time;
            relocate(it);
          }
          return;
        }
        if (it.held) return; // a fish is lining up its jump: hold still
        if (it.kind === "dragonfly") {
          it.x = it.hx + Math.sin(time / 2300 + it.ph) * 70 * k + Math.sin(time / 600 + it.ph) * 6;
          it.y = it.hy + Math.sin(time / 1700 + it.ph * 2) * 14 * k;
        } else {
          it.x = it.hx + Math.sin(time / 900 + it.ph) * 18 * k + Math.sin(time / 230 + it.ph * 3) * 5;
          it.y = it.hy + Math.sin(time / 700 + it.ph * 1.7) * 8 * k + Math.sin(time / 190 + it.ph) * 3;
        }
      });
      fishes.forEach(f => updateFish(f, step));
      ducks.forEach(d => updateDuck(d, step));

      /* ---------- ripples ---------- */
      ripples = ripples.filter(r => r.r < r.max);
      ripples.forEach(r => {
        r.r += 0.55 * step;
        const a = (1 - r.r / r.max) * 0.4;
        ctx.strokeStyle = `rgba(255,226,200,${a})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, r.r, r.r * 0.26, 0, 0, TAU);
        ctx.stroke();
      });

      /* ---------- leaping fish (swimming ones stay hidden under the water) ---------- */
      fishes.forEach(f => {
        if (f.state !== "leap") return;
        const t = Math.min(f.t, 1);
        const x = f.x0 + f.dx * t;
        const y = f.y0 - Math.sin(Math.PI * t) * f.hgt;
        const ang = Math.atan2(-f.hgt * Math.PI * Math.cos(Math.PI * t), Math.abs(f.dx));
        drawFishModel(ctx, x, y, ang, f.dx > 0 ? 1 : -1, f.size, SPECIES[f.sp], Math.sin(time / 55 + f.ph) * 0.3);
      });

      /* ---------- ducks ---------- */
      ducks.forEach(d => drawDuck(d, time));

      /* ---------- insects ---------- */
      insects.forEach(it => {
        if (!it.alive) return;
        const a = Math.min(1, (time - it.born) / 800);
        if (it.kind === "dragonfly") {
          drawDragonfly(it, a);
        } else {
          ctx.save();
          ctx.globalAlpha = 0.8 * a;
          ctx.fillStyle = "#efe7d2";
          ctx.shadowColor = "#fff2c8";
          ctx.shadowBlur = 3;
          ctx.beginPath();
          ctx.arc(it.x, it.y, it.s, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      });

      /* ---------- butterflies ---------- */
      butterflies.forEach(b => drawButterfly(b, time));

      /* ---------- splash droplets ---------- */
      drops = drops.filter(d => d.life < d.max);
      drops.forEach(d => {
        d.life += step;
        d.vy += 0.12 * k * step;
        d.x += d.vx * step;
        d.y += d.vy * step;
        ctx.fillStyle = `rgba(255,244,232,${(1 - d.life / d.max) * 0.8})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size, 0, TAU);
        ctx.fill();
      });

      /* ---------- fireflies: low, soft glow ---------- */
      fireflies.forEach(f => {
        const x = f.hx + Math.sin(time / 2600 + f.ph) * 40;
        const y = f.hy + Math.sin(time / 1900 + f.ph * 1.7) * 26;
        const a = 0.12 + 0.3 * (Math.sin(time / 900 + f.ph) + 1) / 2;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = "#ffe9a8";
        ctx.shadowColor = "#ffc857";
        ctx.shadowBlur = 7;
        ctx.beginPath();
        ctx.arc(x, y, f.s, 0, TAU);
        ctx.fill();
        ctx.restore();
      });

      raf = requestAnimationFrame(draw);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    raf = requestAnimationFrame(draw);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="absolute inset-0 w-full h-full pointer-events-none" />;
}