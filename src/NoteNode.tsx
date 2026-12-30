import {
  createContext, useContext, useRef, useState, type ReactNode, type RefObject,
} from 'react'
import {
  Handle, NodeToolbar, Position, useConnection, type Node, type NodeProps,
} from '@xyflow/react'
import { Player } from './audio'
import { CornerPanel } from './CornerPanel'
import {
  AudioIcon, BoldIcon, CloseIcon, CornersIcon, DashedIcon, ImageIcon, ItalicIcon, StrikeIcon,
  TableIcon, TagIcon, TrashIcon, UnderlineIcon,
} from './icons'
import { useImage } from './images'
import { MARKS, type MarkType } from './marks'
import {
  clampHeight, clampWidth, COLORS, emptyTable, NOTE_HEIGHT, NOTE_WIDTH, SHAPES, type Box,
  type Link, type Look, type Note, type NoteImage, type Shape, type Tag,
  type TextMarks,
} from './model'
import { colorNames } from './names'
import { useVanish } from './motion'
import { PaperShape, ShapeIcon } from './PaperShape'
import { Pin } from './Pin'
import { Resize, type Side } from './Resize'
import { NoteEditor, RichText, split, toggleWhole, wholeMarks } from './RichText'
import { TableEditor, TableView } from './Table'
import { Tags } from './Tags'
import { isTouch, openKeyboard } from './touch'

export type NoteNodeType = Node<
  { note: Note; editing: boolean; /** Célula em que se carregou. */ cell?: [number, number] },
  'note'
>

export const NoteActions = createContext<{
  /** Se o que aparece ou desaparece agora deve ser animado. */
  animated: RefObject<boolean>
  /** `typing` junta as letras seguidas num só passo do histórico. */
  setText: (id: string, text: string, marks: TextMarks | undefined, typing: boolean) => void
  setLook: (id: string, look: Look) => void
  setTable: (id: string, table: string[][] | undefined, typing: boolean) => void
  setTags: (id: string, tags: Tag[]) => void
  /** Os passos do mesmo gesto contam como um só no histórico. */
  setBox: (id: string, box: Partial<Box>, gesture?: string) => void
  setImageSize: (id: string, imageId: string, size: number, gesture: string) => void
  setLink: (id: string, look: Pick<Link, 'color' | 'line'>) => void
  remove: (id: string) => void
  pickImages: (id: string) => void
  pickAudio: (id: string) => void
  removeImage: (id: string, imageId: string) => void
  removeAudio: (id: string, audioId: string) => void
  /** No telemóvel, põe a nota onde o teclado não a tapa. */
  reveal: (id: string) => void
  startEditing: (id: string, cell?: [number, number]) => void
  stopEditing: (id: string) => void
}>(null!)

// Sem ponto em cima, que é o lugar do pionés.
const sides = [Position.Right, Position.Bottom, Position.Left]
const shapeNames: Record<Shape, string> = {
  folded: 'Papel dobrado',
  torn: 'Papel rasgado',
  cloud: 'Nuvem',
  pebble: 'Seixo',
}

