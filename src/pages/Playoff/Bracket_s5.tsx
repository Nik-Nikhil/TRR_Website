// Bracket_s5.tsx — Season 5 double-elimination bracket
import { useMemo, useRef, useLayoutEffect, useState, useEffect } from "react"
import { createPortal } from "react-dom"
import { motion, AnimatePresence } from "framer-motion"
import useBracketFit from "../../components/bracket/useBracketFit"
import BRACKET_THEME from "../../components/bracket/theme"

/* ===================== TYPES ===================== */
type Team = { id: string; name: string; color: string }

type GameDetail = {
  game: number; duration: string; winner: string
  radiant: string; dire: string
  radiantScore: number; direScore: number
  radiantHeroes?: string[]; direHeroes?: string[]
  dotabuffUrl?: string
}

type Match = {
  id: string; teams?: string[]; winner?: string
  from?: string[]; dqTeamId?: string; games?: GameDetail[]
  note?: string
}

type Round = { id: string; label: string; matches: Match[] }

export type BracketData5 = {
  season: number; type: string
  teams: Team[]
  upper: { rounds: Round[] }
  lower: { rounds: Round[] }
  grandFinal: Match
}

/* ===================== LAYOUT CONSTANTS ===================== */
const GOLD   = "#f5c542"
const CARD_W = 180
const CARD_H = 68
const COL_GAP = 32
const STACK  = CARD_H + 14
const LABEL_H = 18
const SILVER = "#5a6880"

/* ===================== HELPERS ===================== */
const teamById = (teams: Team[] | undefined, id?: string | null) =>
  teams?.find(t => t.id === id) ?? null

const slotKey = (matchId: string, slotIndex: number) => `${matchId}::slot::${slotIndex}`

const UB_FLAT_ROUNDS_S5 = new Set([0, 1, 2, 3])

/* ===================== POSITION REGISTRY ===================== */
type Pos = { x: number; y: number; lx: number }

function useNodePositions(scale: number) {
  const map = useRef(new Map<string, HTMLElement>())
  const [pos, setPos] = useState<Record<string, Pos>>({})

  useLayoutEffect(() => {
    const calc = () => {
      const root = document.querySelector(".bracket-root-s5")
      if (!root) return
      const rr = root.getBoundingClientRect()
      const next: Record<string, Pos> = {}
      map.current.forEach((el, id) => {
        const r = el.getBoundingClientRect()
        next[id] = {
          x:  (r.left - rr.left + r.width) / scale,
          lx: (r.left - rr.left) / scale,
          y:  (r.top  - rr.top  + r.height / 2) / scale,
        }
      })
      setPos(next)
    }
    calc()
    const raf = requestAnimationFrame(() => requestAnimationFrame(calc))
    const t1 = window.setTimeout(calc, 50)
    const t2 = window.setTimeout(calc, 150)
    const t3 = window.setTimeout(calc, 300)
    const t4 = window.setTimeout(calc, 500)
    document.fonts?.ready?.then(calc).catch(() => {})
    window.addEventListener("resize", calc)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(t1); window.clearTimeout(t2)
      window.clearTimeout(t3); window.clearTimeout(t4)
      window.removeEventListener("resize", calc)
    }
  }, [scale])

  return {
    pos,
    register: (id: string, el: HTMLElement | null) =>
      el ? map.current.set(id, el) : map.current.delete(id),
  }
}

