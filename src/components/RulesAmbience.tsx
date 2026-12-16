import { useEffect, useRef } from "react";

/**
 * RulesAmbience — atmospheric layer unique to the Rules page.
 *
 * Effects (all original, none borrowed from Home):
 *  1. Ember drift    – tiny amber/gold ember particles rise from the bottom like glowing coals.
 *  2. Council seal   – semi-transparent golden mandala that slowly breathes in the background.
 *  3. Vignette sweep – single left-to-right amber torch sweep on mount.
 *  4. Rule glow halo – calmer amber radial halo that expands from centre when `active` is true.
 */
export default function RulesAmbience({ active }: { active: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sweepRef = useRef<HTMLDivElement>(null);
  const sealRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);

  /* ── 1 & 2: Canvas embers + soft orbs ─────────────────────────────────── */
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0;
    let h = 0;
    let raf = 0;

    type Particle = {
      x: number;
      y: number;
      size: number;
      speed: number;
      drift: number;
      phase: number;
      life: number;
      maxLife: number;
      kind: "ember" | "orb";
      hue: number;
    };

    let particles: Particle[] = [];

    const spawn = (kind: "ember" | "orb"): Particle => {
      if (kind === "ember") {
        return {
          kind,
          x: Math.random() * w,
          y: h + 10 + Math.random() * 40,
          size: 1.0 + Math.random() * 2.2,
          speed: 0.4 + Math.random() * 0.85,
          drift: (Math.random() - 0.5) * 0.55,
          phase: Math.random() * Math.PI * 2,
          life: 0,
          maxLife: 170 + Math.random() * 230,
          hue: 26 + Math.random() * 30,
        };
      }
      return {
        kind,
        x: Math.random() * w,
        y: Math.random() * h,
        size: 20 + Math.random() * 40,
        speed: 0.07 + Math.random() * 0.12,
        drift: (Math.random() - 0.5) * 0.2,
        phase: Math.random() * Math.PI * 2,
        life: 0,
        maxLife: 420 + Math.random() * 480,
        hue: 36 + Math.random() * 22,
      };
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const small = w < 640;
      particles = [
        ...Array.from({ length: small ? 26 : 52 }, () => spawn("ember")),
        ...Array.from({ length: small ? 4 : 7 }, () => spawn("orb")),
      ];
    };

    let last = performance.now();
    const draw = (time: number) => {
      const step = Math.min(Math.max(time - last, 0) / 16.67, 3);
      last = time;
      ctx.clearRect(0, 0, w, h);

      particles.forEach((p, i) => {
        p.life += step;
        p.y -= p.speed * step;
        p.x += (p.drift + Math.sin(time / 880 + p.phase) * 0.3) * step;

        const t = p.life / p.maxLife;
        let alpha = 1;
        if (t < 0.1) alpha = t / 0.1;
        else if (t > 0.72) alpha = Math.max(0, 1 - (t - 0.72) / 0.28);

        if (p.kind === "ember") {
          ctx.save();
          ctx.globalAlpha = alpha * 0.88;
          ctx.fillStyle = `hsla(${p.hue}, 95%, 62%, 1)`;
          ctx.shadowColor = `hsla(${p.hue}, 100%, 55%, 0.9)`;
          ctx.shadowBlur = 9;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.fillStyle = "rgba(255,248,210,0.9)";
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.33, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
          g.addColorStop(0, `hsla(${p.hue}, 90%, 68%, ${0.17 * alpha})`);
          g.addColorStop(0.5, `hsla(${p.hue}, 80%, 52%, ${0.06 * alpha})`);
          g.addColorStop(1, "transparent");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }

        if (p.life >= p.maxLife || p.y < -30) {
          particles[i] = spawn(p.kind);
        }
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

  /* ── 3: Vignette sweep — fires once on mount ───────────────────────────── */
  useEffect(() => {
    const el = sweepRef.current;
    if (!el) return;
    // small delay so the page renders first
    const id = window.setTimeout(() => {
      el.style.transition = "transform 1.6s cubic-bezier(0.4,0,0.2,1), opacity 0.4s";
      el.style.transform = "translateX(110%)";
      el.style.opacity = "0";
    }, 180);
    return () => window.clearTimeout(id);
  }, []);

  /* ── 4: Rule glow halo — expands when active ───────────────────────────── */
  useEffect(() => {
    const el = haloRef.current;
    if (!el) return;
    if (active) {
      el.style.transition = "opacity 0.5s, transform 1.8s cubic-bezier(0.22,1,0.36,1)";
      el.style.opacity = "1";
      el.style.transform = "translate(-50%,-50%) scale(1)";
    } else {
      el.style.transition = "opacity 0.7s, transform 0.4s";
      el.style.opacity = "0";
      el.style.transform = "translate(-50%,-50%) scale(0.6)";
    }
  }, [active]);

  return (
    <>
      {/* Canvas: ember drift + soft orbs */}
      <canvas
        ref={canvasRef}
        aria-hidden
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ zIndex: 1 }}
      />

      {/* Council seal: mandala shape breathing in background */}
      <div
        ref={sealRef}
        aria-hidden
        className="trr-rules-seal absolute left-1/2 top-1/2 pointer-events-none"
        style={{
          zIndex: 1,
          width: "min(55vw, 420px)",
          height: "min(55vw, 420px)",
          transform: "translate(-50%,-50%)",
        }}
      >
        {/* Outer ring */}
        <svg
          viewBox="0 0 200 200"
          className="absolute inset-0 w-full h-full trr-rules-seal-svg"
          style={{ opacity: 0.07 }}
          aria-hidden
        >
          <circle cx="100" cy="100" r="96" fill="none" stroke="#fbbf24" strokeWidth="0.6" strokeDasharray="4 6" />
          <circle cx="100" cy="100" r="82" fill="none" stroke="#fbbf24" strokeWidth="0.4" />
          <circle cx="100" cy="100" r="68" fill="none" stroke="#fbbf24" strokeWidth="0.6" strokeDasharray="2 4" />
          {/* 8-spoke mandala */}
          {Array.from({ length: 8 }).map((_, k) => {
            const angle = (k * Math.PI * 2) / 8;
            const x1 = 100 + Math.cos(angle) * 20;
            const y1 = 100 + Math.sin(angle) * 20;
            const x2 = 100 + Math.cos(angle) * 90;
            const y2 = 100 + Math.sin(angle) * 90;
            return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#fbbf24" strokeWidth="0.5" />;
          })}
          {/* Inner diamond */}
          <polygon
            points="100,42 158,100 100,158 42,100"
            fill="none"
            stroke="#fbbf24"
            strokeWidth="0.5"
          />
          <circle cx="100" cy="100" r="14" fill="none" stroke="#fbbf24" strokeWidth="0.8" />
          <circle cx="100" cy="100" r="5" fill="rgba(251,191,36,0.3)" />
        </svg>
      </div>

      {/* Vignette sweep — amber torch light that travels left to right */}
      <div
        ref={sweepRef}
        aria-hidden
        className="absolute inset-y-0 pointer-events-none"
        style={{
          zIndex: 2,
          left: "-30%",
          width: "35%",
          background:
            "linear-gradient(90deg, transparent 0%, rgba(251,191,36,0.07) 30%, rgba(251,191,36,0.14) 50%, rgba(251,191,36,0.07) 70%, transparent 100%)",
          transform: "translateX(0%)",
          opacity: 0.9,
        }}
      />

      {/* Rule glow halo — calm amber radial, expands when active */}
      <div
        ref={haloRef}
        aria-hidden
        className="absolute pointer-events-none"
        style={{
          zIndex: 1,
          left: "50%",
          top: "50%",
          width: "min(80vw, 600px)",
          height: "min(80vw, 600px)",
          transform: "translate(-50%,-50%) scale(0.6)",
          opacity: 0,
          background:
            "radial-gradient(ellipse at center, rgba(251,191,36,0.13) 0%, rgba(217,151,36,0.06) 45%, transparent 70%)",
          borderRadius: "50%",
        }}
      />
    </>
  );
}
