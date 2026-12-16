// src/pages/Players/PlayerSummaryCard.tsx
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";

interface PlayerSummaryCardProps {
  id: string;
  nickname: string;
  avatarUrl?: string;
  seasonBadges?: string[] | number[];
  hasWonCup?: boolean;
  cupSeason?: number;
  cupRank?: "gold" | "silver" | "bronze";
  cupTooltip?: string;
  roles?: { iconSrc?: string; label: string }[];
  currentMedalId?: string;
  currentMedalLabel?: string;
  currentMMR?: number;

  // ── Optional extras (the card looks exactly as before without them) ──
  /** "md" is the original size. */
  size?: "sm" | "md" | "lg";
  /** Where a click goes. Leave out for the player's profile; pass null for a card that is not a link. */
  to?: string | null;
  onClick?: () => void;
  /** Glowing outline, e.g. the player on the block. */
  highlight?: boolean;
  /** Greyed out, e.g. already sold. */
  dim?: boolean;
  /** Colour of the frame as "r,g,b". Default is the original ice blue. */
  accent?: string;
  /** Colour of the nickname. */
  nameColor?: string;
  /** Small label in the top-left corner of the portrait. */
  tag?: ReactNode;
  /** A light sweep across the card every few seconds. */
  shine?: boolean;
}

