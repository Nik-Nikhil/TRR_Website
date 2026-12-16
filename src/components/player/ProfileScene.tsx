// src/components/player/ProfileScene.tsx
import { memo, useLayoutEffect, useState } from "react";
import RiverWater from "./RiverWater";
import DireLightning from "../effects/DireLightning";

/* Effects pinned to /bg2.jpg. All positions are pixels of the 1920 x 1080 picture. */
const x = (px: number) => `${px / 19.2}%`;
const y = (px: number) => `${px / 10.8}%`;
const rnd = (i: number, s: number) => {
  const v = Math.sin(i * 91.7 + s * 47.3) * 43758.5453;
  return v - Math.floor(v);
};

const noise = (rgb: string, freq: string, seed: number) => {
  const [r, g, b] = rgb.split(",").map(v => Number(v) / 255);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='600' height='300'><filter id='f' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='4' seed='${seed}' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 2.6 0 0 0 -1.1'/></filter><rect width='600' height='300' filter='url(#f)'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};

/** Real height of the navbar (its fixed/sticky wrapper). */
function useNavHeight() {
  const [h, setH] = useState(72);
  useLayoutEffect(() => {
    let el = document.querySelector<HTMLElement>("header, nav");
    while (el && !["fixed", "sticky"].includes(getComputedStyle(el).position)) el = el.parentElement;
    el ??= document.querySelector<HTMLElement>("header, nav");
    if (!el) return;
    const node = el;
    const ro = new ResizeObserver(() => setH(node.getBoundingClientRect().bottom));
    ro.observe(node);
    return () => ro.disconnect();
  }, []);
  return h;
}

// [x, y, radius, colour, seconds]
const GLOWS = [
  // crystals
  [385,440,60,"80,255,240",4], [497,478,35,"80,255,240",5], [200,625,90,"60,240,235",4.5], [218,750,110,"60,240,235",5.5], [292,765,55,"60,240,235",3.8],
  // torches and lanterns
  [779,780,55,"255,160,60",1.4], [666,912,45,"255,160,60",1.7], [1204,772,70,"255,160,60",1.2], [1298,925,70,"255,160,60",1.5],
  [889,730,30,"255,190,80",2], [1094,697,30,"255,190,80",2.3], [920,518,28,"255,180,80",1.8], [1032,520,28,"255,180,80",2.1],
  // lava
  [1500,590,80,"255,35,20",5], [1690,650,140,"255,35,20",6], [1350,682,60,"255,35,20",4], [1605,492,55,"255,35,20",4.5], [1780,492,70,"255,35,20",5.5], [1860,440,60,"255,35,20",6],
] as const;

const SPARKLES = [[385,420],[372,448],[500,470],[200,585],[152,615],[215,700],[190,745],[292,742]];

// 18 colours shared by the butterflies and the Dire insects
const COLORS = ["#ff5d5d","#ff8a3d","#ffb52e","#ffe14a","#c6f24e","#6ee75a","#35d99a","#2fe0d0","#48cfff","#4f9dff","#6c7bff","#9a6bff","#c566ff","#ee5fe6","#ff62b0","#ff8fa3","#f3f1e8","#d9a066"];

// perches (picture pixels): crystals and tree tops
const CRYSTALS_AND_TREES = [[385,418],[120,820],[420,650],[497,468],[560,600],[330,890],[205,578],[80,640],[480,590],[216,692],[640,640],[60,900],[292,738],[360,560],[190,880],[150,612],[440,560],[280,640]];
const DIRE_TREES = [[1290,540],[1540,900],[1800,700],[1350,575],[1620,960],[1860,800],[1420,545],[1700,890],[1780,640],[1320,500],[1500,975],[1850,900],[1390,610],[1660,860],[1760,980],[1470,520],[1580,935],[1830,620]];

/** Flaps quickly while flying in and out, slowly while sitting. */
const WINGS = `@keyframes hs-wing{${Array.from({ length: 13 }, (_, k) => `${k * 1.5}%{transform:scaleX(${k % 2 ? 0.2 : 1})}`).join("")}32%{transform:scaleX(.4)}46%{transform:scaleX(1)}60%{transform:scaleX(.4)}74%{transform:scaleX(1)}${Array.from({ length: 13 }, (_, k) => `${82 + k * 1.5}%{transform:scaleX(${k % 2 ? 0.2 : 1})}`).join("")}}`;

/** Flies in, sits, flies off, then returns on another perch in a new colour. */
function Critter({ i, dire }: { i: number; dire: boolean }) {
  const [life, setLife] = useState(0);
  const color = COLORS[(i + life * 7 + (dire ? 9 : 0)) % COLORS.length];
  const [px, py] = (dire ? DIRE_TREES : CRYSTALS_AND_TREES)[i * 3 + (life % 3)];
  const time = 10 + rnd(i, dire ? 22 : 14) * 6;
  const timing = `${time}s linear ${-rnd(i, 17) * time}s infinite`;
  return (
    <span className="hs hs-life" onAnimationIteration={e => { if (e.target === e.currentTarget) setLife(n => n + 1); }}
      style={{ left: x(px), top: y(py), opacity: 0, translate: "-50% -70%", animation: `hs-live ${timing}` }}>
      <svg width={dire ? 13 : 19} viewBox="-12 -10 24 20" style={{ display: "block", overflow: "visible", filter: `drop-shadow(0 0 5px ${color})`, animation: `hs-wing ${timing}` }}>
        {dire ? (
          <>
            <path fill="#e9f0ff" opacity=".55" d="M0-1C-4-9-12-7-9-3C-7 0-3 0 0-1C3 0 7 0 9-3C12-7 4-9 0-1Z" />
            <ellipse cy="2" rx="2.4" ry="5" fill={color} />
          </>
        ) : (
          <>
            <path fill={color} d="M0 0C3.6-9 11.4-7.2 6.6 0C9 4.8 3 7.8 0 0ZM0 0C-3.6-9-11.4-7.2-6.6 0C-9 4.8-3 7.8 0 0Z" />
            <rect x="-.7" y="-3.6" width="1.4" height="7.2" fill="#173b12" />
          </>
        )}
      </svg>
    </span>
  );
}

const CSS = `
.hs{position:absolute;pointer-events:none}
.sc{mix-blend-mode:screen}
@keyframes hs-glow{0%,100%{opacity:.45;transform:translate(-50%,-50%) scale(.9)}50%{opacity:1;transform:translate(-50%,-50%) scale(1.12)}}
@keyframes hs-spark{0%,65%,100%{opacity:0;transform:translate(-50%,-50%) scale(.2)}82%{opacity:1;transform:translate(-50%,-50%) scale(1) rotate(45deg)}}
@keyframes hs-roll{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@keyframes hs-flap{from{transform:scaleX(1)}to{transform:scaleX(.35)}}
@keyframes hs-live{0%{opacity:0;transform:translate(44px,-55px)}7%{opacity:1;transform:translate(8px,-34px)}18%,82%{opacity:1;transform:translate(0,0)}92%{opacity:1;transform:translate(-22px,-38px)}100%{opacity:0;transform:translate(-55px,-66px)}}
${WINGS}
@keyframes hs-lava{0%,100%{opacity:0;transform:translate(-50%,-50%) scale(.6)}45%{opacity:1;transform:translate(-50%,-50%) scale(1.15)}65%{opacity:.6;transform:translate(-50%,-50%) scale(1)}}
@keyframes hs-flicker{0%,100%{opacity:.6;transform:translate(-50%,-50%) scale(.9)}20%{opacity:1;transform:translate(-50%,-52%) scale(1.15)}40%{opacity:.7;transform:translate(-49%,-50%) scale(.95)}70%{opacity:.95;transform:translate(-51%,-51%) scale(1.08)}}
@keyframes hs-flame{0%{opacity:.9;transform:translate(-50%,-100%) scale(1,1) skewX(0)}33%{opacity:1;transform:translate(-50%,-100%) scale(.82,1.3) skewX(7deg)}66%{opacity:.75;transform:translate(-50%,-100%) scale(1.1,.85) skewX(-6deg)}100%{opacity:.9;transform:translate(-50%,-100%) scale(1,1) skewX(0)}}
@keyframes hs-buzz{from{transform:translate(-4px,2px)}to{transform:translate(4px,-3px)}}
@keyframes hs-rise{0%{opacity:0;transform:translate(0,0)}20%{opacity:1}100%{opacity:0;transform:translate(18px,-120px)}}
@keyframes hs-wander{0%,100%{opacity:.1;transform:translate(0,0)}35%{opacity:1;transform:translate(22px,-16px)}70%{opacity:.5;transform:translate(-14px,-28px)}}
@media (prefers-reduced-motion:reduce){.hs{animation:none!important}.hs-life{display:none}}
`;

const fade = (g: string) => ({ maskImage: g, WebkitMaskImage: g });

function ProfileScene({ footerH, showcase }: { footerH: number; showcase: boolean }) {
  const navH = useNavHeight();
  return (
    <div className="fixed inset-x-0 z-0 overflow-hidden bg-[#04060a]" style={{ top: navH, bottom: footerH }} aria-hidden>
      <style>{CSS}</style>

      <img src="/bg2.jpg" alt="" className="absolute inset-0 w-full h-full object-fill" draggable={false} />

      {/* darkens the Dire side; raise the alpha values for more darkness */}
      <span className="hs inset-0" style={{ background: "linear-gradient(90deg, transparent 56%, rgba(16,4,10,.5) 74%, rgba(8,1,5,.74))" }} />

      {/* low, hazy sunset sun */}
      <span className="hs sc rounded-full" style={{ left: x(230), top: y(250), width: x(230), aspectRatio: "1", transform: "translate(-50%,-50%)", background: "radial-gradient(closest-side, rgba(255,226,180,.55) 10%, rgba(255,170,120,.28) 35%, transparent)" }} />


      {/* clouds: warm on the left, storm on the right, mist at the mountain gate */}
      {([
        [0,0,1100,320,"255,170,160",".004 .016",4,150,.5], [1000,0,920,360,"28,26,45",".005 .012",9,110,.75],
        [760,470,460,140,"205,195,205",".008 .02",17,45,.55],
      ] as const).map(([l, t, w, h, c, f, seed, time, o]) => (
        <span key={seed} className="hs overflow-hidden" style={{ left: x(l), top: y(t), width: x(w), height: y(h), opacity: o, ...fade("radial-gradient(closest-side, #000 40%, transparent)") }}>
          <span className="hs inset-y-0 left-0" style={{ width: "200%", backgroundImage: noise(c, f, seed), backgroundSize: "50% 100%", animation: `hs-roll ${time}s linear infinite` }} />
        </span>
      ))}

      {/* flowing river */}
      <RiverWater />

      {GLOWS.map(([px, py, r, c, t], i) => (
        <span key={i} className="hs sc rounded-full" style={{ left: x(px), top: y(py), width: x(r * 2), aspectRatio: "1", background: `radial-gradient(closest-side, rgba(${c},.65), rgba(${c},.2) 55%, transparent)`, animation: `${c === "255,35,20" ? "hs-lava" : c === "255,160,60" ? "hs-flicker" : "hs-glow"} ${t}s ease-in-out ${-i}s infinite` }} />
      ))}
      {/* torch flames with rising sparks */}
      {[[779,792],[666,926],[1204,790],[1298,945]].map(([px, py], i) => (
        <span key={px}>
          {[[26,52,"255,110,30",.9],[16,36,"255,190,60",.7],[8,20,"255,245,190",.5]].map(([w, h, c, t]) => (
            <span key={w} className="hs sc" style={{ left: x(px), top: y(py), width: x(Number(w)), height: y(Number(h)), borderRadius: "50% 50% 45% 45% / 70% 70% 30% 30%", background: `radial-gradient(ellipse at 50% 75%, rgba(${c},.95), rgba(${c},.45) 45%, transparent 72%)`, transformOrigin: "50% 100%", animation: `hs-flame ${t}s ease-in-out ${-i * 0.23}s infinite` }} />
          ))}
          {[0,1,2,3].map(k => (
            <span key={k} className="hs hs-life w-0.5 h-0.5 rounded-full" style={{ left: x(Number(px) - 9 + k * 6), top: y(Number(py) - 35), opacity: 0, background: "#ffc266", boxShadow: "0 0 5px 1px #ff7a1a", animation: `hs-rise ${1.6 + k * 0.4}s linear ${k * 0.5 + i * 0.2}s infinite` }} />
          ))}
        </span>
      ))}

      {SPARKLES.map(([px, py], i) => (
        <span key={i} className="hs w-5 h-5" style={{ left: x(px), top: y(py), opacity: 0, background: "linear-gradient(transparent 45%,#eaffff 50%,transparent 55%),linear-gradient(90deg,transparent 45%,#eaffff 50%,transparent 55%)", ...fade("radial-gradient(#000, transparent 70%)"), animation: `hs-spark ${3 + (i % 4)}s ease-in-out ${-i * 0.9}s infinite` }} />
      ))}

      {/* embers over the lava, fireflies in the forest */}
      {Array.from({ length: 26 }, (_, i) => (
        <span key={i} className="hs hs-life w-0.5 h-0.5 rounded-full" style={{ left: x(1350 + rnd(i, 1) * 520), top: y(480 + rnd(i, 2) * 260), background: "#ff7a3a", boxShadow: "0 0 6px 2px #ff3a10", animation: `hs-rise ${3 + rnd(i, 3) * 4}s linear ${-i * 0.6}s infinite` }} />
      ))}
      {Array.from({ length: 18 }, (_, i) => (
        <span key={i} className="hs hs-life w-1 h-1 rounded-full" style={{ left: x(80 + rnd(i, 4) * 700), top: y(560 + rnd(i, 5) * 420), background: "#eaff9a", boxShadow: "0 0 8px 3px rgba(190,255,90,.7)", animation: `hs-wander ${5 + rnd(i, 6) * 5}s ease-in-out ${-i}s infinite` }} />
      ))}

      {Array.from({ length: 6 }, (_, i) => <Critter key={`b${i}`} i={i} dire={false} />)}
      {Array.from({ length: 6 }, (_, i) => <Critter key={`d${i}`} i={i} dire />)}

      <DireLightning className="absolute right-0 top-0 w-1/2" style={{ height: y(600) }} />

      {/* shade behind the profile; lifts in "View scenario" */}
      <div className={`absolute inset-0 transition-opacity duration-700 ${showcase ? "opacity-0" : "opacity-100"}`}
        style={{ background: "linear-gradient(180deg, rgba(6,8,18,.35), rgba(6,8,18,.2) 50%, rgba(6,8,18,.4))" }} />
    </div>
  );
}

export default memo(ProfileScene);