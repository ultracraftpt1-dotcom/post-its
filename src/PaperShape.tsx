import { memo } from 'react'
import type { Corners, Shape } from './model'

type Point = [number, number]

/** Número entre -1 e 1, sempre igual para a mesma semente e posição. */
function jitter(seed: number, i: number): number {
  const v = Math.sin((seed % 9973) * 12.9898 + i * 78.233) * 43758.5453
  return (v - Math.floor(v)) * 2 - 1
}

/** Curva fechada que passa por todos os pontos. */
function smooth(points: Point[]): string {
  const at = (i: number) => points[(i + points.length) % points.length]
  let d = `M${points[0]}`
  points.forEach((p, i) => {
    const [before, next, after] = [at(i - 1), at(i + 1), at(i + 2)]
    d += `C${p[0] + (next[0] - before[0]) / 6},${p[1] + (next[1] - before[1]) / 6} `
    d += `${next[0] - (after[0] - p[0]) / 6},${next[1] - (after[1] - p[1]) / 6} ${next}`
  })
  return d + 'Z'
}

const FOLD = 38

/** Papel com o canto de baixo levantado e lados ligeiramente encurvados. */
function folded(w: number, h: number, seed: number): string {
  const j = (i: number) => jitter(seed, i) * 2.5
  return (
    `M9,${3 + j(1)} Q${w / 2},${j(2)} ${w - 9},${2 + j(3)} Q${w - 1},3 ${w - 2},11 ` +
    `Q${w - 4 + j(4)},${h / 2} ${w - 1},${h - FOLD} Q${w - 12},${h - 12} ${w - FOLD},${h - 2} ` +
    `Q${w / 2},${h - 5 + j(5)} 10,${h - 1} Q2,${h - 2} 2,${h - 10} ` +
    `Q${5 + j(6)},${h / 2} 1,12 Q1,4 9,${3 + j(1)}Z`
  )
}

/** Folha com cada canto à escolha: reto, redondo, dobrado ou cortado. */
function sheet(w: number, h: number, seed: number, corners: Corners) {
  const [left, top, right, bottom] = [2, 3, w - 2, h - 2]
  // Percorre a folha no sentido do relógio: por onde se chega e se sai de cada canto.
  const turns: { at: Point; into: Point; out: Point }[] = [
    { at: [left, top], into: [0, -1], out: [1, 0] },
    { at: [right, top], into: [1, 0], out: [0, 1] },
    { at: [right, bottom], into: [0, 1], out: [-1, 0] },
    { at: [left, bottom], into: [-1, 0], out: [0, -1] },
  ]
  const most = Math.min(right - left, bottom - top) / 2 - 4
  const shaped = turns.map(({ at, into, out }, i) => {
    const { style } = corners[i]
    const size = style === 'square' ? 0 : Math.max(0, Math.min(corners[i].size, most))
    /** Ponto recuado do canto, em cada um dos dois lados. */
    const back = (a: number, b: number): Point => [
      at[0] - into[0] * a * size + out[0] * b * size,
      at[1] - into[1] * a * size + out[1] * b * size,
    ]
    const [start, end] = [back(1, 0), back(0, 1)]
    const join = {
      square: `L${at}`,
      cut: `L${end}`,
      fold: `Q${back(0.32, 0.32)} ${end}`,
      round: `C${back(0.45, 0)} ${back(0, 0.45)} ${end}`,
    }[style]
    const flap = `M${start}Q${back(0.87, 0.47)} ${back(0.92, 0.87)}Q${back(0.45, 0.87)} ${end}Q${back(0.32, 0.32)} ${start}Z`
    return { start, end, join, flap: style === 'fold' ? flap : '' }
  })
  let outline = `M${shaped[0].end}`
  for (let i = 1; i <= 4; i++) {
    const [from, to] = [shaped[i - 1].end, shaped[i % 4].start]
    const { into } = turns[i % 4]
    // A folha encurva um pouco para dentro, como à mão.
    const bend = 1.5 + jitter(seed, i) * 2.5
    const middle = [(from[0] + to[0]) / 2 - into[1] * bend, (from[1] + to[1]) / 2 + into[0] * bend]
    outline += `Q${middle} ${to}${shaped[i % 4].join}`
  }
  return { outline: outline + 'Z', flaps: shaped.map((c) => c.flap).join('') }
}

/** Folha arrancada de um caderno: em baixo, a margem é irregular. */
function torn(w: number, h: number, seed: number): string {
  const j = (i: number) => jitter(seed, i)
  let d = `M8,3 Q${w / 2},${j(1) * 3} ${w - 8},2 Q${w - 2},3 ${w - 2},9 Q${w - 4 + j(2) * 2},${h / 2} ${w - 3},${h - 12}`
  const steps = Math.round(w / 9)
  for (let i = 1; i < steps; i++) {
    const wave = Math.sin(i * 0.7 + seed) * 3
    d += `L${w - 3 - (i * (w - 6)) / steps + j(i + 10) * 2},${h - 8 + wave + j(i + 50) * 4}`
  }
  return d + `L3,${h - 10} Q${5 + j(3) * 2},${h / 2} 2,9 Q2,3 8,3Z`
}

