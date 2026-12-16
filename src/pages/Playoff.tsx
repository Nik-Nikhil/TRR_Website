// src/pages/Playoff.tsx
import React from "react"
import { useEffect, useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ArrowLeft, ArrowRight, Eye, EyeOff, Volume2, VolumeX } from "lucide-react"
import { useNavigate, useParams } from "react-router-dom"

import BracketS1 from "./Playoff/Bracket_s1"
import BracketS2 from "./Playoff/Bracket_s2"
import BracketS3 from "./Playoff/Bracket_s3"
import BracketS4 from "./Playoff/Bracket_s4"
import BracketS5 from "./Playoff/Bracket_s5"
import InteractiveBracket from "../components/bracket/InteractiveBracket"
import AncientStormCanvas from "../components/3d/AncientStormCanvas"
import { useWaterSound } from "../hooks/useWaterSound"

import type { BracketData } from "./Playoff/Bracket_s1"
import type { Season2Data } from "./Playoff/Bracket_s2"
import type { BracketData3 } from "./Playoff/Bracket_s3"
import type { BracketData4 } from "./Playoff/Bracket_s4"
import type { BracketData5 } from "./Playoff/Bracket_s5"

import season1 from "../data/Playoff/Season1.json"
import season2 from "../data/Playoff/Season2.json"
import season3 from "../data/Playoff/Season3.json"
import season4 from "../data/Playoff/Season4.json"
import season5Raw from "../data/Playoff/Season5.json"

const season5 = season5Raw as unknown as BracketData5

/* ---------------- Types ---------------- */

type SeasonNumber = 1 | 2 | 3 | 4 | 5

type SeasonBracketData =
  | BracketData
  | Season2Data
  | BracketData3
  | BracketData4
  | BracketData5

type BracketComponentMap = {
  1: React.ComponentType<{ data: BracketData }>
  2: React.ComponentType<{ data: Season2Data }>
  3: React.ComponentType<{ data: BracketData3 }>
  4: React.ComponentType<{ data: BracketData4 }>
  5: React.ComponentType<{ data: BracketData5 }>
}

/* ---------------- Maps ---------------- */

const BRACKETS_BY_SEASON: Record<SeasonNumber, SeasonBracketData> = {
  1: season1 as unknown as BracketData,
  2: season2 as Season2Data,
  3: season3 as BracketData3,
  4: season4 as BracketData4,
  5: season5,
}

const BRACKET_COMPONENT_BY_SEASON: BracketComponentMap = {
  1: BracketS1,
  2: BracketS2,
  3: BracketS3,
  4: BracketS4,
  5: BracketS5,
}

const CONTROL_BUTTON_CLASS =
  "inline-flex h-9 items-center gap-1.5 rounded-lg border border-cyan-200/30 bg-slate-950/75 px-2.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-50 shadow-lg shadow-black/30 backdrop-blur-md transition hover:border-cyan-100/70 hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200 sm:px-3 sm:text-xs"

/* ---------------- Component ---------------- */

