// src/pages/Players/AllPlayersPage.tsx
import { useState, useEffect, useMemo, useRef, useCallback, memo, type CSSProperties } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Search, X, ArrowRight, Eye, EyeOff, Shuffle } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { type Player } from "../../data/players";
import { PlayerService } from "../../services/supabaseService";
import { mapDatabasePlayerToFrontend } from "../../utils/playerMapper";
import WaterBackdrop from "../../components/3d/WaterBackdrop";
import LakeWildlife from "../../components/3d/LakeWildlife";
import CardBack from "./CardBack";

const BG = "/22.png";
const TAU = Math.PI * 2;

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

// One accent colour per rank tier; it tints the card, the avatar ring and the MMR number.
const TIER_COLORS: Record<string, string> = {
  Herald: "#b59a85",
  Guardian: "#8bc34a",
  Crusader: "#2fc4b2",
  Archon: "#5b9cf0",
  Legend: "#b48cff",
  Ancient: "#e7b84a",
  Divine: "#7fd6ff",
  Immortal: "#ff6a4d",
};
const UNRANKED_COLOR = "#7c8594";

const tierIcon = (m: string) => `/medals/${m === "Immortal" ? m : `${m}_5`}.png`;

const hasRole = (p: Player, role: (typeof ROLES)[number]) =>
  (p.roles || []).some(r => r?.label === role.label || r?.iconSrc?.endsWith(`pos_${role.pos}.png`));
// A player's rank can come from the medal id ("Legend_4") or only from the label ("Legend 4").
const hasMedal = (p: Player, medal: string) => {
  const m = medal.toLowerCase();
  return String(p.currentMedalId || "").toLowerCase().startsWith(m)
    || String(p.currentMedalLabel || "").toLowerCase().startsWith(m);
};

// Roster geometry: square photos, 6 to 12 per page. The card size is worked out from the free space.
const GAP = 14;
const MIN_PER_PAGE = 6;
const MAX_PER_PAGE = 12;
const MIN_CELL = 150;
const MAX_CELL = 215;
const CARD_FOOT = 82; // name line and MMR under the square photo

// How long a set of cards stays face-up before the next set turns over on its own.
const ROTATE_MS = 8000;

// Card flip: every card mounts on its back (the TRR logo) and turns face-up at its own random
// moment, so a set appears in random order. Before the next set arrives the cards turn back over
// (LEAVE_MS is how long that takes). Plain CSS transitions, no animation library involved.
const LEAVE_MS = 850;

