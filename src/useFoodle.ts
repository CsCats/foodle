import { useEffect, useRef, useState } from 'react'
import { pacificDate, puzzleIndex } from './lib/daily.ts'
import { applyGuess, applyHint, canSpend, freshGame, guessBudget, keyboardMarks } from './lib/game.ts'
import { boardSlots, pickHintLetter, sanitize } from './lib/score.ts'
import {
  clearProgress,
  loadDaily,
  loadHelpSeen,
  loadPlayed,
  loadRandom,
  loadResults,
  loadStartedDates,
  rememberPlayed,
  saveDaily,
  saveHelpSeen,
  saveRandom,
  saveResult,
} from './lib/storage.ts'
import type { SavedGame } from './lib/types.ts'
import { codeForWord, pickRandomWord, randomPool, WORD_BY_ID, wordForDate, wordIdForCode } from './lib/words.ts'

export type Screen =
  | { kind: 'daily'; date: string }
  | { kind: 'random'; id: string }
  | { kind: 'calendar' }

function untouched(game: SavedGame): boolean {
  return (
    game.status === 'playing' &&
    game.found.length === 0 &&
    game.missed.length === 0 &&
    game.tried.length === 0 &&
    !game.showCategory &&
    !game.showDescription
  )
}

function finishedGame(wordId: string, answer: string, status: 'won' | 'lost'): SavedGame {
  return {
    wordId,
    budget: guessBudget(answer),
    guessesLeft: 0,
    found: [],
    missed: [],
    tried: [],
    showCategory: false,
    showDescription: false,
    status,
  }
}

function gameFor(screen: Screen): SavedGame | null {
  if (screen.kind === 'calendar') return null
  if (screen.kind === 'daily') {
    const word = wordForDate(screen.date)
    if (!word) return null
    const saved = loadDaily(screen.date)
    const prior = loadResults()[screen.date]
    if (saved?.wordId === word.id && !(prior && untouched(saved))) return saved
    if (prior) return finishedGame(word.id, word.answer, prior.status)
    return freshGame(word.id, word.answer)
  }
  const word = WORD_BY_ID.get(screen.id)
  if (!word) return null
  const saved = loadRandom()
  return saved?.wordId === word.id ? saved : freshGame(word.id, word.answer)
}

function screenFromLocation(today: string): Screen {
  const params = new URLSearchParams(window.location.search)
  const day = params.get('d')
  if (day && day <= today && wordForDate(day)) return { kind: 'daily', date: day }
  const code = params.get('p')
  const id = code ? wordIdForCode(code) : null
  if (id && WORD_BY_ID.has(id)) return { kind: 'random', id }
  return { kind: 'daily', date: today }
}

function puzzleLink(screen: Screen, today: string): string {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  if (screen.kind === 'daily' && screen.date !== today) url.searchParams.set('d', screen.date)
  if (screen.kind === 'random') url.searchParams.set('p', codeForWord(screen.id))
  return url.toString()
}