/* ===================== HERO IMAGE HELPER ===================== */
function getHeroImageUrl(heroName: string): string {
  const nameMap: Record<string, string> = {
    "Anti-Mage": "antimage", "Axe": "axe", "Bane": "bane", "Bloodseeker": "bloodseeker",
    "Crystal Maiden": "crystal_maiden", "Drow Ranger": "drow_ranger", "Earthshaker": "earthshaker",
    "Juggernaut": "juggernaut", "Mirana": "mirana", "Morphling": "morphling",
    "Shadow Fiend": "nevermore", "Phantom Lancer": "phantom_lancer", "Puck": "puck",
    "Pudge": "pudge", "Razor": "razor", "Sand King": "sand_king", "Storm Spirit": "storm_spirit",
    "Sven": "sven", "Tiny": "tiny", "Vengeful Spirit": "vengefulspirit",
    "Windranger": "windrunner", "Zeus": "zuus", "Kunkka": "kunkka", "Lina": "lina",
    "Lion": "lion", "Shadow Shaman": "shadow_shaman", "Tidehunter": "tidehunter",
    "Witch Doctor": "witch_doctor", "Lich": "lich", "Riki": "riki",
    "Enigma": "enigma", "Tinker": "tinker", "Sniper": "sniper", "Necrophos": "necrolyte",
    "Warlock": "warlock", "Beastmaster": "beastmaster", "Queen of Pain": "queenofpain",
    "Venomancer": "venomancer", "Faceless Void": "faceless_void", "Skeleton King": "skeleton_king",
    "Wraith King": "skeleton_king", "Death Prophet": "death_prophet",
    "Phantom Assassin": "phantom_assassin", "Pugna": "pugna", "Templar Assassin": "templar_assassin",
    "Viper": "viper", "Luna": "luna", "Dragon Knight": "dragon_knight",
    "Dazzle": "dazzle", "Clockwerk": "rattletrap", "Leshrac": "leshrac",
    "Nature's Prophet": "furion", "Lifestealer": "life_stealer", "Dark Seer": "dark_seer",
    "Clinkz": "clinkz", "Omniknight": "omniknight", "Enchantress": "enchantress",
    "Huskar": "huskar", "Night Stalker": "night_stalker", "Nightstalker": "night_stalker",
    "Broodmother": "broodmother", "Bounty Hunter": "bounty_hunter", "Weaver": "weaver",
    "Jakiro": "jakiro", "Batrider": "batrider", "Chen": "chen", "Spectre": "spectre",
    "Ancient Apparition": "ancient_apparition", "Doom": "doom_bringer",
    "Ursa": "ursa", "Spirit Breaker": "spirit_breaker", "Gyrocopter": "gyrocopter",
    "Alchemist": "alchemist", "Invoker": "invoker", "Silencer": "silencer",
    "Outworld Destroyer": "obsidian_destroyer", "Lycan": "lycan", "Brewmaster": "brewmaster",
    "Shadow Demon": "shadow_demon", "Lone Druid": "lone_druid",
    "Chaos Knight": "chaos_knight", "Meepo": "meepo", "Treant Protector": "treant",
    "Ogre Magi": "ogre_magi", "Undying": "undying", "Rubick": "rubick",
    "Disruptor": "disruptor", "Nyx Assassin": "nyx_assassin", "Naga Siren": "naga_siren",
    "Keeper of the Light": "keeper_of_the_light", "Io": "wisp", "Visage": "visage",
    "Slark": "slark", "Medusa": "medusa", "Troll Warlord": "troll_warlord",
    "Centaur Warrunner": "centaur", "Magnus": "magnataur", "Timbersaw": "shredder",
    "Bristleback": "bristleback", "Tusk": "tusk", "Skywrath Mage": "skywrath_mage",
    "Abaddon": "abaddon", "Elder Titan": "elder_titan", "Legion Commander": "legion_commander",
    "Techies": "techies", "Ember Spirit": "ember_spirit", "Earth Spirit": "earth_spirit",
    "Underlord": "abyssal_underlord", "Terrorblade": "terrorblade", "Phoenix": "phoenix",
    "Oracle": "oracle", "Winter Wyvern": "winter_wyvern", "Arc Warden": "arc_warden",
    "Monkey King": "monkey_king", "Dark Willow": "dark_willow", "Pangolier": "pangolier",
    "Grimstroke": "grimstroke", "Hoodwink": "hoodwink", "Void Spirit": "void_spirit",
    "Snapfire": "snapfire", "Mars": "mars", "Dawnbreaker": "dawnbreaker",
    "Marci": "marci", "Primal Beast": "primal_beast", "Muerta": "muerta",
  }
  const key = nameMap[heroName] ?? heroName.toLowerCase().replace(/[' ]/g, "_").replace(/[^a-z0-9_]/g, "")
  return `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/icons/${key}.png`
}

/* ===================== HERO PILL ===================== */
function HeroPill({ name, won }: { name: string; won: boolean }) {
  return (
    <div
      className="inline-flex items-center rounded shrink-0"
      style={{ border: `2px solid ${won ? "#16a34a" : "#dc2626"}`, overflow: "hidden", height: 28, width: 28 }}
      title={name}
    >
      <img src={getHeroImageUrl(name)} alt={name} className="w-full h-full object-cover" style={{ display: "block" }} />
    </div>
  )
}

/* ===================== MATCH INFO TOOLTIP ===================== */
function MatchInfoTooltip({ games, teams }: { games: GameDetail[]; teams: (Team | null)[] }) {
  const [open, setOpen] = useState(false)
  const btnRef = useRef<HTMLButtonElement>(null)
  const [coords, setCoords] = useState({ top: 0, left: 0, openUp: false })

  useEffect(() => {
    if (!open || !btnRef.current) return
    const r = btnRef.current.getBoundingClientRect()
    const popW = Math.min(580, window.innerWidth - 24)
    const popH = Math.min(games.length * 70, window.innerHeight - 24)
    const openUp = r.bottom + popH > window.innerHeight - 12
    const left = Math.max(12, Math.min(r.left - 10, window.innerWidth - popW - 12))
    const top = Math.max(12, Math.min(
      openUp ? r.top - popH - 4 : r.bottom + 4,
      window.innerHeight - popH - 12,
    ))
    setCoords({ top, left, openUp })
  }, [open, games.length])

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (btnRef.current && !btnRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [open])

  const t0 = teams[0]; const t1 = teams[1]

  const popover = (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: coords.openUp ? 4 : -4, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.12 }}
          onMouseDown={e => e.stopPropagation()}
          style={{
            position: "fixed", top: coords.top, left: coords.left,
            width: "min(580px, calc(100vw - 24px))", maxHeight: "calc(100dvh - 24px)",
            background: "#0d1117", border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 8, boxShadow: "0 20px 60px rgba(0,0,0,0.95)",
            zIndex: 99999, pointerEvents: "auto", overflow: "auto",
          }}
        >
          <div>
            {games.map(g => {
              const team0isRadiant = t0?.id === g.radiant
              const team0Score = team0isRadiant ? g.radiantScore : g.direScore
              const team1Score = team0isRadiant ? g.direScore : g.radiantScore
              const t0won = g.winner === t0?.id
              const t1won = g.winner === t1?.id
              const t0heroes = (team0isRadiant ? g.radiantHeroes : g.direHeroes) ?? []
              const t1heroes = (team0isRadiant ? g.direHeroes : g.radiantHeroes) ?? []
              return (
                <div key={g.game} style={{ borderBottom: games.length > 1 ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                  <div className="flex items-center justify-between px-3 py-2"
                    style={{ background: "rgba(255,255,255,0.03)", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                    <span className="text-[9px] text-slate-400 font-bold tracking-wider">GAME {g.game}</span>
                    {g.dotabuffUrl && (
                      <a href={g.dotabuffUrl} target="_blank" rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-[9px] font-semibold hover:opacity-80 transition-opacity"
                        style={{ color: "#6e90b0" }} onClick={e => e.stopPropagation()}>
                        <span>Show Match</span>
                      </a>
                    )}
                  </div>
                  <div className="flex items-center justify-between px-3 pt-2 pb-1" style={{ background: "rgba(255,255,255,0.02)" }}>
                    <div className="flex-1 flex justify-center">
                      <span className="text-[11px] font-bold" style={{ color: t0?.color ?? "#888" }}>{t0?.name ?? "TBD"}</span>
                    </div>
                    <div className="flex items-center gap-2 px-4">
                      <span className="text-[15px] font-black tabular-nums" style={{ color: "#f0ede6" }}>{team0Score}</span>
                      <span className="text-[11px] text-slate-500 font-bold">:</span>
                      <span className="text-[15px] font-black tabular-nums" style={{ color: "#f0ede6" }}>{team1Score}</span>
                    </div>
                    <div className="flex-1 flex justify-center">
                      <span className="text-[11px] font-bold" style={{ color: t1?.color ?? "#888" }}>{t1?.name ?? "TBD"}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-2.5" style={{ background: "rgba(255,255,255,0.02)" }}>
                    <span className="text-[9px] font-black rounded px-1.5 shrink-0"
                      style={{ background: t0won ? "#16a34a" : "#dc2626", color: "#fff", lineHeight: "20px", height: 20, display: "inline-flex", alignItems: "center" }}>
                      {t0won ? "W" : "L"}
                    </span>
                    <div className="shrink-0">
                      <img src={team0isRadiant ? "/Radiant_icon.webp" : "/Dire_icon.webp"} alt="" style={{ width: 18, height: 18, display: "block" }} />
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {t0heroes.map((h, hi) => <HeroPill key={hi} name={h} won={t0won} />)}
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono shrink-0 px-2 mx-auto">{g.duration}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {t1heroes.map((h, hi) => <HeroPill key={hi} name={h} won={t1won} />)}
                    </div>
                    <div className="shrink-0">
                      <img src={team0isRadiant ? "/Dire_icon.webp" : "/Radiant_icon.webp"} alt="" style={{ width: 18, height: 18, display: "block" }} />
                    </div>
                    <span className="text-[9px] font-black rounded px-1.5 shrink-0"
                      style={{ background: t1won ? "#16a34a" : "#dc2626", color: "#fff", lineHeight: "20px", height: 20, display: "inline-flex", alignItems: "center" }}>
                      {t1won ? "W" : "L"}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )

  return (
    <div className="relative" style={{ zIndex: 60 }}>
      <button type="button" ref={btnRef} onClick={e => { e.stopPropagation(); setOpen(v => !v) }}
        aria-label="View match details" aria-expanded={open} title="View match details"
        className="flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-100"
        style={{
          width: 18, height: 18, minWidth: 18,
          background: open ? "rgba(245,197,66,0.32)" : "rgba(239,160,63,0.16)",
          color: open ? GOLD : "#ffdca7",
          border: `1px solid ${open ? "rgba(245,197,66,0.72)" : "rgba(239,160,63,0.62)"}`,
          boxShadow: "0 0 8px rgba(239,160,63,0.24)",
          fontSize: 12, fontWeight: 800, lineHeight: 1,
          flexShrink: 0, cursor: "pointer", touchAction: "manipulation",
        }}>i</button>
      {createPortal(popover, document.body)}
    </div>
  )
}

/* ===================== NOTE BADGE ===================== */
function NoteBadge({ note }: { note: string }) {
  const [open, setOpen] = useState(false)
  const btnRef = useRef<HTMLDivElement>(null)
  const [coords, setCoords] = useState({ top: 0, left: 0, openRight: false })

  useEffect(() => {
    if (!open || !btnRef.current) return
    const r = btnRef.current.getBoundingClientRect()
    const popW = 220
    const openRight = r.left - popW - 8 < 0
    setCoords({
      top: r.top + r.height / 2,
      left: openRight ? r.right + 8 : r.left - popW - 8,
      openRight,
    })
  }, [open])

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (btnRef.current && !btnRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [open])

  const popover = (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }} transition={{ duration: 0.1 }}
          onMouseDown={e => e.stopPropagation()}
          style={{
            position: "fixed", top: coords.top, left: coords.left,
            transform: "translateY(-50%)", width: 220,
            background: "#0d1117", border: "1px solid rgba(251,191,36,0.35)",
            borderRadius: 6, boxShadow: "0 8px 24px rgba(0,0,0,0.85)",
            zIndex: 99999, pointerEvents: "auto", padding: "8px 10px",
          }}
        >
          <p className="text-[9px] font-medium leading-snug" style={{ color: "#f0ede6" }}>
            <span style={{ color: "#fbbf24", fontWeight: 700 }}>⚠ NOTE: </span>{note}
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  )

  return (
    <div style={{ zIndex: 60 }}>
      <div ref={btnRef}
        onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
        onMouseDown={e => { e.preventDefault(); e.stopPropagation(); setOpen(v => !v) }}
        className="flex items-center justify-center rounded-full cursor-default"
        style={{
          width: 15, height: 15,
          background: open ? "rgba(251,191,36,0.25)" : "rgba(251,191,36,0.15)",
          color: "#fbbf24", border: "1px solid rgba(251,191,36,0.45)",
          fontSize: 9, fontWeight: 700, lineHeight: 1,
        }}>!</div>
      {createPortal(popover, document.body)}
    </div>
  )
}

/* ===================== MATCH NODE ===================== */
function MatchNode({
  id, teams, winner, register, isGrandFinal, cardH, visualW, dqTeamId, games, note,
}: {
  id: string; teams: (Team | null)[]; winner?: string; isGrandFinal?: boolean
  cardH: number; visualW: number
  register: (id: string, el: HTMLElement | null) => void
  dqTeamId?: string; games?: GameDetail[]; note?: string
}) {
  const slotH = Math.floor((cardH - 28) / 2)
  const isSingle = teams.length === 1
  const hasGames = (games?.length ?? 0) > 0

  const seriesWins = useMemo(() => {
    const map: Record<string, number> = {}
    games?.forEach(g => { map[g.winner] = (map[g.winner] ?? 0) + 1 })
    return map
  }, [games])

  return (
    <motion.div
      ref={el => register(id, el)}
      initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      whileHover={{ scale: 1.03, y: -1 }}
      className="rounded-md cursor-default relative"
      style={{
        width: visualW, height: cardH,
        background: BRACKET_THEME.nodeBackground,
        border: isGrandFinal ? "1px solid rgba(245,197,66,0.72)" : BRACKET_THEME.nodeBorder,
        boxShadow: isGrandFinal
          ? "0 0 22px rgba(245,197,66,0.24),0 0 8px rgba(245,197,66,0.12),0 4px 12px rgba(0,0,0,0.55)"
          : BRACKET_THEME.nodeShadow,
        overflow: "visible",
      }}
    >
      <div className="absolute inset-x-0 top-0 h-1 rounded-t-md" style={{ background: isGrandFinal ? "linear-gradient(90deg,#f6d17b,#b9662e)" : "linear-gradient(90deg,rgba(239,160,63,0.8),rgba(239,160,63,0.08))" }} />
      <div className="flex flex-col h-full" style={{ paddingTop: 6, paddingBottom: 6, gap: 3, paddingLeft: 5, paddingRight: hasGames ? 26 : 5 }}>
        {teams.map((t, i) => {
          const win  = Boolean(t?.id && t.id === winner)
          const isDQ = Boolean(t?.id && t.id === dqTeamId)
          const highlight = win || isSingle
          const lose = winner && !win
          const score = hasGames ? (seriesWins[t?.id ?? ""] ?? 0) : null

          const teamColor = isDQ ? "#ef4444" : t?.color ?? "#64748b"
          const teamMark = (t?.name ?? "TBD").trim().slice(0, 2).toUpperCase()
          return (
            <div key={i} ref={el => register(slotKey(id, i), el)}
              className="flex items-center gap-1 px-2 rounded-md transition-all"
              style={{
                flex: 1, height: slotH,
                background: isDQ ? "rgba(127,29,29,0.45)"
                  : isGrandFinal && win ? "linear-gradient(90deg,rgba(245,197,66,0.18) 0%,rgba(245,197,66,0.06) 100%)"
                  : highlight ? BRACKET_THEME.rowHighlight : "transparent",
                boxShadow: isDQ ? "inset 0 0 0 1px rgba(255,0,0,0.2)"
                  : isGrandFinal && win ? "inset 0 0 12px rgba(245,197,66,0.15)"
                  : win ? `0 0 8px ${t?.color ?? "#fff"}33` : "none",
              }}
            >
              <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border text-[7px] font-black"
                style={{ color: teamColor, borderColor: `${teamColor}99`, background: `${teamColor}22`, boxShadow: `0 0 8px ${teamColor}22` }}>
                {teamMark}
              </span>
              <span className={`text-sm leading-none flex-1 font-semibold truncate ${isDQ ? "line-through opacity-70" : ""}`}
                style={{
                  color: isDQ ? "#fca5a5"
                    : isGrandFinal && win ? GOLD
                    : isGrandFinal && !!lose ? "#a6b0bd"
                    : highlight ? "#f0ede6" : "#c0cad8",
                  textShadow: isGrandFinal && win ? "0 0 6px rgba(245,197,66,0.6)" : "none",
                }}>{t?.name ?? "TBD"}</span>
              {score !== null && !isDQ && (
                <span className="text-sm leading-none font-bold shrink-0 ml-1 tabular-nums"
                  style={{
                    color: isGrandFinal && win ? "#f5c542" : win ? "#f0ede6" : "#a7b3c2",
                    minWidth: 10, textAlign: "right",
                  }}>{score}</span>
              )}
            </div>
          )
        })}
      </div>
      {(() => {
        const hasHeroData = games?.some(g => (g.radiantHeroes?.length ?? 0) > 0)
        const shouldShowNote = note || (hasGames && !hasHeroData)
        if (shouldShowNote) {
          return (
            <div className="absolute flex items-center justify-center" style={{ right: 4, top: 0, bottom: 0 }}>
              <NoteBadge note={note || "In-game data not found — teams did not use the league ticket."} />
            </div>
          )
        }
        if (hasGames && hasHeroData) {
          return (
            <div className="absolute flex items-center justify-center" style={{ right: 4, top: 0, bottom: 0 }}>
              <MatchInfoTooltip games={games!} teams={teams} />
            </div>
          )
        }
        return null
      })()}
    </motion.div>
  )
}

/* ===================== CONNECTORS ===================== */
type FlowS5 = {
  from: string; to: string; color: string
  spine?: boolean; spineX?: number; spineKey?: string
  fromSpine?: boolean; toGF?: boolean; straight?: boolean; stub?: boolean
}

function ConnectorsS5({ pos, flows }: { pos: Record<string, Pos>; flows: FlowS5[] }) {
  const STEP = COL_GAP / 2

  const incomingMap = useMemo(() => {
    const map = new Map<string, FlowS5[]>()
    flows.forEach(f => { const a = map.get(f.to) ?? []; a.push(f); map.set(f.to, a) })
    return map
  }, [flows])

  const spineExtents = useMemo(() => {
    const extents = new Map<string, { x: number; minY: number; maxY: number }>()
    const expand = (key: string, x: number, y: number) => {
      const cur = extents.get(key)
      if (!cur) extents.set(key, { x, minY: y, maxY: y })
      else { cur.minY = Math.min(cur.minY, y); cur.maxY = Math.max(cur.maxY, y) }
    }
    flows.forEach(f => {
      if (f.spineX === undefined) return
      const key = f.spineKey ?? String(f.spineX)
      if (f.spine) { const y = pos[f.from]?.y; if (y !== undefined) expand(key, f.spineX, y) }
      if (f.fromSpine) { const y = pos[f.to]?.y; if (y !== undefined) expand(key, f.spineX, y) }
    })
    return extents
  }, [flows, pos])

  return (
    <svg className="absolute inset-0 pointer-events-none" style={{ width: "100%", height: "100%", overflow: "visible", filter: "drop-shadow(0 0 2px rgba(239,160,63,0.45))" }}>
      {Array.from(spineExtents.entries()).map(([key, { x, minY, maxY }]) => (
        <path key={`spine-${key}`} d={`M ${x} ${minY} L ${x} ${maxY}`}
          fill="none" stroke={SILVER} strokeWidth={2.5} strokeLinecap="round" opacity={0.7} />
      ))}
      {flows.map((f, i) => {
        const a = pos[f.from], b = pos[f.to]
        if (!a) return null
        if (f.spine && f.spineX !== undefined) {
          const stopX = f.spineX - 2
          if (a.x >= stopX) return null
          return <path key={i} d={`M ${a.x} ${a.y} L ${stopX} ${a.y}`}
            fill="none" stroke={f.color} strokeWidth={1.8} strokeLinecap="round" opacity={0.85} />
        }
        if (f.fromSpine && f.spineX !== undefined && b) {
          const startX = f.spineX + 2
          if (b.lx <= startX) return null
          return <path key={i} d={`M ${startX} ${b.y} L ${b.lx} ${b.y}`}
            fill="none" stroke={f.color} strokeWidth={1.8} strokeLinecap="round" opacity={0.85} />
        }
        if (f.stub && b) {
          return <path key={i} d={`M ${b.lx - 14} ${b.y} L ${b.lx} ${b.y}`}
            fill="none" stroke={f.color} strokeWidth={1.8} strokeLinecap="round" opacity={0.85} />
        }
        if (!b) return null
        if (f.toGF) {
          const midX = a.x + STEP
          return (
            <g key={i}>
              <path d={`M ${a.x} ${a.y} L ${midX} ${a.y}`} fill="none" stroke={GOLD} strokeWidth={2} strokeLinecap="round" opacity={0.75} />
              <path d={`M ${midX} ${a.y} L ${midX} ${b.y}`} fill="none" stroke={GOLD} strokeWidth={2} strokeLinecap="round" opacity={0.75} />
              <path d={`M ${midX} ${b.y} L ${b.lx} ${b.y}`} fill="none" stroke={GOLD} strokeWidth={2} strokeLinecap="round" opacity={0.75} />
            </g>
          )
        }
        if (f.straight) {
          const midX = a.x + STEP
          return (
            <g key={i}>
              <path d={`M ${a.x} ${a.y} L ${midX} ${a.y}`} fill="none" stroke={f.color} strokeWidth={1.8} strokeLinecap="round" opacity={0.85} />
              <path d={`M ${midX} ${a.y} L ${midX} ${b.y}`} fill="none" stroke={f.color} strokeWidth={1.8} strokeLinecap="round" opacity={0.85} />
              <path d={`M ${midX} ${b.y} L ${b.lx} ${b.y}`} fill="none" stroke={f.color} strokeWidth={1.8} strokeLinecap="round" opacity={0.85} />
            </g>
          )
        }
        const group = incomingMap.get(f.to) ?? []
        const isMerge = group.filter(g => !g.spine && !g.fromSpine && !g.straight && !g.toGF).length === 2
        if (isMerge) {
          const midX = a.x + STEP
          return (
            <g key={i}>
              <path d={`M ${a.x} ${a.y} L ${midX} ${a.y}`} fill="none" stroke={f.color} strokeWidth={1.8} strokeLinecap="round" opacity={0.85} />
              <path d={`M ${midX} ${a.y} L ${midX} ${b.y}`} fill="none" stroke={f.color} strokeWidth={1.8} strokeLinecap="round" opacity={0.85} />
              {group.indexOf(f) === 0 && (
                <path d={`M ${midX} ${b.y} L ${b.lx} ${b.y}`} fill="none" stroke={SILVER} strokeWidth={2.2} strokeLinecap="round" opacity={0.7} />
              )}
            </g>
          )
        }
        return <path key={i}
          d={`M ${a.x} ${a.y} L ${a.x+STEP} ${a.y} L ${a.x+STEP} ${b.y} L ${b.lx} ${b.y}`}
          fill="none" stroke={f.color} strokeWidth={1.8} strokeLinecap="round" />
      })}
    </svg>
  )
}

/* ===================== MAIN COMPONENT ===================== */
export default function BracketS5({ data }: { data: BracketData5 }) {
  const { viewportRef, frameRef, scale, scrollMode } = useBracketFit()
  const { pos, register } = useNodePositions(scale)

  const ubRounds = data.upper.rounds
  const lbRounds = data.lower.rounds

  const ubMaxMatches = Math.max(...ubRounds.map(r => r.matches.length))
  const lbMaxMatches = Math.max(...lbRounds.map(r => r.matches.length))

  const COL_STRIDE = CARD_W + COL_GAP

  const LB_FLAT_ROUNDS = useMemo(() => new Set(lbRounds.map((_, i) => i)), [lbRounds])

  const U = ubRounds.length  // 4
  const L = lbRounds.length  // 6

  // Map UB columns onto LB grid
  const ubColIndex = (ri: number) => {
    if (ri <= U - 3) return ri
    if (ri === U - 2) return L - 3
    return L - 1
  }

  const colLeft = (ci: number) => 12 + ci * COL_STRIDE
  const ubRoundLeft = (ri: number) => colLeft(ubColIndex(ri))
  const lbRoundLeft = (ri: number) => colLeft(ri)

  const PANEL_W = L * COL_STRIDE + CARD_W + 24
  const UB_PANEL_H = ubMaxMatches * STACK + 72
  const LB_PANEL_H = lbMaxMatches * STACK + 72
  const PANEL_GAP = 26
  const LB_TOP = UB_PANEL_H + PANEL_GAP
  const UB_CONTENT_TOP = 8 + LABEL_H + 16
  const LB_CONTENT_TOP = LB_TOP + LABEL_H + 16

  // Grand final position
  const ubFinalMatch = ubRounds[ubRounds.length - 1]?.matches[0]
  const lbFinalMatch = lbRounds[lbRounds.length - 1]?.matches[0]

  const getMatchAbsY = (rounds: Round[], roundIdx: number, flat: Set<number>, contentTop: number) => {
    const cache = new Map<string, number>()
    const maxM = Math.max(...rounds.map(r => r.matches.length))
    const match = rounds[roundIdx]?.matches[0]
    if (!match) return contentTop
    const matchCount = rounds[roundIdx].matches.length
    const y = flat.has(roundIdx)
      ? ((0 + 0.5) * (maxM / matchCount) - 0.5) * STACK
      : 0
    cache.set(match.id, y)
    return contentTop + y + CARD_H / 2
  }

  const ubFinalAbsY = getMatchAbsY(ubRounds, ubRounds.length - 1, UB_FLAT_ROUNDS_S5, UB_CONTENT_TOP)
  const lbFinalAbsY = getMatchAbsY(lbRounds, lbRounds.length - 1, LB_FLAT_ROUNDS, LB_CONTENT_TOP)

  const GF_CARD_H = Math.round(CARD_H * 1.15)
  const GF_CARD_W = Math.round(CARD_W * 1.15)
  const GF_GAP = 38
  const GF_PANEL_X = PANEL_W + GF_GAP
  const GF_CARD_LEFT = GF_PANEL_X + 16
  const GF_CARD_TOP = Math.round((ubFinalAbsY + lbFinalAbsY) / 2 - GF_CARD_H / 2)
  const GF_PANEL_TOP = GF_CARD_TOP - 26
  const GF_PANEL_H = GF_CARD_H + 52
  const GF_PANEL_W = GF_CARD_W + 32

  const totalBracketsH = LB_TOP + LB_PANEL_H
  const TOTAL_W = GF_PANEL_X + GF_PANEL_W + 20
  const TOTAL_H = Math.max(totalBracketsH, GF_PANEL_TOP + GF_PANEL_H) + 20

  const SPINE_X_R1 = ubRoundLeft(0) + CARD_W + COL_GAP / 2
  const LB_SPINE_X_R1 = lbRoundLeft(0) + CARD_W + COL_GAP / 2

  const flows = useMemo<FlowS5[]>(() => {
    const f: FlowS5[] = []

    const findTargetByTeam = (nextRound: Round, teamId?: string | null) =>
      teamId ? nextRound.matches.find(t => t.teams?.includes(teamId)) : undefined

    // UB flows
    ubRounds.forEach((r, ri) => {
      const nextRound = ubRounds[ri + 1]
      if (!nextRound) return
      const isSpineRound = ri === 0
      r.matches.forEach((m, mi) => {
        const clampedIdx = Math.min(Math.floor(mi / 2), nextRound.matches.length - 1)
        const fallbackTarget = findTargetByTeam(nextRound, m.teams?.[0])
          ?? findTargetByTeam(nextRound, m.teams?.[1])
          ?? nextRound.matches[clampedIdx]
        if (!fallbackTarget) return
        if (isSpineRound) {
          m.teams?.forEach((teamId, ti) => {
            if (m.winner && teamId !== m.winner) return
            const c = teamById(data.teams, teamId)?.color ?? "#666"
            f.push({ from: slotKey(m.id, ti), to: fallbackTarget.id, color: c, spine: true, spineX: SPINE_X_R1, spineKey: "ub-r1" })
          })
        } else {
          const adv = m.winner ?? m.teams?.find(t => t && nextRound.matches.some(nm => nm.teams?.includes(t)))
          const target = findTargetByTeam(nextRound, adv) ?? fallbackTarget
          f.push({ from: m.id, to: target.id, color: teamById(data.teams, adv)?.color ?? "#666" })
        }
      })
    })

    // UB R2 entry connectors:
    // slot 0 (Bull/shadow/KungFuPanda/Sasuke) = pre-seeded group stage winners → short stub
    // slot 1 (Sexy/Dr_Nemesis_X/Helm/LightNing Goku) = R1 winners → connect from spine
    ubRounds[1]?.matches.forEach(m => {
      m.teams?.forEach((teamId, ti) => {
        if (!teamId) return
        const c = teamById(data.teams, teamId)?.color ?? "#666"
        if (ti === 1) {
          // R1 winner in slot 1: comes from the spine
          f.push({ from: slotKey(m.id, ti), to: slotKey(m.id, ti), color: c, fromSpine: true, spineX: SPINE_X_R1, spineKey: "ub-r1" })
        } else {
          // Pre-seeded team in slot 0: short stub only
          f.push({ from: slotKey(m.id, ti), to: slotKey(m.id, ti), color: c, stub: true })
        }
      })
    })

    // LB flows
    lbRounds.forEach((r, ri) => {
      const nextRound = lbRounds[ri + 1]
      if (!nextRound) return
      const isLbSpineRound = ri === 0
      const isLbStraight = ri === 1 || ri === 3
      r.matches.forEach((m, mi) => {
        const clampedIdx = Math.min(Math.floor(mi / 2), nextRound.matches.length - 1)
        const fallbackTarget = findTargetByTeam(nextRound, m.teams?.[0])
          ?? findTargetByTeam(nextRound, m.teams?.[1])
          ?? nextRound.matches[clampedIdx]
          ?? nextRound.matches[0]
        if (!fallbackTarget) return
        if (isLbSpineRound) {
          m.teams?.forEach((teamId, ti) => {
            if (m.winner && teamId !== m.winner) return
            const c = teamById(data.teams, teamId)?.color ?? "#666"
            f.push({ from: slotKey(m.id, ti), to: fallbackTarget.id, color: c, spine: true, spineX: LB_SPINE_X_R1, spineKey: "lb-r1" })
          })
        } else if (isLbStraight) {
          const adv = m.winner ?? m.teams?.[0]
          const target = findTargetByTeam(nextRound, adv) ?? fallbackTarget
          f.push({ from: m.id, to: target.id, color: teamById(data.teams, adv)?.color ?? "#666", straight: true })
        } else {
          const adv = m.winner ?? m.teams?.[0]
          const target = findTargetByTeam(nextRound, adv) ?? fallbackTarget
          f.push({ from: m.id, to: target.id, color: teamById(data.teams, adv)?.color ?? "#666" })
        }
      })
    })

    // LB R2 entry connectors:
    // slot 0 (LightNing Goku/KungFuPanda/Dr_Nemesis_X/Sexy) = UB R1 losers dropping in → short stub
    // slot 1 (Razer/Goku-Shery/S1mple0/Sai) = LB R1 winners → connect from spine
    lbRounds[1]?.matches.forEach(m => {
      m.teams?.forEach((teamId, ti) => {
        if (!teamId) return
        const c = teamById(data.teams, teamId)?.color ?? "#666"
        if (ti === 1) {
          f.push({ from: slotKey(m.id, ti), to: slotKey(m.id, ti), color: c, fromSpine: true, spineX: LB_SPINE_X_R1, spineKey: "lb-r1" })
        } else {
          f.push({ from: slotKey(m.id, ti), to: slotKey(m.id, ti), color: c, stub: true })
        }
      })
    })

    // GF connectors
    if (ubFinalMatch?.winner) {
      const t = teamById(data.teams, ubFinalMatch.winner)
      if (t) f.push({ from: ubFinalMatch.id, to: data.grandFinal.id, color: t.color, toGF: true })
    }
    if (lbFinalMatch?.winner) {
      const t = teamById(data.teams, lbFinalMatch.winner)
      if (t) f.push({ from: lbFinalMatch.id, to: data.grandFinal.id, color: t.color, toGF: true })
    }

    const championMatches = new Set(
      [...ubRounds, ...lbRounds].flatMap(round => round.matches)
        .filter(match => match.winner === data.grandFinal.winner)
        .map(match => match.id),
    )
    return f.map(flow =>
      championMatches.has(flow.from.split("::slot::")[0])
        ? { ...flow, color: GOLD }
        : flow,
    )
  }, [data, ubRounds, lbRounds, ubFinalMatch, lbFinalMatch, SPINE_X_R1, LB_SPINE_X_R1])

  return (
    <div ref={viewportRef} role="region" aria-label="Season 5 playoff bracket"
      tabIndex={scrollMode ? 0 : undefined}
      className={`relative flex flex-1 min-h-0 min-w-0 w-full ${scrollMode ? "items-start justify-start overflow-auto overscroll-contain" : "items-center justify-center overflow-hidden"}`}
      style={{ padding: scrollMode ? "76px 12px 64px" : undefined, boxSizing: "border-box" }}>

      <div ref={frameRef} style={{ position: scrollMode ? "relative" : "absolute",
        left: scrollMode ? "auto" : "50%", top: scrollMode ? "auto" : "50%",
        width: TOTAL_W + 36, maxWidth: "none", flexShrink: 0,
        border: BRACKET_THEME.frameBorder, borderRadius: 16,
        background: BRACKET_THEME.frameBackground, boxShadow: BRACKET_THEME.frameShadow, overflow: "visible",
        transform: scrollMode ? "none" : `translate(-50%, -50%) scale(${scale})`, transformOrigin: "center center" }}>

        <div className="flex items-center justify-center py-3 border-b border-cyan-100/20 px-4"
          style={scrollMode ? { position: "sticky", left: 0, width: "calc(100vw - 48px)", zIndex: 25, background: "rgba(6,14,33,0.98)" } : undefined}>
          <span className="text-base font-black tracking-[0.28em] uppercase"
            style={{ color: BRACKET_THEME.accent, textShadow: `0 0 12px ${BRACKET_THEME.accentGlow}` }}>SEASON-Ⅴ (Playoff)</span>
        </div>

        <div className="mx-4 mt-3 flex items-start gap-2 px-4 py-2.5" style={{
          ...(scrollMode ? { position: "sticky", left: 0, width: "calc(100vw - 72px)", zIndex: 25 } : {}),
          background: "rgba(245,197,66,0.14)", border: "1px solid rgba(245,197,66,0.5)",
          borderRadius: 8, boxShadow: "0 0 14px rgba(245,197,66,0.12)",
        }}>
          <span className="text-[11px] font-black shrink-0" style={{ color: GOLD }}>⚠ SEEDING NOTE</span>
          <p className="text-[11px] leading-relaxed" style={{ color: "#f0ede6" }}>
            4 teams (Bull, shadow, KungFuPanda, Sasuke) were pre-seeded into Upper Bracket Round 2 as group stage winners. <span style={{ color: "#fbbf24" }}>⚠ KungFuPanda (UB R2) and Sasuke (UB Final) were disqualified for smurfing. ⚠ LB Final (BO3) and Grand Final were combined into a single BO5 series.</span>
          </p>
        </div>

        <div className="overflow-visible p-4">
          <div className="bracket-root-s5 relative" style={{ width: TOTAL_W, height: TOTAL_H }}>
            <ConnectorsS5 pos={pos} flows={flows} />

            {/* Upper Bracket Panel */}
            <div style={{ position: "absolute", top: 8, left: 0, width: PANEL_W, height: UB_PANEL_H,
              border: BRACKET_THEME.panelBorder, borderRadius: 10, background: BRACKET_THEME.panelBackground }}>
              <p className="text-sm font-bold text-slate-300 uppercase tracking-widest text-center mt-2">UPPER BRACKET</p>
            </div>

            {ubRounds.map((r, ri) => {
              const maxM = ubMaxMatches
              return (
                <div key={r.id} style={{ position: "absolute", left: ubRoundLeft(ri), top: UB_CONTENT_TOP }}>
                  <p className="text-xs text-center text-slate-300 tracking-wider uppercase mb-1.5" style={{ width: CARD_W }}>{r.label}</p>
                  <div style={{ position: "relative", width: CARD_W, height: maxM * STACK + CARD_H }}>
                    {r.matches.map((m, mi) => {
                      const matchCount = r.matches.length
                      const top = UB_FLAT_ROUNDS_S5.has(ri)
                        ? ((mi + 0.5) * (maxM / matchCount) - 0.5) * STACK
                        : mi * STACK
                      return (
                        <div key={m.id} style={{ position: "absolute", top }}>
                          <MatchNode id={m.id} teams={m.teams?.map(t => teamById(data.teams, t)) ?? [null, null]}
                            winner={m.winner} register={register} cardH={CARD_H} visualW={CARD_W}
                            dqTeamId={m.dqTeamId} games={m.games} note={m.note} />
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}

            {/* Lower Bracket Panel */}
            <div style={{ position: "absolute", top: LB_TOP, left: 0, width: PANEL_W, height: LB_PANEL_H,
              border: BRACKET_THEME.panelBorder, borderRadius: 10, background: BRACKET_THEME.panelBackground }}>
              <p className="text-sm font-bold text-slate-300 uppercase tracking-widest text-center mt-2">LOWER BRACKET</p>
            </div>

            {lbRounds.map((r, ri) => {
              const maxM = lbMaxMatches
              return (
                <div key={r.id} style={{ position: "absolute", left: lbRoundLeft(ri), top: LB_CONTENT_TOP }}>
                  <p className="text-xs text-center text-slate-300 tracking-wider uppercase mb-1.5" style={{ width: CARD_W }}>{r.label}</p>
                  <div style={{ position: "relative", width: CARD_W, height: maxM * STACK + CARD_H }}>
                    {r.matches.map((m, mi) => {
                      const matchCount = r.matches.length
                      const top = LB_FLAT_ROUNDS.has(ri)
                        ? ((mi + 0.5) * (maxM / matchCount) - 0.5) * STACK
                        : mi * STACK
                      return (
                        <div key={m.id} style={{ position: "absolute", top }}>
                          <MatchNode id={m.id} teams={m.teams?.map(t => teamById(data.teams, t)) ?? [null, null]}
                            winner={m.winner} register={register} cardH={CARD_H} visualW={CARD_W}
                            dqTeamId={m.dqTeamId} games={m.games} note={m.note} />
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}

            {/* Grand Final Panel */}
            <div style={{ position: "absolute", top: GF_PANEL_TOP, left: GF_PANEL_X,
              width: GF_PANEL_W, height: GF_PANEL_H,
              border: "1px solid rgba(245,197,66,0.25)", borderRadius: 12,
              background: "rgba(245,197,66,0.012)", boxShadow: "0 0 12px rgba(245,197,66,0.07)" }}>
              <p className="text-sm font-bold text-center uppercase tracking-widest mt-2" style={{ color: GOLD }}>GRAND FINAL (BO5)</p>
              <p className="text-[9px] text-center px-2 mt-1 leading-snug" style={{ color: "rgba(245,197,66,0.6)" }}>LB Final + GF combined</p>
            </div>

            <AnimatePresence>
              <motion.div key="gf"
                initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5, ease: "easeOut" }}
                style={{ position: "absolute", left: GF_CARD_LEFT, top: GF_CARD_TOP, zIndex: 30 }}>
                <div className="absolute rounded-full pointer-events-none" style={{
                  width: GF_CARD_W * 2, height: GF_CARD_W * 2,
                  left: -GF_CARD_W * 0.5, top: -GF_CARD_W * 0.5,
                  background: "radial-gradient(circle,rgba(245,197,66,0.08) 0%,transparent 70%)" }} />
                <MatchNode id={data.grandFinal.id ?? "GF"} isGrandFinal
                  teams={data.grandFinal.teams?.map(t => teamById(data.teams, t)) ?? [null, null]}
                  winner={data.grandFinal.winner} register={register}
                  cardH={GF_CARD_H} visualW={GF_CARD_W}
                  games={data.grandFinal.games} />
              </motion.div>
            </AnimatePresence>

          </div>
        </div>
      </div>
    </div>
  )
}