const STYLES = `
/* Player card: chamfered collectible. --tier = rank colour, --rx/--ry = tilt, --mx/--my = mouse. */
.pc { perspective: 700px; }
/* The flip wrapper holds the front and the back of the card; backfaces are hidden so only one shows. */
.pc-flip { position: relative; width: 100%; height: 100%; transform-style: preserve-3d; will-change: transform; }
.pc-face { position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
.pc-back { transform: rotateY(180deg); pointer-events: none; }
.pc-frame {
  --cut: 16px;
  position: relative; display: block; width: 100%; height: 100%; overflow: hidden;
  clip-path: polygon(var(--cut) 0, 100% 0, 100% calc(100% - var(--cut)), calc(100% - var(--cut)) 100%, 0 100%, 0 var(--cut));
  background: linear-gradient(145deg, var(--tier), color-mix(in srgb, var(--tier) 20%, #05080f) 40%, color-mix(in srgb, var(--tier) 20%, #05080f) 65%, var(--tier));
  transform: perspective(700px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)) scale(var(--s, 1));
  transition: transform .18s ease-out;
}
.pc:hover .pc-frame, .pc-frame:focus-visible { --s: .97; outline: none; }
/* light beam that runs round the border */
.pc-frame::before {
  content: ""; position: absolute; inset: -45%; opacity: 0; transition: opacity .2s;
  background: conic-gradient(transparent 0 62%, var(--tier) 80%, #fff 86%, transparent 87%);
}
.pc:hover .pc-frame::before, .pc-frame:focus-visible::before { opacity: 1; animation: pc-run 1.8s linear infinite; }
@keyframes pc-run { to { transform: rotate(360deg); } }
.pc-body {
  --cut: 15px;
  position: absolute; inset: 2px; overflow: hidden; background: #070b13;
  clip-path: polygon(var(--cut) 0, 100% 0, 100% calc(100% - var(--cut)), calc(100% - var(--cut)) 100%, 0 100%, 0 var(--cut));
}
/* holographic glare under the mouse, plus one sweep of shine */
.pc-glare {
  position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity .2s; mix-blend-mode: screen;
  background: radial-gradient(circle at var(--mx, 50%) var(--my, 30%), rgba(255,255,255,.35), color-mix(in srgb, var(--tier) 30%, transparent) 28%, transparent 60%);
}
.pc-glare::after {
  content: ""; position: absolute; inset: 0; transform: translateX(-120%);
  background: linear-gradient(105deg, transparent 38%, rgba(255,255,255,.3) 50%, transparent 62%);
}
.pc:hover .pc-glare { opacity: 1; }
.pc:hover .pc-glare::after { transform: translateX(120%); transition: transform .8s ease; }
@media (prefers-reduced-motion: reduce) {
  .pc-frame { transform: none; transition: none; }
  .pc-frame::before { display: none; }
  .pc-glare::after { display: none; }
}

.trr-ring { box-shadow: 0 0 0 2px color-mix(in srgb, var(--tier) 75%, transparent), 0 0 14px -2px var(--tier); }

@keyframes trr-rays { 0%, 100% { opacity: .3; } 50% { opacity: .6; } }
.trr-rays { animation: trr-rays 9s ease-in-out infinite; }
@keyframes trr-spin { to { transform: rotate(360deg); } }
.trr-spin { animation: trr-spin .5s ease; }

@media (prefers-reduced-motion: reduce) {
  .trr-rays, .trr-spin { animation: none; }
}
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
/*  Sunset: warm sky wash, a low sun on the right and slow light rays         */
/* -------------------------------------------------------------------------- */

/** Colour grading over the picture. Static CSS (the rays only pulse), so it costs nothing. */
function SunsetGlow() {
  const sun = "100% 40%";
  return (
    <>
      {/* violet sky fading to orange at the horizon */}
      <div
        className="absolute inset-0 pointer-events-none mix-blend-soft-light"
        style={{ background: "linear-gradient(to bottom, rgba(110,60,150,.32) 0%, rgba(235,110,110,.24) 38%, rgba(255,170,90,.28) 62%, rgba(255,140,80,.08) 80%, transparent 92%)" }}
      />
      {/* the sun, just off the right edge */}
      <div
        className="absolute inset-0 pointer-events-none mix-blend-screen"
        style={{ background: `radial-gradient(circle at ${sun}, rgba(255,205,140,.3), rgba(255,130,70,.13) 22%, transparent 52%)` }}
      />
      {/* rays fanning out to the left */}
      <div
        className="trr-rays absolute inset-0 pointer-events-none mix-blend-screen"
        style={{
          background: `repeating-conic-gradient(from 195deg at ${sun}, rgba(255,205,150,.08) 0deg 2.5deg, transparent 2.5deg 8deg)`,
          WebkitMaskImage: `radial-gradient(circle at ${sun}, #000, transparent 70%)`,
          maskImage: `radial-gradient(circle at ${sun}, #000, transparent 70%)`,
        }}
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*  Clouds and low fog drifting across the sky                                */
/* -------------------------------------------------------------------------- */

// Sunset palettes: peach, rose and lavender clouds with violet undersides.
const CLOUD_PALETTES = [
  { hi: "255,226,198", mid: "246,170,150", edge: "200,120,150", shade: "92,52,92" },
  { hi: "255,206,170", mid: "240,140,120", edge: "190,100,140", shade: "84,44,84" },
  { hi: "246,214,226", mid: "214,160,196", edge: "170,120,180", shade: "70,48,96" },
];

