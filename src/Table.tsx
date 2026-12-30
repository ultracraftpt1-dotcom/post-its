import { useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import {
  CloseIcon, ColumnAddIcon, ColumnRemoveIcon, RowAddIcon, RowRemoveIcon,
} from './icons'
import { caretTo } from './RichText'

const MAX_ROWS = 100
const MAX_COLUMNS = 20
type Cell = [row: number, column: number]

/** A primeira linha é o cabeçalho. */
export function TableView({ rows, height }: { rows: string[][]; height?: number }) {
  return (
    <div className="table">
      <table style={{ height }}>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((text, c) => {
                const Tag = r ? 'td' : 'th'
                return <Tag key={c} data-cell={`${r},${c}`}>{text}</Tag>
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

interface Props {
  rows: string[][]
  height?: number
  focus?: Cell
  onChange: (rows: string[][], typing: boolean) => void
  /** Só nas tabelas dentro de um post-it; as soltas apagam-se inteiras. */
  onRemove?: () => void
}

export function TableEditor({ rows: initial, height, focus, onChange, onRemove }: Props) {
  // Rascunho local, pela mesma razão que no texto da nota.
  const [rows, setRows] = useState(initial)
  const latest = useRef(initial)
  const active = useRef<Cell>(focus ?? [initial.length - 1, initial[0].length - 1])
  const next = useRef<Cell | undefined>(focus)
  const table = useRef<HTMLTableElement>(null)

  useLayoutEffect(() => {
    if (!next.current) return
    const [r, c] = next.current
    next.current = undefined
    const el = table.current!.querySelector<HTMLTextAreaElement>(`[data-cell="${r},${c}"] textarea`)
    if (el) caretTo(el, el.value.length)
  })

  const commit = (value: string[][], goTo?: Cell) => {
    latest.current = value
    next.current = goTo
    setRows(value)
    onChange(value, !goTo)
  }
  const [rowCount, columnCount] = [rows.length, rows[0].length]

  const addRow = (column = active.current[1]) => {
    if (rowCount >= MAX_ROWS) return
    const at = active.current[0] + 1
    commit(latest.current.toSpliced(at, 0, Array(columnCount).fill('')), [at, column])
  }
  const addColumn = () => {
    if (columnCount >= MAX_COLUMNS) return
    const [r, c] = active.current
    commit(latest.current.map((row) => row.toSpliced(c + 1, 0, '')), [r, c + 1])
  }
  const removeRow = () => {
    const [r, c] = active.current
    commit(latest.current.toSpliced(r, 1), [Math.max(0, Math.min(r, rowCount - 2)), c])
  }
  const removeColumn = () => {
    const [r, c] = active.current
    commit(latest.current.map((row) => row.toSpliced(c, 1)), [r, Math.max(0, Math.min(c, columnCount - 2))])
  }

  const onKeyDown = (r: number, c: number) => (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (r === rowCount - 1) return addRow(c)
      next.current = [r + 1, c]
      setRows([...latest.current])
    } else if (e.key === 'Tab' && !e.shiftKey && r === rowCount - 1 && c === columnCount - 1) {
      e.preventDefault()
      addRow(0)
    }
  }

  /** Colar do Excel ou do Google Sheets preenche a tabela a partir desta célula. */
  const onPaste = (r: number, c: number) => (e: ClipboardEvent) => {
    const text = e.clipboardData.getData('text/plain').replace(/\r?\n$/, '')
    if (!text.includes('\t')) return
    e.preventDefault()
    const pasted = text.split(/\r?\n/).map((line) => line.split('\t'))
    const height = Math.min(MAX_ROWS, Math.max(rowCount, r + pasted.length))
    const width = Math.min(MAX_COLUMNS, Math.max(columnCount, c + Math.max(...pasted.map((p) => p.length))))
    commit(
      Array.from({ length: height }, (_, y) =>
        Array.from({ length: width }, (_, x) => pasted[y - r]?.[x - c] ?? latest.current[y]?.[x] ?? ''),
      ),
      [r, c],
    )
  }

  return (
    <div className="table nodrag nopan" onDoubleClick={(e) => e.stopPropagation()}>
      <table ref={table} style={{ height }}>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((text, c) => {
                const Tag = r ? 'td' : 'th'
                return (
                  <Tag key={c} data-cell={`${r},${c}`}>
                    <div className="cell">
                      <div className="mirror" aria-hidden="true">{text} </div>
                      <textarea
                        rows={1}
                        aria-label={`Linha ${r + 1}, coluna ${c + 1}`}
                        value={text}
                        onFocus={() => (active.current = [r, c])}
                        onKeyDown={onKeyDown(r, c)}
                        onPaste={onPaste(r, c)}
                        onChange={(e) =>
                          commit(latest.current.with(r, latest.current[r].with(c, e.target.value)))
                        }
                      />
                    </div>
                  </Tag>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="table-tools" role="toolbar" aria-label="Tabela" onMouseDown={(e) => e.preventDefault()}>
        <button aria-label="Juntar linha" title="Juntar linha" disabled={rowCount >= MAX_ROWS} onClick={() => addRow()}><RowAddIcon /></button>
        <button aria-label="Apagar linha" title="Apagar linha" disabled={rowCount < 2} onClick={removeRow}><RowRemoveIcon /></button>
        <button aria-label="Juntar coluna" title="Juntar coluna" disabled={columnCount >= MAX_COLUMNS} onClick={addColumn}><ColumnAddIcon /></button>
        <button aria-label="Apagar coluna" title="Apagar coluna" disabled={columnCount < 2} onClick={removeColumn}><ColumnRemoveIcon /></button>
        {onRemove && <button aria-label="Retirar tabela" title="Retirar tabela" onClick={onRemove}><CloseIcon /></button>}
      </div>
    </div>
  )
}
