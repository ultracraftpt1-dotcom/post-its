import { useReactFlow, useViewport } from '@xyflow/react'
import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react'
import { CloseIcon } from './icons'
import { COLORS, lineUpTag, sameTag, TAG_CORNER, type Color, type Tag } from './model'
import { colorNames } from './names'

/** As etiquetas já usadas neste quadro, para repetir o nome e a cor. */
export const KnownTags = createContext<Tag[]>([])

const MAX_LENGTH = 40
const MARGIN = 10

interface Point {
  x: number
  y: number
}

interface EditorProps {
  tag: Tag
  /** Texto vazio apaga a etiqueta. */
  onDone: (tag: Tag) => void
  onCancel: () => void
}

function TagEditor({ tag, onDone, onCancel }: EditorProps) {
  const known = useContext(KnownTags)
  const [text, setText] = useState(tag.text)
  const [chosen, setChosen] = useState<Color | null>(tag.text ? tag.color : null)
  const input = useRef<HTMLInputElement>(null)
  // Retirar o campo do ecrã também lhe tira o foco: só conta a primeira vez.
  const finished = useRef(false)
  const color = chosen ?? known.find((t) => sameTag(t.text, text))?.color ?? tag.color

  useLayoutEffect(() => {
    input.current!.focus({ preventScroll: true })
    input.current!.select()
  }, [])

  // Junto à borda do ecrã, chega-se para dentro para se ver tudo.
  const element = useRef<HTMLSpanElement>(null)
  const { zoom, x: panX } = useViewport()
  useLayoutEffect(() => {
    const el = element.current!
    el.style.translate = ''
    const { left } = el.getBoundingClientRect()
    const width = Math.max(el.offsetWidth, el.querySelector<HTMLElement>('.tag-tools')!.offsetWidth) * zoom
    const most = innerWidth - MARGIN - width
    const shift = Math.max(MARGIN, Math.min(left, most)) - left
    if (shift) el.style.translate = `${shift / zoom}px`
  }, [text, zoom, panX])

  const finish = (then: () => void) => {
    if (finished.current) return
    finished.current = true
    then()
  }
  const done = (value = text) => finish(() => onDone({ ...tag, text: value.trim(), color }))

  return (
    <span
      ref={element}
      className="tag editing nodrag nopan"
      data-color={color}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <span className="tag-text">
        <span className="mirror" aria-hidden="true">{text || 'Etiqueta'}</span>
        <input
          ref={input}
          aria-label="Etiqueta"
          placeholder="Etiqueta"
          list="known-tags"
          autoComplete="off"
          enterKeyHint="done"
          size={1}
          maxLength={MAX_LENGTH}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => done()}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter') done()
            if (e.key === 'Escape') finish(onCancel)
          }}
        />
      </span>
      <span className="tag-tools" role="toolbar" aria-label="Cor da etiqueta" onMouseDown={(e) => e.preventDefault()}>
        {COLORS.map((c) => (
          <button
            key={c}
            className="swatch"
            data-color={c}
            aria-label={colorNames[c]}
            title={colorNames[c]}
            aria-pressed={c === color}
            onClick={() => setChosen(c)}
          />
        ))}
        <button className="tag-remove" aria-label="Apagar etiqueta" title="Apagar etiqueta" onClick={() => done('')}><CloseIcon /></button>
      </span>
    </span>
  )
}

