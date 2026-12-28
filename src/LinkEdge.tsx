import {
  BaseEdge,
  EdgeLabelRenderer,
  useInternalNode,
  useReactFlow,
  type ConnectionLineComponentProps,
  type EdgeProps,
} from '@xyflow/react'
import { CloseIcon } from './icons'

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

/** Linha entre os centros; as notas ficam por cima e tapam as pontas. */
export function LinkEdge({ id, source, target, selected }: EdgeProps) {
  const { deleteElements } = useReactFlow()
  const a = useCenter(source)
  const b = useCenter(target)
  if (!a || !b) return null
  const { path, middle } = arc(a, b)
  return (
    <>
      <BaseEdge id={id} path={path} interactionWidth={24} />
      {selected && (
        <EdgeLabelRenderer>
          <div
            className="link-remove-at nodrag nopan"
            style={{ transform: `translate(-50%, -50%) translate(${middle.x}px, ${middle.y}px)` }}
          >
            <button
              className="link-remove"
              aria-label="Apagar ligação"
              title="Apagar ligação"
              onClick={() => void deleteElements({ edges: [{ id }] })}
            >
              <CloseIcon />
            </button>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}

export function PendingLink({ fromX, fromY, toX, toY }: ConnectionLineComponentProps) {
  const { path } = arc({ x: fromX, y: fromY }, { x: toX, y: toY })
  return <path d={path} className="react-flow__connection-path" fill="none" />
}
