import type { Category, Word } from './types.ts'
import { CATEGORY_LABEL } from './types.ts'
import { SCHEDULE, addDays, puzzleIndex } from './daily.ts'

type WordFile = { letter: string; words: Word[] }

const modules = import.meta.glob('../../words/*.json', { eager: true })

function unwrap(mod: unknown): WordFile {
  if (mod && typeof mod === 'object' && 'default' in mod) {
    return (mod as { default: WordFile }).default
  }
  return mod as WordFile
}

export const WORDS: Word[] = Object.values(modules)
  .flatMap((mod) => unwrap(mod).words)
  .sort((a, b) => a.answer.localeCompare(b.answer))

export const WORD_BY_ID = new Map(WORDS.map((word) => [word.id, word]))

const scheduled = new Set(SCHEDULE.order)
if (scheduled.size !== SCHEDULE.order.length) {
  throw new Error('Daily schedule has a repeated food')
}
for (const id of SCHEDULE.order) {
  if (!WORD_BY_ID.has(id)) throw new Error(`Schedule is missing ${id}`)
}

export function categoryLabel(category: string): string {
  return CATEGORY_LABEL[category as Category] ?? category
}

export function wordForDate(iso: string): Word | null {
  const index = puzzleIndex(iso)
  if (index === null) return null
  return WORD_BY_ID.get(SCHEDULE.order[index] ?? '') ?? null
}

function reservedIds(today: string, avoid?: string): Set<string> {
  const blocked = new Set<string>()
  if (avoid) blocked.add(avoid)
  SCHEDULE.order.forEach((id, index) => {
    if (addDays(SCHEDULE.start, index) >= today) blocked.add(id)
  })
  return blocked
}

export function randomPool(today: string, avoid?: string, done?: Iterable<string>): Word[] {
  const reserved = reservedIds(today, avoid)
  const blocked = new Set(reserved)
  for (const id of done ?? []) blocked.add(id)
  const fresh = WORDS.filter((word) => !blocked.has(word.id))
  if (fresh.length > 0) return fresh
  const repeats = WORDS.filter((word) => !reserved.has(word.id))
  return repeats.length > 0 ? repeats : WORDS.filter((word) => word.id !== avoid)
}

function puzzleCode(id: string): string {
  let hash = 2166136261
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}

const ID_BY_CODE = new Map<string, string>()
for (const word of WORDS) {
  const code = puzzleCode(word.id)
  const prior = ID_BY_CODE.get(code)
  if (prior) throw new Error(`Puzzle link collision ${prior} ${word.id}`)
  ID_BY_CODE.set(code, word.id)
}

export function codeForWord(id: string): string {
  return puzzleCode(id)
}

export function wordIdForCode(code: string): string | null {
  return ID_BY_CODE.get(code) ?? null
}

export function pickRandomWord(today: string, avoid?: string, done?: Iterable<string>): Word {
  const pool = randomPool(today, avoid, done)
  const choice = pool[Math.floor(Math.random() * pool.length)]
  if (!choice) throw new Error('No foods available')
  return choice
}

const samplePool = randomPool('2026-11-30', 'biscuit', ['falafel'])
const sampleIds = new Set(samplePool.map((word) => word.id))
if (sampleIds.has('falafel') || sampleIds.has('biscuit') || sampleIds.has('kiwi')) {
  throw new Error('random repeats a finished or current food')
}
if (!sampleIds.has('potato-chips')) throw new Error('random can use an earlier day')
const futureIds = new Set(SCHEDULE.order.filter((_, index) => addDays(SCHEDULE.start, index) > '2026-11-30'))
if (samplePool.some((word) => futureIds.has(word.id))) throw new Error('random uses a future food')
