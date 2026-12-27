import { createContext, useContext, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  Handle, NodeToolbar, Position, useConnection, type Node, type NodeProps,
} from '@xyflow/react'
import { CloseIcon, ImageIcon, TrashIcon } from './icons'
import { useImage } from './images'
import { COLORS, SHAPES, type Color, type Note, type NoteImage, type Shape } from './model'
import { PaperShape, ShapeIcon } from './PaperShape'
import { Pin } from './Pin'
import { isTouch } from './touch'

export type NoteNodeType = Node<
  { text: string; color: Color; shape: Shape; images: NoteImage[]; editing: boolean },
  'note'
>

export const NoteActions = createContext<{
  setText: (id: string, text: string) => void
  setLook: (id: string, look: Partial<Pick<Note, 'color' | 'shape'>>) => void
  remove: (id: string) => void
  pickImages: (id: string) => void
  removeImage: (id: string, imageId: string) => void
  stopEditing: (id: string) => void
}>(null!)

// Sem ponto em cima, que é o lugar do pionés.
const sides = [Position.Right, Position.Bottom, Position.Left]
const colorNames: Record<Color, string> = {
  orange: 'Laranja', blue: 'Azul', purple: 'Roxo', yellow: 'Amarelo', pink: 'Rosa', green: 'Verde',
}
const shapeNames: Record<Shape, string> = {
  folded: 'Papel dobrado', torn: 'Papel rasgado', cloud: 'Nuvem', pebble: 'Seixo',
}

function hashOf(id: string): number {
  let hash = 0
  for (const c of id) hash = (hash * 31 + c.charCodeAt(0)) | 0
  return hash
}

/** Inclinação entre -4 e 4 graus, sempre a mesma para cada nota. */
function tilt(hash: number): number {
  const angle = (Math.abs(hash) % 25) / 10 + 1.5
  return hash & 1 ? angle : -angle
}

/** A primeira linha é o título; o resto é o texto. */
function split(text: string): [string, string] {
  const i = text.indexOf('\n')
  return i < 0 ? [text, ''] : [text.slice(0, i), text.slice(i + 1)]
}

const caretTo = (el: HTMLTextAreaElement, at: number) => {
  el.focus()
  el.setSelectionRange(at, at)
}

function NoteEditor({ id, text }: { id: string; text: string }) {
  const { setText, stopEditing } = useContext(NoteActions)
  // Rascunho local: o texto do quadro chega um render mais tarde e, se fosse
  // ele a controlar os campos, perdiam-se letras ao escrever depressa.
  const [draft, setDraft] = useState(text)
  const [title, body] = split(draft)
  const titleInput = useRef<HTMLTextAreaElement>(null)
  const bodyInput = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = bodyInput.current!.value ? bodyInput.current! : titleInput.current!
    caretTo(el, el.value.length)
  }, [])

  const change = (newTitle: string, newBody: string) => {
    const next = newBody ? `${newTitle}\n${newBody}` : newTitle
    setDraft(next)
    setText(id, next)
  }

  const onTitleKey = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    e.preventDefault()
    caretTo(bodyInput.current!, 0)
  }
  const onBodyKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Backspace' || e.currentTarget.value) return
    e.preventDefault()
    caretTo(titleInput.current!, title.length)
  }

  return (
    <div
      className="note-fields nodrag nopan"
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && stopEditing(id)}
      onKeyDown={(e) => e.key === 'Escape' && stopEditing(id)}
    >
      <div className="note-title field" data-value={title}>
        <textarea
          ref={titleInput} rows={1} aria-label="Título" placeholder="Título" value={title}
          onChange={(e) => change(e.target.value, body)} onKeyDown={onTitleKey}
        />
      </div>
      <div className="note-body field" data-value={body}>
        <textarea
          ref={bodyInput} rows={1} aria-label="Texto" placeholder="Desenvolve a ideia" value={body}
          onChange={(e) => change(title, e.target.value)} onKeyDown={onBodyKey}
        />
      </div>
    </div>
  )
}

function Picture({ image, onRemove }: { image: NoteImage; onRemove?: () => void }) {
  const data = useImage(image.id)
  return (
    <div className="picture" style={{ aspectRatio: `${image.width} / ${image.height}` }}>
      {data && <img src={data} alt="" draggable={false} />}
      {onRemove && (
        <button
          className="nodrag nopan" aria-label="Retirar imagem" title="Retirar imagem"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
        >
          <CloseIcon />
        </button>
      )}
    </div>
  )
}

export function NoteNode({ id, data, selected, dragging, width, height }: NodeProps<NoteNodeType>) {
  const { setLook, remove, pickImages, removeImage } = useContext(NoteActions)
  const connecting = useConnection((c) => c.inProgress)
  const { text, color, shape, images, editing } = data
  const hash = hashOf(id)
  const [title, body] = split(text)

  return (
    <>
      <NodeToolbar
        className="note-tools nodrag nopan"
        position={Position.Bottom}
        offset={18}
        isVisible={dragging || connecting ? false : editing || undefined}
      >
        {/* Sem isto, clicar numa cor tirava o cursor do texto. */}
        <div
          role="toolbar"
          aria-label="Post-it"
          onMouseDown={(e) => e.preventDefault()}
          // Senão, contava como um toque na nota e abria a escrita.
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          {COLORS.map((c) => (
            <button
              key={c}
              className="swatch"
              data-color={c}
              aria-label={colorNames[c]}
              title={colorNames[c]}
              aria-pressed={c === color}
              onClick={() => setLook(id, { color: c })}
            />
          ))}
          <span className="divider" />
          {SHAPES.map((s) => (
            <button
              key={s}
              className="shape"
              aria-label={shapeNames[s]}
              title={shapeNames[s]}
              aria-pressed={s === shape}
              onClick={() => setLook(id, { shape: s })}
            >
              <ShapeIcon shape={s} />
            </button>
          ))}
          <span className="divider" />
          <button className="tool" aria-label="Adicionar imagem" title="Adicionar imagem" onClick={() => pickImages(id)}>
            <ImageIcon />
          </button>
          <button className="tool trash" aria-label="Apagar post-it" title="Apagar" onClick={() => remove(id)}>
            <TrashIcon />
          </button>
        </div>
      </NodeToolbar>
      <div
        className={`note${connecting ? ' connecting' : ''}`}
        data-color={color}
        data-shape={shape}
        style={{ rotate: editing ? '0deg' : `${tilt(hash)}deg` }}
      >
        <PaperShape shape={shape} width={width ?? 240} height={height ?? 172} seed={hash} />
        <Pin />
        {editing ? (
          <NoteEditor id={id} text={text} />
        ) : (
          <div className="note-fields">
            {title && <div className="note-title">{title}</div>}
            {body && <div className="note-body">{body}</div>}
            {!text && !images.length && <div className="note-body">{isTouch() ? 'Toca para escrever' : 'Duplo clique para escrever'}</div>}
          </div>
        )}
        {images.map((image) => (
          <Picture
            key={image.id}
            image={image}
            onRemove={selected ? () => removeImage(id, image.id) : undefined}
          />
        ))}
        {sides.map((side) => (
          <Handle key={side} id={side} type="source" position={side} />
        ))}
      </div>
    </>
  )
}