/** Papelinho que se arrasta para qualquer sítio da nota. */
function TagLabel({ tag, onOpen, onDrag, onDrop }: {
  tag: Tag
  onOpen: () => void
  /** Recebe onde ficou o meio da etiqueta, em píxeis do ecrã. */
  onDrag: (x: number, y: number, dx: number, dy: number) => void
  onDrop: (x: number, y: number) => void
}) {
  const drag = useRef<{ x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null)
  const moved = useRef(false)
  return (
    <button
      className="tag nodrag nopan"
      data-color={tag.color}
      title="Arrasta para mudar de sítio; clica para mudar o texto"
      onPointerDown={(e) => {
        moved.current = false
        if (e.button) return
        const r = e.currentTarget.getBoundingClientRect()
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = {
          x: e.clientX, y: e.clientY, moved: false,
          dx: r.x + r.width / 2 - e.clientX, dy: r.y + r.height / 2 - e.clientY,
        }
      }}
      onPointerMove={(e) => {
        const from = drag.current
        if (!from) return
        from.moved ||= Math.hypot(e.clientX - from.x, e.clientY - from.y) > 5
        if (from.moved) {
          onDrag(e.clientX + from.dx, e.clientY + from.dy, e.clientX - from.x, e.clientY - from.y)
        }
      }}
      onPointerUp={(e) => {
        const from = drag.current
        drag.current = null
        moved.current = from?.moved ?? false
        if (from?.moved) onDrop(e.clientX + from.dx, e.clientY + from.dy)
      }}
      onClick={(e) => {
        e.stopPropagation()
        if (!moved.current) onOpen()
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <span className="tag-text">{tag.text}</span>
    </button>
  )
}

/**
 * Papelinhos colados na nota. Alinham-se por ordem num canto, a sair da borda
 * para não taparem o texto, ou ficam no sítio para onde foram arrastados.
 * `open` é o que se está a escrever.
 */
export function Tags({ tags, open, onOpen, onChange }: {
  tags: Tag[]
  open: Tag | null
  onOpen: (tag: Tag | null) => void
  onChange: (tags: Tag[]) => void
}) {
  const { getZoom } = useReactFlow()
  const frame = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState<{
    id: string
    at: Point
    /** Quanto andou, já sem o zoom do quadro. */
    by: Point
  } | null>(null)
  const isNew = open && !tags.some((t) => t.id === open.id)
  const shown = isNew ? [...tags, open] : tags
  if (!shown.length) return null

  const done = (tag: Tag) => {
    onOpen(null)
    const others = tags.filter((t) => t.id !== tag.id)
    const before = tags.find((t) => t.id === tag.id)
    if (before && before.text === tag.text && before.color === tag.color) return
    // Sem texto, ou repetida na mesma nota, não fica.
    if (!tag.text || others.some((t) => sameTag(t.text, tag.text))) {
      if (before) onChange(others)
    } else onChange(before ? tags.map((t) => (t.id === tag.id ? tag : t)) : [...tags, tag])
  }

  const place = (x: number, y: number) => {
    const r = frame.current!.getBoundingClientRect()
    return { x: (x - r.x) / r.width, y: (y - r.y) / r.height }
  }

  const drop = (id: string, x: number, y: number) => {
    setDragging(null)
    const at = place(x, y)
    if (at.x >= 0 && at.x <= 1 && at.y >= 0 && at.y <= 1) {
      return onChange(tags.map((t) => (t.id === id ? { ...t, at } : t)))
    }
    // Largada fora da nota, alinha-se no canto mais perto, à altura em que foi largada.
    const corner = at.y < 0.5 ? (at.x < 0.5 ? 0 : 1) : at.x < 0.5 ? 3 : 2
    const before = [...frame.current!.querySelectorAll(`[data-stack='${corner}'] [data-tag]`)].find((el) => {
      const r = el.getBoundingClientRect()
      return el.getAttribute('data-tag') !== id && r.y + r.height / 2 > y
    })
    onChange(lineUpTag(tags, id, corner, before?.getAttribute('data-tag') ?? undefined))
  }

  const render = (tag: Tag) =>
    tag.id === open?.id ? (
      <TagEditor tag={tag} onDone={done} onCancel={() => onOpen(null)} />
    ) : (
      <TagLabel
        tag={tag}
        onOpen={() => onOpen(tag)}
        onDrag={(x, y, dx, dy) => {
          const zoom = getZoom()
          setDragging({ id: tag.id, at: place(x, y), by: { x: dx / zoom, y: dy / zoom } })
        }}
        onDrop={(x, y) => drop(tag.id, x, y)}
      />
    )

  return (
    <div className="tags" ref={frame}>
      {[0, 1, 2, 3].map((corner) => (
        <div key={corner} className="tag-stack" data-stack={corner}>
          {shown.filter((t) => !t.at && (t.corner ?? TAG_CORNER) === corner).map((tag) => {
            // Continua no mesmo elemento ao ser arrastada, para não perder o rato.
            const by = dragging?.id === tag.id ? dragging.by : undefined
            return (
              <div
                key={tag.id}
                data-tag={tag.id}
                className={by && 'tag-moving'}
                style={by && { translate: `${by.x}px ${by.y}px` }}
              >
                {render(tag)}
              </div>
            )
          })}
        </div>
      ))}
      {shown.filter((t) => t.at).map((tag) => {
        const at = dragging?.id === tag.id ? dragging.at : tag.at!
        return (
          <div
            key={tag.id}
            className={`tag-free${dragging?.id === tag.id ? ' tag-moving' : ''}`}
            style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%` }}
          >
            {render(tag)}
          </div>
        )
      })}
    </div>
  )
}
