type JsonRecord = Record<string, unknown>

const seasonFiles = import.meta.glob<JsonRecord>(
  '../data/{GroupStage,Playoff}/Season*.json',
  { eager: true, import: 'default' },
)

const matchIdsBySeason = new Map<number, number[]>()

function collectMatchIds(value: unknown, ids: Set<number>): void {
  if (Array.isArray(value)) {
    value.forEach(item => collectMatchIds(item, ids))
    return
  }

  if (!value || typeof value !== 'object') return

  for (const [key, nestedValue] of Object.entries(value)) {
    if (key === 'dotabuffUrl' && typeof nestedValue === 'string') {
      const match = nestedValue.match(/\/matches\/(\d+)/)
      if (match) ids.add(Number(match[1]))
    } else {
      collectMatchIds(nestedValue, ids)
    }
  }
}

for (const [path, data] of Object.entries(seasonFiles)) {
  const season = path.match(/Season(\d+)\.json$/)
  if (!season) continue

  const seasonNumber = Number(season[1])
  const ids = new Set(matchIdsBySeason.get(seasonNumber) ?? [])
  collectMatchIds(data, ids)
  matchIdsBySeason.set(seasonNumber, [...ids])
}

export function getTournamentMatchIds(season: number): number[] {
  return matchIdsBySeason.get(season) ?? []
}

export function getAvailableTournamentSeasons(): number[] {
  return [...matchIdsBySeason.keys()].sort((a, b) => a - b)
}
