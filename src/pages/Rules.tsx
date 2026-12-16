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
import WaterBackdrop from "../components/3d/WaterBackdrop";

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

// Box that contains the whole river on 8.jpg, as fractions of the picture (the 1920x1080 file,
// black bars included). x = centre line, top/bottom = where the water starts and ends,
// halfWidth = half of its width. topWidth 1 = the water is the full width of the box all the
// way up, so the outline below decides the shape, not the canvas.
const WATER = { x: 0.4458, top: 0.553, bottom: 0.83, halfWidth: 0.278, topWidth: 1 };

// The river's waterline traced from 8.jpg, in picture pixels (1920 x 1080). Each list is one
// patch of water, clockwise from its left tip. Two patches because the pillar and the
// urn stand in the middle of the water. To pull the edge onto the bank, move a point.
const RIVER_PX: [number, number][][] = [
  // the long pool on the left and middle, down to the shore with the purple creature
  [
    [332, 800], [360, 792], [420, 784], [470, 768], [520, 758], [560, 744], [620, 732], [700, 724],
    [760, 714], [830, 708], [900, 702], [960, 696], [1000, 690], [1050, 674], [1100, 657],
    [1100, 704], [1070, 708], [1000, 712], [1000, 790], [960, 792], [920, 790], [880, 780],
    [830, 780], [800, 800], [796, 860], [760, 880], [700, 886], [600, 886], [530, 880],
    [480, 872], [410, 862], [350, 842],
  ],
  // the bright water on the right, between the urn and the stone path
  [
    [1180, 646], [1230, 637], [1290, 627], [1335, 621], [1355, 607], [1380, 607], [1374, 632],
    [1372, 712], [1340, 716], [1270, 734], [1200, 756], [1178, 760],
  ],
];
const RIVER = RIVER_PX.map((poly) => poly.map(([x, y]) => [x / 1920, y / 1080] as [number, number]));