function getInitials(name: string): string {
  if (!name) return "??";
  const words = name.trim().split(" ");
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function getColorFromName(name: string): string {
  const colors = [
    "from-blue-500 to-indigo-600",
    "from-purple-500 to-violet-600",
    "from-pink-500 to-rose-600",
    "from-red-500 to-orange-600",
    "from-amber-500 to-yellow-600",
    "from-green-500 to-emerald-600",
    "from-teal-500 to-cyan-600",
    "from-sky-500 to-blue-600",
    "from-indigo-500 to-purple-600",
    "from-fuchsia-500 to-pink-600",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

const cupColors: Record<string, { color: string; icon: string }> = {
  gold:   { color: "#facc15", icon: "🏆" },
  silver: { color: "#cbd5e1", icon: "🥈" },
  bronze: { color: "#fb923c", icon: "🥉" },
};

const SIZES = {
  sm: { cut: 10, ratio: "100%", name: "text-[11px]", pad: "px-2 pt-1 pb-1.5", roleIcon: "w-3 h-3", medal: "w-3.5 h-3.5", mmr: "text-[9px]", fallback: "text-2xl", cup: "w-4 h-4 text-[10px]" },
  md: { cut: 14, ratio: "105%", name: "text-[13px]", pad: "px-2.5 pt-1.5 pb-2.5", roleIcon: "w-3.5 h-3.5", medal: "w-4 h-4", mmr: "text-[10px]", fallback: "text-3xl", cup: "w-5 h-5 text-xs" },
  lg: { cut: 18, ratio: "108%", name: "text-lg", pad: "px-3.5 pt-2 pb-3.5", roleIcon: "w-5 h-5", medal: "w-7 h-7", mmr: "text-sm", fallback: "text-5xl", cup: "w-7 h-7 text-base" },
};

export default function PlayerSummaryCard({
  id,
  nickname,
  avatarUrl,
  hasWonCup,
  cupRank,
  roles,
  currentMedalId,
  currentMMR,
  size = "md",
  to,
  onClick,
  highlight = false,
  dim = false,
  accent = "126,200,245",
  nameColor = "#c0e8ff",
  tag,
  shine = false,
}: PlayerSummaryCardProps) {
  const [imageError, setImageError] = useState(false);
  const showFallback = !avatarUrl || imageError;
  const cup = hasWonCup && cupRank ? cupColors[cupRank] : null;
  const displayRoles = (roles || []).filter((r) => r && r.label).slice(0, 2);
  const S = SIZES[size];
  const a = (o: number) => `rgba(${accent},${o})`;
  const interactive = to !== null || !!onClick;

  // Diagonal corner cut (top-left & bottom-right)
  const CLIP = `polygon(${S.cut}px 0%, 100% 0%, 100% calc(100% - ${S.cut}px), calc(100% - ${S.cut}px) 100%, 0% 100%, 0% ${S.cut}px)`;

  const card = (
    <motion.div
      whileHover={interactive ? { y: -5, scale: 1.03 } : undefined}
      whileTap={interactive ? { scale: 0.97 } : undefined}
      transition={{ duration: 0.18, ease: "easeOut" }}
      className={`relative flex flex-col items-center ${interactive ? "cursor-pointer" : ""}`}
      style={{ clipPath: CLIP }}
    >
      {/* ── Border layer (sits behind everything) ── */}
      <div
        className="absolute inset-0 z-0"
        style={{
          clipPath: CLIP,
          background: `linear-gradient(135deg, ${a(highlight ? 0.95 : 0.45)} 0%, ${a(highlight ? 0.35 : 0.12)} 50%, ${a(highlight ? 0.8 : 0.3)} 100%)`,
        }}
      />

      {/* ── Card body ── */}
      <div
        className="relative z-10 w-full flex flex-col items-center overflow-hidden"
        style={{
          clipPath: CLIP,
          background: "linear-gradient(160deg, rgba(6,14,28,0.96) 0%, rgba(4,10,22,0.98) 100%)",
          margin: "1px",
        }}
      >
        {/* Top accent bar */}
        <div
          className="absolute top-0 left-0 right-0 h-0.5 z-20"
          style={{ background: `linear-gradient(90deg, transparent, ${a(0.8)}, transparent)` }}
        />

        {/* Tag (top-left of the portrait) */}
        {tag && <div className="absolute top-2 z-30" style={{ left: S.cut + 2 }}>{tag}</div>}

        {/* Cup badge */}
        {cup && (
          <div
            className={`absolute top-2 right-2 z-30 rounded-full flex items-center justify-center ${S.cup}`}
            style={{
              background: "rgba(0,0,0,0.7)",
              border: `1px solid ${cup.color}`,
              boxShadow: `0 0 8px ${cup.color}55`,
            }}
            title={`${cupRank} cup winner`}
          >
            {cup.icon}
          </div>
        )}

        {/* Avatar */}
        <div className="w-full relative" style={{ paddingTop: S.ratio }}>
          <div className="absolute inset-0">
            {showFallback ? (
              <div className={`w-full h-full bg-linear-to-br ${getColorFromName(nickname)} flex items-center justify-center`}>
                <span className={`font-black text-white drop-shadow-lg ${S.fallback}`}>{getInitials(nickname)}</span>
              </div>
            ) : (
              <>
                <img
                  src={avatarUrl}
                  alt={nickname}
                  className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-500"
                  loading="lazy"
                  onError={() => setImageError(true)}
                />
                {/* Bottom fade */}
                <div className="absolute inset-x-0 bottom-0 h-2/5"
                  style={{ background: "linear-gradient(to top, rgba(4,10,22,1) 0%, rgba(4,10,22,0.5) 60%, transparent 100%)" }} />
              </>
            )}
          </div>
        </div>

        {/* Info bar */}
        <div className={`w-full flex flex-col gap-1 ${S.pad}`}>
          {/* Nickname */}
          <h3
            className={`${S.name} font-bold text-center truncate w-full leading-tight tracking-wide`}
            style={{ color: nameColor }}
          >
            {nickname}
          </h3>

          {/* Roles + MMR */}
          <div className="flex items-center justify-between w-full px-0.5">
            <div className="flex items-center gap-1">
              {displayRoles.map((role, i) =>
                role.iconSrc ? (
                  <img key={i} src={role.iconSrc} alt={role.label} title={role.label}
                    className={`${S.roleIcon} object-contain opacity-70 group-hover:opacity-100 transition-opacity`} />
                ) : (
                  <span key={i} className="text-[8px] font-bold tracking-wider" style={{ color: a(0.6) }}>
                    {role.label.slice(0, 3).toUpperCase()}
                  </span>
                )
              )}
            </div>
            <div className="flex items-center gap-1">
              {currentMedalId && (
                <img src={`/medals/${currentMedalId}.png`} alt="medal"
                  className={`${S.medal} object-contain`}
                  onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
              )}
              {currentMMR ? (
                <span className={`${S.mmr} font-bold`} style={{ color: a(0.75) }}>
                  {currentMMR >= 1000 ? `${(currentMMR / 1000).toFixed(1)}k` : currentMMR}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Hover inner glow */}
        <div
          className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
          style={{ background: `radial-gradient(ellipse at 50% 30%, ${a(0.06)} 0%, transparent 70%)` }}
        />

        {/* Light sweep */}
        {shine && (
          <motion.span
            aria-hidden
            className="absolute top-0 bottom-0 w-1/3 z-20 pointer-events-none"
            style={{ background: "linear-gradient(100deg, transparent, rgba(255,255,255,.2), transparent)", skewX: -18 }}
            initial={{ x: "-130%" }}
            animate={{ x: "430%" }}
            transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 3.2, ease: "easeInOut" }}
          />
        )}
      </div>

      {/* Corner cut accent dots */}
      <div className="absolute top-0 left-0 z-30 pointer-events-none"
        style={{ width: S.cut, height: S.cut, borderTop: `2px solid ${a(0.7)}`, borderLeft: `2px solid ${a(0.7)}` }} />
      <div className="absolute bottom-0 right-0 z-30 pointer-events-none"
        style={{ width: S.cut, height: S.cut, borderBottom: `2px solid ${a(0.7)}`, borderRight: `2px solid ${a(0.7)}` }} />
    </motion.div>
  );

  // The glow sits outside the clipped card, so it follows the cut corners
  const framed = (
    <div
      style={{
        filter: [
          highlight ? `drop-shadow(0 0 10px ${a(0.55)}) drop-shadow(0 0 24px ${a(0.3)})` : "",
          dim ? "grayscale(0.8)" : "",
        ].filter(Boolean).join(" ") || undefined,
        opacity: dim ? 0.55 : 1,
      }}
    >
      {card}
    </div>
  );

  if (to === null) {
    return <div onClick={onClick} className="group block w-full">{framed}</div>;
  }
  return <Link to={to ?? `/players/${id}`} onClick={onClick} className="group block w-full">{framed}</Link>;
}