import { useState, useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Eye, EyeOff, Gavel, Swords, Trophy, UserPlus, Volume2, VolumeX } from "lucide-react";
import TrophyCanvas from "../components/3d/TrophyCanvas";
import WaterCanvas from "../components/3d/WaterCanvas";
import { useWaterSound } from "../hooks/useWaterSound";
import registrationService from "../services/registrationService";
import { supabase } from "../lib/supabase";
import { useAppDispatch } from "../store/hook";
import { checkAuthStatus } from "../store/authSlice";
import { SEASON } from "../config/season";
import DireLightning from "../components/effects/DireLightning";


const BG = "/bg3.jpg";
const y = (px: number) => `${px / 10.8}%`;

// Where the Aegis sits on bg3.jpg, as fractions of the picture (0 = left/top, 1 = right/bottom).
const AEGIS = { x: 0.5, y: 0.39, size: 0.049 };

// Where the river sits on bg3.jpg, as fractions of the picture. Nudge these to line the
// live water up with the real stream: x = centre line, top/bottom = where the water
// starts and ends, halfWidth = how wide it is at the bottom, topWidth = how wide at the pillars.
const WATER = { x: 0.505, top: 0.69, bottom: 0.97, halfWidth: 0.22, topWidth: 0.1 };

// The story of a season. Click a phrase to read its line.
const STEPS = [
  { icon: UserPlus, title: "Sign up alone.", text: "No stack, no team, no excuses. Just you and your MMR." },
  { icon: Gavel, title: "Get bought.", text: "Every player goes under the hammer. Captains bid for you, and the highest bid wins." },
  { icon: Swords, title: "Play as five.", text: "Your captain turns a group of strangers into a squad. Synergy is built in the draft; the rest you figure out in-game." },
  { icon: Trophy, title: "Lift the Aegis.", text: "Defeat every rival squad and claim the Aegis." },
];
const STEP_SECONDS = 5;

const STYLES = `
@keyframes trr-shine { 0%,55% { background-position: 120% 0 } 100% { background-position: -120% 0 } }
@keyframes trr-beam { 0%,100% { opacity: .35; transform: translateX(-50%) scaleX(1) } 50% { opacity: .8; transform: translateX(-50%) scaleX(1.5) } }
@keyframes trr-pulse { 0%,100% { opacity: .6; transform: scale(.94) } 50% { opacity: 1; transform: scale(1.08) } }
.trr-title {
  background-image: linear-gradient(105deg, transparent 40%, #fff 50%, transparent 60%),
    linear-gradient(180deg, #fffdf5 20%, #fde68a 60%, #d99a2b 100%);
  background-size: 250% 100%, 100% 100%;
  background-repeat: no-repeat;
  -webkit-background-clip: text; background-clip: text; color: transparent;
  animation: trr-shine 11s ease-in-out infinite;
}
@keyframes trr-cloud { from { transform: translateX(-4%) scale(1) } to { transform: translateX(6%) scale(1.08) } }
.trr-cloud { animation: trr-cloud 26s ease-in-out infinite alternate; }
@keyframes trr-bolt { 0% { opacity: 1 } 0.8% { opacity: .2 } 1.4% { opacity: 1 } 3.5%,100% { opacity: 0 } }
.trr-bolt { opacity: 0; animation: trr-bolt 24s linear infinite; }
.trr-beam { animation: trr-beam 10s ease-in-out infinite; }
.trr-pulse { animation: trr-pulse 8s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) {
  .trr-title, .trr-beam, .trr-pulse, .trr-cloud, .trr-bolt { animation: none; }
}
`;

