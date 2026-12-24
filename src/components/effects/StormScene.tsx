import { useEffect, useRef } from 'react';

type Pt = [number, number];
const IMG_W = 2576, IMG_H = 1449; // /public/21.jpg

// All points are fractions of the picture.
const RIVER: Pt[] = [[0,.5],[.08,.47],[.2,.44],[.33,.41],[.47,.385],[.55,.36],[.66,.345],[.78,.345],[.88,.37],[.9,.5],[.86,.66],[.82,.78],[.74,.87],[.62,.93],[.5,.99],[.4,1],[0,1]];
// Holes in the water so the two spirits are never distorted.
const SPIRITS: Pt[][] = [
  [[.16,.32],[.39,.32],[.42,.5],[.42,.68],[.37,.79],[.27,.85],[.18,.79],[.16,.62]],
  [[.65,.3],[.82,.3],[.82,.44],[.66,.44]],
];

const rand = (a: number, b: number) => a + Math.random() * (b - a);

// Midpoint displacement gives the jagged, natural shape of real lightning.
function jag(a: Pt, b: Pt, offset: number): Pt[] {
  if (offset < 2) return [a, b];
  const m: Pt = [(a[0] + b[0]) / 2 + rand(-offset, offset), (a[1] + b[1]) / 2 + rand(-offset, offset) * 0.4];
  return [...jag(a, m, offset / 2), ...jag(m, b, offset / 2).slice(1)];
}

