// src/components/effects/DireLightning.tsx
import { useEffect, useRef, type CSSProperties } from "react";

/** Crimson forked lightning. Each strike fires "trr-lightning" so a page can play thunder. */
export default function DireLightning({ className = "", style }: { className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let timer = 0;
    type Path = { pts: number[][]; w: number };
    // jagged channel by midpoint displacement
    const jag = (a: number[], b: number[], off: number): number[][] => {
      if (off < 3) return [a, b];
      const m = [(a[0] + b[0]) / 2 + (Math.random() - 0.5) * off, (a[1] + b[1]) / 2 + (Math.random() - 0.5) * off * 0.4];
      return [...jag(a, m, off / 2), ...jag(m, b, off / 2).slice(1)];
    };
    const strike = () => {
      window.dispatchEvent(new Event("trr-lightning"));
      const sx = 200 + Math.random() * 500;
      const main = jag([sx, -10], [sx + (Math.random() - 0.5) * 220, 290 + Math.random() * 110], 130);
      const paths: Path[] = [{ pts: main, w: 1 }];
      for (let k = 0; k < 5; k++) {
        const from = main[Math.floor(main.length * (0.15 + Math.random() * 0.65))];
        const to = [from[0] + (Math.random() - 0.5) * 260, from[1] + 40 + Math.random() * 110];
        paths.push({ pts: jag(from, to, 60), w: 0.4 });
      }
      const start = performance.now();
      const frame = (now: number) => {
        const t = now - start;
        ctx.clearRect(0, 0, 960, 600);
        // bright stroke, dark gap, two weaker restrikes
        const a = t < 90 ? 1 : t < 140 ? 0.1 : t < 230 ? 0.85 : t < 300 ? 0.15 : Math.max(0, 0.6 * (1 - (t - 300) / 420));
        if (a > 0) {
          const glow = ctx.createRadialGradient(sx, 110, 0, sx, 110, 520);
          glow.addColorStop(0, `rgba(255,55,30,${0.55 * a})`);
          glow.addColorStop(1, "rgba(120,0,10,0)");
          ctx.fillStyle = glow;
          ctx.fillRect(0, 0, 960, 600);
          ctx.lineJoin = ctx.lineCap = "round";
          ctx.shadowColor = "#ff1a0a";
          paths.forEach(({ pts, w }) => {
            ([[10, 0.18, 34, "190,0,10"], [4, 0.7, 18, "255,45,25"], [1.4, 1, 6, "255,215,205"]] as const).forEach(([width, alpha, blur, rgb]) => {
              ctx.beginPath();
              pts.forEach(([x1, y1]) => ctx.lineTo(x1, y1));
              ctx.lineWidth = width * w;
              ctx.shadowBlur = blur;
              ctx.strokeStyle = `rgba(${rgb},${alpha * a})`;
              ctx.stroke();
            });
          });
        }
        if (t < 720) raf = requestAnimationFrame(frame);
        else {
          ctx.clearRect(0, 0, 960, 600);
          timer = window.setTimeout(strike, 5000 + Math.random() * 8000);
        }
      };
      raf = requestAnimationFrame(frame);
    };
    timer = window.setTimeout(strike, 1500);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, []);
  return <canvas ref={ref} width={960} height={600} aria-hidden className={`pointer-events-none ${className}`} style={{ mixBlendMode: "screen", ...style }} />;
}