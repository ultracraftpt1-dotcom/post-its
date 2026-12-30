import { useReactFlow } from '@xyflow/react'
import { useRef } from 'react'

export type Side = -1 | 1

interface Props {
  /** -1 é esquerda ou cima; 1 é direita ou baixo. */
  x: Side
  y: Side
  label: string
  /** Recebe quanto o rato andou, já sem o zoom do quadro. */
  onStart: () => (dx: number, dy: number) => void
  /** Duplo clique. */
  onReset?: () => void
}

/** Pega de canto para mudar o tamanho de uma nota ou de uma imagem. */
export function Resize({ x, y, label, onStart, onReset }: Props) {
  const { getZoom } = useReactFlow()
  const drag = useRef<{ x: number; y: number; move: ReturnType<Props['onStart']> } | null>(null)
  return (
    <button
      className="resize nodrag nopan"
      data-x={x}
      data-y={y}
      tabIndex={-1}
      aria-label={label}
      title={onReset ? `${label} (duplo clique repõe)` : label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => {
        e.stopPropagation()
        onReset?.()
      }}
      onPointerDown={(e) => {
        if (e.button) return
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { x: e.clientX, y: e.clientY, move: onStart() }
      }}
      onPointerMove={(e) => {
        const from = drag.current
        if (!from) return
        const [dx, dy] = [e.clientX - from.x, e.clientY - from.y]
        if (dx || dy) from.move(dx / getZoom(), dy / getZoom())
      }}
      onLostPointerCapture={() => (drag.current = null)}
    />
  )
}
