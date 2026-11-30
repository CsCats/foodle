import type { Mark } from '../lib/types.ts'

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']

export function Keyboard({
  marks,
  picked,
  ready,
  spent,
  disabled,
  onKey,
}: {
  marks: Record<string, Mark>
  picked: string | null
  ready: boolean
  spent: string[]
  disabled: boolean
  onKey: (key: string) => void
}) {
  return (
    <div className="flex w-full flex-col gap-1.5">
      {ROWS.map((row, rowIndex) => (
        <div key={row} className="flex w-full gap-1">
          {rowIndex === 2 && (
            <button
              type="button"
              className="key min-w-0 flex-[2.15] text-[0.58rem]"
              data-ready={ready ? '1' : undefined}
              disabled={disabled}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onKey('ENTER')}
            >
              ENTER
            </button>
          )}
          {[...row].map((letter) => (
            <button
              key={letter}
              type="button"
              className="key min-w-0 flex-1"
              data-mark={marks[letter]}
              data-spent={spent.includes(letter) ? '1' : undefined}
              data-picked={picked === letter ? '1' : undefined}
              aria-pressed={picked === letter}
              disabled={disabled}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onKey(letter)}
            >
              {letter}
            </button>
          ))}
          {rowIndex === 2 && (
            <button
              type="button"
              className="key min-w-0 flex-[1.35] text-base"
              disabled={disabled}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onKey('BACK')}
              aria-label="Delete"
            >
              ⌫
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
