import { useState, useRef, useCallback, useEffect } from "react";
import {
  motion,
  AnimatePresence,
  MotionConfig,
  useDragControls,
  useReducedMotion,
} from "framer-motion";
import {
  Shield,
  Users,
  Clock,
  Server,
  Trophy,
  AlertTriangle,
  Eye,
  EyeOff,
  MessageSquare,
  UserX,
  Video,
  Flag,
  UserCheck,
  X,
  Pin,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import RiverWaterThree from "../components/3d/RiverWater";

/* -------------------------------------------------------------------------- */
/*  Data                                                                      */
/* -------------------------------------------------------------------------- */

type Tone = "amber" | "orange" | "red";
interface Tier {
  label: string;
  when: string;
  penalty: string;
  tone: Tone;
}
interface Section {
  id: string;
  title: string;
  hint: string;
  icon: LucideIcon;
  items: string[];
  extras?: string[];
  tiers?: Tier[];
}

const TONE: Record<Tone, string> = {
  amber: "#fbbf24",
  orange: "#fb923c",
  red: "#f87171",
};

const BG = "/8.jpg";

// The river's waterline traced from 8.jpg, in picture pixels (1920 x 1080). Each list is one
// patch of water, clockwise from its left tip. Three patches: the pillar and the urn stand in
// the middle of the water, so the near pool is split in two, and the far channel behind the
// rocks is its own thin patch. To pull an edge onto the bank, move a point.
const RIVER_PX: [number, number][][] = [
  // 1. the long pool on the left and middle, down to the shore with the purple creature
  [
    [300, 806], [332, 796], [360, 790], [420, 782], [470, 766], [520, 756], [560, 742], [620, 730],
    [700, 722], [760, 712], [830, 706], [900, 700], [960, 694], [1000, 688], [1050, 672],
    [1100, 655], [1100, 704], [1070, 708], [1000, 712], [1000, 790], [960, 792], [920, 790],
    [880, 780], [830, 780], [800, 800], [796, 860], [760, 880], [700, 886], [600, 888],
    [530, 884], [480, 876], [410, 866], [350, 848], [310, 828],
  ],
  // 2. the bright water on the right, between the urn and the stone path
  [
    [1180, 646], [1230, 637], [1290, 627], [1335, 621], [1355, 607], [1380, 607], [1374, 632],
    [1372, 712], [1340, 716], [1270, 734], [1200, 756], [1178, 760],
  ],
  // 3. the far channel that winds back behind the rocks, up towards the dragon's cliff
  [
    [1090, 604], [1150, 596], [1230, 590], [1300, 580], [1360, 566], [1430, 552], [1500, 541],
    [1558, 535], [1566, 548], [1520, 562], [1450, 578], [1390, 596], [1380, 604], [1335, 616],
    [1280, 622], [1220, 630], [1150, 644], [1104, 654],
  ],
];

const sections: Section[] = [
  {
    id: "participation",
    title: "Participation",
    hint: "75% attendance for prizes",
    icon: Users,
    items: [
      "Players must register using their highest MMR account and play all matches on it throughout the tournament.",
      "Captains are selected by TRR admins and participate in a live auction to build their teams.",
      "Each team gets a dedicated voice channel on TRR Discord — only the 5 active players are allowed in it.",
      "Voice channels are monitored by admins to ensure fair play.",
      "Players must communicate match availability in advance to their captain.",
      "75% attendance is required to be eligible for tournament prizes.",
      "Each match in any Bo3 Series counts as an individual game towards player attendance.",
    ],
    extras: ["Handicap matches will be permitted (e.g., 2v5, 3v5, 4v5)."],
  },
  {
    id: "teams",
    title: "Teams & Captains",
    hint: "Every captain needs a vice-captain",
    icon: Shield,
    items: [
      "Each captain must appoint a vice-captain to manage the team in their absence.",
      "Captains are responsible for managing their roster and informing admins if a stand-in is needed.",
      "Captains should try to resolve minor issues internally before escalating.",
      "Concerns should be raised via !ticket <TeamName> <concern> in text channels.",
      "All match lobbies will be created by TRR admins.",
      "If you suspect a teammate is smurfing, report immediately to avoid full-team disqualification.",
    ],
  },
  {
    id: "stand-ins",
    title: "Stand-ins",
    hint: "Within 300 MMR, 2 days notice",
    icon: UserCheck,
    items: [
      "Only 1 stand-in is allowed per match. More than 1 requires admin approval.",
      "All stand-ins will be provided by TRR admins.",
      "Teams must notify admins at least 2 days in advance if a stand-in is needed.",
      "Stand-ins must be within 300 MMR of the replaced player's registered auction MMR.",
      "Higher MMR stand-ins (beyond 300) require opposing captain approval with an admin present.",
      "Unauthorized stand-ins result in an automatic forfeit.",
    ],
    extras: [
      "Eliminated players may act as stand-ins.",
      "Active tournament players cannot be used as stand-ins.",
      "Repeated absence may result in a permanent stand-in replacement.",
    ],
  },
  {
    id: "server",
    title: "Server Settings",
    hint: "Default server: SEA (Singapore)",
    icon: Server,
    items: [
      "The default server is SEA (Singapore).",
      "Switching servers (EU, India, Dubai, etc.) requires mutual agreement between both teams.",
      "Each player is responsible for confirming the selected server before the game starts.",
      "No server-related disputes will be entertained after the game starts.",
    ],
  },
  {
    id: "match",
    title: "Match Rules & Format",
    hint: "Double elimination, Captains Mode",
    icon: Trophy,
    items: [
      "All games are played in Captains Mode.",
      "Matches typically take place between 12 PM and 9 PM IST on weekends.",
      "Rescheduling requires explicit admin approval.",
      "The tournament follows a Double Elimination format — all teams start in the Upper Bracket.",
      "Group stage matches are Bo1 or Bo2; Playoffs and Grand Finals are Bo3.",
      "Top teams by points qualify for Playoffs.",
    ],
  },
  {
    id: "punctuality",
    title: "Punctuality & Penalties",
    hint: "30 minutes late = forfeit",
    icon: Clock,
    tiers: [
      { label: "Level 1", when: "15 min late", penalty: "30-second draft penalty", tone: "amber" },
      { label: "Level 2", when: "30 min late", penalty: "70-second draft penalty", tone: "orange" },
      { label: "Level 3", when: "45 min late", penalty: "110-second draft penalty", tone: "orange" },
      { label: "Forfeit", when: "60 min late", penalty: "Opposing team is awarded the win", tone: "red" },
    ],
    items: [
      '"GG" should only be typed when your team accepts defeat and wants to end the game. Misuse may lead to penalties.',
    ],
    extras: [
      "15-minute rest between matches unless informed otherwise.",
      "Lobbies must include the official TRR tournament ticket.",
    ],
  },
  {
    id: "conduct",
    title: "Conduct & Discipline",
    hint: "Cheating = permanent disqualification",
    icon: AlertTriangle,
    items: [
      "Players must use non-offensive Steam names, bios, team names, and images.",
      "Post-match complaints regarding stand-ins or server issues will not be accepted.",
      "Toxic behaviour, scripting, cheating, griefing, or smurfing → immediate permanent disqualification.",
      "Admin decisions are final and non-negotiable.",
      "Abusive behaviour toward teammates or admins will result in warnings, penalties, or bans.",
    ],
  },
  {
    id: "discord",
    title: "Discord & Verification",
    hint: "Mic on, stay in your team channel",
    icon: MessageSquare,
    items: [
      "All players must remain connected to their TRR team voice channel during matches.",
      "Microphones must be unmuted at all times while playing, unless permitted by admins.",
      "TRR admins may conduct random mic checks; failure to respond may result in penalties.",
      "Any player may be asked to screen-share during the match and must comply instantly.",
      "Players must use their official registered Discord ID during the match.",
    ],
  },
  {
    id: "cheating",
    title: "Cheating & Investigations",
    hint: "Never pause to accuse; tell an admin",
    icon: Eye,
    items: [
      "All smurf/cheat investigations are conducted only by TRR admins.",
      "Players must not pause the game for smurf or cheat suspicions.",
      "The game must continue unless an admin instructs a pause.",
      "False accusations or misuse of investigation claims will be penalised.",
      "Players found guilty of smurfing are banned from all current and future TRR events.",
    ],
  },
  {
    id: "streaming",
    title: "Streaming Rules",
    hint: "5-minute delay, TRR logo visible",
    icon: Video,
    items: [
      "Streams of TRR matches must have a 5-minute delay.",
      "Admins must be informed before the season starts if you plan to stream.",
      "Streams must clearly display the TRR logo.",
      "TRR reserves the right to feature or restream gameplay on official channels.",
    ],
  },
  {
    id: "forfeit",
    title: "Forfeit Rules",
    hint: "Tell admins before withdrawing",
    icon: Flag,
    items: [
      "If a team stops playing, their past results (wins/draws) remain.",
      "All upcoming matches for that team will be considered forfeited.",
      "Teams must inform admins before withdrawing.",
      "Forfeiting to give advantage to another team may lead to bans from future TRR seasons.",
    ],
  },
  {
    id: "profile",
    title: "Profile Standards",
    hint: "No NSFW names or pictures",
    icon: UserX,
    items: [
      "NSFW, obscene, or inappropriate usernames are strictly not allowed.",
      "Profile pictures must not contain nudity, offensive symbols, or explicit imagery.",
      "Profiles violating this rule may be asked to change immediately.",
      "Failure to update an inappropriate profile can result in match disqualification or removal.",
      "Repeated violations may lead to bans from current and future TRR seasons.",
    ],
  },
];

const left = sections.slice(0, 6);
const right = sections.slice(6, 12);

/* -------------------------------------------------------------------------- */
/*  Scene lights: fires, blue flames and magic glow placed on the picture      */
/* -------------------------------------------------------------------------- */

// The art inside 8.jpg runs from y 92 to y 988 (black bars above and below). The picture is
// fitted to the screen like "cover". If the lights sit a little too high or low on your screen,
// change ART_ANCHOR_Y: 0 = picture pinned to the top, 0.5 = centred, 1 = pinned to the bottom.
const ART_W = 1920;
const ART_TOP = 92;
const ART_H = 896;
const ART_ANCHOR_Y = 0;

type LightKind = "fire" | "cool" | "magic";
interface Light {
  x: number; // picture pixels (1920 x 1080 file)
  y: number;
  r: number; // glow radius in picture pixels
  rgb: string;
  kind: LightKind;
  delay: number; // seconds, so the flames never flicker in step
  reflect?: number; // picture pixels below the flame where its reflection falls on the water
}

const LIGHTS: Light[] = [
  // orange torches
  { x: 660, y: 562, r: 150, rgb: "255,140,45", kind: "fire", delay: 0, reflect: 150 },
  { x: 912, y: 572, r: 125, rgb: "255,140,45", kind: "fire", delay: -0.8, reflect: 150 },
  { x: 1340, y: 548, r: 60, rgb: "255,135,55", kind: "fire", delay: -1.4 },
  { x: 1470, y: 548, r: 70, rgb: "255,135,55", kind: "fire", delay: -0.3 },
  { x: 1783, y: 722, r: 95, rgb: "255,165,55", kind: "fire", delay: -1.1 },
  { x: 1706, y: 656, r: 55, rgb: "255,165,55", kind: "fire", delay: -0.6 },
  // the dragon's fire and its cold breath
  { x: 1385, y: 404, r: 125, rgb: "255,115,45", kind: "fire", delay: -0.2 },
  { x: 1495, y: 440, r: 115, rgb: "90,190,255", kind: "cool", delay: -1.7 },
  // lantern on the flying creature
  { x: 258, y: 236, r: 55, rgb: "255,205,105", kind: "fire", delay: -0.9 },
  // blue flame urns
  { x: 1150, y: 688, r: 200, rgb: "70,200,255", kind: "cool", delay: -0.5, reflect: 110 },
  { x: 1468, y: 606, r: 155, rgb: "70,200,255", kind: "cool", delay: -2.1 },
  // the spell going off in the middle of the picture
  { x: 1000, y: 585, r: 95, rgb: "175,230,255", kind: "magic", delay: -0.4 },
];

function SceneLights() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = box.w && box.h ? Math.max(box.w / ART_W, box.h / ART_H) : 0;
  const offX = (box.w - ART_W * scale) / 2;
  const offY = (box.h - ART_H * scale) * ART_ANCHOR_Y;

  return (
    <div ref={ref} aria-hidden className="absolute inset-0 pointer-events-none overflow-hidden">
      {scale > 0 &&
        LIGHTS.map((l, i) => {
          const cx = offX + l.x * scale;
          const cy = offY + (l.y - ART_TOP) * scale;
          const size = l.r * 2 * scale;
          const core = l.kind === "fire" ? "255,240,200" : "235,250,255";
          return (
            <div key={i}>
              <div
                className={`trr-light trr-${l.kind}`}
                style={{
                  left: cx,
                  top: cy,
                  width: size,
                  height: size,
                  animationDelay: `${l.delay}s`,
                  background: `radial-gradient(circle, rgba(${core},0.8) 0, rgba(${l.rgb},0.6) 5%, rgba(${l.rgb},0.22) 24%, rgba(${l.rgb},0.07) 46%, transparent 70%)`,
                }}
              />
              {l.reflect && (
                <div
                  className="trr-reflect"
                  style={{
                    left: cx,
                    top: cy + l.reflect * scale * 0.2,
                    width: size * 0.16,
                    height: l.reflect * scale,
                    animationDelay: `${l.delay}s`,
                    background: `linear-gradient(to bottom, rgba(${l.rgb},0.55), rgba(${l.rgb},0.18) 55%, transparent)`,
                  }}
                />
              )}
            </div>
          );
        })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Fog and a faint flash behind the clouds                                    */
/* -------------------------------------------------------------------------- */

function Fog() {
  return (
    <div aria-hidden className="absolute inset-0 pointer-events-none overflow-hidden">
      <div className="trr-flash" />
      <div className="trr-fog trr-fog-high" />
      <div className="trr-fog trr-fog-mid" />
      <div className="trr-fog trr-fog-river" />
      <div className="trr-fog trr-fog-low" />
      <div className="trr-haze" />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Wildlife: dragonflies and fireflies by the water */
/* -------------------------------------------------------------------------- */

function Wildlife() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let w = 0;
    let h = 0;
    let raf = 0;
    const rand = (min: number, max: number) => min + Math.random() * (max - min);

    // Dragonflies hover, then dart to a new spot in the side margins.
    const spot = (onLeft: boolean, top = 0.4) => ({
      x: (onLeft ? rand(0.04, 0.17) : rand(0.83, 0.96)) * w,
      y: rand(top, 0.9) * h,
    });
    const DRAGONFLY_COLORS = ["#5eead4", "#a5b4fc", "#f9a8d4", "#fcd34d", "#7dd3fc", "#86efac"];
    const makeDragonfly = (i: number, onLeft: boolean) => {
      const p = spot(onLeft);
      return { left: onLeft, ...p, tx: p.x, ty: p.y, wait: rand(40, 180), angle: 0, color: DRAGONFLY_COLORS[i % DRAGONFLY_COLORS.length] };
    };

    const makeFirefly = () => ({
      x: rand(0, w),
      y: rand(0.2, 1) * h,
      phase: rand(0, 6.28),
      r: rand(1.1, 2.1),
      speed: rand(0.5, 1.2),
    });

    let dragonflies: ReturnType<typeof makeDragonfly>[] = [];
    let fireflies: ReturnType<typeof makeFirefly>[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const small = w < 640;
      const perSide = small ? 2 : 3;
      const offset = Math.floor(rand(0, DRAGONFLY_COLORS.length));
      dragonflies = Array.from({ length: perSide * 2 }, (_, i) => makeDragonfly(i + offset, i % 2 === 0));
      const flies = Math.round(small ? rand(10, 14) : rand(20, 28));
      fireflies = Array.from({ length: flies }, makeFirefly);
    };

    const drawDragonfly = (p: (typeof dragonflies)[number], time: number) => {
      const flutter = Math.sin(time / 24 + p.tx) * 0.16;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;

      // four thin wings with a vein each
      ctx.lineWidth = 0.5;
      ctx.strokeStyle = "rgba(235, 250, 255, 0.55)";
      ctx.fillStyle = "rgba(210, 240, 255, 0.22)";
      [-1, 1].forEach((side) => {
        [
          { ox: 3, tilt: 0.28 },
          { ox: -1, tilt: -0.22 },
        ].forEach(({ ox, tilt }) => {
          ctx.save();
          ctx.translate(ox, 0);
          ctx.rotate(side * (tilt + flutter * (ox > 0 ? 1 : -1)));
          ctx.beginPath();
          ctx.ellipse(0, side * 7.2, 2.3, 7.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, side * 1);
          ctx.lineTo(0, side * 14);
          ctx.stroke();
          ctx.restore();
        });
      });

      // slim segmented tail
      ctx.lineCap = "round";
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-16, 0.3);
      ctx.lineTo(1, 0);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
      [-13, -10, -7, -4].forEach((x) => ctx.fillRect(x, -1, 0.7, 2));

      // thorax, head, eyes
      ctx.shadowBlur = 8;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(3, 0, 3.4, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(7.2, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      ctx.beginPath();
      ctx.arc(8.2, -1.3, 1, 0, Math.PI * 2);
      ctx.arc(8.2, 1.3, 1, 0, Math.PI * 2);
      ctx.fill();
    };

    let last = performance.now();
    const draw = (time: number) => {
      const step = Math.min(Math.max(time - last, 0) / 16.67, 3);
      last = time;
      ctx.clearRect(0, 0, w, h);

      dragonflies.forEach((p) => {
        p.wait -= step;
        if (p.wait <= 0) {
          const next = spot(p.left);
          p.tx = next.x;
          p.ty = next.y;
          p.angle = Math.atan2(p.ty - p.y, p.tx - p.x);
          p.wait = rand(110, 260);
        }
        p.x += (p.tx - p.x) * 0.06 * step;
        p.y += (p.ty - p.y) * 0.06 * step;

        ctx.save();
        ctx.translate(p.x, p.y + Math.sin(time / 260 + p.tx) * 2);
        ctx.rotate(p.angle);
        drawDragonfly(p, time);
        ctx.restore();
      });

      // Fireflies blink on and off while wandering
      ctx.save();
      ctx.shadowColor = "#d9f99d";
      ctx.shadowBlur = 12;
      fireflies.forEach((p) => {
        p.x += Math.sin(time / 1600 + p.phase) * 0.35 * step;
        p.y += Math.cos(time / 2100 + p.phase * 2) * 0.25 * step;
        const glow = Math.max(0, Math.sin((time / 900) * p.speed + p.phase));
        ctx.fillStyle = `rgba(236, 252, 160, ${glow * 0.95})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();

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
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

/* The cursor lights up nearby card edges in this colour. */
const GOLD = "251, 191, 36";

const STYLES = `
.trr-card::before, .trr-card::after {
  content: ""; position: absolute; inset: -1px; border-radius: inherit; pointer-events: none;
  opacity: 0; transition: opacity .25s;
}
/* lit edge */
.trr-card::before {
  padding: 1.5px;
  background: radial-gradient(220px circle at var(--mx) var(--my), rgb(var(--side)), rgba(var(--side), .25) 45%, transparent 70%);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor; mask-composite: exclude;
}
/* soft glow on the surface */
.trr-card::after {
  background: radial-gradient(260px circle at var(--mx) var(--my), rgba(var(--side), .16), transparent 65%);
}
.trr-board:hover .trr-card::before { opacity: 1; }
.trr-card:hover::after, .trr-card:focus-visible::after, .trr-card[aria-expanded="true"]::after { opacity: 1; }

@keyframes trr-travel { from { top: -20% } to { top: 100% } }
.trr-travel { animation: trr-travel 4.5s linear infinite; }
@media (prefers-reduced-motion: reduce) { .trr-travel { display: none; } }

/* ---- scene lights ---- */
.trr-light, .trr-reflect { position: absolute; border-radius: 9999px; mix-blend-mode: screen; will-change: opacity, transform; }
.trr-light { transform: translate(-50%, -50%); }
.trr-fire  { animation: trr-flicker 2.3s ease-in-out infinite; }
.trr-cool  { animation: trr-breathe 4.2s ease-in-out infinite; }
.trr-magic { animation: trr-magic 2.8s ease-in-out infinite; }
@keyframes trr-flicker {
  0%, 100% { opacity: .82; transform: translate(-50%, -50%) scale(1); }
  12% { opacity: 1;   transform: translate(-50%, -50%) scale(1.07); }
  27% { opacity: .68; transform: translate(-50%, -50%) scale(.95); }
  41% { opacity: .94; transform: translate(-50%, -50%) scale(1.03); }
  58% { opacity: .74; transform: translate(-50%, -50%) scale(.97); }
  73% { opacity: 1;   transform: translate(-50%, -50%) scale(1.09); }
  88% { opacity: .8;  transform: translate(-50%, -50%) scale(1); }
}
@keyframes trr-breathe {
  0%, 100% { opacity: .68; transform: translate(-50%, -50%) scale(.96); }
  50% { opacity: 1; transform: translate(-50%, -50%) scale(1.06); }
}
@keyframes trr-magic {
  0%, 100% { opacity: .72; transform: translate(-50%, -50%) scale(.9); }
  35% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); }
  60% { opacity: .8; transform: translate(-50%, -50%) scale(.98); }
}
.trr-reflect { transform: translateX(-50%); filter: blur(4px); opacity: .4; animation: trr-shimmer 3.1s ease-in-out infinite; }
@keyframes trr-shimmer {
  0%, 100% { transform: translateX(-50%) scaleX(1);   opacity: .3; }
  50%      { transform: translateX(-50%) scaleX(1.8); opacity: .6; }
}

/* ---- fog: each layer is two screens wide and slides one screen, so it loops without a seam ---- */
.trr-fog {
  position: absolute; left: 0; width: 200%;
  background-repeat: repeat-x; background-size: 50% 100%;
  filter: blur(14px); mix-blend-mode: screen; will-change: transform;
}
.trr-fog-high {
  top: 14%; height: 30%; opacity: .5;
  background-image:
    radial-gradient(ellipse 26% 45% at 18% 50%, rgba(170,160,220,.16), transparent 70%),
    radial-gradient(ellipse 22% 40% at 62% 42%, rgba(150,170,220,.14), transparent 70%),
    radial-gradient(ellipse 20% 38% at 90% 58%, rgba(170,160,220,.12), transparent 70%);
  animation: trr-drift 210s linear infinite;
}
.trr-fog-mid {
  top: 36%; height: 30%; opacity: .55;
  background-image:
    radial-gradient(ellipse 24% 42% at 12% 55%, rgba(150,185,215,.2), transparent 70%),
    radial-gradient(ellipse 20% 36% at 50% 48%, rgba(140,170,210,.17), transparent 70%),
    radial-gradient(ellipse 26% 44% at 82% 56%, rgba(150,185,215,.18), transparent 70%);
  animation: trr-drift 160s linear infinite reverse;
}
.trr-fog-river {
  top: 56%; height: 24%; opacity: .8;
  background-image:
    radial-gradient(ellipse 22% 40% at 14% 55%, rgba(150,215,220,.24), transparent 70%),
    radial-gradient(ellipse 18% 34% at 44% 48%, rgba(140,205,215,.2), transparent 70%),
    radial-gradient(ellipse 24% 42% at 76% 58%, rgba(150,215,220,.22), transparent 70%);
  animation: trr-drift 120s linear infinite;
}
.trr-fog-low {
  top: 72%; height: 22%; opacity: .7;
  background-image:
    radial-gradient(ellipse 26% 44% at 20% 55%, rgba(120,200,200,.2), transparent 70%),
    radial-gradient(ellipse 22% 40% at 58% 50%, rgba(130,205,205,.17), transparent 70%),
    radial-gradient(ellipse 20% 36% at 88% 58%, rgba(120,200,200,.18), transparent 70%);
  animation: trr-drift 90s linear infinite reverse;
}
@keyframes trr-drift { from { transform: translateX(0) } to { transform: translateX(-50%) } }
.trr-haze {
  position: absolute; inset: 0; mix-blend-mode: screen;
  background: linear-gradient(to top, rgba(40,100,105,.22), rgba(40,100,105,0) 38%);
}

/* a faint flash of light behind the clouds now and then */
.trr-flash {
  position: absolute; left: 0; right: 0; top: 0; height: 58%; opacity: 0; mix-blend-mode: screen;
  background: radial-gradient(ellipse 45% 70% at 36% 22%, rgba(190,200,255,.28), transparent 70%);
  animation: trr-flash 47s linear infinite;
}
@keyframes trr-flash {
  0%, 90% { opacity: 0; }
  91% { opacity: .22; }
  92% { opacity: .05; }
  93.5% { opacity: .14; }
  96% { opacity: 0; }
  100% { opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .trr-fire, .trr-cool, .trr-magic, .trr-reflect, .trr-fog { animation: none; }
  .trr-flash { display: none; }
}
`;

const CRITICAL = /forfeit|disqualif|\bban(s|ned)?\b|penalt|penalis/i;

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return matches;
}

/* -------------------------------------------------------------------------- */
/*  Row                                                                       */
/* -------------------------------------------------------------------------- */

interface RuleRowProps {
  section: Section;
  index: number;
  isActive: boolean;
  isDimmed: boolean;
  onEnter: (i: number) => void;
  onLeave: () => void;
  onClick: (i: number, e: React.MouseEvent<HTMLButtonElement>) => void;
}

function RuleRow({
  section,
  index,
  isActive,
  isDimmed,
  onEnter,
  onLeave,
  onClick,
}: RuleRowProps) {
  const Icon = section.icon;
  const isLeft = index < 6;
  return (
    <div className="relative">
      {/* link from the card to the centre line */}
      <span
        aria-hidden
        className={`hidden md:block absolute top-1/2 h-px w-8 ${isLeft ? "left-full" : "right-full"}`}
        style={{
          background: isActive ? `rgb(${GOLD})` : "rgba(251,191,36,0.25)",
          boxShadow: isActive ? `0 0 8px rgb(${GOLD})` : "none",
          transition: "background 0.16s, box-shadow 0.16s",
        }}
      />
      <span
        aria-hidden
        className={`hidden md:block absolute top-1/2 w-2 h-2 -mt-1 rotate-45 ${isLeft ? "-right-9" : "-left-9"}`}
        style={{
          background: isActive ? `rgb(${GOLD})` : "#1c1708",
          border: `1px solid ${isActive ? `rgb(${GOLD})` : "rgba(251,191,36,0.6)"}`,
          boxShadow: isActive ? `0 0 12px 2px rgb(${GOLD})` : "none",
          transition: "background 0.16s, box-shadow 0.16s",
        }}
      />
      <motion.button
        type="button"
        data-row
        aria-expanded={isActive}
        aria-controls="rule-panel"
        animate={{ opacity: isDimmed ? 0.55 : 1 }}
        transition={{ duration: 0.16 }}
        whileTap={{ scale: 0.99 }}
        onMouseEnter={() => onEnter(index)}
        onMouseLeave={onLeave}
        onClick={(e) => onClick(index, e)}
        className="trr-card relative w-full text-left flex items-center gap-3 py-2.5 px-3.5 rounded-xl cursor-pointer select-none outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80"
        style={
          {
            "--side": GOLD,
            "--mx": "-999px",
            "--my": "-999px",
            background: `linear-gradient(${isLeft ? 90 : 270}deg, rgba(${GOLD},${isActive ? 0.22 : 0.09}), transparent 55%), rgba(10,12,13,0.84)`,
            border: isActive ? `1px solid rgba(${GOLD},0.75)` : "1px solid rgba(255,255,255,0.11)",
            backdropFilter: "blur(12px)",
            boxShadow: isActive ? `0 0 24px rgba(${GOLD},0.25), 0 4px 14px rgba(0,0,0,0.5)` : "0 2px 10px rgba(0,0,0,0.45)",
            transition: "border-color 0.16s, box-shadow 0.16s",
          } as React.CSSProperties
        }
      >
        <span
          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
          style={{
            background: `rgba(${GOLD},${isActive ? 0.24 : 0.1})`,
            border: `1px solid rgba(${GOLD},${isActive ? 0.65 : 0.3})`,
            transition: "background 0.16s, border-color 0.16s",
          }}
        >
          <Icon className="w-4 h-4" style={{ color: `rgb(${GOLD})` }} />
        </span>

        <span className="flex-1 min-w-0">
          <span
            className="block text-[12px] font-bold uppercase tracking-wider truncate"
            style={{
              color: isActive ? "#fde68a" : "rgba(255,255,255,0.92)",
              transition: "color 0.16s",
            }}
          >
            {section.title}
          </span>
          <span className="block text-[11px] leading-snug truncate text-white/60">
            {section.hint}
          </span>
        </span>

        <ChevronRight
          className="w-4 h-4 shrink-0"
          style={{
            color: isActive ? "#fde68a" : "rgba(255,255,255,0.45)",
            transform: isActive ? "translateX(2px)" : "none",
            transition: "color 0.16s, transform 0.16s",
          }}
        />
      </motion.button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Panel content                                                             */
/* -------------------------------------------------------------------------- */

interface PanelContentProps {
  section: Section;
  pinned: boolean;
  showPinState: boolean;
  onTogglePin: () => void;
  onClose: () => void;
  bodyRef: React.RefObject<HTMLDivElement | null>;
  dragHandle?: React.ReactNode;
}

function PanelContent({
  section,
  pinned,
  showPinState,
  onTogglePin,
  onClose,
  bodyRef,
  dragHandle,
}: PanelContentProps) {
  const Icon = section.icon;
  return (
    <>
      {dragHandle}
      <div
        className="flex items-center gap-3 px-5 py-3.5 shrink-0"
        style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}
      >
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          style={{
            background: "rgba(251,191,36,0.14)",
            border: "1px solid rgba(251,191,36,0.38)",
          }}
        >
          <Icon className="w-4 h-4 text-yellow-400" />
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-white font-black text-sm uppercase tracking-wide truncate">
            {section.title}
          </h2>
        </div>

        {showPinState && (
          <button
            type="button"
            onClick={onTogglePin}
            aria-pressed={pinned}
            className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-1 rounded-md shrink-0 cursor-pointer transition-colors hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60"
            style={{
              color: pinned ? "#fde68a" : "rgba(255,255,255,0.65)",
              background: pinned
                ? "rgba(251,191,36,0.18)"
                : "rgba(255,255,255,0.06)",
              border: pinned
                ? "1px solid rgba(251,191,36,0.5)"
                : "1px solid rgba(255,255,255,0.14)",
            }}
          >
            <Pin
              className="w-3 h-3"
              style={{ transform: pinned ? "none" : "rotate(45deg)" }}
            />
            {pinned ? "Pinned" : "Click to pin"}
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          aria-label="Close rule details"
          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60"
          style={{ border: "1px solid rgba(255,255,255,0.14)" }}
        >
          <X className="w-4 h-4 text-white/70" />
        </button>
      </div>

      <div
        ref={bodyRef}
        tabIndex={0}
        role="region"
        aria-label={`${section.title} details`}
        className="overflow-y-auto px-5 py-4 flex-1 min-h-0 outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-yellow-400/40"
        style={{
          scrollbarWidth: "thin",
          scrollbarColor: "rgba(251,191,36,0.3) transparent",
        }}
      >
        {section.tiers && (
          <div
            className="mb-4 rounded-xl overflow-hidden"
            style={{ border: "1px solid rgba(255,255,255,0.09)" }}
          >
            {section.tiers.map((t, i) => {
              const c = TONE[t.tone];
              return (
                <div
                  key={t.label}
                  className="flex items-center gap-3 px-3 py-2"
                  style={{
                    background: `${c}12`,
                    borderTop: i ? "1px solid rgba(255,255,255,0.06)" : "none",
                  }}
                >
                  <span
                    className="min-w-[66px] text-center whitespace-nowrap text-[10px] font-black uppercase tracking-wider px-2 py-1 rounded-md"
                    style={{
                      color: c,
                      background: `${c}22`,
                      border: `1px solid ${c}55`,
                    }}
                  >
                    {t.label}
                  </span>
                  <span className="text-[12px] font-semibold text-white/90 whitespace-nowrap w-[78px]">
                    {t.when}
                  </span>
                  <span className="text-[12px] text-white/75 leading-snug">
                    {t.penalty}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <ul className="space-y-2.5">
          {section.items.map((item, i) => {
            const critical = CRITICAL.test(item);
            return (
              <motion.li
                key={`${section.id}-${i}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, delay: i * 0.02 }}
                className="flex items-start gap-2.5"
              >
                <span
                  className="mt-[7px] w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ background: critical ? "#f87171" : "#fbbf24" }}
                />
                <span
                  className="text-[13px] leading-relaxed"
                  style={{
                    color: critical
                      ? "rgba(255,255,255,0.95)"
                      : "rgba(255,255,255,0.82)",
                  }}
                >
                  {item}
                </span>
              </motion.li>
            );
          })}
        </ul>

        {section.extras && section.extras.length > 0 && (
          <div
            className="mt-4 pl-3 space-y-1.5"
            style={{ borderLeft: "2px solid rgba(251,191,36,0.3)" }}
          >
            <p className="text-yellow-400/75 text-[10px] uppercase tracking-widest mb-2">
              Additional notes
            </p>
            {section.extras.map((extra, i) => (
              <p
                key={i}
                className="text-white/60 text-[12px] leading-relaxed italic"
              >
                {extra}
              </p>
            ))}
          </div>
        )}
      </div>

      <div
        className="flex items-center justify-between gap-3 px-5 py-2.5 shrink-0 text-[10px] text-white/45"
        style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}
      >
        <span className="flex items-center gap-1.5">
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ background: "#f87171" }}
          />
          Penalty or strict rule
        </span>
        {showPinState && (
          <span>
            {pinned
              ? "Esc or click outside to close"
              : "Click to pin or click the rule to keep open"}
          </span>
        )}
      </div>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                      */