/** Soft sunset clouds, a few thin high streaks and low fog banks, drawn once as sprites and slid slowly across the sky. */
function SkyClouds() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0, h = 0, raf = 0;
    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

    type Cloud = { sprite: HTMLCanvasElement; x: number; y: number; speed: number; alpha: number };
    let clouds: Cloud[] = [];

    // Round puffs with a flat, shaded underside, lit warm from the sun on the right.
    const makeSprite = (cw: number, ch: number, puffs: number, pal: (typeof CLOUD_PALETTES)[number]) => {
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
        const grad = g.createRadialGradient(bx + r * 0.2, by - r * 0.25, r * 0.1, bx, by, r);
        grad.addColorStop(0, `rgba(${pal.hi},.9)`);
        grad.addColorStop(0.55, `rgba(${pal.mid},.45)`);
        grad.addColorStop(1, `rgba(${pal.edge},0)`);
        g.fillStyle = grad;
        g.beginPath();
        g.arc(bx, by, r, 0, TAU);
        g.fill();
      }
      g.globalCompositeOperation = "source-atop";
      const shade = g.createLinearGradient(0, ch * 0.3, 0, ch * 0.85);
      shade.addColorStop(0, `rgba(${pal.shade},0)`);
      shade.addColorStop(1, `rgba(${pal.shade},.6)`);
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

      const sky: Cloud[] = Array.from({ length: small ? 3 : 7 }, () => {
        const cw = w * rand(0.2, 0.45);
        const ch = cw * 0.34;
        return {
          sprite: makeSprite(cw, ch, 8 + Math.floor(rand(0, 6)), pick(CLOUD_PALETTES)),
          x: rand(-cw, w),
          y: rand(0.0, 0.5) * h,
          speed: rand(0.04, 0.14) * (w / 1920),
          alpha: rand(0.2, 0.38),
        };
      });
      // thin, high streaks of cloud that catch the last light
      const cirrus: Cloud[] = Array.from({ length: small ? 1 : 2 }, () => {
        const cw = w * rand(0.5, 0.9);
        const ch = cw * 0.07;
        return {
          sprite: makeSprite(cw, ch, 18, CLOUD_PALETTES[0]),
          x: rand(-cw, w),
          y: rand(0.0, 0.24) * h,
          speed: rand(0.02, 0.05) * (w / 1920),
          alpha: rand(0.14, 0.24),
        };
      });
      // long, flat fog banks hugging the rock, slower and fainter
      const fog: Cloud[] = Array.from({ length: small ? 1 : 3 }, () => {
        const cw = w * rand(0.5, 0.9);
        const ch = cw * 0.16;
        return {
          sprite: makeSprite(cw, ch, 14, CLOUD_PALETTES[2]),
          x: rand(-cw, w),
          y: rand(0.5, 0.68) * h,
          speed: rand(0.02, 0.06) * (w / 1920),
          alpha: rand(0.12, 0.2),
        };
      });
      clouds = [...cirrus, ...sky, ...fog];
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
      alpha: rand(0.3, 0.65),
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
      core.addColorStop(0, "rgba(255,236,226,0)");
      core.addColorStop(0.15, "rgba(255,236,226,.2)");
      core.addColorStop(0.85, "rgba(255,236,226,.14)");
      core.addColorStop(1, "rgba(255,236,226,0)");
      ctx.fillStyle = core;
      ctx.fillRect(x - 2.5 * s, top, 5 * s, bottom - top);

      // bright streaks sliding down
      ctx.lineCap = "round";
      strands.forEach(st => {
        ctx.setLineDash([st.len * s, st.gap * s]);
        ctx.lineDashOffset = -(time * st.speed * s);
        ctx.strokeStyle = `rgba(255,240,228,${st.alpha * (0.85 + 0.15 * Math.sin(time / 400 + st.sway))})`;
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
        ctx.strokeStyle = `rgba(255,244,236,${0.3 * pulse})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(fx, fy, f.w * s * 0.5 * (0.85 + 0.15 * pulse), 3 * s * pulse, 0, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = `rgba(255,246,240,${0.14 * pulse})`;
        ctx.beginPath();
        ctx.ellipse(fx, fy, f.w * s * 0.35, 2.2 * s, 0, 0, TAU);
        ctx.fill();

        if (Math.random() < 0.1 * f.mist * step) {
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
        const a = Math.sin((Math.PI * p.life) / p.max) * 0.11;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        g.addColorStop(0, `rgba(255,246,240,${a})`);
        g.addColorStop(1, "rgba(250,225,215,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, TAU);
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

// Overall strength of the tower lights. Lower = calmer.
const TOWER_GLOW = 0.6;

/**
 * Softly pulsing red lights and beams on the towers, a rare crimson surge with a faint flash on the
 * keep, a few embers rising from the flame, a golden glow on the ancient statue, and low sun on
 * the right peak.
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
    let nextSurge = 9000;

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
      ctx.arc(x, y, r, 0, TAU);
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
        nextSurge = time + rand(18000, 32000);
      }
      surge *= Math.pow(0.93, step);

      // low sun on the right peak
      {
        const a = 0.12 * (0.7 + 0.3 * Math.sin(time / 3500));
        const g = ctx.createRadialGradient(w, 430 * s, 0, w, 430 * s, 300 * s);
        g.addColorStop(0, `rgba(255,214,150,${a})`);
        g.addColorStop(1, "rgba(255,190,110,0)");
        ctx.fillStyle = g;
        ctx.fillRect(w - 320 * s, 430 * s - 320 * s, 320 * s, 640 * s);
      }

      // golden light on the ancient statue
      {
        const breath = 0.6 + 0.4 * Math.sin(time / 1800);
        const r = ANCIENT.r * s * (1.1 + 0.15 * breath);
        const g = ctx.createRadialGradient(ANCIENT.x * s, ANCIENT.y * s, 0, ANCIENT.x * s, ANCIENT.y * s, r);
        g.addColorStop(0, `rgba(255,232,170,${0.3 * breath})`);
        g.addColorStop(0.5, `rgba(255,190,90,${0.1 * breath})`);
        g.addColorStop(1, "rgba(255,170,60,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ANCIENT.x * s, ANCIENT.y * s, r, 0, TAU);
        ctx.fill();
      }

      // tower lights and beams
      RED_LIGHTS.forEach((l, i) => {
        const main = i === 0;
        const pulse = 0.65 + 0.35 * Math.sin(time / (900 + i * 130) + i);
        const flicker = 0.94 + 0.06 * Math.sin(time / 70 + i * 3);
        const a = l.k * pulse * flicker * TOWER_GLOW * (1 + (main ? surge * 1.0 : surge * 0.3));
        const px = l.x * s;
        const py = l.y * s;

        if (l.beam !== undefined && l.bw) {
          const top = l.beam * s;
          const bg = ctx.createLinearGradient(0, py, 0, top);
          bg.addColorStop(0, `rgba(255,70,50,${Math.min(0.5 * a, 0.7)})`);
          bg.addColorStop(1, "rgba(255,40,30,0)");
          ctx.fillStyle = bg;
          ctx.fillRect(px - (l.bw * s) / 2, top, l.bw * s, py - top);
          const cg = ctx.createLinearGradient(0, py, 0, top);
          cg.addColorStop(0, `rgba(255,205,195,${Math.min(0.4 * a, 0.6)})`);
          cg.addColorStop(1, "rgba(255,160,150,0)");
          ctx.fillStyle = cg;
          ctx.fillRect(px - (l.bw * s) / 6, top, (l.bw * s) / 3, py - top);
        }

        const r = l.r * s * (1.4 + 0.3 * pulse);
        glow(px, py, r, `rgba(255,225,215,${Math.min(0.85 * a, 0.8)})`, `rgba(255,70,50,${Math.min(0.5 * a, 0.6)})`);
      });

      // a faint lightning thread down the beam of the keep, now and then
      if (surge > 0.4) {
        const l = RED_LIGHTS[0];
        ctx.strokeStyle = `rgba(255,205,195,${surge * 0.6})`;
        ctx.lineWidth = Math.max(1, 1.4 * s);
        ctx.shadowColor = "#ff2a1a";
        ctx.shadowBlur = 6;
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

      // a few embers rising from the flame
      if (embers.length < 22 && Math.random() < 0.15 * step) {
        embers.push({
          x: (1467 + rand(-16, 16)) * s,
          y: 274 * s,
          vx: rand(-0.15, 0.25) * s,
          vy: -rand(0.35, 0.9) * s,
          life: 0,
          max: rand(70, 150),
          size: rand(0.8, 1.6) * Math.max(0.7, s),
        });
      }
      embers = embers.filter(e => e.life < e.max);
      embers.forEach(e => {
        e.life += step;
        e.x += e.vx * step + Math.sin(time / 300 + e.max) * 0.2 * s;
        e.y += e.vy * step;
        ctx.fillStyle = `rgba(255,150,70,${(1 - e.life / e.max) * 0.7})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size, 0, TAU);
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
/*  Roster                                                                    */
/* -------------------------------------------------------------------------- */

const tierOf = (p: Player) => MEDALS.find(m => hasMedal(p, m));

/** Avatar photo, or initials when there is none. Used in the hover card. */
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

/** Tilts the card towards the mouse and moves the glare with it. */
function tilt(e: React.PointerEvent<HTMLElement>) {
  if (e.pointerType !== "mouse") return;
  const li = e.currentTarget;
  const el = li.querySelector<HTMLElement>(".pc-frame");
  if (!el) return;
  const box = li.getBoundingClientRect();
  const x = (e.clientX - box.left) / box.width;
  const y = (e.clientY - box.top) / box.height;
  el.style.setProperty("--rx", `${(0.5 - y) * 14}deg`);
  el.style.setProperty("--ry", `${(x - 0.5) * 14}deg`);
  el.style.setProperty("--mx", `${x * 100}%`);
  el.style.setProperty("--my", `${y * 100}%`);
}

/**
 * Collectible card: photo stretched over the top square; medal, name and roles on one line underneath,
 * then "MMR - 0,000". All cards are the same size. The card starts on its back (the TRR logo) and
 * flips over to the player; the flip is a CSS transition on the card itself. Each card has its
 * own random delay, so a set of cards turns over in random order.
 */
const PlayerCard = memo(function PlayerCard({ p, rank, size, leaving, onShow, onHide }: {
  p: Player; rank: number; size: number; leaving: boolean;
  onShow: (p: Player, el: HTMLElement) => void; onHide: () => void;
}) {
  const [imgOk, setImgOk] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [medalTry, setMedalTry] = useState(0);
  const reduceMotion = useReducedMotion();
  const navigate = useNavigate();

  // Each card has its own random delay. It mounts on its back, then turns face-up.
  const [d] = useState(() => Math.random() * 0.7);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 60);
    return () => clearTimeout(t);
  }, []);
  const up = reduceMotion || (ready && !leaving);
  const flipStyle: CSSProperties = reduceMotion
    ? {}
    : {
        transform: `rotateY(${up ? 0 : leaving ? -180 : 180}deg)`,
        transition: up
          ? `transform .55s cubic-bezier(.2,.7,.2,1) ${d}s`
          : `transform .35s ease-in ${d * 0.4}s`,
      };

  const tier = tierOf(p);
  const color = tier ? TIER_COLORS[tier] : UNRANKED_COLOR;
  const roles = ROLES.filter(r => hasRole(p, r));

  // Medal picture: exact id first, then one built from the label, then the tier default.
  const stars = /\b([1-5])\b/.exec(p.currentMedalLabel || "")?.[1] ?? "5";
  const medalSrcs = tier
    ? [
        p.currentMedalId ? `/medals/${p.currentMedalId}.png` : "",
        tier === "Immortal" ? "/medals/Immortal.png" : `/medals/${tier}_${stars}.png`,
        tierIcon(tier),
      ].filter((v, i, a) => !!v && a.indexOf(v) === i)
    : [];
  const medalSrc = medalSrcs[medalTry];

  const medal = size < 170 ? 42 : 50;
  const roleDot = size < 170 ? 21 : 25;
  const nameSize = size < 170 ? 13 : 15;

  return (
    <li
      className="pc relative cursor-pointer"
      style={{ width: size, height: size + CARD_FOOT, "--tier": color, pointerEvents: up ? undefined : "none" } as CSSProperties}
      // the whole card opens the profile, even if the click does not land exactly on the link
      onClick={e => { if (!(e.target as HTMLElement).closest("a")) navigate(`/players/${p.id}`); }}
      onPointerEnter={e => { if (e.pointerType === "mouse") onShow(p, e.currentTarget); }}
      onPointerMove={tilt}
      onPointerLeave={e => {
        const f = e.currentTarget.querySelector<HTMLElement>(".pc-frame");
        f?.style.removeProperty("--rx");
        f?.style.removeProperty("--ry");
        onHide();
      }}
    >
      <div className="pc-flip" style={flipStyle}>
        {/* front of the card */}
        <div className="pc-face">
          <Link
            to={`/players/${p.id}`}
            draggable={false}
            onFocus={e => onShow(p, e.currentTarget)}
            onBlur={onHide}
            className="pc-frame cursor-pointer"
          >
            <span className="pc-body">
              {/* the photo: stretched to fill the square, never cropped or covered by the text */}
              <span
                className="absolute inset-x-0 top-0 overflow-hidden"
                style={{ height: size - 4, background: `radial-gradient(circle at 50% 50%, ${color}66, #070b13 75%)` }}
              >
                {!imgOk && (
                  <span
                    className="absolute inset-0 grid place-items-center font-black select-none"
                    style={{ color: "#fff", fontSize: size * 0.3, textShadow: `0 0 18px ${color}, 0 2px 0 ${color}` }}
                  >
                    {getInitials(p.nickname)}
                  </span>
                )}
                {p.avatarUrl && !imgFailed && (
                  <img
                    src={p.avatarUrl} alt="" loading="lazy" decoding="async" draggable={false}
                    onLoad={() => setImgOk(true)} onError={() => setImgFailed(true)}
                    className={`absolute inset-0 w-full h-full object-fill transition-opacity duration-300 ${imgOk ? "opacity-100" : "opacity-0"}`}
                  />
                )}
              </span>

              {/* footer: medal, name, roles on one line, MMR under it */}
              <span
                className="absolute inset-x-0 bottom-0 flex flex-col justify-center gap-0.5 px-1"
                style={{
                  height: CARD_FOOT + 2,
                  borderTop: `2px solid ${color}`,
                  background: `linear-gradient(180deg, color-mix(in srgb, ${color} 28%, #070b13), #070b13 80%)`,
                }}
              >
                <span className="flex items-center gap-1.5 h-[48px]">
                  {medalSrc && (
                    <img
                      src={medalSrc} alt={p.currentMedalLabel || tier || ""} draggable={false}
                      onError={() => setMedalTry(t => t + 1)}
                      className="shrink-0 object-contain"
                      style={{ width: medal, height: medal, filter: `drop-shadow(0 0 4px ${color})` }}
                    />
                  )}
                  <span
                    title={p.nickname}
                    className="min-w-0 flex-1 line-clamp-2 text-center font-black italic uppercase text-white wrap-anywhere"
                    style={{ fontSize: nameSize, lineHeight: "16px" }}
                  >
                    {p.nickname}
                  </span>
                  {roles.length > 0 && (
                    <span className="shrink-0 flex">
                      {roles.slice(0, 3).map((r, i) => (
                        <span key={r.pos} className="grid place-items-center rounded-full bg-black"
                          style={{ width: roleDot, height: roleDot, marginLeft: i ? -5 : 0, boxShadow: `inset 0 0 0 1px ${color}99` }}>
                          <img
                            src={`/icons/pos_${r.pos}.png`} alt={r.label} title={r.label} draggable={false}
                            className="w-3/4 h-3/4 object-contain"
                            onError={e => { e.currentTarget.style.display = "none"; }}
                          />
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                <span className="flex justify-center gap-1 text-[14px] font-extrabold leading-none tabular-nums whitespace-nowrap">
                  <span className="text-white/65">MMR -</span>
                  <span style={{ color }}>{p.currentMMR ? p.currentMMR.toLocaleString() : "N/A"}</span>
                </span>
              </span>

              <span className="pc-glare" />

              {rank > 0 && (
                <span
                  className={`absolute left-0 top-5 px-2 py-1 rounded-r-md bg-black/75 text-[11px] font-black italic leading-none tabular-nums ${
                    rank === 1 ? "text-amber-300" : rank === 2 ? "text-slate-300" : rank === 3 ? "text-orange-400" : "text-white/80"
                  }`}
                >
                  #{rank}
                </span>
              )}
            </span>
          </Link>
        </div>

        {/* back of the card: the TRR logo, seen while the card turns over */}
        {!reduceMotion && (
          <div className="pc-face pc-back">
            <CardBack />
          </div>
        )}
      </div>
    </li>
  );
});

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
  const tier = tierOf(player);
  const color = tier ? TIER_COLORS[tier] : "#fbbf24";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
      className="fixed z-30 pointer-events-none rounded-2xl border bg-[#0a1018]/92 backdrop-blur-md p-3 shadow-[0_20px_50px_-10px_rgba(0,0,0,.85)]"
      style={{ left, top, width: W, borderColor: `${color}66` }}
    >
      <div className="flex gap-3">
        <div className="relative w-16 h-16 shrink-0 rounded-xl overflow-hidden border" style={{ borderColor: `${color}55` }}>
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
                <p className="text-sm font-bold tabular-nums" style={{ color }}>{player.currentMMR.toLocaleString()} MMR</p>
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

/** Picks the biggest square card size that still gives 6 to 12 cards per page in a w x h area. */
function squareLayout(w: number, h: number): { cell: number; cols: number; rows: number } {
  for (let r = 1; r <= 3; r++) {
    const c = Math.min(MAX_CELL, Math.floor((h - (r - 1) * GAP) / r) - CARD_FOOT);
    if (c < MIN_CELL) break;
    const n = Math.min(Math.floor(MAX_PER_PAGE / r), Math.floor((w + GAP) / (c + GAP)));
    if (n * r >= MIN_PER_PAGE) return { cell: c, cols: n, rows: r };
  }
  // small screens: smaller cards, as many as fit
  const c = Math.max(96, Math.min(MIN_CELL, Math.floor((w - GAP) / 2)));
  const n = Math.max(1, Math.min(6, Math.floor((w + GAP) / (c + GAP))));
  const r = Math.max(1, Math.min(Math.floor(MAX_PER_PAGE / n), Math.floor((h + GAP) / (c + CARD_FOOT + GAP))));
  return { cell: c, cols: n, rows: r };
}

export default function AllPlayersPage() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<(typeof ROLES)[number] | null>(null);
  const [medal, setMedal] = useState<string | null>(null);
  const [byMmr, setByMmr] = useState(false);
  const [shuffleTick, setShuffleTick] = useState(0);
  const [hover, setHover] = useState<{ player: Player; rect: DOMRect } | null>(null);
  const [page, setPage] = useState(0);
  const [box, setBox] = useState({ w: 1200, h: 300 });
  const [scenery, setScenery] = useState(false); // true = hide the roster and just watch the lake
  const reduceMotion = useReducedMotion();
  const footerH = useFooterHeight();
  const gridRef = useRef<HTMLDivElement>(null);
  const pagesRef = useRef(1);
  const curRef = useRef(0);
  const byMmrRef = useRef(false);
  const wheelLock = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const leaveTimer = useRef(0);
  useEffect(() => () => clearTimeout(leaveTimer.current), []);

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

  // Measure the free space: that decides how many columns and rows fit.
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Square cards: the biggest card size that still gives 6 to 12 per set.
  const { cell, cols, rows } = squareLayout(box.w, box.h);
  const pageSize = cols * rows;
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const cur = Math.min(page, pages - 1);
  const items = loading ? [] : shown.slice(cur * pageSize, (cur + 1) * pageSize);
  // Keep the latest values where the timer can read them without restarting it.
  useEffect(() => {
    pagesRef.current = pages;
    curRef.current = cur;
    byMmrRef.current = byMmr;
  }, [pages, cur, byMmr]);

  // Mouse wheel moves to the next or previous set.
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (pagesRef.current <= 1 || Math.abs(e.deltaY) < 8) return;
      e.preventDefault();
      if (wheelLock.current) return;
      wheelLock.current = true;
      setTimeout(() => { wheelLock.current = false; }, 450);
      setHover(null);
      setPage(p => Math.min(pagesRef.current - 1, Math.max(0, p + (e.deltaY > 0 ? 1 : -1))));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Turn to the next set of cards on its own. Paused while the mouse is on a card, while the
  // scenery view is on, or while the tab is hidden. After the last set the deck is reshuffled,
  // so every player shows once per round and the next round comes in a new order.
  useEffect(() => {
    if (loading || scenery || hover || pages <= 1) return;
    const id = setInterval(() => {
      if (document.hidden) return;
      // turn the current cards back over, then deal the next set
      setLeaving(true);
      leaveTimer.current = window.setTimeout(() => {
        const next = curRef.current + 1;
        if (next >= pagesRef.current) {
          if (!byMmrRef.current) {
            setPlayers(prev => shuffle(prev));
            setShuffleTick(t => t + 1);
          }
          setPage(0);
        } else {
          setPage(next);
        }
        setLeaving(false);
      }, LEAVE_MS);
    }, ROTATE_MS);
    return () => clearInterval(id);
  }, [loading, scenery, hover, pages]);

  // Back to the first set and no stale hover card whenever the list changes.
  const resetView = () => { setPage(0); setHover(null); };
  const changeQuery = (v: string) => { setQuery(v); resetView(); };
  const changeRole = (r: (typeof ROLES)[number] | null) => { setRole(r); resetView(); };
  const changeMedal = (m: string | null) => { setMedal(m); resetView(); };
  const clearAll = () => { setQuery(""); setRole(null); setMedal(null); resetView(); };
  const filtered = !!(query || role || medal);

  // "Shuffled" deals a brand new random order every time it is clicked.
  const pickShuffled = () => {
    if (!byMmr) {
      setPlayers(prev => shuffle(prev));
      setShuffleTick(t => t + 1);
    }
    setByMmr(false);
    resetView();
  };
  const pickMmr = () => { setByMmr(true); resetView(); };

  const showCard = useCallback((p: Player, el: HTMLElement) => {
    setHover({ player: p, rect: el.getBoundingClientRect() });
  }, []);
  const hideCard = useCallback(() => setHover(null), []);

  // The roster uses all the sky above the lake. The lake is the bottom ~14.5% of the 16:9 picture.
  const regionBottom = `calc(${footerH}px + max(56.25vw, calc(100vh - ${footerH}px)) * 0.145 + 6px)`;

  const fade = `transition-[opacity,visibility] duration-500 ease-out ${scenery ? "opacity-0 invisible" : "opacity-100 visible"}`;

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

          {/* The lake itself is left still: no glints, no glow */}
          <SunsetGlow />

          {!reduceMotion && <SkyClouds />}
          {!reduceMotion && <Waterfall />}
          {!reduceMotion && <TowerLights />}

          {/* Thin mist on the waterline */}
          <div
            className="absolute inset-x-0 pointer-events-none"
            style={{ top: "82%", height: "7%", background: "linear-gradient(transparent, rgba(235,215,225,.1), transparent)", filter: "blur(6px)" }}
          />

          {!reduceMotion && <LakeWildlife />}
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
                {filtered && (
                  <button type="button" onClick={clearAll} className="mt-1.5 text-[11px] font-semibold tracking-[0.25em] uppercase text-amber-300 underline underline-offset-2 cursor-pointer [text-shadow:0_2px_10px_#000]">
                    Clear filters
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-300 pointer-events-none" />
                  <input value={query} onChange={e => changeQuery(e.target.value)} placeholder="Search players…" aria-label="Search players"
                    className="h-10 w-56 sm:w-72 pl-9 pr-8 rounded-xl text-sm text-white placeholder:text-white/45 bg-black/40 border border-white/15 focus:outline-none focus:border-amber-300" />
                  <AnimatePresence>
                    {query && (
                      <motion.button initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        onClick={() => changeQuery("")} aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/60 cursor-pointer">
                        <X className="w-4 h-4" />
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>

                <div className="flex h-10 rounded-xl overflow-hidden border border-white/15 bg-black/40 text-xs font-semibold" role="group" aria-label="Order">
                  <button type="button" onClick={pickShuffled} aria-pressed={!byMmr}
                    title={byMmr ? "Show a random order" : "Click again for a new random order"}
                    className={`flex items-center gap-1.5 px-3.5 cursor-pointer transition-colors ${!byMmr ? "bg-amber-300 text-black" : "text-white/80 hover:text-white"}`}>
                    <Shuffle key={shuffleTick} className={`w-3.5 h-3.5 ${shuffleTick ? "trr-spin" : ""}`} aria-hidden />
                    Shuffled
                  </button>
                  <button type="button" onClick={pickMmr} aria-pressed={byMmr}
                    className={`px-3.5 cursor-pointer transition-colors ${byMmr ? "bg-amber-300 text-black" : "text-white/80 hover:text-white"}`}>
                    By MMR
                  </button>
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
                    active={role?.pos === r.pos} onClick={() => changeRole(role?.pos === r.pos ? null : r)} />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/50 mr-1">Rank</span>
                {MEDALS.map(m => (
                  <FilterChip key={m} label={m} icon={tierIcon(m)}
                    count={players.filter(p => hasMedal(p, m)).length}
                    active={medal === m} onClick={() => changeMedal(medal === m ? null : m)} />
                ))}
              </div>
            </div>

            {/* Roster: an even grid, one set at a time, with no pager. Columns stretch equally, so
                nothing is cut off. Every few seconds the old cards turn back over to show the TRR card
                back, then the next set turns face-up in random order. */}
            <div className="flex-1 min-h-0 flex flex-col">
              <div ref={gridRef} className="flex-1 min-h-0 overflow-hidden">
                {!loading && !shown.length ? (
                    <p key="empty" className="h-full flex items-center justify-center text-sm text-white/70">No players found</p>
                  ) : (
                    <ul
                      key={`${cur}-${shuffleTick}-${byMmr}-${query}-${role?.pos}-${medal}-${loading}`}
                      className="grid justify-center content-center h-full"
                      style={{ gridTemplateColumns: `repeat(${cols}, ${cell}px)`, gridAutoRows: `${cell + CARD_FOOT}px`, gap: GAP }}
                    >
                      {loading
                        ? Array.from({ length: pageSize }, (_, i) => (
                          <li key={i} className="rounded-2xl bg-amber-300/10 animate-pulse" style={{ width: cell, height: cell + CARD_FOOT }} />
                        ))
                        : items.map((p, i) => (
                          <PlayerCard key={p.id} p={p} rank={byMmr ? cur * pageSize + i + 1 : 0} size={cell} leaving={leaving} onShow={showCard} onHide={hideCard} />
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