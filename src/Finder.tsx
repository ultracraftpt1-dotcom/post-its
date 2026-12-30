import { useViewport } from '@xyflow/react'
import { useRef, useState, type RefObject } from 'react'
import { CrowdIcon, SearchIcon } from './icons'
import { NOTE_HEIGHT, NOTE_WIDTH, search, titleOf, type Board, type Note } from './model'

/** Procura por título e leva até lá. */
export function Finder({ board, panel, onGo, onCrowd }: {
  board: Board
  panel: RefObject<HTMLDivElement | null>
  onGo: (note: Note) => void
  onCrowd: () => void
}) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const found = open ? search(board, query) : []
  const close = () => panel.current!.hidePopover()
  const go = (note: Note) => {
    close()
    onGo(note)
  }

  return (
    <div
      ref={panel}
      id="finder"
      popover="auto"
      className="finder"
      role="dialog"
      aria-label="Encontrar post-it"
      onToggle={(e) => {
        const isOpen = e.newState === 'open'
        setOpen(isOpen)
        setIndex(0)
        if (isOpen) input.current!.focus()
        else setQuery('')
      }}
    >
      <label className="finder-field">
        <SearchIcon />
        <input
          ref={input}
          type="text"
          enterKeyHint="go"
          aria-label="Título do post-it"
          placeholder="Título do post-it"
          autoComplete="off"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              // Ao fechar, o foco volta ao botão da lupa e o Enter abria-a outra vez.
              e.preventDefault()
              if (found[index]) go(found[index])
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const step = e.key === 'ArrowDown' ? 1 : -1
              if (found.length) setIndex((index + step + found.length) % found.length)
            }
          }}
        />
      </label>
      <button
        className="finder-crowd"
        onClick={() => {
          close()
          onCrowd()
        }}
      >
        <CrowdIcon /> Ir para onde há mais post-its
      </button>
      {found.length > 0 && (
        <ul>
          {found.map((note, i) => (
            <li key={note.id}>
              <button
                data-color={note.color}
                data-current={i === index || undefined}
                ref={i === index ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                onClick={() => go(note)}
              >
                <span className="dot" /> <span className="finder-title">{titleOf(note)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && !found.length && query && <p>Nenhum post-it com “{query}”.</p>}
    </div>
  )
}

/** Aparece quando se anda pelo quadro e já não há nada à vista. */
export function BackToNotes({ board, onClick }: { board: Board; onClick: () => void }) {
  const { x, y, zoom } = useViewport()
  // O quadro ocupa a janela toda.
  const { innerWidth: width, innerHeight: height } = window
  if (!board.notes.length) return null
  const visible = board.notes.some((n) => {
    const left = n.x * zoom + x
    const top = n.y * zoom + y
    return (
      left < width && left + (n.width ?? NOTE_WIDTH) * zoom > 0 &&
      top < height && top + (n.height ?? NOTE_HEIGHT) * zoom > 0
    )
  })
  if (visible) return null
  return <button className="back-to-notes" onClick={onClick}><CrowdIcon /> Voltar aos post-its</button>
}