export default function Playoff() {
  const { season } = useParams()
  const navigate = useNavigate()
  const seasonNumber = Number(season) as SeasonNumber

  const bracketData = BRACKETS_BY_SEASON[seasonNumber]
  const [scenarioSeason, setScenarioSeason] = useState<string | null>(null)
  const watchScenario = scenarioSeason === season
  const reduceMotion = useReducedMotion() ?? false
  const { enabled: soundEnabled, toggle: toggleSound, supported: soundSupported } = useWaterSound()

  useEffect(() => {
    if (!watchScenario) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setScenarioSeason(null)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [watchScenario])

  if (!bracketData) {
    return (
      <div className="p-6">
        <h1 className="text-xl font-bold text-red-400">Playoff — Season {season}</h1>
        <p className="mt-4 text-white/60">Bracket data not found for this season.</p>
      </div>
    )
  }

  return (
    <div className="relative flex min-h-0 w-full flex-col overflow-hidden bg-[#040817] pt-16"
      style={{ height: "calc(100dvh - 64px)", flex: "0 0 auto", boxSizing: "border-box" }}>
      <div aria-hidden className="absolute inset-0 pointer-events-none overflow-hidden">
        <motion.div
          className="absolute inset-[-2%] bg-cover bg-center"
          initial={reduceMotion ? false : { scale: 1.1, opacity: 0 }}
          animate={{ scale: reduceMotion ? 1 : 1.04, opacity: 1 }}
          transition={{ duration: reduceMotion ? 0 : 3.2, ease: "easeOut" }}
          style={{ backgroundImage: "url('/bg6.webp')" }}
        />
        <motion.div
          className="absolute -inset-x-[15%] top-[-8%] h-[65%]"
          initial={reduceMotion ? false : { x: "-5%", opacity: 0.22 }}
          animate={reduceMotion ? undefined : { x: "5%", opacity: 0.42 }}
          transition={reduceMotion ? undefined : { duration: 30, ease: "easeInOut", repeat: Infinity, repeatType: "reverse" }}
          style={{
            filter: "blur(34px)",
            background: "radial-gradient(ellipse at 17% 48%,rgba(78,178,255,.34),transparent 29%),radial-gradient(ellipse at 58% 30%,rgba(105,88,255,.28),transparent 36%),radial-gradient(ellipse at 82% 55%,rgba(255,61,88,.23),transparent 30%)",
          }}
        />
        <div
          className="absolute inset-0 transition-opacity duration-700"
          style={{ opacity: watchScenario ? 0.22 : 0.48, background: "linear-gradient(180deg,rgba(3,6,20,.36),rgba(5,9,24,.54) 52%,rgba(2,5,16,.72))" }}
        />
        <AncientStormCanvas animate={!reduceMotion} />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_28%,rgba(1,4,16,0.42)_100%)]" />
      </div>

      <nav
        aria-label="Playoff navigation"
        aria-hidden={watchScenario}
        className={`absolute left-3 right-3 top-[4.75rem] z-[70] flex items-center justify-between gap-2 transition-opacity duration-300 ${watchScenario ? "pointer-events-none opacity-0 invisible" : ""}`}
      >
        <div className="flex items-center gap-2">
          <button type="button" className={CONTROL_BUTTON_CLASS} onClick={() => navigate(`/seasons?season=${season}`)} aria-label="Back to seasons">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            <span>Back</span>
          </button>
          {seasonNumber === 2 && (
            <button type="button" className={CONTROL_BUTTON_CLASS} onClick={() => navigate("/group-stage/2")}>
              <span className="hidden sm:inline">Group stage</span>
              <span className="sm:hidden">Groups</span>
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          {seasonNumber > 1 && (
            <button type="button" className={CONTROL_BUTTON_CLASS} onClick={() => navigate(`/playoff/${seasonNumber - 1}`)} aria-label={`Previous season, season ${seasonNumber - 1}`}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">Season </span>{seasonNumber - 1}
            </button>
          )}
          {seasonNumber < 5 && (
            <button type="button" className={CONTROL_BUTTON_CLASS} onClick={() => navigate(`/playoff/${seasonNumber + 1}`)} aria-label={`Next season, season ${seasonNumber + 1}`}>
              <span className="hidden sm:inline">Season </span>{seasonNumber + 1}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </button>
          )}
        </div>
      </nav>

      <div className={`relative flex flex-1 min-h-0 min-w-0 w-full transition-opacity duration-500 ${watchScenario ? "pointer-events-none opacity-0 invisible" : ""}`}>
        {BRACKET_COMPONENT_BY_SEASON[seasonNumber] ? (
          (() => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            return React.createElement(BRACKET_COMPONENT_BY_SEASON[seasonNumber] as any, { data: bracketData })
          })()
        ) : (
          <InteractiveBracket data={bracketData} />
        )}
      </div>

      <AnimatePresence>
        {watchScenario && (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 12 }}
            transition={{ duration: reduceMotion ? 0 : 0.7 }}
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
          >
            <p className="px-6 text-center text-lg sm:text-2xl font-black uppercase tracking-[0.28em] text-amber-100/90 drop-shadow-[0_3px_20px_rgba(0,0,0,0.9)]">
              The road to the Aegis
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="absolute bottom-3 right-3 z-[70] flex items-center gap-2">
        {soundSupported && (
          <button
            type="button"
            data-sound-toggle
            onClick={toggleSound}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-cyan-200/30 bg-slate-950/75 text-cyan-50 shadow-lg shadow-black/40 backdrop-blur-md transition hover:border-cyan-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"
            aria-label={soundEnabled ? "Mute storm ambience" : "Enable storm ambience"}
            aria-pressed={soundEnabled}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" aria-hidden /> : <VolumeX className="h-4 w-4" aria-hidden />}
          </button>
        )}
        <button
          type="button"
          onClick={() => setScenarioSeason(watchScenario ? null : season ?? null)}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-cyan-200/45 bg-slate-950/80 px-4 text-xs font-semibold text-cyan-50 shadow-[0_8px_26px_rgba(2,6,23,0.65)] backdrop-blur-md transition hover:border-cyan-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"
          aria-pressed={watchScenario}
        >
          {watchScenario ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
          {watchScenario ? "Back to bracket" : "Watch scenario"}
        </button>
      </div>
    </div>
  )
}
