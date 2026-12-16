// src/components/auction/AuctionEffects.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import PlayerSummaryCard from "../../pages/Players/PlayerSummaryCard";

/** How long after a strike starts the gavel actually hits the block. The sound is played at this moment. */
export const IMPACT_MS = 430;

const rand = (a: number, b: number) => a + Math.random() * (b - a);

// eslint-disable-next-line react-refresh/only-export-components
export function hexToRgb(hex: string): string {
  const n = parseInt(hex.replace("#", ""), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

/* -------------------------------------------------------------------------- */
/*  Hammer: Going once / Going twice / Sold                                   */
/* -------------------------------------------------------------------------- */

const LABEL = { 1: "GOING ONCE", 2: "GOING TWICE", 3: "SOLD!" } as const;

function CountdownRing({ value, total = 6 }: { value: number; total?: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden>
      <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="4" />
      <circle
        cx="28" cy="28" r={r} fill="none" stroke="#f87171" strokeWidth="4" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, value) / total)}
        transform="rotate(-90 28 28)" style={{ transition: "stroke-dashoffset 1s linear" }}
      />
      <text x="28" y="34" textAnchor="middle" fontSize="18" fontWeight="900" fill="#fecaca">{Math.max(0, value)}</text>
    </svg>
  );
}

/**
 * The auctioneer's gavel. Every stage change swings it up, brings it down hard on the sound block,
 * lets it bounce, and shakes the panel on impact. `onImpact` fires at the exact moment of the hit,
 * so the page can play the knock in sync. "Sold" gets two blows.
 */
