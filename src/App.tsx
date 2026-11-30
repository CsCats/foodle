import { useEffect, useRef, useState } from 'react'
import { Calendar } from './components/Calendar.tsx'
import { Dialog } from './components/Dialog.tsx'
import { Keyboard } from './components/Keyboard.tsx'
import { Pattern } from './components/Tiles.tsx'
import { formatDay } from './lib/daily.ts'
import { realWords } from './lib/dictionary.ts'
import { compact, sanitize } from './lib/score.ts'
import { categoryLabel } from './lib/words.ts'
import { useFoodle } from './useFoodle.ts'

type HintKind = 'letter' | 'category' | 'description'

const HINTS: Record<HintKind, { label: string; detail: string; cost: number }> = {
  letter: { label: 'Reveal', detail: 'Show a letter', cost: 2 },
  category: { label: 'Category', detail: 'Show the category', cost: 1 },
  description: { label: 'Clue', detail: 'Show a clue', cost: 2 },
}

function blankCount(answer: string, revealed: (string | null)[]): number {
  return [...answer.toUpperCase()].reduce(
    (count, letter, index) => count + (letter !== ' ' && !revealed[index] ? 1 : 0),
    0,
  )
}

function filledGuess(answer: string, revealed: (string | null)[], draft: string): string {
  let index = 0
  return [...answer.toUpperCase()].reduce((out, letter, slot) => {
    if (letter === ' ') return `${out} `
    if (revealed[slot]) return `${out}${revealed[slot]}`
    const next = `${out}${draft[index] ?? ''}`
    index += 1
    return next
  }, '')
}

