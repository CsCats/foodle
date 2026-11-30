const RARITY = 'ETAOINSHRDLCUMWFGYPBVKJXQZ'

export function sanitize(input: string): string {
  return input
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[-_/]+/g, ' ')
    .replace(/[^A-Z\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48)
}

export function compact(value: string): string {
  return value.replace(/\s+/g, '')
}

export function answerLetters(answer: string): string[] {
  return [...new Set(compact(sanitize(answer)))]
}

export function boardSlots(answer: string, found: string[], solved: boolean): (string | null)[] {
  const target = sanitize(answer)
  const known = new Set(found)
  return [...target].map((letter) => {
    if (letter === ' ') return null
    return solved || known.has(letter) ? letter : null
  })
}

export function solvedBy(answer: string, found: string[]): boolean {
  const known = new Set(found)
  return answerLetters(answer).every((letter) => known.has(letter))
}

export function pickHintLetter(answer: string, found: string[]): string | null {
  const known = new Set(found)
  const hidden = answerLetters(answer).filter((letter) => !known.has(letter))
  hidden.sort((a, b) => RARITY.indexOf(b) - RARITY.indexOf(a))
  return hidden[0] ?? null
}

function assertScore() {
  if (sanitize('  fried-chicken!! ') !== 'FRIED CHICKEN') throw new Error('sanitize')
  if (compact('fried chicken') !== 'FRIEDCHICKEN'.toLowerCase() && compact('FRIED CHICKEN') !== 'FRIEDCHICKEN') {
    throw new Error('compact')
  }
  const slots = boardSlots('fried chicken', ['F', 'I'], false)
  if (slots[0] !== 'F' || slots[1] !== null || slots[8] !== 'I') throw new Error('board')
  if (!solvedBy('snow cone', ['S', 'N', 'O', 'W', 'C', 'E'])) throw new Error('solved')
  if (solvedBy('snow cone', ['S'])) throw new Error('not solved yet')
}

assertScore()