export function HammerStage({ stage, countdown, onImpact }: {
  stage: 1 | 2 | 3;
  countdown: number;
  onImpact: (power: number) => void;
}) {
  const [strike, setStrike] = useState(0);
  const controls = useAnimationControls();
  const cb = useRef(onImpact);
  cb.current = onImpact;

  useEffect(() => {
    const timers: number[] = [];
    const hit = (power: number) => {
      setStrike(n => n + 1);
      timers.push(window.setTimeout(() => {
        cb.current(power);
        void controls.start({
          x: [0, -3 * power, 3 * power, -2 * power, 2 * power, 0],
          y: [0, 2, -1, 1, 0, 0],
          transition: { duration: 0.28 },
        });
      }, IMPACT_MS));
    };
    hit(stage === 1 ? 0.6 : stage === 2 ? 0.85 : 1);
    if (stage === 3) timers.push(window.setTimeout(() => hit(1), 950));
    return () => timers.forEach(t => window.clearTimeout(t));
  }, [stage, controls]);

  // sparks that fly off the block on every hit
  const bits = useMemo(
    () => Array.from({ length: 9 }, (_, i) => ({ dx: (i - 4) * 14 + rand(-6, 6), dy: -rand(14, 34), s: rand(2, 4) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [strike],
  );
  const impact = IMPACT_MS / 1000;
  const sold = stage === 3;

  return (
    <motion.div
      initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }}
      transition={{ duration: 0.25 }}
      className="absolute right-4 top-4 z-20 w-[272px] pointer-events-none"
    >
      <motion.div
        animate={controls}
        className="rounded-2xl border border-red-400/30 bg-[#12070a]/80 backdrop-blur-md p-3 shadow-[0_18px_50px_-12px_rgba(0,0,0,.9)]"
      >
        <div className="flex items-center justify-between gap-2 h-14">
          {sold ? <span className="w-14 text-center text-3xl">🔥</span> : <CountdownRing value={countdown} />}
          <AnimatePresence mode="wait">
            <motion.div
              key={stage}
              initial={{ opacity: 0, scale: 1.7, rotate: -5 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 380, damping: 16, delay: impact }}
              className="text-[22px] font-black tracking-[0.14em] text-red-200 text-right"
              style={{ textShadow: "0 0 18px rgba(248,113,113,.6)" }}
            >
              {LABEL[stage]}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* the gavel and the block */}
        <div className="relative mx-auto mt-1" style={{ width: 240, height: 150 }}>
          <svg viewBox="0 0 240 150" width="240" height="150" className="absolute inset-0" aria-hidden>
            <defs>
              <linearGradient id="hs-block" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#3b200d" /><stop offset=".35" stopColor="#7a4a22" /><stop offset="1" stopColor="#2c1708" />
              </linearGradient>
              <linearGradient id="hs-base" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#4a2a12" /><stop offset="1" stopColor="#1c0e05" />
              </linearGradient>
            </defs>
            <ellipse cx="70" cy="130" rx="64" ry="8" fill="rgba(0,0,0,.5)" />
            <rect x="12" y="108" width="116" height="18" rx="6" fill="url(#hs-base)" />
            <rect x="24" y="90" width="92" height="22" fill="url(#hs-block)" />
            <ellipse cx="70" cy="90" rx="46" ry="6" fill="#8d5a2b" />
            <ellipse cx="70" cy="89" rx="40" ry="4" fill="#a2693a" />
          </svg>

          {/* the gavel pivots on the end of its handle */}
          <motion.div
            key={strike}
            className="absolute"
            style={{ left: 40, top: 42, width: 160, height: 45, transformOrigin: "100% 50%" }}
            initial={{ rotate: 10 }}
            animate={strike === 0 ? { rotate: 10 } : { rotate: [10, 64, -3, 16, 0] }}
            transition={{ duration: 0.86, times: [0, 0.38, 0.5, 0.62, 1], ease: ["easeOut", "easeIn", "easeOut", "easeInOut"] }}
          >
            <svg viewBox="0 0 160 45" width="160" height="45" aria-hidden>
              <defs>
                <linearGradient id="hs-head" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#8a5226" /><stop offset=".45" stopColor="#5a3216" /><stop offset="1" stopColor="#2e1808" />
                </linearGradient>
                <linearGradient id="hs-handle" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#7a4a22" /><stop offset="1" stopColor="#3a200c" />
                </linearGradient>
                <linearGradient id="hs-gold" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#b8860b" /><stop offset=".5" stopColor="#ffe08a" /><stop offset="1" stopColor="#b8860b" />
                </linearGradient>
              </defs>
              <rect x="42" y="17" width="118" height="11" rx="5" fill="url(#hs-handle)" />
              {[122, 130, 138].map(x => <rect key={x} x={x} y="17" width="3" height="11" fill="rgba(0,0,0,.35)" />)}
              <rect x="0" y="0" width="50" height="45" rx="9" fill="url(#hs-head)" />
              <rect x="5" y="0" width="6" height="45" fill="url(#hs-gold)" />
              <rect x="39" y="0" width="6" height="45" fill="url(#hs-gold)" />
              <rect x="14" y="4" width="22" height="3" rx="1.5" fill="rgba(255,225,180,.28)" />
            </svg>
          </motion.div>

          {/* shock ring on the table and flying sparks, timed to the hit */}
          {strike > 0 && (
            <>
              <motion.span
                key={`ring-${strike}`}
                className="absolute rounded-full border-2 border-amber-200/70"
                style={{ left: 62, top: 87, width: 16, height: 6 }}
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: [0, 6, 9], opacity: [0, 0.8, 0] }}
                transition={{ duration: 0.6, delay: impact, times: [0, 0.2, 1], ease: "easeOut" }}
              />
              {bits.map((b, i) => (
                <motion.span
                  key={`bit-${strike}-${i}`}
                  className="absolute rounded-full bg-amber-200"
                  style={{ left: 70, top: 86, width: b.s, height: b.s }}
                  initial={{ opacity: 0, x: 0, y: 0 }}
                  animate={{ opacity: [0, 1, 0], x: b.dx, y: [0, b.dy, b.dy + 16] }}
                  transition={{ duration: 0.55, delay: impact, ease: "easeOut" }}
                />
              ))}
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Sold celebration                                                          */
/* -------------------------------------------------------------------------- */

export interface SaleInfo {
  key: string | number;
  id: string;
  nickname: string;
  avatarUrl?: string;
  roles?: { iconSrc?: string; label: string }[];
  currentMedalId?: string;
  currentMMR?: number;
  team: string;
  price: number;
  /** team colour as #rrggbb */
  color: string;
}

function useCountUp(target: number, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

function SaleBody({ sale }: { sale: SaleInfo }) {
  const rgb = hexToRgb(sale.color);
  const price = useCountUp(sale.price);

  const coins = useMemo(
    () => Array.from({ length: 30 }, () => ({ x: rand(2, 98), size: rand(14, 24), delay: rand(0, 1.6), dur: rand(1.6, 2.8), rot: rand(-360, 360) })),
    [],
  );
  const confetti = useMemo(
    () => Array.from({ length: 44 }, (_, i) => ({
      x: rand(2, 98), w: rand(5, 9), h: rand(8, 14), delay: rand(0.1, 1.8), dur: rand(2, 3.4),
      sway: rand(10, 40), rot: rand(-540, 540), color: i % 3 === 0 ? sale.color : i % 3 === 1 ? "#facc15" : "#fff7d6",
    })),
    [sale.color],
  );

  return (
    <>
      <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 45%, rgba(${rgb},.3), rgba(0,0,0,.82) 70%)` }} />

      {/* a flash on the hit */}
      <motion.div
        className="absolute inset-0" style={{ background: "radial-gradient(circle at 50% 45%, rgba(255,240,190,.9), transparent 60%)" }}
        initial={{ opacity: 0.9 }} animate={{ opacity: 0 }} transition={{ duration: 0.7 }}
      />

      {coins.map((c, i) => (
        <motion.span
          key={`coin-${i}`}
          className="absolute rounded-full"
          style={{
            left: `${c.x}%`, top: -30, width: c.size, height: c.size,
            background: "radial-gradient(circle at 35% 30%, #fff3b0, #f5c518 55%, #b8860b)",
            boxShadow: "inset 0 0 0 2px rgba(120,80,0,.55), 0 0 8px rgba(250,204,21,.5)",
          }}
          initial={{ y: 0, opacity: 0 }}
          animate={{ y: 1100, opacity: [0, 1, 1, 1], rotate: c.rot, scaleX: [1, 0.2, 1, 0.2, 1] }}
          transition={{ duration: c.dur, delay: c.delay, ease: "easeIn" }}
        />
      ))}
      {confetti.map((c, i) => (
        <motion.span
          key={`conf-${i}`}
          className="absolute"
          style={{ left: `${c.x}%`, top: -20, width: c.w, height: c.h, background: c.color, borderRadius: 1 }}
          initial={{ y: 0, opacity: 0 }}
          animate={{ y: 1000, x: [0, c.sway, -c.sway, c.sway], opacity: [0, 1, 1, 0.9], rotate: c.rot }}
          transition={{ duration: c.dur, delay: c.delay, ease: "easeIn" }}
        />
      ))}

      <div className="relative flex flex-col items-center gap-3">
        <motion.div
          initial={{ scale: 3, opacity: 0, rotate: -12 }}
          animate={{ scale: 1, opacity: 1, rotate: -4 }}
          transition={{ type: "spring", stiffness: 260, damping: 14 }}
          className="text-6xl font-black tracking-[0.2em]"
          style={{ filter: "drop-shadow(0 6px 22px rgba(0,0,0,.9))" }}
        >
          <span className="bg-clip-text text-transparent bg-linear-to-b from-[#fff7d6] via-[#fde68a] to-[#d99a2b]">SOLD!</span>
        </motion.div>

        <div style={{ perspective: 900 }}>
          <motion.div
            initial={{ y: 70, rotateY: -120, opacity: 0 }}
            animate={{ y: 0, rotateY: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 110, damping: 14, delay: 0.15 }}
            style={{ transformStyle: "preserve-3d" }}
            className="w-[170px]"
          >
            <PlayerSummaryCard
              id={sale.id} nickname={sale.nickname} avatarUrl={sale.avatarUrl} roles={sale.roles}
              currentMedalId={sale.currentMedalId} currentMMR={sale.currentMMR}
              size="lg" to={null} highlight shine accent={rgb} nameColor="#fff3c4"
            />
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.4 }}
          className="flex flex-col items-center gap-0.5"
        >
          <p className="text-sm text-white/70 tracking-widest uppercase">
            joins <span className="font-black" style={{ color: sale.color }}>{sale.team}</span>
          </p>
          <p className="text-4xl font-black text-yellow-300 tabular-nums" style={{ textShadow: "0 0 24px rgba(250,204,21,.55)" }}>
            🪙 {price}
          </p>
        </motion.div>
      </div>
    </>
  );
}

/** Full-stage celebration when a player is sold. Clears itself after a few seconds. */
export function SoldCelebration({ sale, onDone }: { sale: SaleInfo | null; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!sale) return;
    const t = window.setTimeout(() => done.current(), 4800);
    return () => window.clearTimeout(t);
  }, [sale]);

  return (
    <AnimatePresence>
      {sale && (
        <motion.div
          key={sale.key}
          className="absolute inset-0 z-30 pointer-events-none flex items-center justify-center overflow-hidden"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.7 } }}
        >
          <SaleBody sale={sale} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* -------------------------------------------------------------------------- */
/*  The current bid                                                           */
/* -------------------------------------------------------------------------- */

/** The highest bid. Each new number drops in from above, and a ring ripples out from it. */
export function BidAmount({ value, color = "#facc15" }: { value: number | null; color?: string }) {
  const prev = useRef(value);
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    if (value && prev.current !== value) setPulse(n => n + 1);
    prev.current = value;
  }, [value]);

  return (
    <span className="relative inline-flex items-center justify-center px-3 h-9">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value ?? "none"}
          initial={{ y: -20, opacity: 0, scale: 1.3 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 20, opacity: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 24 }}
          className={`text-2xl font-black tabular-nums ${value ? "" : "text-white/15"}`}
          style={value ? { color } : undefined}
        >
          {value ? `${value}g` : "—"}
        </motion.span>
      </AnimatePresence>
      {pulse > 0 && (
        <motion.span
          key={pulse}
          aria-hidden
          className="absolute inset-0 rounded-xl pointer-events-none"
          style={{ border: `2px solid ${color}` }}
          initial={{ opacity: 0.7, scale: 0.9 }} animate={{ opacity: 0, scale: 1.6 }} transition={{ duration: 0.6, ease: "easeOut" }}
        />
      )}
    </span>
  );
}