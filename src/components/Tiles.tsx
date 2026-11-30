import type { CSSProperties } from 'react'

type Cell = { char: string; mark?: 'revealed' | 'answer' | 'draft'; pop?: boolean; win?: boolean; order?: number }

function TileRow({ cells }: { cells: Cell[] }) {
  const count = cells.length
  return (
    <div
      className="grid w-full gap-1.5"
      style={{
        maxWidth: `calc(${count} * 2.45rem + ${(count - 1) * 0.375}rem)`,
        gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
      }}
    >
      {cells.map((cell, index) => (
        <div
          key={index}
          className="tile text-[clamp(0.75rem,2.6vw,1.05rem)]"
          data-mark={cell.mark === 'draft' ? undefined : cell.mark}
          data-draft={cell.mark === 'draft' ? '1' : undefined}
          data-pop={cell.pop ? '1' : undefined}
          data-win={cell.win ? '1' : undefined}
          style={cell.win ? ({ '--i': cell.order ?? 0 } as CSSProperties) : undefined}
        >
          {cell.char}
        </div>
      ))}
    </div>
  )
}

export function Pattern({
  answer,
  revealed,
  draft,
  solving,
  pop,
  win,
  found,
  lost,
}: {
  answer: string
  revealed: (string | null)[]
  draft: string
  solving: boolean
  pop: boolean[]
  win: boolean
  found: string[]
  lost: boolean
}) {
  const upper = answer.toUpperCase()
  const earned = new Set(found)
  const built = [...upper].reduce<{ cells: (Cell | null)[]; hidden: number; order: number }>(
    (state, letter, index) => {
      if (letter === ' ') return { ...state, cells: [...state.cells, null] }
      const shown = revealed[index]
      if (shown) {
        const giveaway = lost && !earned.has(shown)
        return {
          ...state,
          cells: [
            ...state.cells,
            {
              char: shown,
              mark: giveaway ? 'answer' : 'revealed',
              pop: pop[index] === true,
              win: win && !giveaway,
              order: state.order,
            },
          ],
          order: state.order + 1,
        }
      }
      if (!solving) return { ...state, cells: [...state.cells, { char: '' }] }
      const typed = draft[state.hidden] ?? ''
      return {
        ...state,
        cells: [...state.cells, { char: typed, mark: typed ? 'draft' : undefined }],
        hidden: state.hidden + 1,
      }
    },
    { cells: [], hidden: 0, order: 0 },
  )
  const words = upper.split(' ')
  const rows = words.map((word, wordIndex) => {
    const start = words.slice(0, wordIndex).reduce((sum, part) => sum + part.length + 1, 0)
    const cells = [...word].map((_, index) => built.cells[start + index] ?? { char: '' })
    return { word, cells }
  })
  const letters = upper.replace(/ /g, '').length
  const inline = words.length > 1 && letters <= 8

  if (inline) {
    return (
      <div className="flex w-full items-center justify-center">
        {rows.map((row, index) => (
          <div key={`${row.word}-${index}`} className="min-w-0" style={{ flex: row.word.length, marginLeft: index ? '1.25rem' : 0 }}>
            <TileRow cells={row.cells} />
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center gap-2">
      {rows.map((row, index) => (
        <TileRow key={`${row.word}-${index}`} cells={row.cells} />
      ))}
    </div>
  )
}
