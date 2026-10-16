import { useRef, useEffect, useState } from "react";
import { useToast } from "../hooks/useToast";
import ToastContainer from "../components/ui/ToastContainer";
import MessageModal from "../components/ui/MessageModal";
import adminService from "../services/adminService";
import { Github, Twitch, ChevronLeft, ChevronRight } from "lucide-react";

/* ─── palette ─────────────────────────────────────────── */
const G = {
  gold:        "#d4a847",
  goldDim:     "rgba(212,168,71,0.55)",
  goldFaint:   "rgba(212,168,71,0.10)",
  goldBorder:  "rgba(212,168,71,0.20)",
  blue:        "#4f8ef7",
  blueDim:     "rgba(79,142,247,0.55)",
  blueFaint:   "rgba(79,142,247,0.08)",
  blueBorder:  "rgba(79,142,247,0.20)",
  violet:      "#a78bfa",
  violetDim:   "rgba(167,139,250,0.55)",
  violetFaint: "rgba(167,139,250,0.08)",
  violetBorder:"rgba(167,139,250,0.18)",
  bg:          "#08060c",
  card:        "rgba(14,10,20,0.92)",
  text:        "#e8dfc0",
  textDim:     "#6a5e48",
  discord:     "#5865F2",
};

const CARD_W = 280;

/* ─── eye phases ──────────────────────────────────────── */
const EYE_PHASES = [
  { id: 0, src: "/avatars/eye1.png", sound: "/avatars/eye1.mp3", glowColor: "#FF0000" },
  { id: 1, src: "/avatars/eye2.png", sound: "/avatars/eye2.mp3", glowColor: "#FF2222" },
  { id: 2, src: "/avatars/eye3.png", sound: "/avatars/eye3.mp3", glowColor: "#FF4444" },
  { id: 3, src: "/avatars/eye4.png", sound: "/avatars/eye4.mp3", glowColor: "#FF6666" },
  { id: 4, src: "/avatars/eye5.png", sound: "/avatars/eye5.mp3", glowColor: "#FFBCD6" },
] as const;

/* ─── types ───────────────────────────────────────────── */
type Member = {
  name: string; realName?: string; role: string; bio: string;
  image: string; tag?: string; isSpecial?: boolean; nameColor?: string;
  githubUrl?: string; twitch?: string;
};

/* ─── founder (static) ────────────────────────────────── */
const founder: Member = {
  name: "Reyuk", realName: "Keyur Sankhe", role: "Founder",
  tag: "Vision & Direction",
  bio: "Founder of TRR. Oversees tournaments, systems, and structure.",
  image: "/avatars/admins/Reyuk.png", nameColor: "#FF6B35",
};

/* ─── discord icon (lucide has none) ──────────────────── */
function DiscordIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
    </svg>
  );
}

/* ─── eye badge ───────────────────────────────────────── */
function SpecialEyeBadge({ onClick, onMouseEnter, onMouseLeave, currentPhase = 0 }:
  { onClick?: () => void; onMouseEnter?: () => void; onMouseLeave?: () => void; currentPhase?: number }) {
  const eye = EYE_PHASES[currentPhase];
  return (
    <div className="absolute top-3 left-3 z-10"
      onClick={e => { e.stopPropagation(); onClick?.(); }}
      onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}
      style={{ cursor: "pointer", width: 64, height: 64,
        filter: `drop-shadow(0 0 16px ${eye.glowColor})`,
        animation: "eyeSpin 8s linear infinite, eyePulse 2s ease-in-out infinite" }}>
      <img src={eye.src} alt="eye" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
    </div>
  );
}

