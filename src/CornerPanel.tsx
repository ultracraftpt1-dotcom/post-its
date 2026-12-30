import { useState } from 'react'
import { cornerIcons } from './icons'
import { CORNER_STYLES, defaultCorners, type Corners, type CornerStyle } from './model'

const places = ['de cima à esquerda', 'de cima à direita', 'de baixo à direita', 'de baixo à esquerda']
const names: Record<CornerStyle, string> = {
  square: 'Reto',
  round: 'Redondo',
  fold: 'Dobrado',
  cut: 'Cortado',
}

/** Escolhe-se em que cantos mexer, e depois o estilo e o tamanho. */
export function CornerPanel({ corners = defaultCorners, onChange }: {
  corners?: Corners
  onChange: (corners: Corners) => void
}) {
  const [chosen, setChosen] = useState([true, true, true, true])
  const first = corners[chosen.indexOf(true)]
  const same = (get: (c: Corners[number]) => unknown) =>
    corners.every((c, i) => !chosen[i] || get(c) === get(first))
  const apply = (change: Partial<Corners[number]>) =>
    onChange(corners.map((c, i) => (chosen[i] ? { ...c, ...change } : c)) as Corners)

  return (
    <div className="corner-panel" role="group" aria-label="Cantos">
      <div className="corner-pick">
        {places.map((place, i) => (
          <button
            key={place}
            data-corner={i}
            aria-label={`Canto ${place}`}
            title={`Canto ${place}`}
            aria-pressed={chosen[i]}
            onClick={() =>
              setChosen((prev) => {
                const next = prev.with(i, !prev[i])
                // Com todos ligados, um clique escolhe só esse canto.
                if (prev.every(Boolean)) return prev.map((_, k) => k === i)
                return next.some(Boolean) ? next : [true, true, true, true]
              })
            }
          />
        ))}
      </div>
      <div className="corner-look">
        <div className="group">
          {CORNER_STYLES.map((style) => {
            const Icon = cornerIcons[style]
            return (
              <button
                key={style}
                className="shape"
                aria-label={names[style]}
                title={names[style]}
                aria-pressed={same((c) => c.style) && first.style === style}
                onClick={() => apply({ style })}
              >
                <Icon />
              </button>
            )
          })}
        </div>
        <input
          type="range"
          aria-label="Tamanho dos cantos"
          title="Tamanho dos cantos"
          min={4}
          max={90}
          value={first.size}
          disabled={corners.every((c, i) => !chosen[i] || c.style === 'square')}
          style={{ '--done': `${((first.size - 4) / 86) * 100}%` } as React.CSSProperties}
          onChange={(e) => apply({ size: Number(e.target.value) })}
        />
      </div>
    </div>
  )
}
