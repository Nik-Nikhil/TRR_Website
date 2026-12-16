// Bracket_s3.tsx — Season 3 double-elimination bracket
// Layout is calculated from the available space, so text is never scaled down.
// If the screen is too small, the bracket scrolls instead of shrinking.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react"
import { createPortal } from "react-dom"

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

export type BracketData3 = {
  season: number; type: string
  teams: Team[]
  upper: { rounds: Round[] }
  lower: { rounds: Round[] }
  grandFinal: Match
}

type View = "full" | "upper" | "lower"
type Box = { match: Match; x: number; y: number; w: number; h: number; final?: boolean }
type Line = { key: string; d: string; teamId?: string; gold?: boolean }

/* ===================== LAYOUT ===================== */
const PAD = 16
const HEAD = 52          // section title + round labels
const SECTION_GAP = 14
const MIN_CARD_W = 200
const MAX_CARD_W = 290
const MIN_ROW = 50       // smallest height per match, keeps text at 14px+
const MAX_ROW = 82

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const elbow = (a: Box, b: Box, midX: number) =>
  `M ${a.x + a.w} ${a.y + a.h / 2} H ${midX} V ${b.y + b.h / 2} H ${b.x}`

function buildLayout(data: BracketData3, view: View, width: number, height: number) {
  const ub = data.upper.rounds
  const lb = data.lower.rounds
  const showUb = view !== "lower"
  const showLb = view !== "upper"
  const full = view === "full"
  const L = lb.length
  const U = ub.length

  // In the full view, the last two upper rounds line up with the later lower rounds.
  const ubCol = (ri: number) => (!full ? ri : ri <= U - 3 ? ri : ri === U - 2 ? L - 3 : L - 1)

  const cols = full ? L + 1 : view === "upper" ? U : L
  const gap = clamp(width * 0.018, 28, 56)
  const cardW = clamp((width - PAD * 2 - gap * (cols - 1)) / cols, MIN_CARD_W, MAX_CARD_W)

  const ubRows = showUb ? Math.max(...ub.map(r => r.matches.length)) : 0
  const lbRows = showLb ? Math.max(...lb.map(r => r.matches.length)) : 0
  const sections = Number(showUb) + Number(showLb)
  const fixed = sections * HEAD + (sections - 1) * SECTION_GAP + PAD
  const row = clamp((height - fixed) / (ubRows + lbRows), MIN_ROW, MAX_ROW)
  const cardH = Math.min(row - 6, 68)

  const contentW = cols * cardW + (cols - 1) * gap
  const stageW = Math.max(width, contentW + PAD * 2)
  const offsetX = (stageW - contentW) / 2
  const colX = (c: number) => offsetX + c * (cardW + gap)

  const contentH = fixed + (ubRows + lbRows) * row
  const stageH = Math.max(height, contentH)
  const offsetY = (stageH - contentH) / 2

  const boxes: Box[] = []
  const lines: Line[] = []
  const labels: { key: string; text: string; x: number; y: number }[] = []
  const titles: { key: string; text: string; hint?: string; y: number }[] = []

  const placeSection = (
    key: string, title: string, hint: string | undefined,
    rounds: Round[], rows: number, top: number,
    colOf: (ri: number) => number, pooled: number[],
  ) => {
    titles.push({ key, text: title, hint, y: top })
    const placed = rounds.map((r, ri) => {
      const x = colX(colOf(ri))
      labels.push({ key: `${key}-${r.id}`, text: r.label, x, y: top + 28 })
      return r.matches.map((match, mi): Box => {
        const centre = (mi + 0.5) * (rows / r.matches.length) * row
        const box = { match, x, y: top + HEAD + centre - cardH / 2, w: cardW, h: cardH }
        boxes.push(box)
        return box
      })
    })

    placed.forEach((from, ri) => {
      const to = placed[ri + 1]
      if (!to) return
      const isPooled = pooled.includes(ri)

      if (isPooled) {
        // Neutral shared rail: winners are paired by completion order.
        const busX = from[0].x + cardW + gap / 2
        const ys = [...from, ...to].map(b => b.y + b.h / 2)
        lines.push({ key: `${key}-bus-${ri}`, d: `M ${busX} ${Math.min(...ys)} V ${Math.max(...ys)}` })
        from.forEach(b => lines.push({ key: `${key}-out-${b.match.id}`, d: `M ${b.x + b.w} ${b.y + b.h / 2} H ${busX}` }))
        to.forEach(b => lines.push({ key: `${key}-in-${b.match.id}`, d: `M ${busX} ${b.y + b.h / 2} H ${b.x}` }))
      }

      from.forEach((a, mi) => {
        const winner = a.match.winner
        const b =
          (winner ? to.find(t => t.match.teams?.includes(winner)) : undefined) ??
          to.find(t => t.match.from?.includes(a.match.id)) ??
          (isPooled ? undefined : to[Math.min(Math.floor(mi / (from.length / to.length)), to.length - 1)])
        if (!b) return
        const midX = isPooled ? a.x + cardW + gap / 2 : b.x - gap / 2
        // Pooled routes are only drawn when that team is highlighted.
        if (isPooled && !winner) return
        lines.push({ key: `${key}-${a.match.id}-${b.match.id}`, d: elbow(a, b, midX), teamId: winner })
      })
    })
    return placed
  }

  let top = offsetY
  let ubPlaced: Box[][] = []
  let lbPlaced: Box[][] = []
  if (showUb) {
    ubPlaced = placeSection("ub", "UPPER BRACKET · BO1",
      "Rounds 2 and 3 are paired by which series finished first, not by bracket position.",
      ub, ubRows, top, ubCol, [0, 1])
    top += HEAD + ubRows * row + SECTION_GAP
  }
  if (showLb) {
    lbPlaced = placeSection("lb", "LOWER BRACKET · BO1", undefined, lb, lbRows, top, ri => ri, [])
  }

  if (full) {
    const ubFinal = ubPlaced[ubPlaced.length - 1][0]
    const lbFinal = lbPlaced[lbPlaced.length - 1][0]
    const h = cardH + 10
    const gf: Box = {
      match: data.grandFinal, x: colX(L), w: cardW, h, final: true,
      y: (ubFinal.y + lbFinal.y + cardH - h) / 2,
    }
    boxes.push(gf)
    labels.push({ key: "gf", text: "GRAND FINAL · BO3", x: gf.x, y: gf.y - 26 })
    ;[ubFinal, lbFinal].forEach(a => {
      lines.push({ key: `gf-${a.match.id}`, d: elbow(a, gf, gf.x - gap / 2), teamId: a.match.winner, gold: true })
    })
  }

  return { boxes, lines, labels, titles, stageW, stageH, cardW, offsetX }
}

