import { useEffect, useMemo, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { ArrowDownRight, ArrowUpRight, Info, Shield, Trophy, X } from "lucide-react"

export type PlayoffTeam = { id: string; name: string; color: string }

export type PlayoffGame = {
  game: number
  duration: string
  winner: string
  radiant: string
  dire: string
  radiantScore: number
  direScore: number
  radiantHeroes?: string[]
  direHeroes?: string[]
  dotabuffUrl?: string
}

export type PlayoffMatch = {
  id: string
  teams?: string[]
  winner?: string
  dqTeamId?: string
  games?: PlayoffGame[]
  note?: string
}

export type PlayoffRound = {
  id: string
  label: string
  matches: PlayoffMatch[]
}

export type SeasonPlayoffData = {
  season: number
  teams: PlayoffTeam[]
  upper: { rounds: PlayoffRound[] }
  lower: { rounds: PlayoffRound[] }
  grandFinal: PlayoffMatch
}

type Props = {
  data: SeasonPlayoffData
  season: 3 | 4
}

const SEASON_COPY = {
  3: "Upper bracket rounds 2 and 3 were filled in completion order. The first series to finish claimed the next open match.",
  4: "Eight teams entered in upper round 2. Upper rounds 2–3 and lower rounds 1–2 were filled in completion order.",
} as const

const SERIES_TONES = {
  upper: {
    label: "Upper bracket",
    color: "#7dd3fc",
    soft: "rgba(56,189,248,.12)",
    border: "rgba(56,189,248,.25)",
  },
  lower: {
    label: "Lower bracket",
    color: "#fda4af",
    soft: "rgba(251,113,133,.10)",
    border: "rgba(251,113,133,.22)",
  },
} as const

function getTeam(data: SeasonPlayoffData, id?: string) {
  return id ? data.teams.find(team => team.id === id) ?? null : null
}

function getSeriesWins(match: PlayoffMatch, teamId?: string) {
  if (!teamId) return 0
  return match.games?.filter(game => game.winner === teamId).length ?? 0
}

function TeamRow({
  team,
  match,
  isChampion = false,
}: {
  team: PlayoffTeam | null
  match: PlayoffMatch
  isChampion?: boolean
}) {
  const isWinner = Boolean(team?.id && team.id === match.winner)
  const isDisqualified = Boolean(team?.id && team.id === match.dqTeamId)
  const teamColor = isDisqualified ? "#fb7185" : team?.color ?? "#94a3b8"
  const score = getSeriesWins(match, team?.id)

  return (
    <div
      className={`flex min-w-0 items-center gap-2 rounded-xl px-2.5 py-2 transition-colors ${
        isWinner ? "bg-emerald-300/[0.09]" : "bg-white/[0.025]"
      } ${isDisqualified ? "opacity-70" : ""}`}
    >
      <span
        aria-hidden="true"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-[10px] font-black"
        style={{
          color: teamColor,
          borderColor: `${teamColor}66`,
          backgroundColor: `${teamColor}1c`,
        }}
      >
        {(team?.name ?? "TBD").trim().slice(0, 2).toUpperCase()}
      </span>
      <span
        className={`min-w-0 flex-1 truncate text-sm font-bold ${
          isDisqualified ? "line-through" : isWinner ? "text-white" : "text-slate-300"
        }`}
        title={team?.name ?? "To be decided"}
      >
        {team?.name ?? "TBD"}
      </span>
      {match.games?.length ? (
        <span
          className={`min-w-7 rounded-md px-1.5 py-1 text-center text-xs font-black tabular-nums ${
            isWinner ? "bg-emerald-300/15 text-emerald-200" : "bg-slate-800 text-slate-400"
          }`}
          aria-label={`${score} game wins`}
        >
          {score}
        </span>
      ) : isChampion ? (
        <Trophy className="h-4 w-4 shrink-0 text-amber-300" aria-label="Champion" />
      ) : null}
    </div>
  )
}

function MatchCard({
  match,
  data,
  roundLabel,
  grandFinal = false,
  onDetails,
}: {
  match: PlayoffMatch
  data: SeasonPlayoffData
  roundLabel: string
  grandFinal?: boolean
  onDetails: (match: PlayoffMatch) => void
}) {
  const teams = (match.teams ?? []).slice(0, 2).map(id => getTeam(data, id))
  while (teams.length < 2) teams.push(null)
  const hasDetails = Boolean(match.games?.length || match.note)

  return (
    <article
      className={`group relative rounded-2xl border p-2.5 shadow-lg shadow-black/20 transition duration-200 hover:-translate-y-0.5 hover:border-white/20 hover:bg-[#17243b] ${
        grandFinal
          ? "border-amber-200/30 bg-[linear-gradient(145deg,rgba(74,54,24,.7),rgba(17,26,43,.96)_58%)] shadow-amber-950/20"
          : "border-white/[0.09] bg-[linear-gradient(145deg,rgba(30,43,65,.92),rgba(13,22,38,.96))]"
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
        <span className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
          {roundLabel}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          {match.winner && (
            <span className="rounded-full bg-emerald-300/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-emerald-200">
              Final
            </span>
          )}
          {hasDetails && (
            <button
              type="button"
              onClick={() => onDetails(match)}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"
              aria-label={`View details for ${roundLabel}`}
              title="Match details"
            >
              <Info className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      <div className="space-y-1">
        {teams.map((team, index) => (
          <TeamRow key={`${match.id}-${index}`} team={team} match={match} />
        ))}
      </div>
      {match.note && !match.games?.length && (
        <p className="mt-2 line-clamp-2 px-1 text-[11px] leading-relaxed text-amber-200/80">
          {match.note}
        </p>
      )}
    </article>
  )
}

function BracketSection({
  rounds,
  data,
  type,
  onDetails,
}: {
  rounds: PlayoffRound[]
  data: SeasonPlayoffData
  type: "upper" | "lower"
  onDetails: (match: PlayoffMatch) => void
}) {
  const tone = SERIES_TONES[type]
  const matchCount = rounds.reduce((count, round) => count + round.matches.length, 0)
  const Icon = type === "upper" ? ArrowUpRight : ArrowDownRight

  return (
    <section
      className="overflow-hidden rounded-[26px] border bg-slate-950/55 shadow-2xl shadow-black/20 backdrop-blur-xl"
      style={{ borderColor: tone.border }}
      aria-label={tone.label}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-2xl"
            style={{ color: tone.color, backgroundColor: tone.soft }}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-black tracking-wide text-white sm:text-lg">{tone.label}</h2>
            <p className="mt-0.5 text-xs text-slate-400">{rounds.length} rounds · {matchCount} matches</p>
          </div>
        </div>
        <span
          className="rounded-full border px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em]"
          style={{ color: tone.color, borderColor: tone.border, backgroundColor: tone.soft }}
        >
          Double elimination
        </span>
      </header>

      <div className="overflow-x-auto p-3 sm:p-5" style={{ scrollbarWidth: "thin" }}>
        <div className="flex min-w-max items-stretch gap-3 sm:gap-4">
          {rounds.map((round, roundIndex) => (
            <div className="w-[238px] shrink-0 sm:w-[260px]" key={round.id}>
              <div className="mb-3 flex min-h-[58px] items-center justify-between gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.035] px-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-slate-100">{round.label}</p>
                  <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Round {String(roundIndex + 1).padStart(2, "0")}
                  </p>
                </div>
                <span
                  className="rounded-lg px-2 py-1 text-[10px] font-black uppercase tracking-wider"
                  style={{ color: tone.color, backgroundColor: tone.soft }}
                >
                  {round.matches.length} {round.matches.length === 1 ? "match" : "matches"}
                </span>
              </div>
              <div className="space-y-2.5">
                {round.matches.map(match => (
                  <MatchCard
                    key={match.id}
                    match={match}
                    data={data}
                    roundLabel={round.label}
                    onDetails={onDetails}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function MatchDetails({
  match,
  data,
  onClose,
}: {
  match: PlayoffMatch
  data: SeasonPlayoffData
  onClose: () => void
}) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onClose])

  return (
    <motion.div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#030712]/80 p-3 backdrop-blur-md sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="match-details-title"
        className="max-h-[min(88dvh,800px)] w-full max-w-2xl overflow-y-auto rounded-[28px] border border-cyan-200/15 bg-[#0b1425] shadow-2xl shadow-black/60"
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.08] bg-[#0b1425]/95 px-5 py-4 backdrop-blur sm:px-6">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-200/70">Series details</p>
            <h2 id="match-details-title" className="mt-1 text-lg font-black text-white">Match results</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"
            aria-label="Close match details"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>
        <div className="space-y-3 p-4 sm:p-6">
          {match.note && (
            <p className="rounded-2xl border border-amber-200/15 bg-amber-200/[0.06] p-3 text-sm leading-relaxed text-amber-100/90">
              {match.note}
            </p>
          )}
          {match.games?.map(game => {
            const radiant = getTeam(data, game.radiant)
            const dire = getTeam(data, game.dire)
            const radiantWon = game.winner === game.radiant
            return (
              <article key={game.game} className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025]">
                <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
                  <span className="text-xs font-black uppercase tracking-[0.16em] text-slate-300">Game {game.game}</span>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold text-slate-500">{game.duration}</span>
                    {game.dotabuffUrl && (
                      <a
                        href={game.dotabuffUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-cyan-200 transition hover:text-white"
                      >
                        Dotabuff ↗
                      </a>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-4">
                  <div className="min-w-0 text-right">
                    <p className="truncate text-sm font-extrabold" style={{ color: radiant?.color ?? "#e2e8f0" }}>
                      {radiant?.name ?? game.radiant}
                    </p>
                    <p className="mt-1 text-[9px] font-black uppercase tracking-[0.16em] text-emerald-300/70">Radiant</p>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-black/20 px-3 py-2">
                    <span className={`text-xl font-black tabular-nums ${radiantWon ? "text-white" : "text-slate-400"}`}>{game.radiantScore}</span>
                    <span className="text-xs font-bold text-slate-600">:</span>
                    <span className={`text-xl font-black tabular-nums ${!radiantWon ? "text-white" : "text-slate-400"}`}>{game.direScore}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold" style={{ color: dire?.color ?? "#e2e8f0" }}>
                      {dire?.name ?? game.dire}
                    </p>
                    <p className="mt-1 text-[9px] font-black uppercase tracking-[0.16em] text-rose-300/70">Dire</p>
                  </div>
                </div>
                {(game.radiantHeroes?.length || game.direHeroes?.length) ? (
                  <div className="grid gap-3 border-t border-white/[0.06] p-4 sm:grid-cols-2">
                    {[
                      { side: "Radiant", heroes: game.radiantHeroes ?? [], tone: "text-emerald-200" },
                      { side: "Dire", heroes: game.direHeroes ?? [], tone: "text-rose-200" },
                    ].map(({ side, heroes, tone }) => (
                      <div key={side}>
                        <p className={`mb-2 text-[9px] font-black uppercase tracking-[0.16em] ${tone}`}>{side} picks</p>
                        <div className="flex flex-wrap gap-1.5">
                          {heroes.map(hero => (
                            <span key={hero} className="rounded-lg border border-white/[0.07] bg-white/[0.04] px-2 py-1 text-[10px] font-semibold text-slate-300">
                              {hero}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      </motion.div>
    </motion.div>
  )
}

export default function SeasonPlayoffBracket({ data, season }: Props) {
  const [selectedMatch, setSelectedMatch] = useState<PlayoffMatch | null>(null)
  const champion = getTeam(data, data.grandFinal.winner)
  const totalMatches = useMemo(
    () => data.upper.rounds.concat(data.lower.rounds).reduce((count, round) => count + round.matches.length, 0) + 1,
    [data],
  )
  const completedMatches = useMemo(
    () => data.upper.rounds.concat(data.lower.rounds).reduce(
      (count, round) => count + round.matches.filter(match => Boolean(match.winner)).length,
      Number(Boolean(data.grandFinal.winner)),
    ),
    [data],
  )

  return (
    <div
      role="region"
      aria-label={`Season ${season} playoff bracket`}
      className="relative min-h-0 min-w-0 flex-1 overflow-y-auto px-3 pb-16 pt-3 sm:px-6 sm:pb-20 sm:pt-5"
      style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(125,211,252,.45) rgba(7,14,32,.4)" }}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_16%_0%,rgba(14,165,233,.17),transparent_52%),radial-gradient(ellipse_at_86%_0%,rgba(168,85,247,.12),transparent_48%)]" />
      <div className="relative mx-auto max-w-[1900px] space-y-5">
        <header className="relative overflow-hidden rounded-[28px] border border-white/[0.10] bg-[linear-gradient(115deg,rgba(14,27,48,.94),rgba(14,20,37,.88)_52%,rgba(38,28,54,.78))] px-5 py-5 shadow-2xl shadow-black/25 backdrop-blur-xl sm:px-8 sm:py-7">
          <div className="pointer-events-none absolute -right-10 -top-24 h-64 w-64 rounded-full bg-cyan-300/[0.07] blur-3xl" />
          <div className="relative flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="mb-2 flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.25em] text-cyan-200/70">
                <span className="h-px w-6 bg-cyan-200/50" />
                TRR Esports · Tournament archive
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-3xl font-black tracking-tight text-white sm:text-5xl">
                  Season {String(season).padStart(2, "0")}
                </h1>
                <span className="mb-1 rounded-full border border-amber-200/25 bg-amber-200/[0.08] px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-amber-100">
                  Playoffs
                </span>
              </div>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
                The road to the Aegis. Follow every series through the upper and lower brackets.
              </p>
            </div>
            {champion && (
              <div className="flex min-w-[220px] items-center gap-3 rounded-2xl border border-amber-200/20 bg-amber-200/[0.06] px-4 py-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-200/10 text-amber-200">
                  <Trophy className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[9px] font-black uppercase tracking-[0.2em] text-amber-100/60">Season champion</p>
                  <p className="mt-1 truncate text-base font-black text-amber-100">{champion.name}</p>
                </div>
              </div>
            )}
          </div>
          <div className="relative mt-5 flex flex-wrap gap-2 border-t border-white/[0.08] pt-4">
            {[
              { label: "Teams", value: data.teams.length },
              { label: "Series", value: totalMatches },
              { label: "Completed", value: `${completedMatches}/${totalMatches}` },
            ].map(stat => (
              <div key={stat.label} className="min-w-[100px] rounded-xl border border-white/[0.07] bg-black/15 px-3 py-2">
                <p className="text-[9px] font-extrabold uppercase tracking-[0.15em] text-slate-500">{stat.label}</p>
                <p className="mt-1 text-sm font-black tabular-nums text-slate-100">{stat.value}</p>
              </div>
            ))}
            <p className="ml-auto self-center text-[10px] font-semibold text-slate-500">
              Scroll horizontally within each bracket to view every round
            </p>
          </div>
        </header>

        <div className="flex items-start gap-3 rounded-2xl border border-sky-200/15 bg-sky-200/[0.045] px-4 py-3 text-sm leading-relaxed text-sky-100/75">
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-sky-200" aria-hidden="true" />
          <p><span className="mr-1 font-extrabold text-sky-100">Bracket format:</span>{SEASON_COPY[season]}</p>
        </div>

        <BracketSection rounds={data.upper.rounds} data={data} type="upper" onDetails={setSelectedMatch} />

        <section className="overflow-hidden rounded-[26px] border border-amber-200/20 bg-[radial-gradient(ellipse_at_50%_0%,rgba(245,158,11,.10),transparent_60%),rgba(8,13,24,.78)] p-4 shadow-xl shadow-black/20 backdrop-blur-xl sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-200/10 text-amber-200">
                <Trophy className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-200/60">The final showdown</p>
                <h2 className="text-lg font-black text-amber-100">Grand Final</h2>
              </div>
            </div>
            <span className="rounded-full border border-amber-200/20 bg-amber-200/[0.06] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-100/80">Best of 3</span>
          </div>
          <div className="mx-auto max-w-xl">
            <MatchCard
              match={data.grandFinal}
              data={data}
              roundLabel="Championship series"
              grandFinal
              onDetails={setSelectedMatch}
            />
          </div>
          {champion && (
            <div className="mt-4 flex items-center justify-center gap-2 text-xs font-bold text-amber-100/80">
              <Trophy className="h-4 w-4 text-amber-300" aria-hidden="true" />
              {champion.name} takes the title
            </div>
          )}
        </section>

        <BracketSection rounds={data.lower.rounds} data={data} type="lower" onDetails={setSelectedMatch} />
      </div>
      <AnimatePresence>
        {selectedMatch && (
          <MatchDetails
            match={selectedMatch}
            data={data}
            onClose={() => setSelectedMatch(null)}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