export default function App() {
  const foodle = useFoodle()
  const {
    today,
    screen,
    game,
    word,
    draft,
    setDraft,
    results,
    helpOpen,
    known,
    revealed,
    puzzleLabel,
    hints,
    commit,
  } = foodle
  const playing = game?.status === 'playing'
  const onToday = screen.kind === 'daily' && screen.date === today
  const puzzleId = word?.id ?? (screen.kind === 'daily' ? screen.date : screen.kind)
  const revealKey = revealed.map((cell) => cell ?? '·').join('')
  const [tracked, setTracked] = useState(puzzleId)
  const [mode, setMode] = useState<'letter' | 'solve'>('letter')
  const [picked, setPicked] = useState<string | null>(null)
  const [armed, setArmed] = useState<HintKind | null>(null)
  const [copied, setCopied] = useState(false)
  const [toast, setToast] = useState('')
  const [toastKey, setToastKey] = useState(0)
  const [shake, setShake] = useState(0)
  const [celebrate, setCelebrate] = useState(false)
  const [statusSeen, setStatusSeen] = useState(game?.status)
  const [seenReveal, setSeenReveal] = useState(revealKey)
  const [pop, setPop] = useState<boolean[]>([])
  const [spentKeys, setSpentKeys] = useState<string[]>([])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [resetAsk, setResetAsk] = useState(false)
  const toastTimer = useRef(0)
  const copyTimer = useRef(0)
  const hintRef = useRef<HTMLDivElement>(null)
  const livePuzzle = useRef(puzzleId)
  const checking = useRef(false)

  if (tracked !== puzzleId) {
    setTracked(puzzleId)
    setPicked(null)
    setArmed(null)
    setCopied(false)
    setToast('')
    setShake(0)
    setCelebrate(false)
    setPop([])
    setSpentKeys([])
    setStatusSeen(game?.status)
    setSeenReveal(revealKey)
  } else if (statusSeen !== game?.status || seenReveal !== revealKey) {
    if (statusSeen === 'playing' && game?.status === 'won') setCelebrate(true)
    if (statusSeen !== game?.status) setStatusSeen(game?.status)
    if (seenReveal !== revealKey) {
      const prev = seenReveal
      setSeenReveal(revealKey)
      setPop(
        game?.status === 'playing'
          ? revealed.map((cell, index) => Boolean(cell) && prev[index] === '·')
          : [],
      )
    }
  }

  useEffect(() => {
    livePuzzle.current = puzzleId
    window.clearTimeout(toastTimer.current)
    window.clearTimeout(copyTimer.current)
  }, [puzzleId])

  useEffect(() => {
    if (!armed) return
    const close = (event: PointerEvent) => {
      if (hintRef.current?.contains(event.target as Node)) return
      const target = event.target
      const key = target instanceof HTMLElement ? target.closest('.key') : null
      if (key?.textContent?.trim() === 'ENTER') return
      setArmed(null)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setArmed(null)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [armed])

  const blanks = word ? blankCount(word.answer, revealed) : 0
  const ready = mode === 'letter' ? Boolean(picked) : draft.length === blanks && blanks > 0

  function pickMode(next: 'letter' | 'solve') {
    if (next === mode) return
    setMode(next)
    setPicked(null)
    setArmed(null)
    setDraft('')
    setSpentKeys([])
  }

  function showToast(text: string, shakeBoard: boolean) {
    setToast(text)
    setToastKey((value) => value + 1)
    if (shakeBoard) setShake((value) => value + 1)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 1600)
  }

  async function press(key: string) {
    if (!playing || !word || !game || helpOpen || settingsOpen || checking.current) return
    if (key !== 'ENTER' && key !== 'BACK' && !/^[A-Z]$/.test(key)) return
    if (key === 'ENTER' && armed) {
      confirmHint()
      return
    }
    setArmed(null)
    if (key === 'ENTER') {
      if (mode === 'letter') {
        if (!picked) {
          showToast('Pick a letter', true)
          return
        }
        const letter = picked
        setPicked(null)
        const note = commit(letter)
        if (note) showToast(note, false)
        else if (!word.answer.toUpperCase().includes(letter)) setSpentKeys([letter])
        else setSpentKeys([])
        return
      }
      if (draft.length !== blanks) {
        showToast('Not enough letters', true)
        return
      }
      const filled = filledGuess(word.answer, revealed, draft)
      const stamp = puzzleId
      if (compact(sanitize(filled)) !== compact(sanitize(word.answer))) {
        checking.current = true
        let allowed = true
        try {
          allowed = await realWords(filled.toLowerCase().split(' ').filter((part) => part.length > 0))
        } catch {
          allowed = true
        }
        checking.current = false
        if (livePuzzle.current !== stamp) return
        if (!allowed) {
          showToast('Not in word list', true)
          return
        }
      }
      const note = commit(filled)
      if (note) showToast(note, false)
      else {
        const answer = word.answer.toUpperCase()
        const misses = [...new Set(compact(sanitize(filled)))].filter(
          (letter) => !answer.includes(letter) && !game.missed.includes(letter),
        )
        setSpentKeys(misses)
        if (compact(sanitize(filled)) !== compact(sanitize(answer))) setShake((value) => value + 1)
      }
      return
    }
    if (key === 'BACK') {
      if (mode === 'solve') setDraft(draft.slice(0, -1))
      else setPicked(null)
      return
    }
    if (!/^[A-Z]$/.test(key)) return
    if (mode === 'solve') {
      if (draft.length >= blanks) return
      setDraft(`${draft}${key}`)
      return
    }
    if (picked === key) {
      setPicked(null)
      return
    }
    setPicked(key)
  }

  function confirmHint() {
    if (!armed) return
    const note = foodle.hint(armed)
    setArmed(null)
    if (note) showToast(note, false)
  }

  useEffect(() => {
    if (!playing || helpOpen || settingsOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === ' ') {
        event.preventDefault()
        return
      }
      const target = event.target
      const focused = target instanceof HTMLElement ? target.closest('button, a, input, textarea') : null
      if (focused && event.key === 'Enter') {
        const enterKey = focused.classList.contains('key') && focused.textContent?.trim() === 'ENTER'
        if (enterKey) return
        const label = focused.textContent?.trim()
        if (armed && (label === 'Cancel' || label === 'Use')) {
          event.preventDefault()
          if (focused instanceof HTMLElement) focused.click()
          return
        }
        event.preventDefault()
        if (!focused.classList.contains('key') && focused instanceof HTMLElement) focused.blur()
        void press('ENTER')
        return
      }
      if (focused && !focused.classList.contains('key') && focused instanceof HTMLElement) focused.blur()
      if (event.key === 'Enter') {
        event.preventDefault()
        void press('ENTER')
      } else if (event.key === 'Backspace') {
        event.preventDefault()
        void press('BACK')
      } else if (/^[a-z]$/i.test(event.key)) {
        event.preventDefault()
        void press(event.key.toUpperCase())
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const subtitle = screen.kind === 'random' ? 'Random' : screen.kind === 'daily' && word ? `${puzzleLabel} · ${formatDay(screen.date)}` : ''

  function closeSettings() {
    setSettingsOpen(false)
    setResetAsk(false)
  }

  return (
    <div className="mx-auto flex h-dvh max-w-md flex-col px-4">
      <header className="shrink-0 pt-3">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center">
          <div className="flex gap-2">
            <button type="button" className="icon-btn mx-0" aria-label="How to play" onClick={foodle.openHelp}>
              ?
            </button>
            <button
              type="button"
              className="icon-btn mx-0"
              aria-label="Settings"
              aria-pressed={settingsOpen}
              onClick={() => setSettingsOpen(true)}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M1.5 5.2h4.4M9.8 5.2H14.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                <circle cx="8" cy="5.2" r="1.65" fill="none" stroke="currentColor" strokeWidth="1.5" />
                <path d="M1.5 10.8h2.6M8.4 10.8H14.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                <circle cx="6.2" cy="10.8" r="1.65" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </button>
          </div>
          <h1 className="text-center text-[1.05rem] font-semibold tracking-[0.28em]">FOODLE</h1>
          <div className="flex items-center justify-end gap-2">
            {!onToday && (
              <button
                type="button"
                className="icon-btn today-btn"
                aria-label="Today's puzzle"
                onClick={(event) => {
                  foodle.goToday()
                  event.currentTarget.blur()
                }}
              >
                Today
              </button>
            )}
            <button
              type="button"
              className={`icon-btn mx-0 ${screen.kind === 'calendar' ? 'border-transparent bg-ink text-white' : ''}`}
              aria-label="Calendar"
              aria-pressed={screen.kind === 'calendar'}
              onClick={foodle.goCalendar}
            >
              <svg width="15" height="15" viewBox="0 0 15 15" aria-hidden="true">
                <rect x="2" y="3" width="11" height="10" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
                <path d="M2 6.5h11M5 2v2.5M10 2v2.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
            </button>
            <button
              type="button"
              className={`icon-btn icon-live mx-0 ${screen.kind === 'random' ? 'border-transparent bg-ink text-white' : ''}`}
              aria-label="Random"
              aria-pressed={screen.kind === 'random'}
              onClick={(event) => {
                if (screen.kind === 'random') foodle.newRandom()
                else foodle.goRandom()
                event.currentTarget.blur()
              }}
            >
              <svg width="15" height="15" viewBox="0 0 15 15" aria-hidden="true">
                <rect x="2" y="2" width="11" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4" />
                <circle cx="5.2" cy="5.2" r="0.9" fill="currentColor" />
                <circle cx="9.8" cy="5.2" r="0.9" fill="currentColor" />
                <circle cx="7.5" cy="7.5" r="0.9" fill="currentColor" />
                <circle cx="5.2" cy="9.8" r="0.9" fill="currentColor" />
                <circle cx="9.8" cy="9.8" r="0.9" fill="currentColor" />
              </svg>
            </button>
          </div>
        </div>
        <p className="mt-1 flex h-4 items-center justify-center text-xs text-muted">{subtitle}</p>
      </header>

      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto py-4">
        {screen.kind === 'calendar' ? (
          <Calendar today={today} results={results} started={foodle.started} onPick={foodle.goDate} />
        ) : !word || !game ? (
          <p className="px-6 pt-16 text-center text-sm text-muted">No food that day.</p>
        ) : (
          <div className="flex flex-1 flex-col gap-4">
            <div className="flex h-9 items-center justify-center">
              {toast && (
                <p key={toastKey} className="toast rounded-md bg-ink px-4 py-2 text-sm font-semibold text-white">
                  {toast}
                </p>
              )}
            </div>
            <div key={`${puzzleId}-${shake}`} className={shake > 0 ? 'jiggle' : undefined}>
              <Pattern
                answer={word.answer}
                revealed={revealed}
                draft={draft}
                solving={playing === true && mode === 'solve'}
                pop={pop}
                win={celebrate}
                found={game.found}
                lost={game.status === 'lost'}
              />
            </div>

            {game.status !== 'playing' && (
              <div className="guess-in rounded-2xl bg-card px-4 py-4 text-center">
                <p className="text-[0.68rem] font-semibold tracking-[0.16em] text-muted">
                  {game.status === 'won' ? 'GOT IT' : 'THE FOOD WAS'}
                </p>
                <p className="mt-1 text-2xl font-semibold tracking-[0.08em]">{word.answer.toUpperCase()}</p>
                <p className="mt-2 text-sm text-muted">{word.description}</p>
                <button
                  type="button"
                  className="share chip mt-4 rounded-full border border-line px-3.5 py-1.5 text-sm font-semibold"
                  aria-label={copied ? 'Copied' : 'Share this puzzle'}
                  onClick={() => {
                    void foodle.share().then((ok) => {
                      if (!ok) return
                      setCopied(true)
                      window.clearTimeout(copyTimer.current)
                      copyTimer.current = window.setTimeout(() => setCopied(false), 1400)
                    })
                  }}
                >
                  <span data-show={copied ? '0' : '1'} aria-hidden={copied}>
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                      <path d="M7 8.5V1.8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                      <path d="M4.4 4.2 7 1.6l2.6 2.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M2.6 6.2v5a1.2 1.2 0 0 0 1.2 1.2h6.4a1.2 1.2 0 0 0 1.2-1.2v-5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                    </svg>
                    Share this puzzle
                  </span>
                  <span data-show={copied ? '1' : '0'} aria-hidden={!copied}>
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                      <path d="M2.8 7.2 5.6 10 11.2 4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Copied
                  </span>
                </button>
              </div>
            )}

            {playing && (
              <div className="flex flex-col items-center gap-3">
                <Tries left={game.guessesLeft} budget={game.budget} />
                <div ref={hintRef} className="w-full">
                  <div className="grid h-9 w-full grid-cols-3 gap-2 text-sm">
                    {(Object.keys(HINTS) as HintKind[]).map((kind) => {
                      const used =
                        (kind === 'category' && game.showCategory) || (kind === 'description' && game.showDescription)
                      return (
                        <button
                          key={kind}
                          type="button"
                          aria-expanded={armed === kind}
                          disabled={!hints[kind]}
                          onClick={() => setArmed((current) => (current === kind ? null : kind))}
                          className={`chip h-9 truncate rounded-full border bg-card px-2 ${
                            armed === kind ? 'border-ink' : 'border-line'
                          } ${used ? 'text-muted' : ''} disabled:opacity-40`}
                        >
                          {HINTS[kind].label}
                        </button>
                      )
                    })}
                  </div>
                  <div className="relative mt-3 h-16">
                    <div className="flex h-full items-center justify-center">
                      {(game.showCategory || game.showDescription) && (
                        <dl className="grid w-fit max-w-full grid-cols-[max-content_minmax(0,max-content)] items-baseline gap-x-4 gap-y-3 text-left text-sm">
                          {game.showCategory && (
                            <>
                              <dt className="font-semibold tracking-wide text-muted">CATEGORY</dt>
                              <dd>{categoryLabel(word.category)}</dd>
                            </>
                          )}
                          {game.showDescription && (
                            <>
                              <dt className="font-semibold tracking-wide text-muted">CLUE</dt>
                              <dd>{word.description}</dd>
                            </>
                          )}
                        </dl>
                      )}
                    </div>
                    {armed && (
                      <div className="absolute inset-0 flex items-center justify-between gap-3 rounded-2xl bg-card px-4">
                        <div>
                          <p className="text-[0.8125rem] leading-5">{HINTS[armed].detail}</p>
                          <p className="text-xs leading-4 text-muted">
                            Costs {HINTS[armed].cost} {HINTS[armed].cost === 1 ? 'guess' : 'guesses'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                          <button type="button" className="chip rounded-full px-3 py-1.5 text-muted" onClick={() => setArmed(null)}>
                            Cancel
                          </button>
                          <button type="button" className="fill rounded-full bg-ink px-4 py-1.5 text-white" onClick={confirmHint}>
                            Use
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
            <div className="flex-1" />
          </div>
        )}
      </main>

      {screen.kind !== 'calendar' && word && game && playing && (
        <footer className="shrink-0 pb-3">
          <div className="relative grid grid-cols-2 rounded-full bg-line p-0.5 text-sm">
            <span className="mode-thumb" data-side={mode} aria-hidden="true" />
            <button
              type="button"
              disabled={mode === 'letter'}
              onClick={() => pickMode('letter')}
              className={`mode chip rounded-full border-0 bg-transparent py-1.5 ${mode === 'letter' ? 'text-white' : 'text-muted'}`}
              aria-pressed={mode === 'letter'}
            >
              Letter
            </button>
            <button
              type="button"
              disabled={mode === 'solve'}
              onClick={() => pickMode('solve')}
              className={`mode chip rounded-full border-0 bg-transparent py-1.5 ${mode === 'solve' ? 'text-white' : 'text-muted'}`}
              aria-pressed={mode === 'solve'}
            >
              Solve
            </button>
          </div>
          <div className="h-3" />
          <Keyboard
            marks={known}
            picked={mode === 'letter' ? picked : null}
            ready={ready && !armed}
            spent={spentKeys}
            disabled={helpOpen}
            onKey={(key) => void press(key)}
          />
        </footer>
      )}

      {settingsOpen && (
        <Dialog title="Settings" onClose={closeSettings}>
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold">Reset progress</p>
              <p className="mt-1 text-sm leading-5 text-muted">Clears your games and results.</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {resetAsk ? (
                <>
                  <button type="button" className="chip h-9 rounded-full px-4 text-sm text-muted" onClick={() => setResetAsk(false)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="danger h-9 rounded-full bg-accent px-4 text-sm text-white"
                    onClick={() => {
                      foodle.resetProgress()
                      closeSettings()
                    }}
                  >
                    Reset
                  </button>
                </>
              ) : (
                <button type="button" className="chip h-9 rounded-full border border-line px-4 text-sm font-semibold" onClick={() => setResetAsk(true)}>
                  Reset
                </button>
              )}
            </div>
          </div>
        </Dialog>
      )}

      {helpOpen && (
        <Dialog title="How to play" onClose={foodle.closeHelp}>
          <div className="space-y-4 text-sm leading-6">
            <p>Guess the food or drink before you run out of guesses.</p>
            <p>Each round, you can guess a single letter, the answer, or use a hint.</p>
            <div>
              <p className="font-semibold">Hints</p>
              <div className="mt-2 space-y-2">
                <p>Reveal fills in one letter. Costs 2 guesses.</p>
                <p>Category shows only the category. Costs 1 guess.</p>
                <p>Clue gives you a short hint. Costs 2 guesses.</p>
              </div>
            </div>
            <button type="button" className="fill w-full rounded-xl bg-ink py-2.5 text-white" onClick={foodle.closeHelp}>
              Play
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

function Tries({ left, budget }: { left: number; budget: number }) {
  const [pulse, setPulse] = useState<{ from: number; to: number } | null>(null)
  const seen = useRef(left)

  useEffect(() => {
    if (seen.current > left) setPulse({ from: left, to: seen.current })
    else setPulse(null)
    seen.current = left
  }, [left])

  useEffect(() => {
    if (!pulse) return
    const timer = window.setTimeout(() => setPulse(null), 450)
    return () => window.clearTimeout(timer)
  }, [pulse])

  return (
    <div className="flex gap-1.5" role="img" aria-label={`${left} of ${budget}`}>
      {Array.from({ length: budget }, (_, index) => (
        <span
          key={index}
          data-spent={pulse && index >= pulse.from && index < pulse.to ? '1' : undefined}
          className={`try h-2 w-2 rounded-full ${index < left ? 'bg-ink' : 'bg-line'}`}
        />
      ))}
    </div>
  )
}
