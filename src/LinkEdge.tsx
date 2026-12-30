import {
  BaseEdge,
  EdgeLabelRenderer,
  useInternalNode,
  useReactFlow,
  useViewport,
  type ConnectionLineComponentProps,
  type Edge,
  type EdgeProps,
} from '@xyflow/react'
import { useContext } from 'react'
import { CloseIcon, lineIcons } from './icons'
import { COLORS, LINES, type Color, type Line } from './model'
import { colorNames } from './names'
import { NoteActions } from './NoteNode'

export type LinkEdgeType = Edge<{ color?: Color; line?: Line }, 'link'>

const lineNames: Record<Line, string> = { dashed: 'Tracejada', solid: 'Contínua', dotted: 'Pontilhada' }

interface Point {
  x: number
  y: number
}

/** Arco suave, sempre curvado para cima; fica reto quando a linha é vertical. */
function arc(a: Point, b: Point) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const bend = 0.22 * (dx / (Math.hypot(dx, dy) || 1))
  const c = { x: (a.x + b.x) / 2 + dy * bend, y: (a.y + b.y) / 2 - dx * bend }
  return {
    path: `M${a.x},${a.y} Q${c.x},${c.y} ${b.x},${b.y}`,
    middle: { x: (a.x + 2 * c.x + b.x) / 4, y: (a.y + 2 * c.y + b.y) / 4 },
  }
}

function useCenter(id: string): Point | null {
  const node = useInternalNode(id)
  if (!node) return null
  const { x, y } = node.internals.positionAbsolute
  return { x: x + (node.measured.width ?? 0) / 2, y: y + (node.measured.height ?? 0) / 2 }
}

/** Cor, traço e apagar, a meio da ligação escolhida. */
function LinkTools({ id, at, color, line = 'dashed' }: { id: string; at: Point; color?: Color; line?: Line }) {
  const { deleteElements } = useReactFlow()
  const { setLink } = useContext(NoteActions)
  const { zoom } = useViewport()
  return (
    <div
      className="link-tools-at nodrag nopan"
      // Desfaz o zoom do quadro, para os botões terem sempre o mesmo tamanho.
      style={{ transform: `translate(${at.x}px, ${at.y}px) scale(${1 / zoom}) translate(-50%, -50%)` }}
    >
      <div className="link-tools" role="toolbar" aria-label="Ligação">
        <div className="group">
          {[undefined, ...COLORS].map((c) => (
            <button
              key={c ?? 'none'}
              className="swatch"
              data-color={c}
              aria-label={c ? colorNames[c] : 'Cinzento'}
              title={c ? colorNames[c] : 'Cinzento'}
              aria-pressed={c === color}
              onClick={() => setLink(id, { color: c })}
            />
          ))}
        </div>
        <div className="group">
          {LINES.map((l) => {
            const Icon = lineIcons[l]
            return (
              <button
                key={l}
                className="shape"
                aria-label={lineNames[l]}
                title={lineNames[l]}
                aria-pressed={l === line}
                onClick={() => setLink(id, { line: l })}
              >
                <Icon />
              </button>
            )
          })}
          <button
            className="tool link-remove"
            aria-label="Apagar ligação"
            title="Apagar ligação"
            onClick={() => void deleteElements({ edges: [{ id }] })}
          >
            <CloseIcon />
          </button>
        </div>
      </div>
    </div>
  )
}

/** Linha entre os centros; as notas ficam por cima e tapam as pontas. */
export function LinkEdge({ id, source, target, selected, data }: EdgeProps<LinkEdgeType>) {
  const a = useCenter(source)
  const b = useCenter(target)
  if (!a || !b) return null
  const { path, middle } = arc(a, b)
  return (
    <g data-color={data?.color} data-line={data?.line}>
      <BaseEdge id={id} path={path} interactionWidth={24} />
      {selected && (
        <EdgeLabelRenderer>
          <LinkTools id={id} at={middle} {...data} />
        </EdgeLabelRenderer>
      )}
    </g>
  )
}

export function PendingLink({ fromX, fromY, toX, toY }: ConnectionLineComponentProps) {
  const { path } = arc({ x: fromX, y: fromY }, { x: toX, y: toY })
  return <path d={path} className="react-flow__connection-path" fill="none" />
}