function useCountdown(target: Date) {
  const [timeLeft, setTimeLeft] = useState(() => target.getTime() - Date.now());

  useEffect(() => {
    const id = setInterval(() => setTimeLeft(target.getTime() - Date.now()), 1000);
    return () => clearInterval(id);
  }, [target]);

  const t = Math.max(timeLeft, 0);
  return {
    days: Math.floor(t / 86_400_000),
    hours: Math.floor((t / 3_600_000) % 24),
    minutes: Math.floor((t / 60_000) % 60),
    seconds: Math.floor((t / 1000) % 60),
    isDone: timeLeft <= 0,
  };
}

/** The fixed hero needs to know the footer height so nothing hides behind it. */
function useFooterHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const footer = document.querySelector("footer");
    if (!footer) return;
    const ro = new ResizeObserver(() => setHeight(footer.getBoundingClientRect().height));
    ro.observe(footer);
    return () => ro.disconnect();
  }, []);
  return height;
}

/** Size of the background picture after `cover` cropping, so things can be pinned to spots on it. */
function useCoverSize(src: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const img = new Image();
    const measure = () => {
      if (!img.naturalWidth) return;
      const scale = Math.max(box.offsetWidth / img.naturalWidth, box.offsetHeight / img.naturalHeight);
      setSize({ width: img.naturalWidth * scale, height: img.naturalHeight * scale });
    };
    img.onload = measure;
    img.src = src;
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => {
      img.onload = null;
      ro.disconnect();
    };
  }, [src]);

  return [ref, size] as const;
}