/* ===================== HERO IMAGES ===================== */
const HERO_KEYS: Record<string, string> = {
  "Anti-Mage": "antimage", "Shadow Fiend": "nevermore", "Vengeful Spirit": "vengefulspirit",
  "Windranger": "windrunner", "Zeus": "zuus", "Necrophos": "necrolyte", "Queen of Pain": "queenofpain",
  "Wraith King": "skeleton_king", "Clockwerk": "rattletrap", "Nature's Prophet": "furion",
  "Lifestealer": "life_stealer", "Nightstalker": "night_stalker", "Doom": "doom_bringer",
  "Outworld Destroyer": "obsidian_destroyer", "Outworld Destryoyer": "obsidian_destroyer",
  "Brew Master": "brewmaster", "Treant Protector": "treant", "Io": "wisp",
  "Centaur Warrunner": "centaur", "Magnus": "magnataur", "Timbersaw": "shredder",
  "Underlord": "abyssal_underlord",
}

const heroImage = (name: string) => {
  const key = HERO_KEYS[name] ?? name.toLowerCase().replace(/[' ]/g, "_").replace(/[^a-z0-9_]/g, "")
  return `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/icons/${key}.png`
}

/* ===================== STYLES ===================== */
const CSS = `
.s3{position:relative;display:flex;flex-direction:column;flex:1;min-height:0;min-width:0;width:100%;
  background:#0b111c;border:1px solid #26344a;border-radius:14px;color:#f4f7fb;overflow:hidden}
.s3 *{box-sizing:border-box}
.s3-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px 20px;
  min-height:52px;padding:8px 12px;border-bottom:1px solid #26344a}
.s3-title{margin:0;font-size:18px;font-weight:800;letter-spacing:.14em;color:#f5c542}
.s3-tabs{display:flex;gap:4px;background:#141d2c;padding:3px;border-radius:9px}
.s3-tab{border:0;background:transparent;color:#b6c3d6;font-size:13px;font-weight:700;padding:5px 14px;border-radius:7px;cursor:pointer}
.s3-tab[aria-pressed="true"]{background:#f5c542;color:#171202}
.s3-body{position:relative;flex:1;min-height:0}
.s3-scroll{position:absolute;inset:0;overflow:auto}
.s3-stage{position:relative}
.s3-lines{position:absolute;inset:0;pointer-events:none}
.s3-section{position:absolute;display:flex;align-items:baseline;gap:14px;white-space:nowrap;font-size:15px;font-weight:800;letter-spacing:.08em}
.s3-hint{font-size:13px;font-weight:500;letter-spacing:0;color:#f3d58a}
.s3-label{position:absolute;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;text-align:center;color:#9fb0c8}
.s3-card{position:absolute;display:flex;flex-direction:column;padding:0;overflow:hidden;text-align:left;font:inherit;color:inherit;
  background:#172132;border:1px solid #33445f;border-radius:9px}
button.s3-card{cursor:pointer}
button.s3-card:hover,button.s3-card:focus-visible{border-color:#7dd3fc;outline:none}
.s3-card.final{border:2px solid #f5c542;box-shadow:0 0 24px rgba(245,197,66,.25)}
.s3-card.dim{opacity:.35}
.s3-row{flex:1;min-height:0;display:flex;align-items:center;gap:9px;padding-right:10px;width:100%}
.s3-row+.s3-row{border-top:1px solid #283750}
.s3-row.won{background:#22314a}
.s3-bar{align-self:stretch;width:5px;flex-shrink:0}
.s3-name{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600;color:#aebbd0}
.won .s3-name{color:#fff;font-weight:800}
.final .won .s3-name,.final .won .s3-score{color:#f5c542}
.s3-row.dq .s3-name{text-decoration:line-through;color:#fca5a5}
.s3-score{font-weight:800;font-variant-numeric:tabular-nums;color:#8fa0ba}
.won .s3-score{color:#4ade80}
.s3-tag{font-size:12px;font-weight:800;color:#fbbf24}
.s3-overlay{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(2,6,14,.75)}
.s3-dialog{width:min(640px,100%);max-height:100%;overflow:auto;background:#111a29;color:#f4f7fb;border:1px solid #3a4d6b;border-radius:14px}
.s3-dhead{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid #2a3a54;font-size:18px;font-weight:800}
.s3-close{border:1px solid #3a4d6b;background:transparent;color:inherit;border-radius:8px;font-size:14px;padding:6px 12px;cursor:pointer}
.s3-note{margin:0;padding:12px 18px;font-size:15px;line-height:1.5;background:rgba(251,191,36,.1);color:#fde7ad}
.s3-game{padding:14px 18px;border-top:1px solid #2a3a54}
.s3-meta{display:flex;justify-content:space-between;font-size:13px;color:#9fb0c8;margin-bottom:10px}
.s3-meta a{color:#7dd3fc;display:flex;gap:6px;align-items:center}
.s3-side{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;font-size:15px;font-weight:700}
.s3-side b{margin-left:auto;font-size:20px}
.s3-heroes{display:flex;gap:6px;width:100%}
.s3-heroes img{width:36px;height:36px;border-radius:6px;object-fit:cover;background:#0b111c}
`

/* ===================== MATCH DETAILS ===================== */
function MatchDialog({ match, teams, onClose }: { match: Match; teams: Team[]; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => { window.removeEventListener("keydown", onKey); opener?.focus() }
  }, [onClose])

  const find = (id?: string) => teams.find(t => t.id === id)
  const pair = [find(match.teams?.[0]), find(match.teams?.[1])]
  const title = pair.map(t => t?.name ?? "TBD").join(" vs ")

  return createPortal(
    <div className="s3-overlay" onMouseDown={onClose}>
      <div className="s3-dialog" role="dialog" aria-modal="true" aria-label={title} onMouseDown={e => e.stopPropagation()}>
        <div className="s3-dhead">
          <span>{title}</span>
          <button ref={closeRef} type="button" className="s3-close" onClick={onClose}>Close</button>
        </div>
        {match.note && <p className="s3-note">⚠ {match.note}</p>}
        {match.games?.map(g => {
          const firstIsRadiant = pair[0]?.id === g.radiant
          return (
            <div key={g.game} className="s3-game">
              <div className="s3-meta">
                <span>Game {g.game} · {g.duration}</span>
                {g.dotabuffUrl && (
                  <a href={g.dotabuffUrl} target="_blank" rel="noopener noreferrer">
                    <img src="/icons/dotabuff.png" alt="" width={14} height={14} />Show match
                  </a>
                )}
              </div>
              {pair.map((team, i) => {
                const radiant = i === 0 ? firstIsRadiant : !firstIsRadiant
                const won = g.winner === team?.id
                const heroes = (radiant ? g.radiantHeroes : g.direHeroes) ?? []
                return (
                  <div key={i} className="s3-side">
                    <img src={radiant ? "/Radiant_icon.webp" : "/Dire_icon.webp"} alt={radiant ? "Radiant" : "Dire"} width={22} height={22} />
                    <span style={{ color: team?.color }}>{team?.name ?? "TBD"}</span>
                    <span style={{ color: won ? "#4ade80" : "#f87171", fontSize: 13 }}>{won ? "WIN" : "LOSS"}</span>
                    <b>{radiant ? g.radiantScore : g.direScore}</b>
                    <div className="s3-heroes">
                      {heroes.map((h, hi) => <img key={hi} src={heroImage(h)} alt={h} title={h} />)}
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>,
    document.body,
  )
}

/* ===================== MATCH CARD ===================== */
function MatchCard({ box, teams, active, onHover, onOpen }: {
  box: Box; teams: Team[]; active: string | null
  onHover: (id: string | null) => void
  onOpen: (m: Match) => void
}) {
  const { match, x, y, w, h, final } = box
  const ids = match.teams?.length ? match.teams : [undefined, undefined]
  const hasGames = !!match.games?.length
  const clickable = hasGames || !!match.note
  const dim = !!active && !match.teams?.includes(active)
  const fontSize = clamp(Math.round(h * 0.3), 14, 18)
  const style: CSSProperties = { left: x, top: y, width: w, height: h, fontSize }
  const Tag = clickable ? "button" : "div"

  return (
    <Tag
      className={`s3-card${final ? " final" : ""}${dim ? " dim" : ""}`}
      style={style}
      {...(clickable ? { type: "button" as const, onClick: () => onOpen(match), title: "View match details" } : {})}
    >
      {ids.map((id, i) => {
        const team = teams.find(t => t.id === id)
        const dq = !!id && id === match.dqTeamId
        const won = !!id && id === match.winner
        const wins = match.games?.filter(g => g.winner === id).length ?? 0
        return (
          <span
            key={i}
            className={`s3-row${won ? " won" : ""}${dq ? " dq" : ""}`}
            onMouseEnter={() => onHover(id ?? null)}
            onMouseLeave={() => onHover(null)}
          >
            <span className="s3-bar" style={{ background: dq ? "#ef4444" : team?.color ?? "#475569" }} />
            <span className="s3-name">{team?.name ?? "TBD"}</span>
            {hasGames && !dq && <span className="s3-score">{wins}</span>}
            {!hasGames && match.note && i === 0 && <span className="s3-tag">NOTE</span>}
          </span>
        )
      })}
    </Tag>
  )
}

/* ===================== MAIN COMPONENT ===================== */
export default function BracketS3({ data }: { data: BracketData3 }) {
  const bodyRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState<View>("full")
  const [active, setActive] = useState<string | null>(null)
  const [selected, setSelected] = useState<Match | null>(null)
  const closeDialog = useRef(() => setSelected(null)).current

  useLayoutEffect(() => {
    const el = bodyRef.current
    if (!el) return
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const layout = size.w ? buildLayout(data, view, size.w, size.h) : null
  const activeColor = data.teams.find(t => t.id === active)?.color

  // Highlighted lines are drawn last so they sit on top.
  const lines = layout
    ? [...layout.lines].sort((a, b) => Number(a.teamId === active) - Number(b.teamId === active))
    : []

  return (
    <div className="s3" role="region" aria-label="Season 3 playoff bracket">
      <style>{CSS}</style>

      <div className="s3-head">
        <h2 className="s3-title">SEASON III PLAYOFF</h2>
        <div className="s3-tabs">
          {([["full", "Full"], ["upper", "Upper"], ["lower", "Lower"]] as const).map(([id, label]) => (
            <button key={id} type="button" className="s3-tab" aria-pressed={view === id}
              onClick={() => { setView(id); setActive(null) }}>{label}</button>
          ))}
        </div>
      </div>

      <div ref={bodyRef} className="s3-body">
        <div className="s3-scroll">
          {layout && (
            <div className="s3-stage" style={{ width: layout.stageW, height: layout.stageH }}>
              <svg className="s3-lines" width={layout.stageW} height={layout.stageH}>
                {lines.map(l => {
                  const on = !!active && l.teamId === active
                  return (
                    <path key={l.key} d={l.d} fill="none"
                      stroke={on ? activeColor : l.gold ? "#f5c542" : "#4a5d7c"}
                      strokeWidth={on ? 4 : 2} opacity={active && !on ? 0.35 : 1} />
                  )
                })}
              </svg>

              {layout.titles.map(t => (
                <div key={t.key} className="s3-section" style={{ left: layout.offsetX, top: t.y }}>
                  {t.text}
                  {t.hint && <span className="s3-hint">{t.hint}</span>}
                </div>
              ))}
              {layout.labels.map(l => (
                <div key={l.key} className="s3-label" style={{ left: l.x, top: l.y, width: layout.cardW }}>{l.text}</div>
              ))}
              {layout.boxes.map(b => (
                <MatchCard key={`${view}-${b.match.id}-${b.x}`} box={b} teams={data.teams}
                  active={active} onHover={setActive} onOpen={setSelected} />
              ))}
            </div>
          )}
        </div>
      </div>

      {selected && <MatchDialog match={selected} teams={data.teams} onClose={closeDialog} />}
    </div>
  )
}