/* -------------------------------------------------------------------------- */

export default function RulesPage() {
  const [panelIndex, setPanelIndex] = useState<number | null>(null);
  const [pinned, setPinned] = useState(false);
  const reduceMotion = useReducedMotion();
  const [showcase, setShowcase] = useState(false);

  const isDesktop = useMediaQuery(
    "(min-width: 768px) and (hover: hover) and (pointer: fine)"
  );

  const timerRef = useRef<number | null>(null);
  const pinnedRef = useRef(false);
  const overRowRef = useRef(false);
  const overPanelRef = useRef(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const kbOpenRef = useRef(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const dragControls = useDragControls();

  const panelSection = panelIndex !== null ? sections[panelIndex] : null;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      if (!overRowRef.current && !overPanelRef.current && !pinnedRef.current) {
        setPanelIndex(null);
      }
    }, 120);
  }, [clearTimer]);

  const close = useCallback(
    (restoreFocus = false) => {
      clearTimer();
      overRowRef.current = false;
      overPanelRef.current = false;
      pinnedRef.current = false;
      setPinned(false);
      setPanelIndex(null);
      if (restoreFocus) triggerRef.current?.focus();
    },
    [clearTimer]
  );

  const togglePin = useCallback(() => {
    clearTimer();
    const next = !pinnedRef.current;
    pinnedRef.current = next;
    setPinned(next);
  }, [clearTimer]);

  const onRowEnter = useCallback(
    (i: number) => {
      if (!isDesktop) return;
      clearTimer();
      overRowRef.current = true;
      if (!pinnedRef.current) setPanelIndex(i);
    },
    [isDesktop, clearTimer]
  );

  const onRowLeave = useCallback(() => {
    if (!isDesktop) return;
    overRowRef.current = false;
    scheduleHide();
  }, [isDesktop, scheduleHide]);

  const onRowClick = useCallback(
    (i: number, e: React.MouseEvent<HTMLButtonElement>) => {
      triggerRef.current = e.currentTarget;
      if (pinnedRef.current && panelIndex === i) {
        close();
        return;
      }
      clearTimer();
      kbOpenRef.current = e.detail === 0;
      pinnedRef.current = true;
      setPinned(true);
      setPanelIndex(i);
    },
    [panelIndex, close, clearTimer]
  );

  const onPanelEnter = useCallback(() => {
    clearTimer();
    overPanelRef.current = true;
  }, [clearTimer]);

  const onPanelLeave = useCallback(() => {
    overPanelRef.current = false;
    scheduleHide();
  }, [scheduleHide]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  useEffect(() => {
    if (panelIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(pinnedRef.current);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [panelIndex, close]);

  useEffect(() => {
    if (!pinned || !isDesktop) return;
    const onDown = (e: PointerEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        close();
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [pinned, isDesktop, close]);

  useEffect(() => {
    if (pinned && panelIndex !== null && kbOpenRef.current) {
      kbOpenRef.current = false;
      requestAnimationFrame(() => bodyRef.current?.focus());
    }
  }, [pinned, panelIndex]);

  const onListKeyDown = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (!t.matches?.("[data-row]")) return;
    const rows = Array.from(
      wrapperRef.current?.querySelectorAll<HTMLButtonElement>("[data-row]") ??
        []
    );
    const i = rows.indexOf(t as HTMLButtonElement);
    let next: HTMLButtonElement | undefined;
    if (e.key === "ArrowDown") next = rows[i + 1];
    else if (e.key === "ArrowUp") next = rows[i - 1];
    else if (e.key === "Home") next = rows[0];
    else if (e.key === "End") next = rows[rows.length - 1];
    if (next) {
      e.preventDefault();
      next.focus();
    }
  };

  // Escape leaves the scenario view
  useEffect(() => {
    if (!showcase) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setShowcase(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showcase]);

  // Give every card the cursor position, so neighbouring edges light up too.
  const onBoardMove = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.querySelectorAll<HTMLElement>("[data-row]").forEach((card) => {
      const box = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - box.left}px`);
      card.style.setProperty("--my", `${e.clientY - box.top}px`);
    });
  };

  const renderRow = (s: Section, idx: number) => (
    <RuleRow
      key={s.id}
      section={s}
      index={idx}
      isActive={panelIndex === idx}
      isDimmed={isDesktop && panelIndex !== null && panelIndex !== idx}
      onEnter={onRowEnter}
      onLeave={onRowLeave}
      onClick={onRowClick}
    />
  );

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="fixed inset-0 top-16 overflow-hidden"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        {/* Background picture with a live shader river: refraction, ripples, glints and reflections */}
        <RiverWaterThree src={BG} polys={RIVER_PX} lights={LIGHTS} anchorY={ART_ANCHOR_Y} still={!!reduceMotion} />

        <div
          className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${showcase ? "opacity-0" : ""}`}
          style={{
            background:
              "radial-gradient(ellipse at 50% 40%, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.68) 100%)",
          }}
        />

        <style>{STYLES}</style>

        {/* drifting fog, then the fire and blue-flame glow on top of it */}
        <Fog />
        <SceneLights />

        {!reduceMotion && <Wildlife />}

        {/* hides the rules so only the picture, water and wildlife show */}
        <button
          type="button"
          onClick={() => { close(); setShowcase(v => !v); }}
          className="absolute right-4 top-4 z-20 flex items-center gap-2 h-10 px-4 rounded-full bg-black/70 border border-amber-300/40 backdrop-blur-md text-xs font-semibold text-white cursor-pointer hover:border-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
        >
          {showcase ? <EyeOff className="w-4 h-4" aria-hidden /> : <Eye className="w-4 h-4" aria-hidden />}
          {showcase ? "Back to rules" : "View scenario"}
        </button>

        <div
          ref={wrapperRef}
          onKeyDown={onListKeyDown}
          className={`relative z-10 h-full w-full max-w-6xl mx-auto px-4 md:px-6 flex flex-col items-center overflow-y-auto overflow-x-hidden py-4 transition-[opacity,visibility] duration-500 ${showcase ? "opacity-0 invisible" : ""}`}
          style={{ justifyContent: "safe center" }}
        >
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="text-center mb-4 shrink-0 max-xl:mt-12"
          >
            <h1 className="text-2xl sm:text-4xl font-black uppercase tracking-[0.18em] text-amber-200 drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]">
              Tournament Rules
            </h1>
            <p className="mt-1.5 text-[11px] uppercase tracking-[0.16em] text-white/65">
              Hover to peek at a rule · Click to pin it open
            </p>
          </motion.div>

          <div
            onPointerMove={onBoardMove}
            className="trr-board relative shrink-0 w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-y-2.5 md:gap-x-16"
          >
            {/* centre line with a light running down it */}
            <div
              aria-hidden
              className="hidden md:block absolute -inset-y-2 left-1/2 w-px -translate-x-1/2 overflow-hidden"
              style={{ background: "linear-gradient(transparent, rgba(251,191,36,0.45) 12%, rgba(251,191,36,0.45) 88%, transparent)" }}
            >
              <span
                className="trr-travel absolute left-0 w-px h-1/5"
                style={{ background: "linear-gradient(transparent, #fff3c4, transparent)" }}
              />
            </div>
            <div className="space-y-2.5">
              {left.map((s, i) => renderRow(s, i))}
            </div>
            <div className="space-y-2.5">
              {right.map((s, i) => renderRow(s, i + 6))}
            </div>
          </div>

          <p
            className="mt-5 shrink-0 rounded-full px-6 py-2.5 text-center text-xs sm:text-sm font-semibold tracking-wide text-amber-100"
            style={{
              background: "rgba(8,9,10,0.92)",
              border: "1px solid rgba(251,191,36,0.6)",
              boxShadow: "0 4px 18px rgba(0,0,0,0.6), 0 0 16px rgba(251,191,36,0.18)",
            }}
          >
            Playing in the event means you agree to all rules listed above.
          </p>

          {/* Centered desktop popup */}
          <AnimatePresence>
            {isDesktop && panelSection && (
              <div
                className={`fixed inset-0 z-30 flex items-center justify-center p-6 ${
                  pinned ? "bg-black/45 backdrop-blur-[2px]" : "pointer-events-none"
                }`}
                onClick={() => {
                  if (pinned) close(true);
                }}
              >
                <motion.aside
                  id="rule-panel"
                  onMouseEnter={onPanelEnter}
                  onMouseLeave={onPanelLeave}
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  transition={{ duration: 0.16 }}
                  className="pointer-events-auto w-[500px] max-w-full max-h-[76vh] flex flex-col rounded-2xl overflow-hidden"
                  style={{
                    background: "rgba(11, 13, 12, 0.96)",
                    border: "1px solid rgba(251,191,36,0.5)",
                    backdropFilter: "blur(16px)",
                    boxShadow: "0 24px 60px rgba(0,0,0,0.78)",
                  }}
                >
                  <PanelContent
                    section={panelSection}
                    pinned={pinned}
                    showPinState
                    onTogglePin={togglePin}
                    onClose={() => close(true)}
                    bodyRef={bodyRef}
                  />
                </motion.aside>
              </div>
            )}
          </AnimatePresence>

          {/* Mobile / touch bottom sheet */}
          <AnimatePresence>
            {!isDesktop && panelSection && (
              <motion.div
                id="rule-panel"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-40 flex items-end bg-black/65 backdrop-blur-xs"
                onClick={() => close(true)}
              >
                <motion.div
                  drag="y"
                  dragControls={dragControls}
                  dragConstraints={{ top: 0 }}
                  dragElastic={0.2}
                  onDragEnd={(_, info) => {
                    if (info.offset.y > 110) close(true);
                  }}
                  initial={{ y: "100%" }}
                  animate={{ y: 0 }}
                  exit={{ y: "100%" }}
                  transition={{ type: "spring", damping: 28, stiffness: 320 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-h-[82vh] flex flex-col rounded-t-2xl overflow-hidden"
                  style={{
                    background: "rgba(11, 13, 12, 0.97)",
                    borderTop: "1px solid rgba(251,191,36,0.45)",
                  }}
                >
                  <PanelContent
                    section={panelSection}
                    pinned={pinned}
                    showPinState={false}
                    onTogglePin={togglePin}
                    onClose={() => close(true)}
                    bodyRef={bodyRef}
                    dragHandle={
                      <div
                        onPointerDown={(e) => dragControls.start(e)}
                        className="pt-2.5 pb-1 flex justify-center cursor-grab active:cursor-grabbing"
                      >
                        <span className="w-10 h-1 rounded-full bg-white/25" />
                      </div>
                    }
                  />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
}