// The water is gold by default (it was made for the Home sunset). This turns it river teal.
const WATER_TINT = "hue-rotate(135deg) saturate(0.85) brightness(0.9)";
// How the water mixes with the picture. "overlay" keeps the rocks and shore showing through.
// Try "screen" for a brighter glow or "soft-light" for a quieter one.
const WATER_BLEND = "overlay";
const WATER_OPACITY = 0.85;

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
      { label: "Level 1", when: "10 min late", penalty: "30-second draft penalty", tone: "amber" },
      { label: "Level 2", when: "15 min late", penalty: "70-second draft penalty", tone: "orange" },
      { label: "Level 3", when: "20 min late", penalty: "110-second draft penalty", tone: "orange" },
      { label: "Forfeit", when: "30 min late", penalty: "Opposing team is awarded the win", tone: "red" },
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
/*  Wildlife: ravens in the sky, dragonflies and fireflies by the water       */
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

    const makeRaven = (anywhere = false) => {
      const dir = Math.random() < 0.5 ? 1 : -1;
      return {
        dir,
        x: anywhere ? rand(0, w) : dir === 1 ? -60 : w + 60,
        y: rand(0.04, 0.3) * h,
        size: rand(16, 26),
        speed: rand(0.6, 1.3),
        phase: rand(0, 6.28),
        mode: "cruise" as "cruise" | "hunt" | "leave",
        target: -1, // index into dragonflies while hunting
        carry: "", // colour of the bug in its beak
        bob: 1, // 1 = gently bobbing, 0 = flying straight
        vy: 0,
      };
    };

    // Dragonflies hover, then dart to a new spot in the side margins.
    const spot = (left: boolean, top = 0.35) => ({
      x: (left ? rand(0.03, 0.17) : rand(0.83, 0.97)) * w,
      y: rand(top, 0.92) * h,
    });
    const DRAGONFLY_COLORS = ["#5eead4", "#c4b5fd", "#f9a8d4", "#fcd34d", "#7dd3fc", "#86efac", "#fdba74", "#fca5a5"];
    // Reserves start "eaten" (off screen) and fill any free slot, so each side stays full.
    const makeDragonfly = (i: number, left: boolean, reserve: boolean) => {
      const p = spot(left);
      return { left, ...p, tx: p.x, ty: p.y, wait: rand(30, 160), angle: 0, color: DRAGONFLY_COLORS[i % DRAGONFLY_COLORS.length], eaten: reserve, hunted: false, respawn: reserve ? rand(0, 120) : 0, alpha: 1 };
    };
    let perSide = 5; // most dragonflies visible on one side at a time
    let huntCooldown = 900; // frames before a raven may hunt again

    const makeFirefly = () => ({
      x: rand(0, w),
      y: rand(0.1, 1) * h,
      phase: rand(0, 6.28),
      r: rand(1.2, 2.4),
      speed: rand(0.5, 1.4),
    });

    let ravens: ReturnType<typeof makeRaven>[] = [];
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
      ravens = Array.from({ length: small ? 3 : 7 }, () => makeRaven(true));
      perSide = small ? 3 : 5 + Math.floor(rand(0, 2)); // 5 or 6 per side on desktop
      const reserves = small ? 2 : 4;
      const offset = Math.floor(rand(0, DRAGONFLY_COLORS.length));
      dragonflies = Array.from({ length: perSide * 2 + reserves }, (_, i) =>
        makeDragonfly(i + offset, i % 2 === 0, i >= perSide * 2)
      );
      huntCooldown = rand(600, 1200);
      // a little extra, picked at random each time
      const flies = Math.round(small ? rand(20, 28) : rand(46, 62));
      fireflies = Array.from({ length: flies }, makeFirefly);
    };

    let last = performance.now();
    const draw = (time: number) => {
      const step = Math.min(Math.max(time - last, 0) / 16.67, 3);
      last = time;
      ctx.clearRect(0, 0, w, h);

      huntCooldown -= step;
      // Ravens cruise, now and then dive at a dragonfly, eat it and fly off
      ravens.forEach((p, i) => {
        // sometimes pick a bug to hunt
        const someoneHunting = ravens.some((r) => r.mode === "hunt");
        if (p.mode === "cruise" && !someoneHunting && huntCooldown <= 0 && p.x > 40 && p.x < w - 40 && Math.random() < 0.004 * step) {
          let best = -1;
          let bestD = Infinity;
          dragonflies.forEach((d, di) => {
            if (d.eaten || d.hunted) return;
            const dist = Math.hypot(d.x - p.x, d.y - p.y);
            if (dist < bestD) {
              bestD = dist;
              best = di;
            }
          });
          if (best >= 0) {
            p.mode = "hunt";
            p.target = best;
            dragonflies[best].hunted = true;
          }
        }

        let fast = 1;
        if (p.mode === "hunt") {
          const t = dragonflies[p.target];
          if (!t || t.eaten) {
            p.mode = "cruise";
          } else {
            const dx = t.x - p.x;
            const dy = t.y - p.y;
            const dist = Math.hypot(dx, dy) || 1;
            fast = 2;
            const sp = 3.4 * step;
            p.x += (dx / dist) * Math.min(sp, dist);
            p.y += (dy / dist) * Math.min(sp, dist);
            p.dir = dx >= 0 ? 1 : -1;
            if (dist < 14) {
              // caught it
              t.eaten = true;
              t.hunted = false;
              t.respawn = rand(120, 300);
              huntCooldown = 1800; // 30 seconds before any raven hunts again
              p.carry = t.color;
              p.mode = "leave";
              p.dir = p.x < w / 2 ? -1 : 1;
              p.vy = -rand(0.8, 1.5);
            }
          }
        } else if (p.mode === "leave") {
          fast = 1.4;
          p.x += p.dir * 2.6 * step;
          p.y += p.vy * step;
        } else {
          p.x += p.dir * p.speed * step;
        }

        p.bob += ((p.mode === "cruise" ? 1 : 0) - p.bob) * 0.05 * step;
        const y = p.y + Math.sin(time / 1400 + p.phase) * 14 * p.bob;
        const s = p.size;
        const flap = Math.sin((time / 170) * fast + p.phase) * s * 0.9;

        ctx.save();
        ctx.translate(p.x, y);
        ctx.scale(p.dir, 1);
        ctx.fillStyle = "#07090d";
        ctx.strokeStyle = "rgba(186, 210, 255, 0.55)";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(s * 0.9, 0); // beak
        ctx.quadraticCurveTo(s * 0.3, -s * 0.35, 0, -s * 0.15);
        ctx.quadraticCurveTo(-s * 0.6, -flap - s * 0.3, -s * 1.6, -flap);
        ctx.quadraticCurveTo(-s * 0.8, -flap * 0.3 + s * 0.2, -s * 0.4, s * 0.15);
        ctx.lineTo(-s * 1.1, s * 0.3); // tail
        ctx.lineTo(-s * 0.2, s * 0.3);
        ctx.quadraticCurveTo(s * 0.2, -flap * 0.4 + s * 0.3, s * 0.3, s * 0.2);
        ctx.quadraticCurveTo(s * 0.7, s * 0.2, s * 0.9, 0);
        ctx.fill();
        ctx.stroke();
        if (p.carry) {
          // the bug, still glowing in its beak
          ctx.shadowColor = p.carry;
          ctx.shadowBlur = 8;
          ctx.fillStyle = p.carry;
          ctx.beginPath();
          ctx.arc(s * 1.05, s * 0.05, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        const gone = p.x < -80 || p.x > w + 80 || p.y < -60;
        if (gone) {
          if (p.mode === "hunt") dragonflies[p.target].hunted = false;
          ravens[i] = makeRaven();
        }
      });

      dragonflies.forEach((p) => {
        if (p.eaten) {
          p.respawn -= step;
          const onLeft = dragonflies.filter((d) => !d.eaten && d.left).length;
          const onRight = dragonflies.filter((d) => !d.eaten && !d.left).length;
          if (p.respawn <= 0 && (onLeft < perSide || onRight < perSide)) {
            p.left = onLeft < onRight ? true : onRight < onLeft ? false : Math.random() < 0.5;
            // rise up from the bottom edge to a spot in the margin
            const next = spot(p.left);
            p.x = next.x;
            p.y = h + 20;
            p.tx = next.x;
            p.ty = next.y;
            p.angle = -Math.PI / 2;
            p.alpha = 1;
            p.wait = rand(120, 240);
            p.eaten = false;
          }
          return;
        }
        p.alpha = Math.min(1, p.alpha + 0.02 * step);
        p.wait -= step;
        if (p.wait <= 0) {
          const next = spot(p.left);
          p.tx = next.x;
          p.ty = next.y;
          p.angle = Math.atan2(p.ty - p.y, p.tx - p.x);
          p.wait = rand(90, 220);
        }
        p.x += (p.tx - p.x) * 0.07 * step;
        p.y += (p.ty - p.y) * 0.07 * step;
        const buzz = Math.abs(Math.sin(time / 28));

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y + Math.sin(time / 260 + p.tx) * 2);
        ctx.rotate(p.angle);
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        // two pairs of thin wings
        ctx.fillStyle = `rgba(220, 245, 255, ${0.3 + buzz * 0.3})`;
        [-1, 1].forEach((side) => {
          [3, -2].forEach((offset) => {
            ctx.beginPath();
            ctx.ellipse(offset, side * 7, 2.2, 7 + buzz * 2, side * (offset > 0 ? -0.35 : 0.25), 0, Math.PI * 2);
            ctx.fill();
          });
        });
        // body and head
        ctx.fillStyle = p.color;
        ctx.fillRect(-13, -1, 18, 2);
        ctx.beginPath();
        ctx.arc(6, 0, 2.6, 0, Math.PI * 2);
        ctx.fill();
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
        {/* Background picture with the live 3D water over the river */}
        <WaterBackdrop
          src={BG}
          water={WATER}
          outline={RIVER}
          tint={WATER_TINT}
          opacity={WATER_OPACITY}
          blend={WATER_BLEND}
        />

        <div
          className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${showcase ? "opacity-0" : ""}`}
          style={{
            background:
              "radial-gradient(ellipse at 50% 40%, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.68) 100%)",
          }}
        />

        <style>{STYLES}</style>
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