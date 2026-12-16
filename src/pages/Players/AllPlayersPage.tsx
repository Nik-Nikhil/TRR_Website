// src/pages/Players/AllPlayersPage.tsx
import { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Search, X, ArrowRight, Eye, EyeOff, ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { type Player } from "../../data/players";
import { PlayerService } from "../../services/supabaseService";
import { mapDatabasePlayerToFrontend } from "../../utils/playerMapper";
import WaterBackdrop from "../../components/3d/WaterBackdrop";

const BG = "/22.png";

// Box that contains the lake on 22.png, as fractions of the picture (the 1920x1080 file).
// x = centre line, top/bottom = where the water starts and ends, halfWidth = half of its width.
// It runs a little past the picture on the right and bottom so the water reaches the edges.
const WATER = { x: 0.5742, top: 0.8426, bottom: 1.0185, halfWidth: 0.4363, topWidth: 1 };

// The lake's edge traced from 22.png, in picture pixels (1920 x 1080), clockwise from the left
// end of the shore: along the waterline at the foot of the castle rock, off the right edge,
// then back along the grass slope where the knight stands. Move a point to pull the water edge.
const LAKE_PX: [number, number][] = [
  [275, 925], [330, 915], [400, 916], [500, 919], [600, 923], [700, 925], [900, 925], [1100, 921],
  [1300, 923], [1500, 925], [1700, 919], [1940, 917],
  [1940, 1100], [990, 1100], [980, 1080], [850, 1056], [706, 1047], [530, 1029], [318, 1003], [275, 994],
];
const LAKE = [LAKE_PX.map(([x, y]) => [x / 1920, y / 1080] as [number, number])];

// The water is gold by default (it was made for the Home sunset). This turns it cold lake grey-blue.
const WATER_TINT = "hue-rotate(170deg) saturate(0.45) brightness(0.85)";
// How the water mixes with the picture. "overlay" keeps the reflections showing through.
// Try "screen" for a brighter shimmer or "soft-light" for a quieter one.
const WATER_BLEND = "overlay";
const WATER_OPACITY = 0.9;

// Red lights on the towers and pillars of 22.png, in picture pixels (1920 x 1080).
// beam = y where the light beam above the tower ends (0 = top of the picture). Move a point to nudge a light.
const RED_LIGHTS: { x: number; y: number; r: number; k: number; beam?: number; bw?: number }[] = [
  { x: 1467, y: 268, r: 64, k: 1.0, beam: 0, bw: 20 },   // flame on top of the keep
  { x: 1405, y: 410, r: 34, k: 0.9 },                    // big tower in front
  { x: 722, y: 722, r: 30, k: 0.9, beam: 540, bw: 10 },  // pillar in the water
  { x: 373, y: 768, r: 20, k: 0.7, beam: 640, bw: 7 },   // far pillar on the shore
  { x: 1217, y: 432, r: 19, k: 0.7, beam: 360, bw: 6 },
  { x: 1147, y: 462, r: 15, k: 0.6, beam: 410, bw: 5 },
  { x: 1108, y: 482, r: 13, k: 0.5, beam: 440, bw: 5 },
  { x: 1303, y: 300, r: 15, k: 0.6 },
  { x: 1397, y: 262, r: 14, k: 0.6 },
];
// The golden ancient statue at the foot of the castle rock.
const ANCIENT = { x: 1597, y: 808, r: 70 };

// The thin waterfall down the cliff face on the right, and the spots where water meets rock
// (foam and mist). Picture pixels again.
const FALL = { x: 1697, top: 650, bottom: 905 };
const FOAM = [
  { x: 1706, y: 906, w: 52, mist: 1 },    // foot of the waterfall
  { x: 1425, y: 911, w: 44, mist: 0.6 },  // base of the big tower
  { x: 722, y: 906, w: 28, mist: 0.4 },   // base of the pillar in the water
];

const ROLES = [
  { label: "Carry", pos: 1 },
  { label: "Mid", pos: 2 },
  { label: "Offlane", pos: 3 },
  { label: "Soft Support", pos: 4 },
  { label: "Hard Support", pos: 5 },
];
const MEDALS = ["Herald", "Guardian", "Crusader", "Archon", "Legend", "Ancient", "Divine", "Immortal"];

const hasRole = (p: Player, role: (typeof ROLES)[number]) =>
  (p.roles || []).some(r => r?.label === role.label || r?.iconSrc?.endsWith(`pos_${role.pos}.png`));
const hasMedal = (p: Player, medal: string) =>
  String(p.currentMedalId || "").toLowerCase().startsWith(medal.toLowerCase());

// Roster geometry: each row is a nameplate; rows fill a column top to bottom, then the next column.
const ROW_H = 46;
const ROW_GAP = 6;
const COL_W = 268;

const STYLES = `
.trr-hscroll { scrollbar-width: thin; scrollbar-color: rgba(251,191,36,.5) rgba(255,255,255,.06); }
.trr-hscroll::-webkit-scrollbar { height: 6px; }
.trr-hscroll::-webkit-scrollbar-track { background: rgba(255,255,255,.06); border-radius: 9px; }
.trr-hscroll::-webkit-scrollbar-thumb { background: rgba(251,191,36,.5); border-radius: 9px; }
`;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function getInitials(name: string): string {
  if (!name) return "??";
  const words = name.trim().split(" ");
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function accentFor(name: string): string {
  const colors = ["#d4a847", "#c8892a", "#e8c96a", "#b87333", "#d4622a", "#e8a030", "#c4702e", "#f0c040"];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

/** The fixed page needs to know the footer height so the lake sits right above it. */
function useFooterHeight() {
  const [height, setHeight] = useState(96);
  useEffect(() => {
    const footer = document.querySelector("footer");
    if (!footer) return;
    const ro = new ResizeObserver(() => setHeight(footer.getBoundingClientRect().height));
    ro.observe(footer);
    return () => ro.disconnect();
  }, []);
  return height;
}

/* -------------------------------------------------------------------------- */
/*  Clouds and low fog drifting across the sky                                */
/* -------------------------------------------------------------------------- */

/** Soft clouds and a few low fog banks, drawn once as sprites and slid slowly across the sky. */
function SkyClouds() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0, h = 0, raf = 0;
    const rand = (a: number, b: number) => a + Math.random() * (b - a);

    type Cloud = { sprite: HTMLCanvasElement; x: number; y: number; speed: number; alpha: number };
    let clouds: Cloud[] = [];

    // Round puffs with a flat, shaded underside, lit warm from above.
    const makeSprite = (cw: number, ch: number, puffs: number) => {
      const c = document.createElement("canvas");
      c.width = Math.ceil(cw);
      c.height = Math.ceil(ch);
      const g = c.getContext("2d");
      if (!g) return c;
      for (let i = 0; i < puffs; i++) {
        const t = i / (puffs - 1);
        const hump = Math.sin(t * Math.PI); // middle puffs rise higher
        const bx = cw * (0.12 + 0.76 * t) + rand(-0.04, 0.04) * cw;
        const r = ch * rand(0.28, 0.5) * (0.6 + 0.5 * hump);
        const by = ch * 0.62 - hump * ch * rand(0.1, 0.28);
        const grad = g.createRadialGradient(bx, by - r * 0.25, r * 0.1, bx, by, r);
        grad.addColorStop(0, "rgba(255,242,228,.85)");
        grad.addColorStop(0.55, "rgba(232,214,205,.4)");
        grad.addColorStop(1, "rgba(210,195,195,0)");
        g.fillStyle = grad;
        g.beginPath();
        g.arc(bx, by, r, 0, Math.PI * 2);
        g.fill();
      }
      g.globalCompositeOperation = "source-atop";
      const shade = g.createLinearGradient(0, ch * 0.3, 0, ch * 0.85);
      shade.addColorStop(0, "rgba(60,50,62,0)");
      shade.addColorStop(1, "rgba(60,50,62,.55)");
      g.fillStyle = shade;
      g.fillRect(0, 0, cw, ch);
      return c;
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const small = w < 640;

      const sky: Cloud[] = Array.from({ length: small ? 5 : 12 }, () => {
        const cw = w * rand(0.2, 0.5);
        const ch = cw * 0.34;
        return {
          sprite: makeSprite(cw, ch, 8 + Math.floor(rand(0, 6))),
          x: rand(-cw, w),
          y: rand(0.0, 0.5) * h,
          speed: rand(0.04, 0.17) * (w / 1920),
          alpha: rand(0.2, 0.42),
        };
      });
      // long, flat fog banks hugging the rock, slower and fainter
      const fog: Cloud[] = Array.from({ length: small ? 2 : 4 }, () => {
        const cw = w * rand(0.5, 0.9);
        const ch = cw * 0.16;
        return {
          sprite: makeSprite(cw, ch, 14),
          x: rand(-cw, w),
          y: rand(0.5, 0.68) * h,
          speed: rand(0.02, 0.06) * (w / 1920),
          alpha: rand(0.14, 0.24),
        };
      });
      clouds = [...sky, ...fog];
    };

    let last = performance.now();
    const draw = (time: number) => {
      const step = Math.min(Math.max(time - last, 0) / 16.67, 3);
      last = time;
      ctx.clearRect(0, 0, w, h);
      clouds.forEach(c => {
        const sw = c.sprite.width;
        c.x += c.speed * step;
        if (c.x > w) c.x = -sw;
        // fade in at the left edge and out at the right edge
        const edge = Math.max(0, Math.min(1, (c.x + sw) / (sw * 0.6), (w - c.x) / (sw * 0.6)));
        ctx.globalAlpha = c.alpha * edge;
        ctx.drawImage(c.sprite, c.x, c.y, sw, c.sprite.height);
      });
      ctx.globalAlpha = 1;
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

/* -------------------------------------------------------------------------- */
/*  Waterfall                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The thin waterfall on the cliff at the right: streaks of water sliding down the rock, mist rising
 * where it lands, and pulsing foam where water meets stone at the foot of the towers.
 */
function Waterfall() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0, h = 0, raf = 0;
    const rand = (a: number, b: number) => a + Math.random() * (b - a);

    const strands = Array.from({ length: 7 }, (_, i) => ({
      dx: (i - 3) * 1.2 + rand(-0.5, 0.5),
      len: rand(5, 12),
      gap: rand(10, 26),
      speed: rand(0.09, 0.16),
      alpha: rand(0.35, 0.75),
      width: rand(0.9, 1.8),
      sway: rand(0, 6.28),
    }));

    type Puff = { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number };
    let puffs: Puff[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      puffs = [];
    };

    let last = performance.now();
    const draw = (time: number) => {
      const step = Math.min(Math.max(time - last, 0) / 16.67, 3);
      last = time;
      const s = w / 1920;
      ctx.clearRect(0, 0, w, h);

      const x = FALL.x * s;
      const top = FALL.top * s;
      const bottom = FALL.bottom * s;

      // soft body of the water, fading in below the lip and out at the foot
      const core = ctx.createLinearGradient(0, top, 0, bottom);
      core.addColorStop(0, "rgba(230,242,255,0)");
      core.addColorStop(0.15, "rgba(230,242,255,.22)");
      core.addColorStop(0.85, "rgba(230,242,255,.16)");
      core.addColorStop(1, "rgba(230,242,255,0)");
      ctx.fillStyle = core;
      ctx.fillRect(x - 2.5 * s, top, 5 * s, bottom - top);

      // bright streaks sliding down
      ctx.lineCap = "round";
      strands.forEach(st => {
        ctx.setLineDash([st.len * s, st.gap * s]);
        ctx.lineDashOffset = -(time * st.speed * s);
        ctx.strokeStyle = `rgba(236,246,255,${st.alpha * (0.85 + 0.15 * Math.sin(time / 400 + st.sway))})`;
        ctx.lineWidth = Math.max(0.8, st.width * s);
        ctx.beginPath();
        ctx.moveTo(x + st.dx * s, top);
        ctx.lineTo(x + st.dx * s + Math.sin(time / 900 + st.sway) * 0.8 * s, bottom);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // foam rings and rising mist where water meets rock
      FOAM.forEach((f, i) => {
        const fx = f.x * s;
        const fy = f.y * s;
        const pulse = 0.7 + 0.3 * Math.sin(time / (300 + i * 90) + i);
        ctx.strokeStyle = `rgba(240,248,255,${0.35 * pulse})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(fx, fy, f.w * s * 0.5 * (0.85 + 0.15 * pulse), 3 * s * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(245,250,255,${0.18 * pulse})`;
        ctx.beginPath();
        ctx.ellipse(fx, fy, f.w * s * 0.35, 2.2 * s, 0, 0, Math.PI * 2);
        ctx.fill();

        if (Math.random() < 0.12 * f.mist * step) {
          puffs.push({
            x: fx + rand(-f.w, f.w) * 0.4 * s,
            y: fy - 2 * s,
            vx: rand(-0.15, 0.15) * s,
            vy: -rand(0.15, 0.4) * s,
            r: rand(10, 22) * s * (f.mist + 0.4),
            life: 0,
            max: rand(120, 220),
          });
        }
      });

      puffs = puffs.filter(p => p.life < p.max);
      puffs.forEach(p => {
        p.life += step;
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.r += 0.05 * s * step;
        const a = Math.sin((Math.PI * p.life) / p.max) * 0.16;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        g.addColorStop(0, `rgba(245,250,255,${a})`);
        g.addColorStop(1, "rgba(220,235,250,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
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

/* -------------------------------------------------------------------------- */
/*  Red and bright light on the towers and the ancient                        */
/* -------------------------------------------------------------------------- */

/**
 * Pulsing red lights and beams on the towers, a crimson surge with a flash of lightning on the
 * keep every so often, embers rising from the flame, a golden glow on the ancient statue,
 * low sun on the right peak, and red shimmer on the water under the big towers.
 */
function TowerLights() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0, h = 0, raf = 0;
    const rand = (a: number, b: number) => a + Math.random() * (b - a);

    type Ember = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number };
    let embers: Ember[] = [];
    let surge = 0;
    let nextSurge = 4000;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const glow = (x: number, y: number, r: number, inner: string, mid: string) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, inner);
      g.addColorStop(0.3, mid);
      g.addColorStop(1, "rgba(255,30,15,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };

    let last = performance.now();
    const draw = (time: number) => {
      const step = Math.min(Math.max(time - last, 0) / 16.67, 3);
      last = time;
      const s = w / 1920;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";

      if (time > nextSurge) {
        surge = 1;
        nextSurge = time + rand(7000, 15000);
      }
      surge *= Math.pow(0.93, step);

      // low sun on the right peak
      {
        const a = 0.18 * (0.7 + 0.3 * Math.sin(time / 3500));
        const g = ctx.createRadialGradient(w, 430 * s, 0, w, 430 * s, 300 * s);
        g.addColorStop(0, `rgba(255,214,150,${a})`);
        g.addColorStop(1, "rgba(255,190,110,0)");
        ctx.fillStyle = g;
        ctx.fillRect(w - 320 * s, 430 * s - 320 * s, 320 * s, 640 * s);
      }

      // red shimmer on the water under the big towers
      [{ x: 722, y: 985, size: 90 }, { x: 1405, y: 985, size: 110 }].forEach((p, i) => {
        const a = 0.2 * (0.65 + 0.35 * Math.sin(time / 700 + i * 2)) * (1 + surge * 0.8);
        ctx.save();
        ctx.translate(p.x * s, p.y * s);
        ctx.scale(0.17, 1);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, p.size * s);
        g.addColorStop(0, `rgba(255,80,60,${a})`);
        g.addColorStop(1, "rgba(255,40,20,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // golden light on the ancient statue
      {
        const breath = 0.6 + 0.4 * Math.sin(time / 1800);
        const r = ANCIENT.r * s * (1.1 + 0.15 * breath);
        const g = ctx.createRadialGradient(ANCIENT.x * s, ANCIENT.y * s, 0, ANCIENT.x * s, ANCIENT.y * s, r);
        g.addColorStop(0, `rgba(255,232,170,${0.5 * breath})`);
        g.addColorStop(0.5, `rgba(255,190,90,${0.18 * breath})`);
        g.addColorStop(1, "rgba(255,170,60,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ANCIENT.x * s, ANCIENT.y * s, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // tower lights and beams
      RED_LIGHTS.forEach((l, i) => {
        const main = i === 0;
        const pulse = 0.65 + 0.35 * Math.sin(time / (900 + i * 130) + i);
        const flicker = 0.9 + 0.1 * Math.sin(time / 70 + i * 3);
        const a = l.k * pulse * flicker * (1 + (main ? surge * 1.2 : surge * 0.4));
        const px = l.x * s;
        const py = l.y * s;

        if (l.beam !== undefined && l.bw) {
          const top = l.beam * s;
          const bg = ctx.createLinearGradient(0, py, 0, top);
          bg.addColorStop(0, `rgba(255,70,50,${Math.min(0.55 * a, 0.9)})`);
          bg.addColorStop(1, "rgba(255,40,30,0)");
          ctx.fillStyle = bg;
          ctx.fillRect(px - (l.bw * s) / 2, top, l.bw * s, py - top);
          const cg = ctx.createLinearGradient(0, py, 0, top);
          cg.addColorStop(0, `rgba(255,205,195,${Math.min(0.45 * a, 0.8)})`);
          cg.addColorStop(1, "rgba(255,160,150,0)");
          ctx.fillStyle = cg;
          ctx.fillRect(px - (l.bw * s) / 6, top, (l.bw * s) / 3, py - top);
        }

        const r = l.r * s * (1.5 + 0.35 * pulse);
        glow(px, py, r, `rgba(255,225,215,${Math.min(0.9 * a, 1)})`, `rgba(255,70,50,${Math.min(0.55 * a, 0.9)})`);
      });

      // lightning down the beam of the keep
      if (surge > 0.35) {
        const l = RED_LIGHTS[0];
        ctx.strokeStyle = `rgba(255,205,195,${surge})`;
        ctx.lineWidth = Math.max(1, 1.6 * s);
        ctx.shadowColor = "#ff2a1a";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        let x = l.x * s;
        let y = l.y * s;
        ctx.moveTo(x, y);
        while (y > 0) {
          y -= rand(18, 34) * s;
          x += rand(-14, 14) * s;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // embers rising from the flame
      if (embers.length < 50 && Math.random() < 0.35 * step) {
        embers.push({
          x: (1467 + rand(-16, 16)) * s,
          y: 274 * s,
          vx: rand(-0.15, 0.25) * s,
          vy: -rand(0.35, 0.9) * s,
          life: 0,
          max: rand(70, 150),
          size: rand(0.8, 1.8) * Math.max(0.7, s),
        });
      }
      embers = embers.filter(e => e.life < e.max);
      embers.forEach(e => {
        e.life += step;
        e.x += e.vx * step + Math.sin(time / 300 + e.max) * 0.2 * s;
        e.y += e.vy * step;
        ctx.fillStyle = `rgba(255,150,70,${(1 - e.life / e.max) * 0.9})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.globalCompositeOperation = "source-over";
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

/* -------------------------------------------------------------------------- */
/*  Wildlife: a small food chain                                              */
/* -------------------------------------------------------------------------- */

type BirdLook = {
  body: string; belly: string; wing: string; tip: string; beak: string; throat?: string;
  forked: boolean; wingLen: number; wingW: number; head: number; beakLen: number;
};

const BIRDS: Record<"gull" | "swallow" | "crow", BirdLook> = {
  gull: { body: "#f6f3ec", belly: "#ffffff", wing: "#a9b3bd", tip: "#14171c", beak: "#f2b632", forked: false, wingLen: 2.5, wingW: 0.62, head: 0.3, beakLen: 0.5 },
  swallow: { body: "#1d2d52", belly: "#f0d9b5", wing: "#1b2748", tip: "#0c1325", beak: "#101114", throat: "#c9743a", forked: true, wingLen: 2.1, wingW: 0.36, head: 0.27, beakLen: 0.28 },
  crow: { body: "#0c0d12", belly: "#16181f", wing: "#12141b", tip: "#050609", beak: "#1b1c20", forked: false, wingLen: 2.4, wingW: 0.66, head: 0.3, beakLen: 0.55 },
};

/**
 * One bird in side view, facing right, body length about 2s. Two wings (the far one darker) swing
 * with `flap` (-1 down to 1 up); `tuck` folds them for a dive; `carry` puts a fish in the beak.
 */
function drawBirdModel(
  ctx: CanvasRenderingContext2D,
  look: BirdLook,
  s: number,
  flap: number,
  opts: { tuck?: number; carry?: boolean; time?: number } = {},
) {
  const tuck = opts.tuck ?? 0;
  const ang = flap * 1.05;
  const L = look.wingLen * s * (1 - 0.45 * tuck);
  const W = look.wingW * s;
  const shoulder = { x: 0.15 * s, y: -0.1 * s };

  ctx.shadowColor = "rgba(255,236,214,.3)";
  ctx.shadowBlur = 3;

  const wing = (a: number, alpha: number, dx: number) => {
    const sin = Math.sin(a);
    const cos = Math.cos(a);
    const sx = shoulder.x + dx;
    const sy = shoulder.y;
    const tx = sx - L * 0.42 * cos;
    const ty = sy - L * sin;
    ctx.save();
    ctx.globalAlpha *= alpha;
    const g = ctx.createLinearGradient(sx, sy, tx, ty);
    g.addColorStop(0, look.wing);
    g.addColorStop(0.68, look.wing);
    g.addColorStop(0.8, look.tip);
    g.addColorStop(1, look.tip);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(sx + 0.35 * s, sy + 0.02 * s);
    ctx.quadraticCurveTo(sx + 0.1 * s - L * 0.12 * cos, sy - L * sin * 0.7 - W * 0.6 * cos, tx, ty);
    ctx.quadraticCurveTo(sx - L * 0.35 * cos - W * 0.2, sy - L * sin * 0.35 + W * 0.9, sx - 0.55 * s, sy + 0.06 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // far wing, behind the body
  wing(ang * 0.85 - 0.12, 0.7, -0.1 * s);

  // tail
  ctx.fillStyle = look.body;
  ctx.beginPath();
  if (look.forked) {
    ctx.moveTo(-0.8 * s, -0.06 * s);
    ctx.lineTo(-1.95 * s, -0.3 * s);
    ctx.lineTo(-1.45 * s, 0);
    ctx.lineTo(-1.95 * s, 0.28 * s);
    ctx.lineTo(-0.8 * s, 0.08 * s);
  } else {
    ctx.moveTo(-0.8 * s, -0.08 * s);
    ctx.lineTo(-1.7 * s, -0.22 * s);
    ctx.lineTo(-1.75 * s, 0.14 * s);
    ctx.lineTo(-0.8 * s, 0.1 * s);
  }
  ctx.closePath();
  ctx.fill();

  // body and belly
  ctx.fillStyle = look.body;
  ctx.beginPath();
  ctx.ellipse(0, 0, s, 0.36 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = look.belly;
  ctx.beginPath();
  ctx.ellipse(0.08 * s, 0.14 * s, 0.88 * s, 0.2 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // head, throat, beak, eye
  const hx = 0.98 * s;
  const hy = -0.16 * s;
  ctx.fillStyle = look.body;
  ctx.beginPath();
  ctx.arc(hx, hy, look.head * s, 0, Math.PI * 2);
  ctx.fill();
  if (look.throat) {
    ctx.fillStyle = look.throat;
    ctx.beginPath();
    ctx.ellipse(hx + 0.08 * s, hy + 0.12 * s, 0.2 * s, 0.12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const bx = hx + look.head * s * 0.85;
  ctx.fillStyle = look.beak;
  ctx.beginPath();
  ctx.moveTo(bx, hy - 0.07 * s);
  ctx.lineTo(bx + look.beakLen * s, hy + 0.03 * s);
  ctx.lineTo(bx, hy + 0.1 * s);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#0b0b0d";
  ctx.beginPath();
  ctx.arc(hx + look.head * s * 0.3, hy - 0.04 * s, 0.06 * s, 0, Math.PI * 2);
  ctx.fill();

  // near wing, in front of the body
  wing(ang, 1, 0);

  // a fish held in the beak
  if (opts.carry) {
    const t = opts.time ?? 0;
    ctx.save();
    ctx.translate(bx + look.beakLen * s * 0.55, hy + 0.2 * s);
    ctx.rotate(0.55 + Math.sin(t / 90) * 0.18);
    ctx.fillStyle = "#cfdbe1";
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.55 * s, 0.17 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-0.45 * s, 0);
    ctx.lineTo(-0.85 * s, -0.2 * s);
    ctx.lineTo(-0.85 * s, 0.2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/**
 * The food chain on the lake: midges and dragonflies hover over the water, fish stalk them and leap
 * to eat them, swallows chase them through the air, and gulls watch the water for fish, stoop down
 * with a splash and fly off with their catch. Fish and insects come back after a while.
 * Also: a couple of crows, a distant V of geese, fireflies on the meadow, ripples under the cursor.
 * Everything is drawn in the stage's own coordinates so it lines up with the lake.
 */
function Wildlife() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0, h = 0, raf = 0, k = 1, now = 0;
    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
    // lake area, as fractions of the stage (the picture's waterline is at ~0.857)
    const lake = () => ({ x0: w * 0.16, x1: w * 0.97, y0: h * 0.885, y1: h * 0.985 });

    type V = [number, number];
    const bez = (a: V, b: V, c: V, t: number): V => {
      const u = 1 - t;
      return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]];
    };
    const dbez = (a: V, b: V, c: V, t: number): V => [
      2 * (1 - t) * (b[0] - a[0]) + 2 * t * (c[0] - b[0]),
      2 * (1 - t) * (b[1] - a[1]) + 2 * t * (c[1] - b[1]),
    ];

    /* ---- ripples and droplets ---- */
    type Ripple = { x: number; y: number; r: number; max: number };
    type Drop = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number };
    let ripples: Ripple[] = [];
    let drops: Drop[] = [];
    const addRipple = (x: number, y: number, max = 44) => ripples.push({ x, y, r: 2, max });
    const splash = (x: number, y: number, n: number) => {
      for (let i = 0; i < n; i++) {
        drops.push({ x, y, vx: rand(-1.2, 1.2) * k, vy: -rand(1.2, 3) * k, life: 0, max: rand(25, 45), size: rand(0.9, 1.8) * k });
      }
      addRipple(x, y, 40);
      addRipple(x, y, 24);
    };

    /* ---- insects ---- */
    type Insect = {
      kind: "dragonfly" | "midge"; hx: number; hy: number; ph: number; s: number;
      x: number; y: number; alive: boolean; held: boolean; born: number; respawn: number;
    };
    let insects: Insect[] = [];
    const relocate = (it: Insect) => {
      const L = lake();
      it.hx = rand(L.x0 + 40, L.x1 - 40);
      it.hy = (it.kind === "dragonfly" ? rand(0.8, 0.87) : rand(0.84, 0.87)) * h;
      it.x = it.hx;
      it.y = it.hy;
    };
    const eat = (it: Insect) => {
      it.alive = false;
      it.held = false;
      it.respawn = now + rand(6000, 11000);
    };

    /* ---- fish ---- */
    type Fish = {
      x: number; y: number; vx: number; size: number; ph: number;
      state: "swim" | "stalk" | "leap" | "doomed" | "gone";
      wait: number; back: number; stalkFrames: number;
      target: Insect | null; tx: number;
      x0: number; y0: number; dx: number; hgt: number; t: number; frames: number; caught: boolean;
    };
    let fishes: Fish[] = [];
    const makeFish = (): Fish => {
      const L = lake();
      return {
        x: rand(L.x0 + 60, L.x1 - 60), y: rand(0.895, 0.93) * h,
        vx: (Math.random() < 0.5 ? 1 : -1) * rand(0.12, 0.3) * k, size: rand(7, 10) * k, ph: rand(0, 6.28),
        state: "swim", wait: rand(60, 400), back: 0, stalkFrames: 0, target: null, tx: 0,
        x0: 0, y0: 0, dx: 0, hgt: 0, t: 0, frames: 50, caught: false,
      };
    };
    const startLeap = (f: Fish) => {
      f.x0 = f.x;
      f.y0 = f.y;
      f.t = 0;
      f.caught = false;
      f.state = "leap";
      addRipple(f.x, f.y, 30);
    };
    const planHunt = (f: Fish) => {
      const maxH = h * 0.075;
      let best: Insect | null = null;
      let bd = Infinity;
      insects.forEach(it => {
        if (!it.alive || it.held) return;
        const rise = f.y - it.y;
        if (rise < 12 * k || rise > maxH) return;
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
      } else if (Math.random() < 0.45) {
        f.target = null;
        f.dx = (Math.random() < 0.5 ? 1 : -1) * rand(40, 80) * k;
        f.hgt = rand(26, 46) * (h / 1000);
        f.frames = Math.round(rand(42, 58));
        startLeap(f);
      } else {
        f.wait = rand(150, 400);
      }
    };
    const updateFish = (f: Fish, step: number) => {
      if (f.state === "gone") {
        if (now >= f.back) Object.assign(f, makeFish());
        return;
      }
      if (f.state === "doomed") return; // a gull has picked this one
      if (f.state === "swim") {
        const L = lake();
        f.x += f.vx * step;
        if (f.x < L.x0 + 40 || f.x > L.x1 - 40) f.vx *= -1;
        f.y = clamp(f.y + Math.sin(now / 2500 + f.ph) * 0.05 * step, h * 0.893, h * 0.935);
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
          f.wait = rand(100, 300);
          return;
        }
        const d = f.tx - f.x;
        f.x += clamp(d, -1.8 * k * step, 1.8 * k * step);
        if (Math.floor(f.stalkFrames) % 38 === 0 && Math.abs(d) > 4) addRipple(f.x, f.y, 16);
        if (Math.abs(d) < 3) startLeap(f);
        return;
      }
      // leap
      f.t += step / f.frames;
      if (f.target && !f.caught && f.t >= 0.5) {
        eat(f.target);
        f.caught = true;
        splash(f.x0 + f.dx * 0.5, f.y0 - f.hgt, 0);
        for (let i = 0; i < 3; i++) drops.push({ x: f.x0 + f.dx * 0.5, y: f.y0 - f.hgt, vx: rand(-0.6, 0.6) * k, vy: -rand(0.3, 1) * k, life: 0, max: 20, size: 1 * k });
      }
      if (f.t >= 1) {
        f.x = f.x0 + f.dx;
        f.y = f.y0;
        f.state = "swim";
        f.vx = (f.dx > 0 ? 1 : -1) * rand(0.12, 0.3) * k;
        f.wait = rand(200, 600);
        f.target = null;
        splash(f.x, f.y, 6);
      }
    };

    /* ---- birds ---- */
    type Gull = {
      x: number; y: number; hx: number; hy: number; dir: 1 | -1; size: number; speed: number; phase: number; glideAt: number;
      mode: "cruise" | "dive" | "carry"; t: number; frames: number; p0: V; p1: V; p2: V;
      target: Fish | null; carrying: boolean; wait: number; base: number;
    };
    const makeGull = (anywhere: boolean): Gull => {
      const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
      return {
        x: anywhere ? rand(0.1, 0.9) * w : dir === 1 ? -50 : w + 50, y: rand(0.16, 0.42) * h, hx: dir, hy: 0, dir,
        size: rand(9, 13) * k, speed: rand(0.5, 0.9) * k, phase: rand(0, 6.28), glideAt: rand(0, 6.28),
        mode: "cruise", t: 0, frames: 80, p0: [0, 0], p1: [0, 0], p2: [0, 0], target: null, carrying: false,
        wait: anywhere ? rand(200, 700) : rand(500, 1400), base: rand(0.16, 0.42) * h,
      };
    };
    const startDive = (g: Gull, f: Fish) => {
      f.state = "doomed";
      g.target = f;
      g.mode = "dive";
      g.t = 0;
      g.p0 = [g.x, g.y];
      g.p2 = [f.x, f.y];
      g.dir = f.x >= g.x ? 1 : -1;
      const dist = Math.hypot(g.p2[0] - g.p0[0], g.p2[1] - g.p0[1]);
      g.frames = clamp(dist / (4.2 * k), 55, 120);
      g.p1 = [g.p0[0] + (g.p2[0] - g.p0[0]) * 0.55, g.p0[1] + (g.p2[1] - g.p0[1]) * 0.08];
    };
    const updateGull = (g: Gull, i: number, step: number) => {
      if (g.mode === "cruise") {
        const nx = g.x + g.dir * g.speed * step;
        const ny = g.base + Math.sin(now / 1100 + g.phase) * 18 * k;
        g.hx = nx - g.x;
        g.hy = ny - g.y;
        g.x = nx;
        g.y = ny;
        g.wait -= step;
        if (g.wait <= 0 && g.x > w * 0.08 && g.x < w * 0.92) {
          const prey = fishes.filter(f => f.state === "swim" && f.x > w * 0.14 && f.x < w * 0.95);
          if (prey.length) startDive(g, prey[Math.floor(Math.random() * prey.length)]);
          else g.wait = rand(120, 300);
        }
        if (g.x < -70 || g.x > w + 70) gulls[i] = makeGull(false);
        return;
      }
      g.t += step / g.frames;
      if (g.mode === "dive") {
        if (g.target) g.p2 = [g.target.x, g.target.y];
        const t = Math.min(g.t, 1);
        const [x, y] = bez(g.p0, g.p1, g.p2, t);
        const [dx, dy] = dbez(g.p0, g.p1, g.p2, t);
        g.x = x; g.y = y; g.hx = dx; g.hy = dy;
        if (g.t >= 1) {
          // got it: splash, the fish is gone for a while, and the gull climbs away with it
          const f = g.target;
          if (f) {
            splash(f.x, f.y, 14);
            f.state = "gone";
            f.back = now + rand(8000, 14000);
          }
          g.target = null;
          g.carrying = true;
          g.mode = "carry";
          g.t = 0;
          g.frames = rand(150, 190);
          g.p0 = [g.x, g.y];
          g.p1 = [g.x + g.dir * 90 * k, g.y - 90 * k];
          g.p2 = [g.dir > 0 ? w + 100 : -100, rand(0.15, 0.35) * h];
        }
        return;
      }
      // carry: climb out of the picture with the catch
      const t = Math.min(g.t, 1);
      const [x, y] = bez(g.p0, g.p1, g.p2, t);
      const [dx, dy] = dbez(g.p0, g.p1, g.p2, t);
      g.x = x; g.y = y; g.hx = dx; g.hy = dy;
      if (g.t >= 1) gulls[i] = makeGull(false);
    };

    type Swallow = {
      x: number; y: number; vx: number; vy: number; dir: 1 | -1; size: number; speed: number; phase: number;
      wander: number; mode: "cruise" | "hunt"; target: Insect | null; wait: number; base: number;
    };
    const makeSwallow = (anywhere: boolean): Swallow => {
      const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
      return {
        x: anywhere ? rand(0, w) : dir === 1 ? -40 : w + 40, y: rand(0.8, 0.9) * h, vx: dir * 2 * k, vy: 0, dir,
        size: rand(5.5, 7) * k, speed: rand(1.6, 2.6) * k, phase: rand(0, 6.28), wander: rand(0.7, 1.3),
        mode: "cruise", target: null, wait: rand(60, 300), base: rand(0.8, 0.9) * h,
      };
    };
    const updateSwallow = (b: Swallow, i: number, step: number) => {
      b.wait -= step;
      if (b.mode === "hunt") {
        const t = b.target;
        if (!t || !t.alive || t.held) {
          b.mode = "cruise";
          b.target = null;
          b.wait = rand(60, 200);
        } else {
          const dx = t.x - b.x;
          const dy = t.y - b.y;
          const d = Math.hypot(dx, dy) || 1;
          const max = 3.6 * k;
          b.vx += ((dx / d) * max - b.vx) * 0.08 * step;
          b.vy += ((dy / d) * max - b.vy) * 0.08 * step;
          if (d < 7 * k) {
            eat(t);
            b.mode = "cruise";
            b.target = null;
            b.wait = rand(120, 360);
            b.dir = b.vx >= 0 ? 1 : -1;
          }
        }
      }
      if (b.mode === "cruise") {
        const ty = b.base + Math.sin(now / (900 / b.wander) + b.phase) * 16 * k;
        b.vx += (b.dir * b.speed - b.vx) * 0.05 * step;
        b.vy += ((ty - b.y) * 0.04 - b.vy) * 0.1 * step;
        if (b.wait <= 0) {
          let best: Insect | null = null;
          let bd = Infinity;
          insects.forEach(it => {
            if (!it.alive || it.held || it.x < w * 0.08 || it.x > w * 0.97) return;
            const d = Math.hypot(it.x - b.x, it.y - b.y);
            if (d < bd && d < w * 0.3) { bd = d; best = it; }
          });
          if (best) { b.mode = "hunt"; b.target = best; } else b.wait = rand(60, 180);
        }
      }
      b.x += b.vx * step;
      b.y += b.vy * step;
      if (b.x < -70 || b.x > w + 70) swallows[i] = makeSwallow(false);
    };

    type Crow = { x: number; y: number; dir: 1 | -1; size: number; speed: number; phase: number; glideAt: number; base: number };
    const makeCrow = (anywhere: boolean): Crow => {
      const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
      return {
        x: anywhere ? rand(0, w) : dir === 1 ? -40 : w + 40, y: rand(0.08, 0.4) * h, dir,
        size: rand(8, 11) * k, speed: rand(0.6, 1.0) * k, phase: rand(0, 6.28), glideAt: rand(0, 6.28), base: rand(0.08, 0.4) * h,
      };
    };

    // a far-off V of geese, drawn simply
    const makeFlock = () => {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const count = Math.round(rand(6, 9));
      return {
        dir, x: dir === 1 ? -120 : w + 120, y: rand(0.06, 0.26) * h, speed: rand(0.35, 0.55), phase: rand(0, 6.28),
        members: Array.from({ length: count }, (_, i) => {
          const rank = Math.ceil(i / 2);
          const side = i % 2 === 0 ? 1 : -1;
          return { dx: -rank * 15, dy: side * rank * 9, phase: rand(0, 6.28) };
        }),
      };
    };
    const drawFar = (s: number, flap: number) => {
      const tipY = -flap * s * 0.75 + s * 0.15;
      const bendY = -s * 0.45 - flap * s * 0.4;
      ctx.strokeStyle = "#14161c";
      ctx.fillStyle = "#14161c";
      ctx.lineWidth = Math.max(1.1, s * 0.34);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(-s * 1.6, tipY);
      ctx.quadraticCurveTo(-s * 0.7, bendY, 0, 0);
      ctx.quadraticCurveTo(s * 0.7, bendY, s * 1.6, tipY);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, s * 0.08, s * 0.28, s * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    };

    /* ---- fireflies on the meadow ---- */
    type Glow = { hx: number; hy: number; ph: number; s: number };
    let fireflies: Glow[] = [];

    let gulls: Gull[] = [];
    let swallows: Swallow[] = [];
    let crows: Crow[] = [];
    let flock: ReturnType<typeof makeFlock> | null = null;
    let flockWait = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      k = Math.max(0.75, h / 1000);
      const small = w < 640;

      insects = [
        ...Array.from({ length: small ? 2 : 4 }, () => ({ kind: "dragonfly" as const, s: rand(5, 7) * k })),
        ...Array.from({ length: small ? 6 : 12 }, () => ({ kind: "midge" as const, s: rand(1.1, 1.6) * k })),
      ].map(base => {
        const it: Insect = { ...base, hx: 0, hy: 0, ph: rand(0, 6.28), x: 0, y: 0, alive: true, held: false, born: 0, respawn: 0 };
        relocate(it);
        return it;
      });
      fishes = Array.from({ length: small ? 3 : 4 }, makeFish);
      gulls = Array.from({ length: small ? 1 : 2 }, () => makeGull(true));
      swallows = Array.from({ length: small ? 2 : 3 }, () => makeSwallow(true));
      crows = Array.from({ length: small ? 1 : 2 }, () => makeCrow(true));
      fireflies = Array.from({ length: small ? 6 : 12 }, () => ({
        hx: rand(0.02, 0.4) * w, hy: rand(0.6, 0.88) * h, ph: rand(0, 6.28), s: rand(1.5, 2.6),
      }));
      flock = null;
      flockWait = rand(600, 1500);
      ripples = [];
      drops = [];
    };

    /** Put a bird at (x,y) pointing along (hx,hy), upright, and run `fn` in its own coordinates. */
    const placeBird = (x: number, y: number, hx: number, hy: number, fn: () => void) => {
      ctx.save();
      ctx.translate(x, y);
      if (hx !== 0 || hy !== 0) ctx.rotate(Math.atan2(hy, hx));
      if (hx < 0) ctx.scale(1, -1);
      fn();
      ctx.restore();
    };

    const drawFish = (x: number, y: number, ang: number, dir: number, s: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(dir, 1);
      ctx.rotate(ang);
      ctx.shadowColor = "rgba(255,225,180,.7)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "#cdd9de";
      ctx.beginPath();
      ctx.ellipse(0, 0, s, s * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath(); // tail
      ctx.moveTo(-s * 0.85, 0);
      ctx.lineTo(-s * 1.65, -s * 0.5);
      ctx.lineTo(-s * 1.65, s * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255,200,140,.55)"; // warm dawn light on the belly
      ctx.beginPath();
      ctx.ellipse(s * 0.1, s * 0.14, s * 0.75, s * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#10151b"; // eye
      ctx.beginPath();
      ctx.arc(s * 0.62, -s * 0.08, s * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawDragonfly = (it: Insect, alpha: number) => {
      const heading = Math.cos(now / 2300 + it.ph) * 0.35;
      const s = it.s;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(it.x, it.y);
      ctx.rotate(heading);
      ctx.shadowColor = "#7ee8e0";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "rgba(200,255,250,.55)";
      const flap = 0.35 + 0.65 * Math.abs(Math.sin(now / 38 + it.ph));
      [-1, 1].forEach(side => {
        [0.1, 0.9].forEach(off => {
          ctx.beginPath();
          ctx.ellipse(s * off * 0.5, side * s * 0.9 * flap, s * 0.9, s * 0.22, side * 0.35, 0, Math.PI * 2);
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
      ctx.arc(s * 0.95, 0, s * 0.28, 0, Math.PI * 2);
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
      gulls.forEach((g, i) => updateGull(g, i, step));
      swallows.forEach((b, i) => updateSwallow(b, i, step));

      /* ---------- ripples ---------- */
      ripples = ripples.filter(r => r.r < r.max);
      ripples.forEach(r => {
        r.r += 0.55 * step;
        const a = (1 - r.r / r.max) * 0.5;
        ctx.strokeStyle = `rgba(255,236,210,${a})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, r.r, r.r * 0.26, 0, 0, Math.PI * 2);
        ctx.stroke();
      });

      /* ---------- fish ---------- */
      fishes.forEach(f => {
        if (f.state === "gone") return;
        if (f.state === "leap") {
          const t = Math.min(f.t, 1);
          const x = f.x0 + f.dx * t;
          const y = f.y0 - Math.sin(Math.PI * t) * f.hgt;
          const ang = Math.atan2(-f.hgt * Math.PI * Math.cos(Math.PI * t), Math.abs(f.dx));
          drawFish(x, y, ang, f.dx > 0 ? 1 : -1, f.size);
          return;
        }
        // under the surface: a dark shape, with a silver flash now and then
        const face = f.state === "stalk" ? Math.sign(f.tx - f.x) || 1 : Math.sign(f.vx) || 1;
        const sw = f.size * 1.6;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.fillStyle = "rgba(8,14,22,.28)";
        ctx.beginPath();
        ctx.ellipse(0, 2 * k, sw, sw * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        const flash = Math.pow(Math.max(0, Math.sin(time / (f.state === "doomed" ? 180 : 650) + f.ph)), 10) * 0.55;
        if (flash > 0.02) {
          ctx.fillStyle = `rgba(235,245,255,${flash})`;
          ctx.beginPath();
          ctx.ellipse(sw * 0.2 * face, -k, sw * 0.6, sw * 0.12, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });

      /* ---------- insects ---------- */
      insects.forEach(it => {
        if (!it.alive) return;
        const a = Math.min(1, (time - it.born) / 800);
        if (it.kind === "dragonfly") {
          drawDragonfly(it, a);
        } else {
          ctx.save();
          ctx.globalAlpha = 0.85 * a;
          ctx.fillStyle = "#efe7d2";
          ctx.shadowColor = "#fff2c8";
          ctx.shadowBlur = 5;
          ctx.beginPath();
          ctx.arc(it.x, it.y, it.s, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      });

      /* ---------- birds ---------- */
      swallows.forEach(b => {
        const glide = b.mode === "cruise" && Math.sin(time / 1200 + b.phase) > 0.6;
        const flap = glide ? 0.12 : Math.sin(time / 70 + b.phase);
        placeBird(b.x, b.y, b.vx, b.vy, () => drawBirdModel(ctx, BIRDS.swallow, b.size, flap));
      });

      crows.forEach((c, i) => {
        c.x += c.dir * c.speed * step;
        const y = c.base + Math.sin(time / 1500 + c.phase) * 18 * k;
        const gliding = Math.sin(time / 4200 + c.glideAt) > 0.55;
        const flap = gliding ? 0.2 : Math.sin(time / 190 + c.phase);
        placeBird(c.x, y, c.dir, Math.cos(time / 1500 + c.phase) * 0.15, () => drawBirdModel(ctx, BIRDS.crow, c.size, flap));
        if (c.x < -70 || c.x > w + 70) crows[i] = makeCrow(false);
      });

      gulls.forEach(g => {
        const diving = g.mode === "dive";
        const gliding = g.mode === "cruise" && Math.sin(time / 4200 + g.glideAt) > 0.55;
        const flap = diving ? 0.1 : gliding ? 0.25 : Math.sin(time / (g.mode === "carry" ? 150 : 260) + g.phase);
        placeBird(g.x, g.y, g.hx, g.hy, () =>
          drawBirdModel(ctx, BIRDS.gull, g.size, flap, { tuck: diving ? 1 : 0, carry: g.carrying, time }));
      });

      // distant geese
      flockWait -= step;
      if (!flock && flockWait <= 0) flock = makeFlock();
      if (flock) {
        flock.x += flock.dir * flock.speed * step;
        const lead = flock;
        const bob = Math.sin(time / 2200 + lead.phase) * 6;
        lead.members.forEach(m => {
          ctx.save();
          ctx.translate(lead.x + m.dx * lead.dir, lead.y + m.dy + bob);
          ctx.scale(lead.dir, 1);
          ctx.globalAlpha = 0.55;
          drawFar(3.2 * k, Math.sin(time / 330 + m.phase));
          ctx.restore();
        });
        if (lead.x < -160 || lead.x > w + 160) {
          flock = null;
          flockWait = rand(2000, 4000);
        }
      }

      /* ---------- splash droplets ---------- */
      drops = drops.filter(d => d.life < d.max);
      drops.forEach(d => {
        d.life += step;
        d.vy += 0.12 * k * step;
        d.x += d.vx * step;
        d.y += d.vy * step;
        ctx.fillStyle = `rgba(240,248,255,${(1 - d.life / d.max) * 0.85})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
        ctx.fill();
      });

      /* ---------- fireflies fade with the dawn: low, soft glow ---------- */
      fireflies.forEach(f => {
        const x = f.hx + Math.sin(time / 2600 + f.ph) * 40;
        const y = f.hy + Math.sin(time / 1900 + f.ph * 1.7) * 26;
        const a = 0.15 + 0.4 * (Math.sin(time / 900 + f.ph) + 1) / 2;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = "#ffe9a8";
        ctx.shadowColor = "#ffc857";
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(x, y, f.s, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      raf = requestAnimationFrame(draw);
    };

    // ripples follow the cursor over the lake
    let lastRipple = 0;
    const onMove = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      const x = e.clientX - box.left;
      const y = e.clientY - box.top;
      const L = lake();
      const t = performance.now();
      if (x > L.x0 && x < L.x1 && y > L.y0 && y < L.y1 && t - lastRipple > 140) {
        lastRipple = t;
        addRipple(x, y, 30);
      }
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    window.addEventListener("pointermove", onMove);
    raf = requestAnimationFrame(draw);
    return () => {
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="absolute inset-0 w-full h-full pointer-events-none" />;
}

/* -------------------------------------------------------------------------- */
/*  Roster                                                                    */
/* -------------------------------------------------------------------------- */

/** Avatar photo, or initials when there is none. */
function Portrait({ player, textClass }: { player: Player; textClass: string }) {
  const [failed, setFailed] = useState(false);
  const accent = accentFor(player.nickname);

  if (player.avatarUrl && !failed) {
    return (
      <img src={player.avatarUrl} alt="" loading="lazy" onError={() => setFailed(true)}
        className="absolute inset-0 w-full h-full object-cover object-top" />
    );
  }
  return (
    <div className="absolute inset-0 flex items-center justify-center"
      style={{ background: `radial-gradient(ellipse at 50% 35%, ${accent}55, #0a1018 80%)` }}>
      <span className={`font-black select-none ${textClass}`} style={{ color: accent }}>
        {getInitials(player.nickname)}
      </span>
    </div>
  );
}

/** Filter pill with an icon and a name. Greyed out when nobody matches it. */
function FilterChip({ label, icon, count, active, onClick }: {
  label: string; icon: string; count: number; active: boolean; onClick: () => void;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <button type="button" onClick={onClick} aria-pressed={active} disabled={!count && !active}
      title={`${label} · ${count} players`}
      className={`flex items-center gap-1.5 h-8 pl-2 pr-3 rounded-full border text-[12px] font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 ${
        active
          ? "bg-amber-300 border-amber-300 text-black"
          : "bg-black/35 border-white/15 text-white/90 hover:border-amber-300/60"
      }`}
    >
      {failed
        ? <span className="w-4 text-center text-[10px] font-bold">{label[0]}</span>
        : <img src={icon} alt="" className="w-4 h-4 object-contain" onError={() => setFailed(true)} />}
      {label}
    </button>
  );
}

/** Details that float next to the nameplate under the mouse. */
function HoverCard({ player, rect }: { player: Player; rect: DOMRect }) {
  const W = 290;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const left = rect.right + 12 + W < vw ? rect.right + 12 : Math.max(8, rect.left - 12 - W);
  const top = Math.min(Math.max(rect.top + rect.height / 2 - 90, 88), vh - 214);
  const games = player.recentGames;
  const winRate = games?.total ? Math.round((games.wins / games.total) * 100) : null;
  const roles = (player.roles || []).filter(r => r?.label);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
      className="fixed z-30 pointer-events-none rounded-2xl border border-amber-300/35 bg-[#0a1018]/90 backdrop-blur-md p-3 shadow-[0_20px_50px_-10px_rgba(0,0,0,.85)]"
      style={{ left, top, width: W }}
    >
      <div className="flex gap-3">
        <div className="relative w-16 h-16 shrink-0 rounded-xl overflow-hidden border border-amber-300/30">
          <Portrait player={player} textClass="text-2xl" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-black text-white">{player.nickname}</p>
          <div className="flex items-center gap-2 mt-0.5">
            {player.currentMedalId && (
              <img src={`/medals/${player.currentMedalId}.png`} alt="" className="w-7 h-7 object-contain"
                onError={e => { e.currentTarget.style.display = "none"; }} />
            )}
            <div className="min-w-0">
              <p className="truncate text-[11px] text-white/60">{player.currentMedalLabel || "Unranked"}</p>
              {!!player.currentMMR && (
                <p className="text-sm font-bold text-amber-200 tabular-nums">{player.currentMMR.toLocaleString()} MMR</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {roles.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-2.5">
          {roles.map((r, i) => (
            <span key={i} className="flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-amber-100 bg-amber-400/10 border border-amber-400/25">
              {r.iconSrc && <img src={r.iconSrc} alt="" className="w-3 h-3 object-contain" />}
              {r.label}
            </span>
          ))}
        </div>
      )}

      {games && winRate !== null && (
        <div className="mt-2.5">
          <div className="flex justify-between text-[10px] font-bold mb-0.5">
            <span className="text-green-400">{games.wins}W</span>
            <span className="text-white/70">{winRate}% win rate</span>
            <span className="text-red-400">{games.losses}L</span>
          </div>
          <div className="h-1 rounded-full bg-red-400/50 overflow-hidden">
            <div className="h-full bg-green-400" style={{ width: `${winRate}%` }} />
          </div>
        </div>
      )}

      <p className="flex items-center gap-1 mt-2.5 text-[10px] font-black uppercase tracking-widest text-amber-300">
        Click to open profile <ArrowRight className="w-3 h-3" />
      </p>
    </motion.div>
  );
}

export default function AllPlayersPage() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number] | null>(null);
  const [medal, setMedal] = useState<string | null>(null);
  const [byMmr, setByMmr] = useState(false);
  const [hover, setHover] = useState<{ player: Player; rect: DOMRect } | null>(null);
  const [rows, setRows] = useState(6);
  const [scenery, setScenery] = useState(false); // true = hide the roster and just watch the lake
  const reduceMotion = useReducedMotion();
  const footerH = useFooterHeight();
  const rosterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    PlayerService.getAllPlayers()
      // shuffled once per visit, so nobody is always first
      .then(data => setPlayers(shuffle<Player>(data.map(mapDatabasePlayerToFrontend))))
      .catch(() => setPlayers([]))
      .finally(() => setLoading(false));
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = players.filter(p =>
      p.nickname.toLowerCase().includes(q) && (!role || hasRole(p, role)) && (!medal || hasMedal(p, medal)));
    return byMmr ? [...list].sort((a, b) => (b.currentMMR || 0) - (a.currentMMR || 0)) : list;
  }, [players, query, role, medal, byMmr]);

  // How many rows fit in the space between the filters and the lake.
  useEffect(() => {
    const el = rosterRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const usable = el.clientHeight - 6;
      setRows(Math.max(3, Math.floor((usable + ROW_GAP) / (ROW_H + ROW_GAP))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The mouse wheel scrolls the roster sideways.
  useEffect(() => {
    const el = rosterRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Back to the first column when the list changes.
  useEffect(() => {
    rosterRef.current?.scrollTo({ left: 0 });
  }, [query, role, medal, byMmr]);

  const updateQuery = (value: string) => {
    setHover(null);
    setQuery(value);
  };
  const updateOrder = (value: boolean) => {
    setHover(null);
    setByMmr(value);
  };
  const updateRole = (value: (typeof ROLES)[number]) => {
    setHover(null);
    setRole(current => current?.pos === value.pos ? null : value);
  };
  const updateMedal = (value: string) => {
    setHover(null);
    setMedal(current => current === value ? null : value);
  };

  const nudge = (dir: 1 | -1) =>
    rosterRef.current?.scrollBy({ left: dir * rosterRef.current.clientWidth * 0.8, behavior: "smooth" });

  const clearAll = () => { setHover(null); setQuery(""); setRole(null); setMedal(null); };
  const filtered = !!(query || role || medal);

  // The roster uses all the sky above the lake. The lake is the bottom ~14.5% of the 16:9 picture.
  const regionBottom = `calc(${footerH}px + max(56.25vw, calc(100vh - ${footerH}px)) * 0.145 + 6px)`;

  const fade = `transition-[opacity,visibility] duration-500 ease-out ${scenery ? "opacity-0 invisible" : "opacity-100 visible"}`;

  const showCard = (p: Player, el: HTMLElement) => setHover({ player: p, rect: el.getBoundingClientRect() });

  return (
    <>
      <style>{STYLES}</style>

      <div className="fixed inset-0 z-0 overflow-hidden bg-[#0b0f16]">
        {/* A 16:9 stage that sits on the footer, so the whole lake is always visible.
            Everything inside uses the picture's own coordinates. */}
        <div
          className="absolute left-1/2 -translate-x-1/2"
          style={{
            bottom: footerH,
            width: `max(100vw, calc((100vh - ${footerH}px) * 16 / 9))`,
            aspectRatio: "16 / 9",
          }}
        >
          {/* Background picture with the live 3D water over the lake */}
          <WaterBackdrop
            src={BG}
            water={WATER}
            outline={LAKE}
            tint={WATER_TINT}
            opacity={WATER_OPACITY}
            blend={WATER_BLEND}
          />

          {!reduceMotion && <SkyClouds />}
          {!reduceMotion && <Waterfall />}
          {!reduceMotion && <TowerLights />}

          {/* Thin mist on the waterline */}
          <div
            className="absolute inset-x-0 pointer-events-none"
            style={{ top: "82%", height: "7%", background: "linear-gradient(transparent, rgba(220,225,235,.16), transparent)", filter: "blur(6px)" }}
          />

          {!reduceMotion && <Wildlife />}
        </div>
      </div>

      {/* ── The roster: everything between the menu and the lake ── */}
      <section
        className={`fixed inset-x-0 z-10 ${fade}`}
        style={{ top: 80, bottom: regionBottom }}
        aria-hidden={scenery}
      >
        {/* a gentle shade for the text; it fades out before the lake */}
        <div
          className="h-full flex flex-col"
          style={{ background: "linear-gradient(to bottom, rgba(5,8,14,.74), rgba(5,8,14,.52) 50%, rgba(5,8,14,.2) 85%, transparent)" }}
        >
          <div className="w-full max-w-7xl mx-auto px-4 pt-4 pb-2 flex flex-col gap-3 flex-1 min-h-0">
            {/* Title and search */}
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 lg:pr-36">
              <div>
                <h1
                  className="font-black uppercase leading-none tracking-[0.14em]"
                  style={{ fontSize: "clamp(2rem, 4.2vw, 3.25rem)", filter: "drop-shadow(0 4px 18px rgba(0,0,0,.85))" }}
                >
                  <span className="bg-clip-text text-transparent bg-linear-to-b from-[#fffdf5] via-[#fde68a] to-[#d99a2b]">Players</span>
                </h1>
                <p className="mt-1.5 text-[11px] font-semibold tracking-[0.25em] uppercase text-white/70 [text-shadow:0_2px_10px_#000]" role="status">
                  {loading ? "Loading…" : `${shown.length} of ${players.length} on the roster`}
                  {filtered && (
                    <button type="button" onClick={clearAll} className="ml-3 text-amber-300 underline underline-offset-2 cursor-pointer">
                      Clear filters
                    </button>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-300 pointer-events-none" />
                  <input value={query} onChange={e => updateQuery(e.target.value)} placeholder="Search players…" aria-label="Search players"
                    className="h-10 w-56 sm:w-72 pl-9 pr-8 rounded-xl text-sm text-white placeholder:text-white/45 bg-black/40 border border-white/15 focus:outline-none focus:border-amber-300" />
                  <AnimatePresence>
                    {query && (
                      <motion.button initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        onClick={() => updateQuery("")} aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/60 cursor-pointer">
                        <X className="w-4 h-4" />
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>

                <div className="flex h-10 rounded-xl overflow-hidden border border-white/15 bg-black/40 text-xs font-semibold" role="group" aria-label="Order">
                  {([["Shuffled", false], ["By MMR", true]] as const).map(([label, value]) => (
                    <button key={label} type="button" onClick={() => updateOrder(value)} aria-pressed={byMmr === value}
                      className={`px-3.5 cursor-pointer transition-colors ${byMmr === value ? "bg-amber-300 text-black" : "text-white/80 hover:text-white"}`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/50 mr-1">Role</span>
                {ROLES.map(r => (
                  <FilterChip key={r.label} label={r.label} icon={`/icons/pos_${r.pos}.png`}
                    count={players.filter(p => hasRole(p, r)).length}
                    active={role?.pos === r.pos} onClick={() => updateRole(r)} />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/50 mr-1">Rank</span>
                {MEDALS.map(m => (
                  <FilterChip key={m} label={m} icon={`/medals/${m === "Immortal" ? m : `${m}_5`}.png`}
                    count={players.filter(p => hasMedal(p, m)).length}
                    active={medal === m} onClick={() => updateMedal(m)} />
                ))}
              </div>
            </div>

            {/* The roster: nameplates in columns that fill the sky; scroll sideways */}
            <div className="relative flex-1 min-h-0 group/roster">
              <button type="button" onClick={() => nudge(-1)} aria-label="Scroll left"
                className="absolute left-0 top-1/2 -translate-y-1/2 z-10 grid place-items-center w-9 h-9 rounded-full bg-black/70 border border-amber-300/40 text-amber-200 opacity-0 group-hover/roster:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer">
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button type="button" onClick={() => nudge(1)} aria-label="Scroll right"
                className="absolute right-0 top-1/2 -translate-y-1/2 z-10 grid place-items-center w-9 h-9 rounded-full bg-black/70 border border-amber-300/40 text-amber-200 opacity-0 group-hover/roster:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer">
                <ChevronRight className="w-5 h-5" />
              </button>

              <div
                ref={rosterRef}
                className="trr-hscroll absolute inset-0 overflow-x-auto overflow-y-hidden"
                style={{
                  maskImage: "linear-gradient(to right, transparent, #000 20px, #000 calc(100% - 48px), transparent)",
                  WebkitMaskImage: "linear-gradient(to right, transparent, #000 20px, #000 calc(100% - 48px), transparent)",
                }}
                onScroll={() => setHover(null)}
                onPointerLeave={() => setHover(null)}
              >
                {!loading && !shown.length ? (
                  <p className="h-full flex items-center justify-center text-sm text-white/70">No players found</p>
                ) : (
                  <ul
                    className="w-max px-1"
                    style={{
                      display: "grid",
                      gridAutoFlow: "column",
                      gridTemplateRows: `repeat(${rows}, ${ROW_H}px)`,
                      gridAutoColumns: `min(${COL_W}px, 82vw)`,
                      gap: `${ROW_GAP}px 10px`,
                    }}
                  >
                    {loading
                      ? Array.from({ length: rows * 6 }, (_, i) => (
                        <li key={i} className="rounded-xl bg-amber-300/10 animate-pulse" />
                      ))
                      : shown.map((p, i) => (
                        <li key={p.id}>
                          <Link to={`/players/${p.id}`}
                            onPointerEnter={e => { if (e.pointerType === "mouse") showCard(p, e.currentTarget); }}
                            onPointerLeave={() => setHover(null)}
                            onFocus={e => showCard(p, e.currentTarget)}
                            onBlur={() => setHover(null)}
                            className="group relative flex items-center gap-2.5 h-full pl-2.5 pr-2.5 rounded-xl border border-white/10 bg-[#0a1018]/55 hover:bg-[#1a1308]/75 hover:border-amber-300/55 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
                          >
                            <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-amber-300 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity" />
                            {byMmr && (
                              <span className={`w-6 text-center text-[12px] font-black tabular-nums ${
                                i === 0 ? "text-amber-300" : i === 1 ? "text-slate-300" : i === 2 ? "text-orange-400" : "text-white/40"
                              }`}>{i + 1}</span>
                            )}
                            <span className="relative w-8 h-8 rounded-full overflow-hidden shrink-0 ring-1 ring-white/20 group-hover:ring-amber-300/70 transition-shadow">
                              <Portrait player={p} textClass="text-[11px]" />
                            </span>
                            <span className="flex-1 min-w-0">
                              <span className="block truncate text-[13px] font-bold leading-tight text-white group-hover:text-amber-100">{p.nickname}</span>
                              <span className="block truncate text-[10.5px] leading-tight text-white/55">
                                {p.currentMedalLabel || "Unranked"}
                                {!!p.currentMMR && <span className="text-amber-200/80 tabular-nums"> · {p.currentMMR}</span>}
                              </span>
                            </span>
                            {p.currentMedalId && (
                              <img src={`/medals/${p.currentMedalId}.png`} alt="" className="w-7 h-7 object-contain shrink-0 drop-shadow-[0_1px_3px_#000]"
                                onError={e => { e.currentTarget.style.display = "none"; }} />
                            )}
                          </Link>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <AnimatePresence>
        {hover && !scenery && <HoverCard key={String(hover.player.id)} player={hover.player} rect={hover.rect} />}
      </AnimatePresence>

      {/* ── Watch-the-scenery toggle: top right, always visible ── */}
      <button
        type="button"
        onClick={() => { setScenery(v => !v); setHover(null); }}
        aria-pressed={scenery}
        className="fixed right-4 z-20 flex items-center gap-2 h-9 px-3.5 rounded-full bg-[#0a1018]/65 border border-amber-300/40 backdrop-blur-md text-xs font-semibold text-white hover:border-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 cursor-pointer"
        style={{ top: 92 }}
      >
        {scenery ? <Eye className="w-4 h-4" aria-hidden /> : <EyeOff className="w-4 h-4" aria-hidden />}
        {scenery ? "Show players" : "Watch scenery"}
      </button>
    </>
  );
}