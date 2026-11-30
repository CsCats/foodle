import { useState, type ReactNode } from 'react'
import { formatMonth, lastScheduledDate, puzzleIndex, SCHEDULE } from '../lib/daily.ts'
import type { DayResult } from '../lib/types.ts'

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function monthParts(iso: string) {
  const [year, month] = iso.split('-').map(Number)
  return { year: year ?? 2026, month: month ?? 11 }
}

function pad(value: number) {
  return String(value).padStart(2, '0')
}

function monthOpen(year: number, month: number, today: string) {
  const first = `${year}-${pad(month)}-01`
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const last = `${year}-${pad(month)}-${pad(lastDay)}`
  const scheduleEnd = lastScheduledDate()
  if (first > today) return false
  return !(last < SCHEDULE.start || first > scheduleEnd)
}

export function Calendar({
  today,
  results,
  started,
  onPick,
}: {
  today: string
  results: Record<string, DayResult>
  started: string[]
  onPick: (date: string) => void
}) {
  const underway = new Set(started)
  const start = monthParts(SCHEDULE.start)
  const current = monthParts(today)
  const [zoom, setZoom] = useState<'month' | 'year'>('month')
  const [cursor, setCursor] = useState(current)
  const scheduleEnd = lastScheduledDate()

  const atStart = zoom === 'year' ? cursor.year <= start.year : cursor.year === start.year && cursor.month === start.month
  const atEnd =
    zoom === 'year'
      ? cursor.year >= current.year
      : cursor.year > current.year || (cursor.year === current.year && cursor.month >= current.month)

  function shift(delta: number) {
    if (zoom === 'year') {
      setCursor((value) => ({ ...value, year: value.year + delta }))
      return
    }
    const date = new Date(Date.UTC(cursor.year, cursor.month - 1 + delta, 1))
    setCursor({ year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 })
  }

  const first = new Date(Date.UTC(cursor.year, cursor.month - 1, 1))
  const lead = first.getUTCDay()
  const days = new Date(Date.UTC(cursor.year, cursor.month, 0)).getUTCDate()
  const cells = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, index) => index + 1),
  ]
  const trailing = (7 - (cells.length % 7)) % 7
  const weeks = [...cells, ...Array.from({ length: trailing }, () => null)]

  return (
    <section className="mx-auto w-full">
      <div className="mb-4 grid grid-cols-[2.5rem_1fr_2.5rem] items-center">
        <IconButton label="Previous" disabled={atStart} onClick={() => shift(-1)}>
          <Chevron direction="left" />
        </IconButton>
        <button
          type="button"
          className="quiet text-base font-semibold"
          onClick={() => setZoom((value) => (value === 'month' ? 'year' : 'month'))}
        >
          {zoom === 'month' ? formatMonth(cursor.year, cursor.month) : cursor.year}
        </button>
        <IconButton label="Next" disabled={atEnd} onClick={() => shift(1)}>
          <Chevron direction="right" />
        </IconButton>
      </div>

      {zoom === 'year' ? (
        <div className="grid grid-cols-3 gap-2">
          {MONTHS.map((name, index) => {
            const month = index + 1
            const open = monthOpen(cursor.year, month, today)
            const isCurrent = cursor.year === current.year && month === current.month
            return (
              <button
                key={name}
                type="button"
                disabled={!open}
                onClick={() => {
                  setCursor({ year: cursor.year, month })
                  setZoom('month')
                }}
                className={`month rounded-xl py-4 text-sm ${
                  open ? 'bg-card text-ink' : 'bg-card/50 text-muted/40'
                } ${isCurrent ? 'ring-2 ring-accent' : ''}`}
              >
                {name}
              </button>
            )
          })}
        </div>
      ) : (
        <div className="grid grid-cols-7 gap-1.5">
          {WEEKDAYS.map((day, index) => (
            <div key={`${day}${index}`} className="flex h-7 items-center justify-center text-[0.68rem] text-muted">
              {day}
            </div>
          ))}
          {weeks.map((day, index) => {
            if (day === null) return <div key={`blank-${index}`} />
            const iso = `${cursor.year}-${pad(cursor.month)}-${pad(day)}`
            const onSchedule = puzzleIndex(iso) !== null && iso >= SCHEDULE.start && iso <= scheduleEnd
            const future = iso > today
            const playable = onSchedule && !future
            const result = results[iso]
            const isToday = iso === today
            return (
              <button
                key={iso}
                type="button"
                disabled={future}
                onClick={() => onPick(iso)}
                className={`day relative flex aspect-square items-center justify-center rounded-lg text-sm ${
                  playable ? 'bg-card' : future ? 'text-muted/35' : 'text-muted'
                } ${isToday ? 'ring-2 ring-accent' : ''}`}
              >
                {day}
                {(result || underway.has(iso)) && (
                  <span
                    className={`absolute bottom-1 h-1.5 w-1.5 rounded-full ${
                      result?.status === 'won' ? 'bg-correct' : result ? 'bg-absent' : 'bg-present'
                    }`}
                  />
                )}
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="icon-btn"
    >
      {children}
    </button>
  )
}

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d={direction === 'left' ? 'M10 3 L5 8 L10 13' : 'M6 3 L11 8 L6 13'}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
