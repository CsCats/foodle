import type { DayResult, SavedGame } from './types.ts'

const dailyKey = (date: string) => `foodle.v1.daily.${date}`
const RANDOM_KEY = 'foodle.v1.random'
const RESULTS_KEY = 'foodle.v1.results'
const HELP_KEY = 'foodle.v1.helpSeen'
const PLAYED_KEY = 'foodle.v1.played'

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function playable(game: SavedGame | null): SavedGame | null {
  if (!game || !Array.isArray(game.found) || !Array.isArray(game.missed) || !Array.isArray(game.tried)) return null
  if (typeof game.budget === 'number') return game
  if (game.status === 'playing') return null
  return { ...game, budget: Math.max(1, game.guessesLeft) }
}

export function loadDaily(date: string): SavedGame | null {
  return playable(read<SavedGame>(dailyKey(date)))
}

export function saveDaily(date: string, game: SavedGame) {
  localStorage.setItem(dailyKey(date), JSON.stringify(game))
}

export function loadRandom(): SavedGame | null {
  return playable(read<SavedGame>(RANDOM_KEY))
}

export function saveRandom(game: SavedGame) {
  localStorage.setItem(RANDOM_KEY, JSON.stringify(game))
}

export function loadResults(): Record<string, DayResult> {
  return read<Record<string, DayResult>>(RESULTS_KEY) ?? {}
}

export function saveResult(date: string, result: DayResult): Record<string, DayResult> {
  const all = loadResults()
  if (!all[date]) all[date] = result
  localStorage.setItem(RESULTS_KEY, JSON.stringify(all))
  return all
}

export function loadHelpSeen(): boolean {
  return localStorage.getItem(HELP_KEY) === '1'
}

export function saveHelpSeen() {
  localStorage.setItem(HELP_KEY, '1')
}

export function loadPlayed(): string[] {
  const value = read<string[]>(PLAYED_KEY)
  return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []
}

export function rememberPlayed(id: string) {
  const ids = new Set(loadPlayed())
  if (ids.has(id)) return
  ids.add(id)
  localStorage.setItem(PLAYED_KEY, JSON.stringify([...ids]))
}

export function loadStartedDates(): string[] {
  const prefix = 'foodle.v1.daily.'
  return Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length))
    .filter((date) => {
      const game = loadDaily(date)
      if (!game || game.status !== 'playing') return false
      return (
        game.found.length > 0 ||
        game.missed.length > 0 ||
        game.tried.length > 0 ||
        game.showCategory ||
        game.showDescription
      )
    })
}

export function clearProgress() {
  const keys = Object.keys(localStorage).filter((key) => key.startsWith('foodle.v1.') && key !== HELP_KEY)
  for (const key of keys) localStorage.removeItem(key)
}