const markTools: Record<MarkType, [name: string, icon: () => ReactNode]> = {
  b: ['Negrito', BoldIcon],
  i: ['Itálico', ItalicIcon],
  u: ['Sublinhado', UnderlineIcon],
  d: ['Sublinhado tracejado', DashedIcon],
  s: ['Riscado', StrikeIcon],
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

/** Existe só para a barra sair com animação quando o React a retira. */
function Tools({ compact, children }: { compact: boolean; children: ReactNode }) {
  const { animated } = useContext(NoteActions)
  const ref = useRef<HTMLDivElement>(null)
  useVanish(ref, animated, (el) => el.parentElement)
  return (
    <div
      ref={ref}
      role="toolbar"
      data-compact={compact || undefined}
      aria-label="Post-it"
      // Sem isto, clicar numa cor tirava o cursor do texto.
      onMouseDown={(e) => !(e.target instanceof HTMLInputElement) && e.preventDefault()}
      // Senão, contava como um toque na nota e abria a escrita.
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>
  )
}

function Picture({ image, onResize, onRemove }: {
  image: NoteImage
  onResize?: (size: number, gesture: string) => void
  onRemove?: () => void
}) {
  const data = useImage(image.id)
  const { animated } = useContext(NoteActions)
  const [appear] = useState(() => animated.current)
  const element = useRef<HTMLDivElement>(null)
  const percent = (image.size ?? 1) * 100
  return (
    <div
      ref={element}
      className={`picture${appear ? ' appear' : ''}`}
      style={{
        aspectRatio: `${image.width} / ${image.height}`,
        // Desconta o espaço entre imagens, para duas metades caberem lado a lado.
        width: `calc(${percent}% - ${8 * (1 - percent / 100)}px)`,
      }}
    >
      {data && <img src={data} alt="" draggable={false} />}
      {onRemove && (
        <button
          className="picture-remove nodrag nopan"
          aria-label="Retirar imagem"
          title="Retirar imagem"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
        >
          <CloseIcon />
        </button>
      )}
      {onResize && (
        <Resize
          x={1}
          y={1}
          label="Mudar o tamanho da imagem"
          onReset={() => onResize(1, crypto.randomUUID())}
          onStart={() => {
            const gesture = crypto.randomUUID()
            const width = element.current!.offsetWidth
            const full = element.current!.parentElement!.clientWidth
            return (dx, dy) => {
              const wider = Math.abs(dx) > Math.abs(dy) ? dx : (dy * image.width) / image.height
              onResize(Math.min(1, Math.max(0.2, (width + wider) / full)), gesture)
            }
          }}
        />
      )}
    </div>
  )
}

/** Pegas nos cantos. As imagens soltas mantêm a proporção. */
function ResizeCorners({ note, element }: { note: Note; element: RefObject<HTMLDivElement | null> }) {
  const { setBox } = useContext(NoteActions)
  const image = note.loose ? note.images[0] : undefined
  // Nas outras, a altura depende do texto: só se puxa por baixo.
  const corners: [Side, Side][] = image ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[-1, 1], [1, 1]]
  const flexible = !note.loose || Boolean(note.table)

  const start = (sx: Side, sy: Side) => () => {
    const gesture = crypto.randomUUID()
    const { x, y } = note
    const width = note.width ?? NOTE_WIDTH
    const height = element.current!.offsetHeight
    return (dx: number, dy: number) => {
      if (image) {
        const ratio = image.width / image.height
        const next = clampWidth(width + (sx * dx + (sy * dy) / ratio) / (1 + 1 / ratio ** 2))
        const grown = next - width
        setBox(note.id, {
          width: next,
          x: sx < 0 ? x - grown : x,
          y: sy < 0 ? y - grown / ratio : y,
        }, gesture)
        return
      }
      const next = clampWidth(width + sx * dx)
      setBox(note.id, {
        width: next,
        x: sx < 0 ? x + width - next : x,
        // Puxar só para o lado não prende a altura.
        height: flexible && Math.abs(dy) > 5 ? clampHeight(height + dy) : note.height,
      }, gesture)
    }
  }

  return corners.map(([x, y]) => (
    <Resize
      key={`${x}${y}`}
      x={x}
      y={y}
      label="Mudar o tamanho"
      onStart={start(x, y)}
      onReset={note.loose ? undefined : () => setBox(note.id, { width: undefined, height: undefined })}
    />
  ))
}