export function useFoodle() {
  const [today, setToday] = useState(() => pacificDate())
  const [screen, setScreen] = useState<Screen>(() => screenFromLocation(pacificDate()))
  const [game, setGame] = useState<SavedGame | null>(() => gameFor(screenFromLocation(pacificDate())))
  const [draft, setDraft] = useState('')
  const [results, setResults] = useState(loadResults)
  const [started, setStarted] = useState(loadStartedDates)
  const [helpOpen, setHelpOpen] = useState(() => !loadHelpSeen())
  const liveDay = useRef(today)
  const screenRef = useRef(screen)

  const word =
    screen.kind === 'daily'
      ? wordForDate(screen.date)
      : screen.kind === 'random'
        ? (WORD_BY_ID.get(screen.id) ?? null)
        : null

  useEffect(() => {
    screenRef.current = screen
    const url = puzzleLink(screen, today)
    if (url !== window.location.href) window.history.replaceState(null, '', url)
  }, [screen, today])

  useEffect(() => {
    const id = window.setInterval(() => {
      const nextDay = pacificDate()
      if (nextDay === liveDay.current) return
      const previous = liveDay.current
      liveDay.current = nextDay
      setToday(nextDay)
      const current = screenRef.current
      if (current.kind === 'daily' && current.date === previous) {
        const next = { kind: 'daily' as const, date: nextDay }
        setScreen(next)
        setGame(gameFor(next))
        setDraft('')
      }
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  function show(next: Screen) {
    setScreen(next)
    setGame(gameFor(next))
    setDraft('')
  }

  useEffect(() => {
    if (!game) return
    if (screen.kind === 'daily' && word && game.wordId === word.id) saveDaily(screen.date, game)
    if (screen.kind === 'random' && game.wordId === screen.id) saveRandom(game)
  }, [game, screen, word])

  function noteProgress(date: string, next: SavedGame) {
    const active =
      next.status === 'playing' &&
      (next.found.length > 0 || next.missed.length > 0 || next.tried.length > 0 || next.showCategory || next.showDescription)
    setStarted((current) => {
      const has = current.includes(date)
      if (active === has) return current
      return active ? [...current, date] : current.filter((item) => item !== date)
    })
  }

  function commit(raw: string): string {
    if (!game || !word || helpOpen) return ''
    const next = applyGuess(game, word.answer, raw)
    setGame(next.game)
    if (game.status === 'playing' && next.game.status !== 'playing') {
      rememberPlayed(word.id)
      if (screen.kind === 'daily') {
        setResults(saveResult(screen.date, {
          status: next.game.status,
          points: next.game.budget - next.game.guessesLeft,
          counted: screen.date === pacificDate(),
        }))
      }
    }
    if (screen.kind === 'daily') noteProgress(screen.date, next.game)
    if (next.game !== game) setDraft('')
    return next.message
  }

  function hint(kind: 'letter' | 'category' | 'description'): string {
    if (!game || !word) return ''
    const next = applyHint(game, word.answer, kind)
    setGame(next.game)
    if (screen.kind === 'daily') noteProgress(screen.date, next.game)
    return next.message
  }

  function goToday() {
    show({ kind: 'daily', date: pacificDate() })
  }

  function finishedIds() {
    const ids = new Set(loadPlayed())
    for (const [date, result] of Object.entries(loadResults())) {
      if (result.status !== 'won' && result.status !== 'lost') continue
      const played = wordForDate(date)
      if (played) ids.add(played.id)
    }
    return ids
  }

  function goRandom() {
    const saved = loadRandom()
    const done = finishedIds()
    const allowed = new Set(randomPool(today, undefined, done).map((item) => item.id))
    if (saved && saved.status === 'playing' && allowed.has(saved.wordId)) {
      show({ kind: 'random', id: saved.wordId })
      return
    }
    show({ kind: 'random', id: pickRandomWord(today, undefined, done).id })
  }

  function newRandom() {
    const avoid = screen.kind === 'random' ? screen.id : undefined
    show({ kind: 'random', id: pickRandomWord(today, avoid, finishedIds()).id })
  }

  function resetProgress() {
    clearProgress()
    setResults({})
    setStarted([])
    show({ kind: 'daily', date: pacificDate() })
  }

  const known = game ? keyboardMarks(game) : {}
  const revealed = word && game ? boardSlots(word.answer, game.found, game.status !== 'playing') : []
  const number = screen.kind === 'daily' ? puzzleIndex(screen.date) : null

  return {
    today,
    screen,
    game,
    word,
    draft,
    setDraft: (value: string) => setDraft(sanitize(value)),
    results,
    started,
    helpOpen,
    openHelp: () => setHelpOpen(true),
    closeHelp: () => {
      saveHelpSeen()
      setHelpOpen(false)
    },
    known,
    revealed,
    puzzleLabel: number === null ? 'Practice' : `#${number + 1}`,
    hints: game && word
      ? {
          letter: canSpend(game, 2) && Boolean(pickHintLetter(word.answer, game.found)),
          category: canSpend(game, 1) && !game.showCategory,
          description: canSpend(game, 2) && !game.showDescription,
        }
      : { letter: false, category: false, description: false },
    commit,
    hint,
    goToday,
    goCalendar: () => show({ kind: 'calendar' }),
    goDate: (date: string) => show({ kind: 'daily', date }),
    goRandom,
    newRandom,
    resetProgress,
    share: async () => {
      try {
        await navigator.clipboard.writeText(puzzleLink(screen, pacificDate()))
        return true
      } catch {
        return false
      }
    },
  }
}
