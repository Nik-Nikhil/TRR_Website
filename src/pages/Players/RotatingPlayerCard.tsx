// src/pages/Players/RotatingPlayerCard.tsx
import { motion, useReducedMotion } from "framer-motion";
import PlayerSummaryCard from "./PlayerSummaryCard";
import CardBack from "./CardBack";
import type { Player } from "../../data/players";

interface RotatingPlayerCardProps {
  player: Player;
  index: number;
}

/**
 * The card turns over like a real one: the TRR card back swings away and the player's face
 * comes round (and the other way when it leaves). `index` staggers neighbouring cards.
 */
export default function RotatingPlayerCard({ player, index }: RotatingPlayerCardProps) {
  const reduceMotion = useReducedMotion();

  const card = (
    <PlayerSummaryCard
      id={player.id}
      nickname={player.nickname}
      avatarUrl={player.avatarUrl}
      seasonBadges={player.seasonBadges}
      hasWonCup={player.hasWonCup}
      cupRank={player.cupRank}
      cupTooltip={player.cupTooltip}
      roles={player.roles}
      currentMedalId={player.currentMedalId}
      currentMedalLabel={player.currentMedalLabel}
      currentMMR={player.currentMMR}
    />
  );

  if (reduceMotion) {
    return (
      <motion.div className="w-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
        {card}
      </motion.div>
    );
  }

  return (
    <div className="w-full" style={{ perspective: 900 }}>
      <motion.div
        className="relative w-full"
        style={{ transformStyle: "preserve-3d" }}
        initial={{ rotateY: 180 }}
        animate={{ rotateY: 0, transition: { duration: 0.6, delay: index * 0.06, ease: [0.2, 0.7, 0.2, 1] } }}
        exit={{ rotateY: -180, transition: { duration: 0.35, ease: "easeIn" } }}
      >
        {/* front: sets the size of the card */}
        <div style={{ backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}>{card}</div>
        {/* back: fills the same box */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ transform: "rotateY(180deg)", backfaceVisibility: "hidden", WebkitBackfaceVisibility: "hidden" }}
        >
          <CardBack />
        </div>
      </motion.div>
    </div>
  );
}