export function NoteNode({ id, data, selected, dragging, width, height }: NodeProps<NoteNodeType>) {
  const {
    animated, setLook, setText, setTable, setTags, setImageSize, remove, pickImages, pickAudio, removeImage,
    removeAudio, reveal, startEditing, stopEditing,
  } = useContext(NoteActions)
  const [appear, setAppear] = useState(() => animated.current)
  const element = useRef<HTMLDivElement>(null)
  useVanish(element, animated, (el) => el.closest<HTMLElement>('.react-flow__node'))
  const connecting = useConnection((c) => c.inProgress)
  const { note, editing, cell } = data
  const { text, marks, color, shape, images, audios, table, tags = [], corners, loose } = note
  const hash = hashOf(id)
  const [firstShape] = useState(shape)
  const [reshaped, setReshaped] = useState(false)
  if (shape !== firstShape && !reshaped) setReshaped(true)
  const { title, body } = split(text)
  const format = useRef<((type: MarkType) => void) | null>(null)
  const [cursorMarks, setCursorMarks] = useState<MarkType[]>([])
  const [openTag, setOpenTag] = useState<Tag | null>(null)
  const [cornersOpen, setCornersOpen] = useState(false)
  if (cornersOpen && (!selected || editing)) setCornersOpen(false)
  const activeMarks = editing ? cursorMarks : wholeMarks(text, marks)
  const plainLoose = loose && images.length > 0

  const tableContent = table && (editing ? (
    <TableEditor
      rows={table}
      height={loose ? note.height : undefined}
      focus={cell ?? (loose ? [0, 0] : undefined)}
      onChange={(rows, typing) => setTable(id, rows, typing)}
      onRemove={loose ? undefined : () => setTable(id, undefined, false)}
    />
  ) : (
    <TableView rows={table} height={loose ? note.height : undefined} />
  ))

  return (
    <>
      <NodeToolbar
        className="note-tools nodrag nopan"
        position={Position.Bottom}
        offset={18}
        isVisible={dragging || connecting || openTag ? false : editing || undefined}
      >
        <Tools compact={editing && !loose && isTouch()}>
          {!plainLoose && (
            <div className="group colors">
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
            </div>
          )}
          {!loose && (
            <>
              <div className="group shapes">
                {SHAPES.map((s) => (
                  <button
                    key={s}
                    className="shape"
                    aria-label={shapeNames[s]}
                    title={shapeNames[s]}
                    aria-pressed={s === shape && !(s === 'folded' && corners)}
                    onClick={() => setLook(id, { shape: s, corners: undefined })}
                  >
                    <ShapeIcon shape={s} />
                  </button>
                ))}
                <button
                  className="shape"
                  aria-label="Modificar cantos"
                  title="Modificar cantos"
                  aria-expanded={cornersOpen}
                  aria-pressed={cornersOpen || (shape === 'folded' && Boolean(corners))}
                  onClick={() => {
                    stopEditing(id)
                    setCornersOpen(!cornersOpen || editing)
                  }}
                >
                  <CornersIcon />
                </button>
              </div>
              <span className="row" />
              <div className="group marks">
                {MARKS.map((type) => {
                  const [name, Icon] = markTools[type]
                  return (
                    <button
                      key={type}
                      className="shape"
                      aria-label={name}
                      title={name}
                      aria-pressed={activeMarks.includes(type)}
                      disabled={!editing && !text}
                      onClick={() =>
                        editing
                          ? format.current?.(type)
                          : setText(id, text, toggleWhole(text, marks, type), false)
                      }
                    >
                      <Icon />
                    </button>
                  )
                })}
              </div>
              <div className="group inserts">
                <button className="tool" aria-label="Adicionar imagem" title="Adicionar imagem" onClick={() => pickImages(id)}><ImageIcon /></button>
                <button className="tool" aria-label="Adicionar áudio" title="Adicionar áudio" onClick={() => pickAudio(id)}><AudioIcon /></button>
                <button
                  className="tool"
                  aria-label="Adicionar tabela"
                  title="Adicionar tabela"
                  disabled={Boolean(table)}
                  onClick={() => {
                    setTable(id, emptyTable(), false)
                    startEditing(id, [0, 0])
                  }}
                >
                  <TableIcon />
                </button>
                <button
                  className="tool"
                  aria-label="Adicionar etiqueta"
                  title="Adicionar etiqueta"
                  onClick={() => {
                    openKeyboard()
                    stopEditing(id)
                    reveal(id)
                    // Uma cor diferente da nota, para se destacar.
                    const next = COLORS[(COLORS.indexOf(color) + 1 + tags.length) % COLORS.length]
                    setOpenTag({ id: crypto.randomUUID(), text: '', color: next })
                  }}
                >
                  <TagIcon />
                </button>
              </div>
            </>
          )}
          <div className="group last">
            <button className="tool trash" aria-label={loose ? 'Apagar' : 'Apagar post-it'} title="Apagar" onClick={() => remove(id)}><TrashIcon /></button>
          </div>
          {cornersOpen && (
            <CornerPanel
              corners={shape === 'folded' ? corners : undefined}
              onChange={(next) => setLook(id, { shape: 'folded', corners: next })}
            />
          )}
        </Tools>
      </NodeToolbar>
      <div
        ref={element}
        className={`note${connecting ? ' connecting' : ''}${appear ? ' appear' : ''}${loose ? ' loose' : ''}${openTag ? ' tagging' : ''}`}
        data-color={color}
        data-shape={loose ? undefined : shape}
        style={{ width: note.width, rotate: editing || loose || openTag ? '0deg' : `${tilt(hash)}deg` }}
      >
        <div
          className="note-content"
          style={{ minHeight: loose ? undefined : note.height }}
          onAnimationEnd={(e) => e.target === e.currentTarget && setAppear(false)}
          onBlur={(e) => editing && !e.currentTarget.contains(e.relatedTarget) && stopEditing(id)}
          onKeyDown={(e) => e.key === 'Escape' && stopEditing(id)}
        >
          {!loose && (
            <>
              <PaperShape
                key={shape}
                reshape={reshaped}
                shape={shape}
                width={note.width ?? width ?? NOTE_WIDTH}
                height={height ?? NOTE_HEIGHT}
                seed={hash}
                corners={corners}
              />
              <Pin />
              {editing ? (
                <NoteEditor
                  text={text}
                  marks={marks}
                  focus={!cell}
                  format={format}
                  onActive={setCursorMarks}
                  onChange={(next, nextMarks, typing) => setText(id, next, nextMarks, typing)}
                />
              ) : (
                <div className="note-fields">
                  {title && <div className="note-title"><RichText text={title} marks={marks?.title} /></div>}
                  {body && <div className="note-body"><RichText text={body} marks={marks?.body} /></div>}
                  {!text && !images.length && !audios.length && !table && (
                    <div className="note-body">
                      {isTouch() ? 'Toca para escrever' : 'Duplo clique para escrever'}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
          {tableContent}
          {images.length > 0 && (
            <div className="pictures">
              {images.map((image) => (
                <Picture
                  key={image.id}
                  image={image}
                  onResize={
                    selected && !loose
                      ? (size, gesture) => setImageSize(id, image.id, size, gesture)
                      : undefined
                  }
                  onRemove={selected && !loose ? () => removeImage(id, image.id) : undefined}
                />
              ))}
            </div>
          )}
          {audios.map((audio) => (
            <Player
              key={audio.id}
              audio={audio}
              onRemove={selected && !loose ? () => removeAudio(id, audio.id) : undefined}
            />
          ))}
        </div>
        {sides.map((side) => (
          <Handle key={side} id={side} type="source" position={side} />
        ))}
        <Tags tags={tags} open={openTag} onOpen={setOpenTag} onChange={(next) => setTags(id, next)} />
        {selected && !dragging && !connecting && !openTag && <ResizeCorners note={note} element={element} />}
      </div>
    </>
  )
}