/* ─── corner bracket ──────────────────────────────────── */
function Corner({ pos, color, active }: { pos: "tl" | "tr" | "bl" | "br"; color: string; active: boolean }) {
  const s: React.CSSProperties = {
    position: "absolute", width: 14, height: 14, pointerEvents: "none", zIndex: 3,
    opacity: active ? 0.95 : 0.35, transition: "opacity 0.3s, transform 0.3s",
    transform: active ? "scale(1.15)" : "scale(1)",
  };
  const b = `1.5px solid ${color}`;
  if (pos === "tl") Object.assign(s, { top: 8, left: 8, borderTop: b, borderLeft: b, borderTopLeftRadius: 5 });
  if (pos === "tr") Object.assign(s, { top: 8, right: 8, borderTop: b, borderRight: b, borderTopRightRadius: 5 });
  if (pos === "bl") Object.assign(s, { bottom: 8, left: 8, borderBottom: b, borderLeft: b, borderBottomLeftRadius: 5 });
  if (pos === "br") Object.assign(s, { bottom: 8, right: 8, borderBottom: b, borderRight: b, borderBottomRightRadius: 5 });
  return <div style={s} />;
}

/* ─── card ────────────────────────────────────────────── */
function AdminCard({ m, accent, accentFaint: _accentFaint, accentBorder: _accentBorder, index = 0,
  onEyeClick, onEyeHover, onEyeLeave, currentPhase = 0, onMessageClick }:
  { m: Member; accent: string; accentFaint: string; accentBorder: string;
    index?: number; large?: boolean; currentPhase?: number;
    onEyeClick?: () => void; onEyeHover?: () => void;
    onEyeLeave?: () => void; onMessageClick?: () => void; }) {
  const [hovered, setHovered] = useState(false);
  const [btnHover, setBtnHover] = useState(false);
  const col = m.nameColor || accent;
  const roleLabel = m.tag ?? m.role;

  return (
    <article
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: "relative", borderRadius: 22, overflow: "hidden",
        width: CARD_W,
        background: `linear-gradient(165deg, rgba(24,17,36,0.98) 0%, rgba(10,8,16,0.99) 100%)`,
        border: `1.5px solid ${col}${hovered ? "88" : "44"}`,
        boxShadow: hovered
          ? `0 0 28px ${col}55, 0 20px 50px rgba(0,0,0,0.9), inset 0 1px 0 ${col}33`
          : `0 0 12px ${col}22, 0 10px 30px rgba(0,0,0,0.7), inset 0 1px 0 ${col}1a`,
        transform: hovered ? "translateY(-8px)" : "translateY(0)",
        transition: "all 0.35s cubic-bezier(0.4,0,0.2,1)",
        animation: `adminFadeIn 0.6s ease-out backwards ${index * 0.04}s`,
      }}
    >
      {/* top accent bar */}
      <div style={{ height: 3,
        background: `linear-gradient(90deg, transparent, ${col} 35%, ${col} 65%, transparent)`,
        opacity: hovered ? 1 : 0.6, transition: "opacity 0.3s" }} />

      {/* photo */}
      <div style={{ position: "relative", paddingTop: "92%", overflow: "hidden", background: "#08060c" }}>
        <img src={m.image} alt={m.name}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%",
            objectFit: "cover", objectPosition: "top center",
            transform: hovered ? "scale(1.08)" : "scale(1)",
            transition: "transform 0.6s ease" }}
          onError={e => { (e.currentTarget as HTMLImageElement).src =
            `https://ui-avatars.com/api/?name=${encodeURIComponent(m.realName || m.name)}&background=1a1020&color=d4a847&size=300&bold=true`; }} />

        {/* colour wash */}
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none",
          background: `radial-gradient(ellipse at 50% 100%, ${col}33 0%, transparent 65%)`,
          opacity: hovered ? 1 : 0.6, transition: "opacity 0.4s" }} />

        {/* shine sweep */}
        <div style={{ position: "absolute", top: 0, bottom: 0, width: "40%", pointerEvents: "none",
          background: "linear-gradient(100deg, transparent, rgba(255,255,255,0.16), transparent)",
          transform: "skewX(-18deg)",
          left: hovered ? "130%" : "-60%",
          transition: hovered ? "left 0.9s ease" : "none" }} />

        {/* bottom fade */}
        <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "55%",
          background: "linear-gradient(to top, rgba(10,8,16,1) 0%, rgba(10,8,16,0.75) 35%, transparent 100%)",
          pointerEvents: "none" }} />

        {/* name over photo */}
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 10, textAlign: "center", zIndex: 4, padding: "0 12px" }}>
          <h3 style={{
            fontSize: 28, fontWeight: 900, margin: 0, lineHeight: 1.05, color: col,
            textShadow: `0 0 18px ${col}aa, 0 0 38px ${col}55, 0 2px 8px rgba(0,0,0,0.9)`,
            letterSpacing: "0.01em",
          }}>
            {m.name}
          </h3>
          {m.realName && (
            <p style={{ fontSize: 11, color: "rgba(255,255,255,0.55)", margin: "4px 0 0", fontStyle: "italic",
              textShadow: "0 1px 6px rgba(0,0,0,0.9)" }}>
              {m.realName}
            </p>
          )}
        </div>

        <Corner pos="tl" color={col} active={hovered} />
        <Corner pos="bl" color={col} active={hovered} />
        <Corner pos="br" color={col} active={hovered} />

        {m.isSpecial && (
          <SpecialEyeBadge onClick={onEyeClick} onMouseEnter={onEyeHover}
            onMouseLeave={onEyeLeave} currentPhase={currentPhase} />
        )}
      </div>

      {/* content below photo */}
      <div style={{ padding: "14px 18px 18px", display: "flex", flexDirection: "column", gap: 12 }}>

        {/* bio */}
        <p style={{ fontSize: 12, color: "rgba(232,223,192,0.6)", lineHeight: 1.65, margin: 0,
          textAlign: "center", minHeight: 40 }}>
          {m.bio}
        </p>

        {/* divider with diamond */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ flex: 1, height: 1, background: `linear-gradient(90deg, transparent, ${col}44)` }} />
          <div style={{ width: 5, height: 5, transform: "rotate(45deg)", background: col, opacity: 0.7 }} />
          <div style={{ flex: 1, height: 1, background: `linear-gradient(90deg, ${col}44, transparent)` }} />
        </div>

        {/* actions row */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {/* Message button */}
          <button
            onClick={e => { e.stopPropagation(); onMessageClick?.(); }}
            onMouseEnter={() => setBtnHover(true)}
            onMouseLeave={() => setBtnHover(false)}
            style={{
              flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 7,
              height: 38, borderRadius: 8, cursor: "pointer", border: `1px solid ${col}44`,
              color: col, fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase",
              background: btnHover ? `${col}18` : "rgba(255,255,255,0.04)",
              transition: "all 0.2s",
            }}>
            <MessageSquare style={{ width: 13, height: 13 }} />
            Message
          </button>

          {/* Website icon — using githubUrl field */}
          {m.githubUrl && (
            <a href={m.githubUrl} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
              aria-label="Website"
              title="Website"
              style={{ display: "flex", alignItems: "center", justifyContent: "center",
                width: 40, height: 40, borderRadius: 10, flexShrink: 0,
                background: "rgba(255,255,255,0.06)", border: `1px solid ${col}33`, color: col,
                transition: "all 0.2s" }}>
              <Github style={{ width: 15, height: 15 }} />
            </a>
          )}
          {/* Discord profile link — using twitchUrl field */}
          {m.twitch && (
            <a href={m.twitch} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
              aria-label="Discord Profile"
              title="Discord Profile"
              style={{ display: "flex", alignItems: "center", justifyContent: "center",
                width: 40, height: 40, borderRadius: 10, flexShrink: 0,
                background: "rgba(88,101,242,0.1)", border: "1px solid rgba(88,101,242,0.35)",
                color: "#5865F2", transition: "all 0.2s" }}>
              <DiscordIcon size={15} />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

/* ─── section header ─────────────────────────────────── */
function SectionHeader({ label, accent }: { label: string; accent: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
      <div style={{ flex: 1, height: 1,
        background: `linear-gradient(90deg, transparent, ${accent}44)` }} />
      <h2 style={{ fontSize: 11, fontWeight: 800,
        letterSpacing: "0.22em", textTransform: "uppercase", color: accent,
        textShadow: `0 0 14px ${accent}55`, margin: 0, whiteSpace: "nowrap" }}>
        {label}
      </h2>
      <div style={{ flex: 1, height: 1,
        background: `linear-gradient(90deg, ${accent}44, transparent)` }} />
    </div>
  );
}

/* ─── carousel ───────────────────────────────────────── */
type SlideItem = {
  m: Member; accent: string; accentFaint: string; accentBorder: string;
  sectionLabel: string; isLarge?: boolean;
};

function Carousel({ slides, currentEyePhase, onEyeClick, onEyeHover, onEyeLeave, onMessageClick }: {
  slides: SlideItem[];
  currentEyePhase: number;
  onEyeClick: () => void;
  onEyeHover: () => void;
  onEyeLeave: () => void;
  onMessageClick: (name: string) => void;
}) {
  const [idx, setIdx] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1); // 1 = going right, -1 = going left
  const [animating, setAnimating] = useState(false);

  const go = (newIdx: number, direction: 1 | -1) => {
    if (animating) return;
    setDir(direction);
    setAnimating(true);
    setTimeout(() => {
      setIdx(newIdx);
      setAnimating(false);
    }, 260);
  };

  const prev = () => go((idx - 1 + slides.length) % slides.length, -1);
  const next = () => go((idx + 1) % slides.length, 1);

  const cur = slides[idx];
  const accent = cur.accent;

  // Dot groups by section
  const sections = [...new Set(slides.map(s => s.sectionLabel))];
  const curSection = cur.sectionLabel;

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 24, position: "relative", padding: "32px 0 48px" }}>

      {/* ── 3 section nav buttons ── */}
      <div className="flex items-center gap-2 md:gap-3">
        {sections.map(sec => {
          const isActive = sec === curSection;
          const firstIdx = slides.findIndex(s => s.sectionLabel === sec);
          const label = sec === "Admin" ? "Admins" : sec === "Mini Admin" ? "Mini Admins" : sec;
          return (
            <button key={sec} onClick={() => go(firstIdx, firstIdx > idx ? 1 : -1)}
              className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[0.7rem] uppercase tracking-[0.15em] font-semibold transition-all duration-300 group"
              style={{
                color: isActive ? "#fff" : "rgba(255,255,255,0.45)",
                background: isActive ? "rgba(255,255,255,0.10)" : "transparent",
              }}>
              {isActive && (
                <span className="absolute inset-0 -z-10 rounded-lg border border-white/30 bg-white/10 shadow-[0_0_18px_rgba(255,255,255,0.2)]"
                  style={{ borderRadius: 8 }} />
              )}
              <span className="relative whitespace-nowrap">
                {label}
                <span className={`pointer-events-none absolute left-0 right-0 -bottom-1 block h-0.5 rounded-full origin-left transition-all duration-300 bg-gradient-to-r from-zinc-300 to-zinc-400 ${isActive ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"}`} />
              </span>
            </button>
          );
        })}
      </div>

      {/* section label */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ height: 1, width: 40, background: `linear-gradient(90deg, transparent, ${accent}66)` }} />
        <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: "0.3em", textTransform: "uppercase",
          color: accent, textShadow: `0 0 14px ${accent}88`, transition: "color 0.3s" }}>
          {cur.sectionLabel}
        </div>
        <div style={{ height: 1, width: 40, background: `linear-gradient(90deg, ${accent}66, transparent)` }} />
      </div>

      {/* card + arrows row */}
      <div style={{ display: "flex", alignItems: "center", gap: 32 }}>

        {/* left arrow — hidden for Founder or first of section */}
        {(() => {
          const sectionStart = slides.findIndex(s => s.sectionLabel === cur.sectionLabel);
          const hideLeft = cur.sectionLabel === "Founder" || idx === sectionStart;
          return (
            <button onClick={prev} disabled={animating || hideLeft}
              style={{ width: 44, height: 44, borderRadius: "50%", border: `1px solid ${accent}44`,
                background: `${accent}0d`, color: accent, display: "flex", alignItems: "center",
                justifyContent: "center", cursor: hideLeft ? "default" : "pointer",
                transition: "all 0.2s", flexShrink: 0,
                opacity: hideLeft ? 0 : animating ? 0.4 : 1,
                pointerEvents: hideLeft ? "none" : "auto" }}
              onMouseEnter={e => { if (!hideLeft) e.currentTarget.style.background = `${accent}22`; }}
              onMouseLeave={e => (e.currentTarget.style.background = `${accent}0d`)}>
              <ChevronLeft style={{ width: 20, height: 20 }} />
            </button>
          );
        })()}

        {/* card stage — padded so hover lift/glow isn't clipped */}
        <div style={{ width: CARD_W + 40, position: "relative", overflow: "hidden", padding: "14px 20px 20px" }}>
          <div style={{
            animation: animating
              ? `slideOut${dir > 0 ? "Left" : "Right"} 0.26s ease forwards`
              : `slideIn${dir > 0 ? "Right" : "Left"} 0.26s ease backwards`,
          }}>
            <AdminCard
              m={cur.m} accent={cur.accent} accentFaint={cur.accentFaint}
              accentBorder={cur.accentBorder} index={0} large={cur.isLarge}
              onEyeClick={onEyeClick} onEyeHover={onEyeHover} onEyeLeave={onEyeLeave}
              currentPhase={currentEyePhase}
              onMessageClick={() => onMessageClick(cur.m.name)}
            />
          </div>
        </div>

        {/* right arrow — hidden for Founder or last of section */}
        {(() => {
          const sectionSlides = slides.filter(s => s.sectionLabel === cur.sectionLabel);
          const sectionStart  = slides.findIndex(s => s.sectionLabel === cur.sectionLabel);
          const sectionEnd    = sectionStart + sectionSlides.length - 1;
          const hideRight = cur.sectionLabel === "Founder" || idx === sectionEnd;
          return (
            <button onClick={next} disabled={animating || hideRight}
              style={{ width: 44, height: 44, borderRadius: "50%", border: `1px solid ${accent}44`,
                background: `${accent}0d`, color: accent, display: "flex", alignItems: "center",
                justifyContent: "center", cursor: hideRight ? "default" : "pointer",
                transition: "all 0.2s", flexShrink: 0,
                opacity: hideRight ? 0 : animating ? 0.4 : 1,
                pointerEvents: hideRight ? "none" : "auto" }}
              onMouseEnter={e => { if (!hideRight) e.currentTarget.style.background = `${accent}22`; }}
              onMouseLeave={e => (e.currentTarget.style.background = `${accent}0d`)}>
              <ChevronRight style={{ width: 20, height: 20 }} />
            </button>
          );
        })()}
      </div>

      {/* dot indicators grouped by section */}
      <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
        {sections.map((sec) => {
          const secSlides = slides.filter(s => s.sectionLabel === sec);
          const secStart  = slides.findIndex(s => s.sectionLabel === sec);
          const secAccent = secSlides[0]?.accent ?? "#888";
          return (
            <div key={sec} style={{ display: "flex", alignItems: "center", gap: 5 }}>
              {secSlides.map((_, si) => {
                const dotIdx = secStart + si;
                const active = dotIdx === idx;
                return (
                  <button key={si} onClick={() => go(dotIdx, dotIdx > idx ? 1 : -1)}
                    style={{ width: active ? 20 : 6, height: 6, borderRadius: 3, border: "none",
                      background: active ? secAccent : `${secAccent}44`,
                      cursor: "pointer", transition: "all 0.25s", padding: 0 }} />
                );
              })}
            </div>
          );
        })}
      </div>

    </div>
  );
}