/** Radiant: green leaves fall on the left. Dire: bats rise and dead leaves fall on the right. */
function FactionWisps() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0;
    let h = 0;
    let raf = 0;
    const DEAD_COLORS = ["#a0622d", "#c47a2c", "#7a4a26", "#9b3d1e"];
    const spawn = (kind: "leaf" | "bat" | "dead", anywhere = false) => {
      // distance in from the screen edge; keeps each side inside its own territory
      const edge = Math.random() ** 1.4 * (kind === "leaf" ? 0.34 : 0.28);
      const falling = kind !== "bat"; // leaves and dead leaves fall, only bats rise
      const brownBat = kind === "bat" && Math.random() < 0.5; // half the bats are brown, the rest red
      return {
        kind,
        glow: kind === "leaf" ? "#4be04b" : kind === "dead" ? "#5a1c08" : brownBat ? "#c4772a" : "#ff2a0a",
        x: (kind === "leaf" ? edge : 1 - edge) * w,
        y: anywhere ? Math.random() * h : falling ? -12 : h + 12,
        size: 4 + Math.random() * 5,
        speed: kind === "bat" ? 0.3 + Math.random() * 0.45 : 0.3 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        color: kind === "dead" ? DEAD_COLORS[Math.floor(Math.random() * DEAD_COLORS.length)] : kind === "bat" ? (brownBat ? "#9a6232" : "#e8392a") : "#a8f56f",
      };
    };
    let wisps: ReturnType<typeof spawn>[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const small = w < 640;
      wisps = [
        ...Array.from({ length: small ? 16 : 36 }, () => spawn("leaf", true)),
        ...Array.from({ length: small ? 8 : 18 }, () => spawn("bat", true)),
        ...Array.from({ length: small ? 10 : 24 }, () => spawn("dead", true)),
      ];
    };

    let last = performance.now();
    const draw = (time: number) => {
      const step = Math.min(Math.max(time - last, 0) / 16.67, 3);
      last = time;
      ctx.clearRect(0, 0, w, h);
      wisps.forEach((p, i) => {
        const s = p.size;
        const falling = p.kind !== "bat";
        p.y += (falling ? p.speed : -p.speed) * step;
        p.x += Math.sin(time / (p.kind === "bat" ? 700 : 1500) + p.phase) * 0.5 * step;

        ctx.save();
        ctx.translate(p.x, p.y);
        // Green leaves fade in at the top and out at the bottom; bats and dead leaves keep the old fade
        ctx.globalAlpha =
          p.kind === "leaf"
            ? Math.max(0, Math.min(1, p.y / (h * 0.12), (h - p.y) / (h * 0.12)))
            : Math.max(0, Math.min(1, (p.y / h) * 1.4));
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.glow;
        ctx.shadowBlur = p.kind === "dead" ? 6 : 16;
        ctx.beginPath();
        if (p.kind === "bat") {
          // squeezing the width makes the wings flap
          ctx.scale(0.55 + 0.45 * Math.abs(Math.sin(time / 130 + p.phase)), 1);
          ctx.moveTo(0, -s * 0.3);
          ctx.quadraticCurveTo(s * 1.1, -s * 1.3, s * 2.4, -s * 0.5);
          ctx.quadraticCurveTo(s * 1.7, -s * 0.3, s * 1.5, s * 0.4);
          ctx.quadraticCurveTo(s, 0, s * 0.3, s * 0.6);
          ctx.lineTo(0, s * 0.3);
          ctx.lineTo(-s * 0.3, s * 0.6);
          ctx.quadraticCurveTo(-s, 0, -s * 1.5, s * 0.4);
          ctx.quadraticCurveTo(-s * 1.7, -s * 0.3, -s * 2.4, -s * 0.5);
          ctx.quadraticCurveTo(-s * 1.1, -s * 1.3, 0, -s * 0.3);
          ctx.fill();
        } else {
          if (p.kind === "leaf") {
            // pendulum swing, in step with the sideways drift, with a slight flip
            ctx.rotate(Math.sin(time / 1500 + p.phase) * 0.9);
            ctx.scale(0.6 + 0.4 * Math.abs(Math.cos(time / 900 + p.phase)), 1);
          } else {
            // dead leaves turn and tumble over as they fall
            ctx.rotate(time / 1600 + p.phase);
            ctx.scale(Math.cos(time / 600 + p.phase), 1);
          }
          ctx.moveTo(0, -s);
          ctx.quadraticCurveTo(s * 0.9, 0, 0, s);
          ctx.quadraticCurveTo(-s * 0.9, 0, 0, -s);
          ctx.fill();
          // centre vein
          ctx.shadowBlur = 0;
          ctx.strokeStyle = p.kind === "leaf" ? "rgba(20, 70, 20, 0.7)" : "rgba(45, 18, 5, 0.8)";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(0, -s * 0.8);
          ctx.lineTo(0, s * 1.3);
          ctx.stroke();
        }
        ctx.restore();

        if (p.y < -12 || p.y > h + 12) wisps[i] = spawn(p.kind);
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

/** Butterflies wandering over the Radiant side. */
function RadiantLife() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0;
    let h = 0;
    let raf = 0;
    // x and y are the home spot, as fractions of the screen, that each creature circles around
    const make = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        x: 0.04 + Math.random() * 0.22,
        y: 0.48 + ((i + Math.random()) / count) * 0.42, // low, among the dark trees
        phase: Math.random() * Math.PI * 2,
        size: 5 + Math.random() * 3,
        // every other butterfly is blue, the rest green
        ...(i % 2 === 0
          ? { wing: "#a5f3fc", glow: "#22d3ee", body: "#0f3b3f" }
          : { wing: "#c6ff8f", glow: "#4be04b", body: "#173b12" }),
      }));
    let butterflies = make(0);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      butterflies = make(w < 640 ? 4 : 9);
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, w, h);

      butterflies.forEach((p) => {
        const x = p.x * w + Math.sin(time / 3400 + p.phase) * 80 + Math.sin(time / 800 + p.phase) * 14;
        const y = p.y * h + Math.sin(time / 1900 + p.phase * 2) * 40 + Math.sin(time / 300 + p.phase) * 5;
        const s = p.size;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.cos(time / 3400 + p.phase) * 0.4);
        ctx.scale(0.2 + 0.8 * Math.abs(Math.sin(time / 110 + p.phase)), 1); // flap
        ctx.fillStyle = p.wing;
        ctx.shadowColor = p.glow;
        ctx.shadowBlur = 12;
        [-1, 1].forEach((side) => {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.bezierCurveTo(side * s * 0.6, -s * 1.5, side * s * 1.9, -s * 1.2, side * s * 1.1, 0);
          ctx.bezierCurveTo(side * s * 1.5, s * 0.8, side * s * 0.5, s * 1.3, 0, 0);
          ctx.fill();
        });
        ctx.shadowBlur = 0;
        ctx.fillStyle = p.body;
        ctx.fillRect(-0.7, -s * 0.6, 1.4, s * 1.2); // body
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

/** Phrases that play through on their own until the visitor picks one. */
function Journey({ active, onChange }: { active: number; onChange: (i: number) => void }) {
  const reduceMotion = useReducedMotion();
  const [picked, setPicked] = useState(false);
  const [paused, setPaused] = useState(false);
  const playing = !reduceMotion && !picked && !paused;

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => onChange((active + 1) % STEPS.length), STEP_SECONDS * 1000);
    return () => clearTimeout(id);
  }, [active, playing, onChange]);

  return (
    <div
      className="flex flex-col items-center gap-[1vh] w-full"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="grid grid-cols-2 sm:flex justify-center gap-2 w-full max-w-sm sm:max-w-none">
        {STEPS.map(({ icon: Icon, title }, i) => (
          <button
            key={title}
            aria-pressed={i === active}
            onClick={() => {
              setPicked(true);
              onChange(i);
            }}
            className={`relative overflow-hidden flex items-center justify-center gap-2 h-10 px-3 sm:px-4 rounded-xl border text-[13px] sm:text-base font-extrabold whitespace-nowrap backdrop-blur-md transition cursor-pointer hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 ${
              i === active ? "border-amber-300/80 bg-black/75 text-amber-200" : "border-white/15 bg-black/45 text-white hover:border-amber-300/50"
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" aria-hidden />
            {title}
            {i === active && (
              <motion.span
                key={playing ? "playing" : "still"}
                className="absolute left-0 bottom-0 h-0.5 w-full origin-left bg-amber-300"
                initial={{ scaleX: playing ? 0 : 1 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: playing ? STEP_SECONDS : 0, ease: "linear" }}
              />
            )}
          </button>
        ))}
      </div>

      {/* fixed height so nothing jumps when the line changes */}
      <div className="h-12 max-w-md flex items-center justify-center">
        <AnimatePresence mode="wait">
          <motion.p
            key={active}
            initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : -8 }}
            transition={{ duration: 0.35 }}
            className="text-xs sm:text-sm leading-snug text-white/90 text-balance [text-shadow:0_2px_10px_#000]"
          >
            {STEPS[active].text}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}

export default function Home() {
  const [regEnabled, setRegEnabled] = useState(false);
  const [regChecked, setRegChecked] = useState(false);
  const footerHeight = useFooterHeight();
  const reduceMotion = useReducedMotion();
  const countdown = useCountdown(SEASON.launchDate);

  const dispatch = useAppDispatch();

  const [bgRef, bgSize] = useCoverSize(BG);
  const aegisLayerRef = useRef<HTMLDivElement>(null);
  const waterLayerRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [showcase, setShowcase] = useState(false);
  const { enabled: riverPlaying, toggle: toggleRiver, supported: soundSupported } = useWaterSound();

  // Re-check auth when the page regains focus (e.g. after the Steam callback).
  useEffect(() => {
    const onFocus = () => dispatch(checkAuthStatus());
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [dispatch]);

  useEffect(() => {
    const load = async () => {
      setRegEnabled(await registrationService.isRegistrationEnabled());
      setRegChecked(true);
    };
    load();
    const channel = registrationService.subscribeToChanges((s) => {
      setRegEnabled(s.isEnabled);
      setRegChecked(true);
    });
    window.addEventListener("registrationSettingsChanged", load);
    return () => {
      window.removeEventListener("registrationSettingsChanged", load);
      supabase.removeChannel(channel);
    };
  }, []);

  // Escape leaves the scenario view
  useEffect(() => {
    if (!showcase) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setShowcase(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showcase]);

  // Mouse parallax. The loop goes idle once the layers catch up.
  useEffect(() => {
    if (reduceMotion) return;
    const target = { x: 0, y: 0 };
    const curr = { x: 0, y: 0 };
    let raf: number | null = null;

    const loop = () => {
      curr.x += (target.x - curr.x) * 0.035;
      curr.y += (target.y - curr.y) * 0.035;
      // The water and the Aegis layers move exactly with the mountains.
      [bgRef.current, waterLayerRef.current, aegisLayerRef.current].forEach((el) => {
        if (el) el.style.transform = `translate3d(${-curr.x}px, ${-curr.y}px, 0) scale(1.05)`;
      });
      const moving = Math.abs(target.x - curr.x) > 0.05 || Math.abs(target.y - curr.y) > 0.05;
      raf = moving ? requestAnimationFrame(loop) : null;
    };

    const onMove = (e: MouseEvent) => {
      if (e.buttons) return; // hold the scene still while the visitor drags the Aegis
      target.x = ((e.clientX / window.innerWidth) * 2 - 1) * 14;
      target.y = ((e.clientY / window.innerHeight) * 2 - 1) * 9;
      if (raf === null) raf = requestAnimationFrame(loop);
    };

    window.addEventListener("mousemove", onMove);
    return () => {
      window.removeEventListener("mousemove", onMove);
      if (raf !== null) cancelAnimationFrame(raf);
    };
  }, [reduceMotion, bgRef]);

  const rise = (delay: number) => ({
    initial: { opacity: 0, y: reduceMotion ? 0 : 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 1.2, delay, ease: [0.22, 1, 0.36, 1] as const },
  });

  const status = !regChecked
    ? { text: "Checking registration…", color: "#a1a1aa" }
    : regEnabled
      ? { text: "Registration open", color: "#4ade80" }
      : countdown.isDone
        ? { text: `Season ${SEASON.number} is live`, color: "#4ade80" }
        : { text: "Registration closed", color: "#f87171" };

  return (
    <div
      className="relative w-full min-h-screen mt-16 lg:mt-0 lg:min-h-0 lg:fixed lg:inset-0 lg:top-16 lg:pb-(--footer-h) overflow-hidden bg-[#04060a]"
      style={{ "--footer-h": `${footerHeight}px`, fontFamily: "'Inter', sans-serif" } as React.CSSProperties}
    >
      <style>{STYLES}</style>

      {/* Background: slow cinematic zoom-out on load, then parallax */}
      <motion.div
        className="absolute inset-0"
        initial={reduceMotion ? false : { scale: 1.12, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 3.2, ease: "easeOut" }}
      >
        <div
          ref={bgRef}
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url('${BG}')`, transform: "scale(1.05)" }}
        />

        {/* Live 3D water over the river. Clickable to toggle river ambient sound. */}
        <div
          ref={waterLayerRef}
          className="absolute inset-0 pointer-events-none"
          style={{ transform: "scale(1.05)" }}
        >
          {bgSize && (
            <div className="absolute left-1/2 top-1/2" style={{ ...bgSize, translate: "-50% -50%" }}>
              <button
                aria-label={riverPlaying ? "Mute river sound" : "Play river sound"}
                data-sound-toggle
                onClick={toggleRiver}
                className="absolute group pointer-events-auto cursor-pointer"
                style={{
                  left: `${(WATER.x - WATER.halfWidth) * 100}%`,
                  top: `${WATER.top * 100}%`,
                  width: `${WATER.halfWidth * 2 * 100}%`,
                  height: `${(WATER.bottom - WATER.top) * 100}%`,
                  background: "transparent",
                  border: "none",
                  padding: 0,
                }}
              >
                <WaterCanvas topWidth={WATER.topWidth} animate={!reduceMotion} />

                {/* Soft hover glow */}
                <span
                  className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none rounded"
                  style={{ background: "radial-gradient(ellipse 60% 40% at 50% 70%, rgba(120,200,255,0.12), transparent)" }}
                />

                {/* Sound state badge */}
                <span className={`absolute bottom-[18%] left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-sm whitespace-nowrap transition-all duration-300 pointer-events-none
                  ${riverPlaying
                    ? "bg-blue-400/25 border border-blue-300/50 text-blue-100 opacity-100"
                    : "bg-black/40 border border-white/20 text-white/70 opacity-0 group-hover:opacity-100"
                  }`}
                >
                  {riverPlaying ? (
                    <>
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-300 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-200" />
                      </span>
                      River sounds on · click to mute
                    </>
                  ) : (
                    <>🔊 Click for river sounds</>
                  )}
                </span>
              </button>
            </div>
          )}
        </div>
      </motion.div>

      <div
        className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${showcase ? "opacity-0" : ""}`}
        style={{
          background:
            "radial-gradient(ellipse 70% 65% at 50% 45%, transparent, rgba(6,5,3,.6))," +
            "linear-gradient(to bottom, rgba(6,5,3,.85), transparent 28%, transparent 52%, rgba(6,5,3,.94))",
          // thins the shading over the top left so the tree shows
          maskImage: "radial-gradient(ellipse 36% 65% at 10% 30%, rgba(0,0,0,.2) 35%, #000 100%)",
          WebkitMaskImage: "radial-gradient(ellipse 36% 65% at 10% 30%, rgba(0,0,0,.2) 35%, #000 100%)",
        }}
      />

      {/* Darken the Dire side. Raise the last two alpha values for a darker sky. */}
      <div
        aria-hidden
        className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${showcase ? "opacity-50" : ""}`}
        style={{ background: "linear-gradient(to right, transparent 52%, rgba(20,3,5,.4) 72%, rgba(12,1,3,.72))" }}
      />

      {/* Storm clouds over the Dire half of the sky */}
      <div
        aria-hidden
        className="absolute right-0 top-0 w-1/2 h-[60%] overflow-hidden pointer-events-none"
        style={{
          maskImage: "linear-gradient(to right, transparent, #000 45%)",
          WebkitMaskImage: "linear-gradient(to right, transparent, #000 45%)",
        }}
      >
        <div
          className="trr-cloud absolute -inset-[10%]"
          style={{
            background:
              "radial-gradient(ellipse 32% 22% at 30% 20%, rgba(14,6,10,.85), transparent)," +
              "radial-gradient(ellipse 40% 28% at 68% 14%, rgba(10,3,6,.95), transparent)," +
              "radial-gradient(ellipse 30% 20% at 55% 40%, rgba(24,8,10,.75), transparent)," +
              "radial-gradient(ellipse 38% 26% at 90% 36%, rgba(12,3,5,.9), transparent)," +
              "linear-gradient(to bottom, rgba(12,4,8,.6), transparent 85%)",
          }}
        />
      </div>

      {/* Low drifting mist: green on the Radiant bank, red on the Dire bank */}
      {[
        { side: "left-0", core: "rgba(110,230,140,.3)", edge: "rgba(60,180,70,.24)", delay: "0s" },
        { side: "-right-[12%]", core: "rgba(210,45,25,.2)", edge: "rgba(120,8,10,.24)", delay: "-13s" },
      ].map((mist) => (
        <div key={mist.side} aria-hidden className={`absolute bottom-0 ${mist.side} w-[45%] h-[34%] overflow-hidden pointer-events-none`}>
          <div
            className="trr-cloud absolute inset-0"
            style={{
              animationDelay: mist.delay,
              background:
                `radial-gradient(ellipse 40% 34% at 30% 72%, ${mist.core}, transparent),` +
                `radial-gradient(ellipse 48% 40% at 66% 82%, ${mist.edge}, transparent),` +
                `radial-gradient(ellipse 30% 24% at 48% 58%, ${mist.edge}, transparent)`,
            }}
          />
        </div>
      ))}

      {/* Morning sunlight from the top left, lighting the Radiant tree */}
      <div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 34% 55% at 0% 0%, rgba(255,244,190,.75), rgba(255,226,140,.3) 45%, transparent 100%)," +
            "radial-gradient(ellipse 22% 36% at 12% 30%, rgba(255,236,170,.3), transparent)," +
            "linear-gradient(128deg, transparent 8%, rgba(255,240,180,.2) 13%, transparent 19%, rgba(255,240,180,.16) 25%, transparent 33%)",
          maskImage: "linear-gradient(to right, #000 25%, transparent 50%)",
          WebkitMaskImage: "linear-gradient(to right, #000 25%, transparent 50%)",
          mixBlendMode: "screen",
        }}
      />

      {/* Crimson lightning */}
      <DireLightning className="absolute right-0 top-0 w-1/2" style={{ height: y(600) }} />

      {/* Pulsing light beam between the pillars */}
      <div
        aria-hidden
        className="trr-beam absolute left-1/2 inset-y-0 w-24 pointer-events-none"
        style={{
          background: "radial-gradient(closest-side, rgba(253,224,130,.45), transparent)",
          transform: "translateX(-50%)",
          mixBlendMode: "screen",
        }}
      />

      {!reduceMotion && <FactionWisps />}
      {!reduceMotion && <RadiantLife />}

      {/* ── Aegis: between the pillars, on its own top layer so it can be dragged ── */}
      <div
        ref={aegisLayerRef}
        className="absolute inset-0 z-20 pointer-events-none"
        style={{ transform: "scale(1.05)" }}
      >
        {bgSize && (
          <div className="absolute left-1/2 top-1/2" style={{ ...bgSize, translate: "-50% -50%" }}>
            <motion.div
              // Fade only: scaling a parent makes the 3D canvas measure itself at the wrong size.
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 2, delay: 0.6 }}
              className="group absolute aspect-square pointer-events-auto cursor-grab active:cursor-grabbing"
              style={{ left: `${AEGIS.x * 100}%`, top: `${AEGIS.y * 100}%`, width: `${AEGIS.size * 100}%`, translate: "-50% -50%" }}
              title="Drag to rotate"
            >
              {/* glows brighter on "Lift the Aegis" */}
              <div
                className={`absolute inset-0 transition-transform duration-700 ${step === 3 ? "scale-150" : ""}`}
              >
                <div className="trr-pulse w-full h-full rounded-full bg-[radial-gradient(closest-side,rgba(255,214,110,0.6),rgba(251,191,36,0.15)_55%,transparent)]" />
              </div>
              <div className="relative w-full h-full">
                <TrophyCanvas />
              </div>
            </motion.div>
          </div>
        )}
      </div>

      {/* View scenario: hides the title, story and countdown. Sits above the sound button. */}
      <button
        type="button"
        onClick={() => setShowcase(v => !v)}
        className="absolute right-4 bottom-16 lg:bottom-[calc(var(--footer-h)+4rem)] z-30 flex items-center gap-2 h-10 px-4 rounded-full bg-black/70 border border-amber-300/40 backdrop-blur-md text-xs font-semibold text-white cursor-pointer hover:border-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
      >
        {showcase ? <EyeOff className="w-4 h-4" aria-hidden /> : <Eye className="w-4 h-4" aria-hidden />}
        {showcase ? "Back to home" : "View scenario"}
      </button>

      {/* Mute button, bottom right, kept above the footer on desktop */}
      {soundSupported && (
        <button
          data-sound-toggle
          onClick={toggleRiver}
          aria-label={riverPlaying ? "Mute sound" : "Turn sound on"}
          className="absolute right-4 bottom-4 lg:bottom-[calc(var(--footer-h)+1rem)] z-30 flex items-center gap-2 h-10 px-4 rounded-full bg-black/70 border border-amber-300/40 backdrop-blur-md text-xs font-semibold text-white cursor-pointer hover:border-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
        >
          {riverPlaying ? <Volume2 className="w-4 h-4" aria-hidden /> : <VolumeX className="w-4 h-4" aria-hidden />}
          {riverPlaying ? "Sound on" : "Sound off"}
        </button>
      )}

      {/* pointer-events-none lets clicks through the empty space to reach the river */}
      <div className={`relative z-10 pointer-events-none lg:h-full lg:overflow-y-auto overflow-x-hidden transition-[opacity,visibility] duration-500 ${showcase ? "opacity-0 invisible" : ""}`}>
        <div className="min-h-[calc(100svh-4rem)] lg:min-h-full flex flex-col items-center px-4 pt-[3.5vh] pb-4 text-center">
          {/* ── Title ── */}
          <header className="pointer-events-auto flex flex-col items-center gap-[1.4vh]">
            <motion.div
              {...rise(0.1)}
              className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-1.5 rounded-full bg-black/70 border border-amber-300/40 backdrop-blur-md text-[10px] font-semibold uppercase tracking-widest"
            >
              <span className="text-amber-300">Season {SEASON.number} · Dota 2</span>
              <span aria-hidden className="w-px h-3 bg-white/20" />
              <span role="status" className="flex items-center gap-2 text-white">
                <span className="relative flex w-2 h-2">
                  {status.color === "#4ade80" && (
                    <span className="absolute inset-0 rounded-full bg-green-400 animate-[ping_2.8s_cubic-bezier(0,0,0.2,1)_infinite] motion-reduce:animate-none" />
                  )}
                  <span className="relative w-2 h-2 rounded-full" style={{ background: status.color }} />
                </span>
                {status.text}
              </span>
            </motion.div>

            <h1
              className="flex flex-wrap justify-center gap-x-[0.35em] font-extrabold uppercase leading-none tracking-[0.06em]"
              style={{ fontSize: "clamp(2.25rem, min(6.4vw, 9.5vh), 5.5rem)", filter: "drop-shadow(0 4px 18px rgba(0,0,0,.9))" }}
            >
              {["The", "Roshan", "Rumble"].map((word, i) => (
                <motion.span
                  key={word}
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24, filter: "blur(10px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ duration: 1.4, delay: 0.3 + i * 0.25, ease: [0.22, 1, 0.36, 1] }}
                >
                  <span className="trr-title">{word}</span>
                </motion.span>
              ))}
            </h1>

            <motion.div {...rise(1.1)} className="w-full">
              <Journey active={step} onChange={setStep} />
            </motion.div>

            {!countdown.isDone && (
              <motion.div {...rise(1.25)} className="flex gap-2" aria-label={`Time until Season ${SEASON.number} starts`}>
                {(["days", "hours", "minutes", "seconds"] as const).map((unit) => (
                  <div key={unit} className="w-16 py-1.5 rounded-xl bg-black/65 border border-amber-300/30 backdrop-blur-md">
                    <div className="text-lg font-bold tabular-nums text-amber-100" style={{ fontFamily: "'Orbitron', sans-serif" }}>
                      {String(countdown[unit]).padStart(2, "0")}
                    </div>
                    <div className="text-[8px] uppercase tracking-widest text-white/50">{unit}</div>
                  </div>
                ))}
              </motion.div>
            )}
          </header>

          {/* Open space so the Aegis, the mountains and the river stay visible */}
          <div className="flex-1 min-h-32" />
        </div>
      </div>
    </div>
  );
}