// src/pages/Players/CardBack.tsx
import { motion, useReducedMotion } from "framer-motion";

// Same chamfered corners as the front of the player card (cut top-left and bottom-right).
const CHAMFER =
  "polygon(var(--cut) 0, 100% 0, 100% calc(100% - var(--cut)), calc(100% - var(--cut)) 100%, 0 100%, 0 var(--cut))";

/**
 * The back of a player card, built from the navbar logo: dark glass, a fine gold lattice, the Roshan
 * icon with the same orange-to-magenta glow the navbar gives it on hover, and the TRR wordmark.
 * It fills whatever box it is put in. Sizes use container units (cqw), so it scales with the card.
 */
export default function CardBack({ className = "" }: { className?: string }) {
  const reduceMotion = useReducedMotion();

  return (
    <div
      aria-hidden
      className={`relative w-full h-full ${className}`}
      style={{
        containerType: "inline-size",
        ["--cut" as string]: "16px",
        clipPath: CHAMFER,
        // gold rim
        background: "linear-gradient(145deg, #fde68a, #b8741a 38%, #4a2f0c 62%, #f6c453)",
      }}
    >
      <div
        className="absolute inset-0.5 overflow-hidden"
        style={{ ["--cut" as string]: "15px", clipPath: CHAMFER, background: "#07080d" }}
      >
        {/* fine gold lattice */}
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              "repeating-linear-gradient(45deg, rgba(251,191,36,.10) 0 1px, transparent 1px 12px)," +
              "repeating-linear-gradient(-45deg, rgba(251,191,36,.10) 0 1px, transparent 1px 12px)",
          }}
        />
        {/* lattice fades out behind the logo */}
        <div
          className="absolute inset-0"
          style={{ background: "radial-gradient(circle at 50% 46%, rgba(7,8,13,.94) 0 24%, rgba(7,8,13,0) 66%)" }}
        />
        {/* the navbar's logo glow: orange into magenta */}
        <motion.div
          className="absolute inset-0"
          style={{ background: "radial-gradient(circle at 50% 46%, rgba(209,101,0,.5), rgba(175,29,93,.22) 42%, transparent 68%)" }}
          animate={reduceMotion ? undefined : { opacity: [0.65, 1, 0.65] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
        />
        {/* thin inner frame */}
        <div className="absolute inset-[9px] border border-amber-300/25" />

        <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ gap: "3.5cqw" }}>
          <span
            className="font-bold uppercase text-amber-300 whitespace-nowrap"
            style={{ fontSize: "6.2cqw", letterSpacing: "0.34em", marginRight: "-0.34em", textShadow: "0 0 10px rgba(251,191,36,.4)" }}
          >
            TRR Esports
          </span>

          <img
            src="/assets/roshanIcon.png"
            alt=""
            draggable={false}
            className="object-contain select-none"
            style={{ width: "56cqw", height: "56cqw", filter: "drop-shadow(0 0 3.5cqw rgba(209,101,0,.75))" }}
          />

          {/* divider with a small diamond */}
          <div className="flex items-center" style={{ gap: "2cqw", width: "50cqw" }}>
            <span className="h-px flex-1 bg-linear-to-r from-transparent to-amber-300/60" />
            <span className="rotate-45 bg-amber-300" style={{ width: "1.8cqw", height: "1.8cqw" }} />
            <span className="h-px flex-1 bg-linear-to-l from-transparent to-amber-300/60" />
          </div>

          <span className="font-extrabold tracking-tight text-white whitespace-nowrap" style={{ fontSize: "7.6cqw" }}>
            The Roshan Rumble
          </span>
        </div>
      </div>
    </div>
  );
}