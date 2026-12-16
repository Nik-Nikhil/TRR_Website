import { useEffect, useRef } from "react";

/* Bats flit about, glowing moths flutter, spirit wisps drift up with
   fading trails, and now and then a shooting star crosses the sky. */

const MOTH_COLORS = ["#5eead4", "#c4b5fd", "#f9a8d4", "#fcd34d", "#7dd3fc", "#86efac"];
const WISP_COLORS = ["#67e8f9", "#a78bfa", "#6ee7b7", "#f0abfc"];

export default function NightLife() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0;
    let h = 0;
    let raf = 0;
    const rand = (a: number, b: number) => a + Math.random() * (b - a);

    /* ---------------------------------------------------------------- */
    /*  Makers                                                          */
    /* ---------------------------------------------------------------- */

    const makeBat = () => ({
      x: rand(0, w),
      y: rand(0.05, 0.55) * h,
      vx: rand(-1, 1),
      vy: 0,
      tx: rand(0, w),
      ty: rand(0.05, 0.55) * h,
      retarget: rand(60, 200),
      size: rand(10, 16),
      phase: rand(0, 6.28),
    });

    const makeMoth = (i: number) => ({
      x: rand(0, w),
      y: rand(0.2, 0.95) * h,
      heading: rand(0, 6.28),
      speed: rand(0.5, 1.1),
      size: rand(7, 12),
      phase: rand(0, 6.28),
      color: MOTH_COLORS[i % MOTH_COLORS.length],
    });

    const makeWisp = () => ({
      x: rand(0.05, 0.95) * w,
      y: rand(0.3, 1) * h,
      a: rand(0, 6.28),
      r: rand(3, 5),
      color: pick(WISP_COLORS),
      phase: rand(0, 6.28),
      trail: [] as { x: number; y: number }[],
    });

    function pick<T>(arr: T[]): T {
      return arr[Math.floor(Math.random() * arr.length)];
    }

    type Star = { x: number; y: number; vx: number; vy: number; life: number };

    let bats: ReturnType<typeof makeBat>[] = [];
    let moths: ReturnType<typeof makeMoth>[] = [];
    let wisps: ReturnType<typeof makeWisp>[] = [];
    let star: Star | null = null;
    let nextStar = rand(300, 700);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const small = w < 640;
      bats = Array.from({ length: small ? 3 : 6 }, makeBat);
      moths = Array.from({ length: small ? 5 : 10 }, (_, i) => makeMoth(i));
      wisps = Array.from({ length: small ? 4 : 8 }, makeWisp);
      star = null;
    };

    /* ---------------------------------------------------------------- */
    /*  Frame                                                           */
    /* ---------------------------------------------------------------- */

    let last = performance.now();
    const draw = (time: number) => {
      const step = Math.min(Math.max(time - last, 0) / 16.67, 3);
      last = time;
      ctx.clearRect(0, 0, w, h);

      /* wisps: glowing spirit orbs that drift upward and leave a trail */
      wisps.forEach((p) => {
        p.a += 0.012 * step;
        p.x += Math.cos(p.a) * 0.5 * step;
        p.y += (Math.sin(p.a * 0.7) * 0.4 - 0.18) * step;
        if (p.y < -20) {
          p.y = h + 20;
          p.x = rand(0.05, 0.95) * w;
          p.trail = [];
        }
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 18) p.trail.shift();

        ctx.save();
        ctx.fillStyle = p.color;
        p.trail.forEach((t, i) => {
          const f = i / p.trail.length;
          ctx.globalAlpha = f * 0.35;
          ctx.beginPath();
          ctx.arc(t.x, t.y, p.r * f, 0, Math.PI * 2);
          ctx.fill();
        });
        const pulse = 0.65 + Math.sin(time / 500 + p.phase) * 0.35;
        ctx.globalAlpha = pulse;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = pulse * 0.8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      /* moths: glowing wings that beat in front view, wandering at random */
      moths.forEach((p) => {
        p.heading += Math.sin(time / 700 + p.phase) * 0.06 * step + rand(-0.04, 0.04) * step;
        // turn back toward the middle when drifting off screen
        const out = p.x < -30 || p.x > w + 30 || p.y < -30 || p.y > h + 30;
        if (out) {
          const want = Math.atan2(h / 2 - p.y, w / 2 - p.x);
          p.heading += Math.sin(want - p.heading) * 0.1 * step;
        }
        p.x += Math.cos(p.heading) * p.speed * step;
        p.y += Math.sin(p.heading) * p.speed * step;

        const s = p.size;
        const flap = 0.3 + Math.abs(Math.sin(time / 75 + p.phase)) * 0.7;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.heading + Math.PI / 2);
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = p.color + "99";
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 0.8;
        [-1, 1].forEach((side) => {
          // upper wing, then a smaller lower wing
          ctx.beginPath();
          ctx.ellipse(side * s * 0.55 * flap, -s * 0.25, s * 0.75 * flap, s * 0.55, side * 0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(side * s * 0.4 * flap, s * 0.4, s * 0.45 * flap, s * 0.35, side * -0.4, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#1a1a2e";
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 0.12, s * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        // feelers
        ctx.strokeStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.45);
        ctx.lineTo(-s * 0.2, -s * 0.8);
        ctx.moveTo(0, -s * 0.45);
        ctx.lineTo(s * 0.2, -s * 0.8);
        ctx.stroke();
        ctx.restore();
      });

      /* bats: erratic, fast, dark with a thin moonlit edge */
      bats.forEach((p) => {
        p.retarget -= step;
        if (p.retarget <= 0) {
          p.tx = rand(0, w);
          p.ty = rand(0.05, 0.55) * h;
          p.retarget = rand(60, 200);
        }
        p.vx += (p.tx - p.x) * 0.00035 * step + rand(-0.05, 0.05);
        p.vy += (p.ty - p.y) * 0.0005 * step + rand(-0.06, 0.06);
        const sp = Math.hypot(p.vx, p.vy);
        const max = 2.6;
        if (sp > max) {
          p.vx = (p.vx / sp) * max;
          p.vy = (p.vy / sp) * max;
        }
        p.x += p.vx * step;
        p.y += p.vy * step;

        const s = p.size;
        const face = p.vx >= 0 ? 1 : -1;
        const f = Math.sin(time / 55 + p.phase); // fast wing beat
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(face, 1);
        ctx.fillStyle = "#07090d";
        ctx.strokeStyle = "rgba(186, 210, 255, 0.5)";
        ctx.lineWidth = 0.8;
        // far wing then near wing
        [0.7, 1].forEach((k, wi) => {
          const o = wi === 0 ? 0.15 * s : 0;
          ctx.globalAlpha = wi === 0 ? 0.7 : 1;
          ctx.beginPath();
          ctx.moveTo(o, -0.1 * s);
          ctx.lineTo(o - 1.2 * s, -0.9 * s * f * k - 0.1 * s);
          ctx.quadraticCurveTo(o - 0.95 * s, 0.1 * s - 0.2 * s * f, o - 0.75 * s, 0);
          ctx.quadraticCurveTo(o - 0.55 * s, 0.25 * s, o - 0.35 * s, 0.1 * s);
          ctx.lineTo(o - 0.1 * s, 0.25 * s);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        });
        ctx.globalAlpha = 1;
        // body, head and ears
        ctx.beginPath();
        ctx.ellipse(0, 0.02 * s, 0.4 * s, 0.25 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0.42 * s, -0.05 * s, 0.22 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0.3 * s, -0.2 * s);
        ctx.lineTo(0.34 * s, -0.5 * s);
        ctx.lineTo(0.46 * s, -0.22 * s);
        ctx.moveTo(0.5 * s, -0.2 * s);
        ctx.lineTo(0.6 * s, -0.46 * s);
        ctx.lineTo(0.62 * s, -0.12 * s);
        ctx.fill();
        ctx.restore();
      });

      /* shooting star */
      nextStar -= step;
      if (!star && nextStar <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        star = {
          x: dir === 1 ? rand(0, 0.5) * w : rand(0.5, 1) * w,
          y: rand(0.02, 0.25) * h,
          vx: dir * rand(8, 11),
          vy: rand(3, 5),
          life: 1,
        };
        nextStar = rand(500, 1100);
      }
      if (star) {
        star.x += star.vx * step;
        star.y += star.vy * step;
        star.life -= 0.016 * step;
        if (star.life <= 0 || star.x < -100 || star.x > w + 100 || star.y > h) {
          star = null;
        } else {
          const len = 9;
          const g = ctx.createLinearGradient(star.x, star.y, star.x - star.vx * len, star.y - star.vy * len);
          g.addColorStop(0, `rgba(255,255,255,${star.life})`);
          g.addColorStop(1, "rgba(186,210,255,0)");
          ctx.save();
          ctx.strokeStyle = g;
          ctx.lineWidth = 2;
          ctx.lineCap = "round";
          ctx.shadowColor = "#bfdbfe";
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.moveTo(star.x, star.y);
          ctx.lineTo(star.x - star.vx * len, star.y - star.vy * len);
          ctx.stroke();
          ctx.restore();
        }
      }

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