export default function StormScene({ src, lightRef, shade }: {
  src: string;
  lightRef: React.RefObject<HTMLDivElement | null>;
  shade: string;
}) {
  const waterRef = useRef<HTMLCanvasElement>(null);
  const skyRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const water = waterRef.current, sky = skyRef.current;
    const wc = water?.getContext('2d'), c = sky?.getContext('2d');
    if (!water || !sky || !wc || !c) return;

    const img = new Image();
    img.src = src;

    let w = 0, h = 0, s = 1, ox = 0, oy = 0, raf = 0;
    let clip = new Path2D();
    const P = (fx: number, fy: number): Pt => [ox + fx * IMG_W * s, oy + fy * IMG_H * s];

    type Bolt = { paths: { pts: Pt[]; width: number }[]; origin: Pt; age: number };
    let bolt: Bolt | null = null;
    let wait = rand(2500, 5000);  // first strike slightly sooner
    let rippleWait = 0, side = 0, lastMove = 0;
    const ripples: { x: number; y: number; r: number; max: number }[] = [];
    let rain: { x: number; y: number; v: number; len: number }[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = water.clientWidth;
      h = water.clientHeight;
      for (const [el, ctx] of [[water, wc], [sky, c]] as const) {
        el.width = w * dpr;
        el.height = h * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      s = Math.max(w / IMG_W, h / IMG_H); // same "cover" fit as the background
      ox = (w - IMG_W * s) / 2;
      oy = (h - IMG_H * s) / 2;
      clip = new Path2D();
      for (const poly of [RIVER, ...SPIRITS]) {
        poly.forEach(([fx, fy], i) => (i ? clip.lineTo(...P(fx, fy)) : clip.moveTo(...P(fx, fy))));
        clip.closePath();
      }
      rain = Array.from({ length: w < 640 ? 50 : 130 }, () => ({ x: rand(0, w), y: rand(0, h), v: rand(0.6, 1), len: rand(8, 20) }));
    };

    const strike = (): Bolt => {
      // alternate between the right spirit and the open sky on either side
      const onSpirit = Math.random() < 0.75;
      const fx = onSpirit ? 0.735 : Math.random() < 0.5 ? rand(0.05, 0.3) : rand(0.85, 0.97);
      const origin: Pt = [P(fx + rand(-0.05, 0.05), 0)[0], 0];
      const end = P(fx + rand(-0.03, 0.03), onSpirit ? 0.16 : rand(0.25, 0.34));
      const main = jag(origin, end, w * 0.05);
      const paths = [{ pts: main, width: 2.4 }];
      for (let i = 0; i < 5; i++) {
        const from = main[Math.floor(rand(main.length * 0.15, main.length * 0.8))];
        const to: Pt = [from[0] + rand(-0.09, 0.09) * w, from[1] + rand(0.04, 0.16) * h];
        paths.push({ pts: jag(from, to, w * 0.018), width: rand(0.6, 1.2) });
      }
      return { paths, origin, age: 0 };
    };

    const stroke = (pts: Pt[], width: number, color: string) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
      c.stroke();
    };

    const glow = ([x, y]: Pt, r: number, rgb: string, a: number) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${rgb},${a})`);
      g.addColorStop(0.45, `rgba(${rgb},${a * 0.35})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };

    let last = performance.now();
    const draw = (t: number) => {
      const dt = Math.min(Math.max(t - last, 0), 50);
      last = t;

      // Water: thin strips of the artwork swaying a pixel or two, more near the viewer.
      wc.clearRect(0, 0, w, h);
      if (img.complete && img.naturalWidth) {
        wc.save();
        wc.clip(clip, 'evenodd');
        const top = Math.max(0, P(0, 0.345)[1]);
        for (let y = top; y < h; y += 3) {
          const depth = (y - top) / (h - top);
          const dx = (Math.sin(y / (5 + depth * 14) - t / 520) + 0.5 * Math.sin(y / 3.7 + t / 830)) * (0.4 + depth * 1.8);
          const k = img.naturalWidth / IMG_W; // the served file may be larger than 2576px
          wc.drawImage(img, 0, ((y - oy) / s) * k, img.naturalWidth, (3 / s) * k, ox + dx, y, IMG_W * s, 3.6);
        }
        wc.restore();
      }

      c.clearRect(0, 0, w, h);

      // Lightning timing: a strike, a dark gap, then weaker restrikes.
      wait -= dt;
      if (wait <= 0) {
        bolt = strike();
        wait = rand(5000, 11000);  // 5–11 s between strikes — feels like real lightning
      }
      let flash = 0;
      if (bolt) {
        const a = (bolt.age += dt);
        // Sharp initial flash → dim → quick re-strike → fast decay
        flash = a < 60  ? 1
              : a < 110 ? 0.08
              : a < 160 ? 0.7
              : a < 200 ? 0.08
              : Math.max(0, 0.4 * (1 - (a - 200) / 300));
        if (a > 500) bolt = null;
      }
      lightRef.current?.style.setProperty('--flash', flash.toFixed(3));

      // Spirit and pool glows, breathing and flaring with each strike.
      const unit = IMG_W * s;
      glow(P(0.735, 0.22), unit * 0.19, '56,189,248', 0.22 + 0.07 * Math.sin(t / 900) + flash * 0.3);
      glow(P(0.726, 0.2), unit * 0.08, '180,245,255', 0.2 + 0.1 * Math.sin(t / 260) + flash * 0.35);
      c.lineCap = c.lineJoin = 'round';
      // Spirit arcs only fire during a strike — they look continuous without the gate
      if (flash > 0.05) {
        for (let i = 0; i < 5; i++) {
          if (Math.random() < 0.45) continue; // flicker
          const a = rand(0, Math.PI * 2);
          const from = P(0.726 + Math.cos(a) * 0.045, 0.2 + Math.sin(a) * 0.11);
          const to: Pt = [from[0] + Math.cos(a) * unit * 0.035, from[1] + Math.sin(a) * unit * 0.035];
          const arc = jag(from, to, unit * 0.008);
          stroke(arc, 4, 'rgba(56,189,248,0.3)');
          stroke(arc, 1.2, 'rgba(225,250,255,0.9)');
        }
      }
      glow(P(0.29, 0.29), unit * 0.07, '34,211,238', 0.28 + 0.1 * Math.sin(t / 700) + flash * 0.25); // eyes
      glow(P(0.24, 0.58), unit * 0.16, '37,99,235', 0.14 + 0.05 * Math.sin(t / 1300) + flash * 0.15);
      glow(P(0.22, 0.86), unit * 0.14, '52,211,153', 0.1 + 0.04 * Math.sin(t / 1100));

      if (bolt) {
        glow(bolt.origin, w * 0.45, '150,200,255', flash * 0.35); // cloud lit from inside
        c.fillStyle = `rgba(120,180,255,${flash * 0.09})`;
        c.fillRect(0, 0, w, h);
        c.lineCap = c.lineJoin = 'round';
        for (const { pts, width } of bolt.paths) {
          stroke(pts, width * 8, `rgba(56,140,255,${flash * 0.12})`);
          stroke(pts, width * 3, `rgba(110,210,255,${flash * 0.4})`);
          stroke(pts, width, `rgba(245,252,255,${flash})`);
        }
      }

      // Glints and ripples stay on the water.
      c.save();
      c.clip(clip, 'evenodd');
      c.lineCap = 'round';
      for (let i = 0; i < 18; i++) {
        const [x, y] = P(0.735 + Math.sin(t / 900 + i * 2.1) * 0.012, 0.44 + i * 0.022);
        const half = unit * (0.012 + 0.028 * Math.abs(Math.sin(t / 600 + i))) * (1 - i / 24);
        stroke([[x - half, y], [x + half, y]], 1.5, `rgba(165,243,252,${0.1 + 0.12 * Math.abs(Math.sin(t / 420 + i * 1.3)) + flash * 0.4})`);
      }
      rippleWait -= dt;
      if (rippleWait <= 0) {
        const [x, y] = side++ % 2 ? P(rand(0.2, 0.34), 0.85) : P(rand(0.7, 0.77), 0.45);
        ripples.push({ x, y, r: 4, max: unit * 0.1 });
        rippleWait = rand(600, 1100);
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        const p = ripples[i];
        p.r += dt * 0.055;
        const k = p.r / p.max;
        if (k >= 1) { ripples.splice(i, 1); continue; }
        c.strokeStyle = `rgba(165,230,255,${(1 - k) * (0.4 + flash * 0.4)})`;
        c.lineWidth = 1.2;
        c.beginPath();
        c.ellipse(p.x, p.y, p.r, p.r * 0.26, 0, 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();

      // Fine slanted rain, brighter when lit.
      c.lineWidth = 1;
      c.strokeStyle = `rgba(180,215,255,${0.13 + flash * 0.3})`;
      c.beginPath();
      for (const d of rain) {
        d.y += d.v * dt;
        d.x -= d.v * dt * 0.18;
        if (d.y > h) { d.y = -20; d.x = rand(0, w * 1.2); }
        c.moveTo(d.x, d.y);
        c.lineTo(d.x - d.len * 0.18, d.y + d.len);
      }
      c.stroke();

      raf = requestAnimationFrame(draw);
    };

    const onPointer = (e: PointerEvent) => {
      const now = performance.now();
      if (e.type === 'pointermove' && now - lastMove < 140) return;
      lastMove = now;
      const r = sky.getBoundingClientRect();
      // the clip keeps ripples off the sky and the spirits
      ripples.push({ x: e.clientX - r.left, y: e.clientY - r.top, r: 4, max: e.type === 'pointerdown' ? 140 : 70 });
    };

    const ro = new ResizeObserver(resize);
    ro.observe(water);
    window.addEventListener('pointermove', onPointer);
    window.addEventListener('pointerdown', onPointer);
    raf = requestAnimationFrame(draw);
    return () => {
      ro.disconnect();
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerdown', onPointer);
      cancelAnimationFrame(raf);
    };
  }, [src, lightRef]);

  const full = 'absolute inset-0 w-full h-full pointer-events-none';
  return (
    <>
      <canvas ref={waterRef} aria-hidden className={full} />
      <div aria-hidden className={full} style={{ background: shade }} />
      <canvas ref={skyRef} aria-hidden className={full} style={{ mixBlendMode: 'screen' }} />
    </>
  );
}