/* ─── page ────────────────────────────────────────────── */
export default function AdminsPage() {
  const [currentEyePhase, setCurrentEyePhase]   = useState(0);
  const [isEyeHovered, setIsEyeHovered]           = useState(false);
  const [admins,      setAdmins]                  = useState<Member[]>([]);
  const [miniAdmins,  setMiniAdmins]              = useState<Member[]>([]);
  const [messageModal, setMessageModal] = useState<{ isOpen: boolean; adminName: string; adminDisplayName: string }>
    ({ isOpen: false, adminName: "", adminDisplayName: "" });
  const { toasts, error, removeToast } = useToast();
  const timeoutRef = useRef<number | null>(null);
  const audioRef   = useRef<HTMLAudioElement | null>(null);
  const currentEye = EYE_PHASES[currentEyePhase];

  useEffect(() => {
    const load = async () => {
      try {
        const dbAdmins = await adminService.getAdmins();
        const active   = dbAdmins.filter(a => a.isActive);
        const aList: Member[] = [], mList: Member[] = [];

        active.forEach(admin => {
          if (admin.username === "reyuk") return;
          const m: Member = {
            name: admin.displayName, realName: admin.realName || undefined,
            role: admin.role === "Founder" ? "Admin" : admin.role === "Admin" ? "Admin" : "Mini Admin",
            bio: admin.description || "TRR Team Member",
            image: admin.avatarUrl || `/avatars/admins/${admin.username}.jpg`,
            tag: admin.role === "Founder" ? "Admin" : admin.role,
            nameColor: (admin.role === "Admin" || admin.role === "Founder") ? G.blue : G.violet,
            isSpecial: admin.username === "nikhil" || admin.username === "n1khil",
            githubUrl: admin.githubUrl, twitch: admin.twitchUrl,
          };
          (admin.role === "Admin" || admin.role === "Founder") ? aList.push(m) : mList.push(m);
        });

        const fixedOrder: Record<string, number> = {
          r3ciprocal: 1, godspeed: 0, nikhil: 2, n1khil: 2, machine: 3,
          frost: 4, banner: 5, insanekid: 6,
          havok4evr: 7, havok: 7,
        };
        const sort = (a: Member, b: Member) => {
          const ua = dbAdmins.find(d => d.displayName === a.name)?.username.toLowerCase() || "";
          const ub = dbAdmins.find(d => d.displayName === b.name)?.username.toLowerCase() || "";
          const oa = fixedOrder[ua] ?? 9999, ob = fixedOrder[ub] ?? 9999;
          if (oa !== ob) return oa - ob;
          const da = dbAdmins.find(d => d.displayName === a.name)?.createdAt || "";
          const db2 = dbAdmins.find(d => d.displayName === b.name)?.createdAt || "";
          return new Date(da).getTime() - new Date(db2).getTime();
        };
        aList.sort(sort); mList.sort(sort);
        const EXCLUDED_MINI_ADMINS = ["scripter", "shrijan", "shreejan", "shreejanmishra", "shreejan mishra", "fatty"];
        setAdmins(aList);
        setMiniAdmins(mList.filter(m => {
          const username = dbAdmins.find(d => d.displayName === m.name)?.username.toLowerCase() || "";
          const displayName = m.name.toLowerCase();
          return !EXCLUDED_MINI_ADMINS.includes(username) && !EXCLUDED_MINI_ADMINS.includes(displayName);
        }));
      } catch { error("Failed to load admin data"); }
    };
    load();
    const sub = adminService.subscribeToAdmins(load);
    return () => {
      sub.unsubscribe();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const playSound = (path: string) => {
    if (audioRef.current) { audioRef.current.pause(); audioRef.current.currentTime = 0; }
    const a = new Audio(path);
    a.volume = currentEyePhase >= 3 ? 0.5 : 0.8;
    audioRef.current = a;
    a.play().catch(() => {});
  };

  const handleEyeClick = () => {
    playSound(currentEye.sound);
    setCurrentEyePhase(p => (p + 1) >= EYE_PHASES.length ? 0 : p + 1);
  };

  useEffect(() => {
    if (currentEyePhase === EYE_PHASES.length - 1) {
      timeoutRef.current = window.setTimeout(() => setCurrentEyePhase(0), 30000);
    }
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [currentEyePhase]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const openMsg  = (name: string) => setMessageModal({ isOpen: true, adminName: name.toLowerCase(), adminDisplayName: name });
  const closeMsg = () => setMessageModal({ isOpen: false, adminName: "", adminDisplayName: "" });

  return (
    <>
      <ToastContainer toasts={toasts} onClose={removeToast} />
      <MessageModal isOpen={messageModal.isOpen} onClose={closeMsg}
        adminName={messageModal.adminName} adminDisplayName={messageModal.adminDisplayName} />

      {/* background image */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <img src="/bg2.jpg" alt="" className="w-full h-full object-cover object-center" />
        <div className="absolute inset-0" style={{ background: "rgba(4,3,8,0.55)" }} />
      </div>

      {/* radial overlays */}
      <div className="fixed inset-0 z-0 pointer-events-none" style={{
        background: `
          radial-gradient(ellipse at 20% 10%, rgba(212,168,71,0.04) 0%, transparent 50%),
          radial-gradient(ellipse at 80% 80%, rgba(79,142,247,0.04) 0%, transparent 50%)
        `}} />

      {/* eye hover bloom — full page centered */}
      {isEyeHovered && (
        <div className="fixed inset-0 z-40 pointer-events-none" style={{
          background: `radial-gradient(ellipse 80% 70% at 50% 50%, ${currentEye.glowColor}55 0%, ${currentEye.glowColor}22 30%, transparent 70%)`,
          filter: "blur(40px)", mixBlendMode: "screen" }} />
      )}

      <main className="relative z-10" style={{ paddingTop: 80, minHeight: "calc(100vh - 80px)", display: "flex", flexDirection: "column", overflowX: "hidden" }}>

        {/* ── CAROUSEL ── */}
        {(() => {
          const slides: SlideItem[] = [
            { m: founder, accent: G.gold, accentFaint: G.goldFaint, accentBorder: G.goldBorder, sectionLabel: "Founder", isLarge: true },
            ...admins.map(a => ({ m: a, accent: G.blue, accentFaint: G.blueFaint, accentBorder: G.blueBorder, sectionLabel: "Admin" })),
            ...miniAdmins.map(a => ({ m: a, accent: G.violet, accentFaint: G.violetFaint, accentBorder: G.violetBorder, sectionLabel: "Mini Admin" })),
          ];
          return (
            <Carousel
              slides={slides}
              currentEyePhase={currentEyePhase}
              onEyeClick={handleEyeClick}
              onEyeHover={() => setIsEyeHovered(true)}
              onEyeLeave={() => setIsEyeHovered(false)}
              onMessageClick={openMsg}
            />
          );
        })()}

      </main>

      <style>{`
        @keyframes adminFadeIn {
          from { opacity: 0; transform: translateY(24px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0)    scale(1); }
        }
        @keyframes eyeSpin  { to { transform: rotate(360deg); } }
        @keyframes eyePulse {
          0%,100% { filter: drop-shadow(0 0 12px currentColor); }
          50%     { filter: drop-shadow(0 0 24px currentColor) brightness(1.4); }
        }
        @keyframes discordWiggle {
          0%   { transform: rotate(0deg)   scale(1);   }
          25%  { transform: rotate(-14deg) scale(1.15); }
          60%  { transform: rotate(10deg)  scale(1.15); }
          100% { transform: rotate(0deg)   scale(1);   }
        }
        @keyframes slideOutLeft  { from { opacity:1; transform:translateX(0);     } to { opacity:0; transform:translateX(-60px);  } }
        @keyframes slideOutRight { from { opacity:1; transform:translateX(0);     } to { opacity:0; transform:translateX(60px);   } }
        @keyframes slideInRight  { from { opacity:0; transform:translateX(60px);  } to { opacity:1; transform:translateX(0);      } }
        @keyframes slideInLeft   { from { opacity:0; transform:translateX(-60px); } to { opacity:1; transform:translateX(0);      } }
      `}</style>
    </>
  );
}