/** Contorno feito de arcos, como uma nuvem desenhada. */
function cloud(w: number, h: number, seed: number): string {
  const inset = 11
  const r = 34
  const [left, top, right, bottom] = [inset, inset, w - inset, h - inset]
  const lines = [right - left - 2 * r, bottom - top - 2 * r]
  const corner = (Math.PI / 2) * r
  const total = 2 * (lines[0] + lines[1]) + 4 * corner
  // Percorre um retângulo de cantos redondos, a partir do canto superior esquerdo.
  const at = (distance: number): Point => {
    let s = ((distance % total) + total) % total
    const sides: [number, Point, Point, Point][] = [
      [lines[0], [left + r, top], [1, 0], [right - r, top + r]],
      [lines[1], [right, top + r], [0, 1], [right - r, bottom - r]],
      [lines[0], [right - r, bottom], [-1, 0], [left + r, bottom - r]],
      [lines[1], [left, bottom - r], [0, -1], [left + r, top + r]],
    ]
    for (let i = 0; i < 4; i++) {
      const [length, start, dir, center] = sides[i]
      if (s < length) return [start[0] + dir[0] * s, start[1] + dir[1] * s]
      s -= length
      if (s < corner) {
        const angle = (i - 1) * (Math.PI / 2) + s / r
        return [center[0] + Math.cos(angle) * r, center[1] + Math.sin(angle) * r]
      }
      s -= corner
    }
    return [left + r, top]
  }
  const count = Math.round(total / 40)
  const points = Array.from({ length: count }, (_, i) =>
    at(((i + jitter(seed, i) * 0.16) * total) / count),
  )
  let d = `M${points[0]}`
  for (let i = 0; i < count; i++) {
    const [p, next] = [points[i], points[(i + 1) % count]]
    const radius = Math.hypot(next[0] - p[0], next[1] - p[1]) * 0.56
    d += `A${radius},${radius} 0 0 1 ${next}`
  }
  return d + 'Z'
}

/** Forma arredondada e um pouco torta, como um seixo. */
function pebble(w: number, h: number, seed: number): string {
  const phase = jitter(seed, 1) * Math.PI
  // Só as pontas são redondas; numa nota alta, os lados esticam a direito.
  const cap = Math.min(h, 190)
  const stretch = (h - cap) / 2
  const sidePoints = Math.ceil(stretch / 15)
  const points: Point[] = []
  for (let i = 0; i < 20; i++) {
    const t = (i / 20) * Math.PI * 2
    const wobble = 1 - 0.022 * (1 + Math.sin(2 * t + phase)) - 0.012 * (1 + Math.sin(3 * t - phase))
    const axis = (v: number) => Math.sign(v) * Math.abs(v) ** 0.56 * wobble
    const x = w / 2 + (w / 2 - 1) * axis(Math.cos(t))
    if (i % 10 === 0) {
      // Lado direito de cima para baixo, esquerdo de baixo para cima.
      const down = i === 0 ? 1 : -1
      for (let k = -sidePoints; k <= sidePoints; k++) {
        points.push([x, h / 2 + (down * k * stretch) / (sidePoints || 1)])
      }
    } else {
      points.push([x, h / 2 + (i < 10 ? stretch : -stretch) + (cap / 2 - 1) * axis(Math.sin(t))])
    }
  }
  return smooth(points)
}

const outlines = { folded, torn, cloud, pebble }

interface Props {
  shape: Shape
  width: number
  height: number
  seed: number
  corners?: Corners
  /** Anima a entrada, quando se troca de forma. */
  reshape: boolean
}

export const PaperShape = memo(function PaperShape({ shape, width: w, height: h, seed, corners, reshape }: Props) {
  const custom = shape === 'folded' && corners ? sheet(w, h, seed, corners) : null
  const outline = custom?.outline ?? outlines[shape](w, h, seed)
  return (
    <svg className={`paper-shape${reshape ? ' reshape' : ''}`} width={w} height={h} aria-hidden="true">
      <path className="paper-fill" d={outline} />
      {/* Segundo traço, desencontrado, como quem passa a caneta duas vezes. */}
      <path className="ink-again" d={outline} transform={`rotate(${0.5 + jitter(seed, 9) * 0.2} ${w / 2} ${h / 2}) translate(.5 -.8)`} />
      <path className="ink" d={outline} />
      {custom?.flaps && <path className="flap" d={custom.flaps} />}
      {shape === 'folded' && !custom && (
        <path
          className="flap"
          d={`M${w - 1},${h - FOLD} Q${w - 18},${h - FOLD + 5} ${w - FOLD + 5},${h - FOLD + 3} Q${w - FOLD + 5},${h - 17} ${w - FOLD},${h - 2} Q${w - 12},${h - 12} ${w - 1},${h - FOLD}Z`}
        />
      )}
    </svg>
  )
})

const iconPaths: Record<Shape, string> = {
  folded: 'M3 3.5h14v8.5l-5 5H3ZM17 12h-5v5',
  torn: 'M3.5 3h13v12.5l-2.2-1.5-2.1 2.5-2.2-2-2.2 2.5-2.1-2.5-2.2 1.5Z',
  cloud: 'M6 5a3 3 0 0 1 5-1 3 3 0 0 1 5 3 3 3 0 0 1 0 5.5 3 3 0 0 1-4.5 3.5 3 3 0 0 1-5-.5A3 3 0 0 1 3.5 11 3 3 0 0 1 6 5Z',
  pebble: 'M4 5.5C6 2.5 13.5 2 16 5s2 8-.5 10.5-9 2-11.5-.5S2.5 8 4 5.5Z',
}

export function ShapeIcon({ shape }: { shape: Shape }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d={iconPaths[shape]} />
    </svg>
  )
}
