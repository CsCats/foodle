import { answerLetters, compact, pickHintLetter, sanitize, solvedBy } from './score.ts'
import type { Mark, SavedGame } from './types.ts'

// A try pays for one distinct letter. One spare covers a miss. Short foods stay at 4, long ones stop at 12.
export function guessBudget(answer: string): number {
  return Math.min(12, Math.max(4, answerLetters(answer).length + 1))
}

export function freshGame(wordId: string, answer: string): SavedGame {
  const budget = guessBudget(answer)
  return {
    wordId,
    budget,
    guessesLeft: budget,
    found: [],
    missed: [],
    tried: [],
    showCategory: false,
    showDescription: false,
    status: 'playing',
  }
}

export function canSpend(game: SavedGame, cost: number): boolean {
  return game.status === 'playing' && game.guessesLeft - cost >= 1
}

export function keyboardMarks(game: SavedGame): Record<string, Mark> {
  return {
    ...Object.fromEntries(game.found.map((letter) => [letter, 'correct' as const])),
    ...Object.fromEntries(game.missed.map((letter) => [letter, 'absent' as const])),
  }
}

function withLetters(current: string[], extra: string[]): string[] {
  return extra.reduce((list, letter) => (list.includes(letter) ? list : [...list, letter]), current)
}

function settle(
  game: SavedGame,
  answer: string,
  found: string[],
  missed: string[],
  tried: string[],
  cost: number,
): SavedGame {
  const win = solvedBy(answer, found)
  const guessesLeft = game.guessesLeft - cost
  return {
    ...game,
    found: win ? answerLetters(answer) : found,
    missed,
    tried,
    guessesLeft,
    status: win ? 'won' : guessesLeft === 0 ? 'lost' : 'playing',
  }
}

export function applyGuess(game: SavedGame, answer: string, raw: string): { game: SavedGame; message: string } {
  if (game.status !== 'playing') return { game, message: '' }
  const packed = compact(sanitize(raw))
  if (!packed) return { game, message: 'Type a letter' }

  const target = compact(sanitize(answer))
  const inAnswer = new Set(target)

  if (packed.length !== 1 && packed.length !== target.length) {
    return { game, message: 'Fill every blank' }
  }

  if (packed.length === 1) {
    if (game.found.includes(packed) || game.missed.includes(packed)) {
      return { game, message: 'Already tried' }
    }
    const found = inAnswer.has(packed) ? [...game.found, packed] : game.found
    const missed = inAnswer.has(packed) ? game.missed : [...game.missed, packed]
    return { game: settle(game, answer, found, missed, game.tried, 1), message: '' }
  }

  if (game.tried.includes(packed)) return { game, message: 'Already tried' }
  if (packed === target) {
    return { game: settle(game, answer, answerLetters(answer), game.missed, game.tried, 1), message: '' }
  }

  const letters = [...new Set(packed)]
  const found = withLetters(game.found, letters.filter((letter) => inAnswer.has(letter)))
  const missed = withLetters(game.missed, letters.filter((letter) => !inAnswer.has(letter)))
  return { game: settle(game, answer, found, missed, [...game.tried, packed], 1), message: '' }
}

export function applyHint(
  game: SavedGame,
  answer: string,
  kind: 'letter' | 'category' | 'description',
): { game: SavedGame; message: string } {
  const cost = kind === 'category' ? 1 : 2
  if (!canSpend(game, cost)) return { game, message: 'Save your last try' }
  if (kind === 'letter') {
    const letter = pickHintLetter(answer, game.found)
    if (!letter) return { game, message: 'Nothing hidden' }
    return { game: settle(game, answer, [...game.found, letter], game.missed, game.tried, cost), message: '' }
  }
  if (kind === 'category') {
    if (game.showCategory) return { game, message: '' }
    const next = settle(game, answer, game.found, game.missed, game.tried, cost)
    return { game: { ...next, showCategory: true }, message: '' }
  }
  if (game.showDescription) return { game, message: '' }
  const next = settle(game, answer, game.found, game.missed, game.tried, cost)
  return { game: { ...next, showDescription: true }, message: '' }
}

function assertGame() {
  const mushroom = 'mushroom'
  const start = freshGame('x', mushroom)
  if (start.budget !== 7 || start.guessesLeft !== 7) throw new Error('budget')
  if (guessBudget('naan') !== 4 || guessBudget('tea') !== 4 || guessBudget('turkey sandwich') !== 12) {
    throw new Error('budget scale')
  }

  const hit = applyGuess(start, mushroom, 'm')
  if (hit.game.found.join('') !== 'M' || hit.game.guessesLeft !== 6) throw new Error('letter hit')

  const miss = applyGuess(hit.game, mushroom, 'z!')
  if (!miss.game.missed.includes('Z') || miss.game.guessesLeft !== 5) throw new Error('letter miss')

  const again = applyGuess(miss.game, mushroom, 'M')
  if (again.message !== 'Already tried' || again.game.guessesLeft !== 5) throw new Error('repeat letter')

  const win = applyGuess(freshGame('x', 'snow cone'), 'snow cone', 'snowcone')
  if (win.game.status !== 'won') throw new Error('spacing should not matter')

  const punct = applyGuess(freshGame('x', 'Salt'), 'Salt', 'salt!!')
  if (punct.game.status !== 'won') throw new Error('case and punctuation')

  const dumped = applyGuess(freshGame('x', mushroom), mushroom, 'abcdefghijklmnopqrstuvwxyz')
  if (dumped.game.guessesLeft !== 7 || dumped.game.tried.length !== 0 || dumped.message !== 'Fill every blank') {
    throw new Error('reject a guess that is not the whole food')
  }

  const probe = applyGuess(freshGame('x', mushroom), mushroom, 'meatloaf')
  if (probe.game.status !== 'playing' || probe.game.guessesLeft !== 6) throw new Error('word probe costs one')
  if (['M', 'O'].some((letter) => !probe.game.found.includes(letter))) throw new Error('probe reveals hits')
  if (!['E', 'A', 'T', 'L', 'F'].every((letter) => probe.game.missed.includes(letter))) throw new Error('probe marks misses')

  const repeatWord = applyGuess(probe.game, mushroom, 'meatloaf')
  if (repeatWord.message !== 'Already tried') throw new Error('repeat word')

  const bananas = applyGuess(freshGame('x', 'biscuit'), 'biscuit', 'bananas')
  if (bananas.game.status !== 'playing' || bananas.game.found.join('') !== 'BS') throw new Error('bananas is not biscuit')
  if (!bananas.game.missed.includes('A') || !bananas.game.missed.includes('N')) throw new Error('bananas marks its misses')
  const last = applyGuess({ ...freshGame('x', 'biscuit'), guessesLeft: 1 }, 'biscuit', 'bananas')
  if (last.game.status !== 'lost' || last.game.found.join('') !== 'BS') throw new Error('a last wrong guess is not a win')

  const reveal = applyHint(freshGame('x', mushroom), mushroom, 'letter')
  if (reveal.game.guessesLeft !== 5 || reveal.game.found.length !== 1) throw new Error('reveal costs two')
  const category = applyHint(freshGame('x', mushroom), mushroom, 'category')
  if (category.game.guessesLeft !== 6 || !category.game.showCategory) throw new Error('category costs one')
}

assertGame()
