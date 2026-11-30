import dictUrl from '../assets/english-words.txt?url'
import { WORD_BY_ID } from './words.ts'

let words: Set<string> | null = null
let pending: Promise<Set<string>> | null = null

function loadDictionary(): Promise<Set<string>> {
  if (words) return Promise.resolve(words)
  if (!pending) {
    pending = fetch(dictUrl)
      .then((response) => {
        if (!response.ok) throw new Error('dictionary')
        return response.text()
      })
      .then((text) => {
        const dict = new Set(text.trim().split('\n'))
        for (const word of WORD_BY_ID.values()) {
          for (const part of word.answer.split(' ')) dict.add(part)
        }
        words = dict
        return dict
      })
      .catch((error: unknown) => {
        pending = null
        throw error
      })
  }
  return pending
}

void loadDictionary()

export async function realWords(parts: string[]): Promise<boolean> {
  const dict = await loadDictionary()
  return parts.every((part) => dict.has(part.toLowerCase()))
}
