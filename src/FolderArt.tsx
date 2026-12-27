import { useId } from 'react'
import type { FolderColor } from './model'

const front =
  'M60,137H372C400,137 414,150 426,167L458,214C470,232 484,240 506,240H718C752,240 774,266 770,300' +
  'L741,548C738,576 714,595 686,595H88C60,595 38,576 36,548L9,190C7,160 30,137 60,137Z'

const sheets = [
  { place: 'translate(430 72) rotate(8)', width: 262, height: 420 },
  { place: 'translate(300 48) rotate(-1)', width: 277, height: 460 },
  { place: 'translate(93 88) rotate(-12)', width: 360, height: 430 },
]

function Contents({ count }: { count: number }) {
  // Uma folha por post-it, até três; a da frente é a primeira a aparecer.
  return sheets.slice(3 - Math.min(count, 3)).map(({ place, width, height }) => (
    <g key={place} transform={place}>
      <g className="sheet">
        <rect className="sheet-paper" width={width} height={height} rx="34" />
        <rect className="sheet-line" x="42" y="56" width={width - 84} height="20" rx="10" />
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <g key={row} className="sheet-line">
            <rect x="42" y={128 + row * 40} width={width / 2 - 56} height="14" rx="7" />
            <rect x={width / 2 + 14} y={128 + row * 40} width={width / 2 - 56} height="14" rx="7" />
          </g>
        ))}
      </g>
    </g>
  ))
}

/** Pasta de vidro fosco: a frente mostra, desfocado, o que está por trás dela. */
export function FolderArt({ color, count }: { color: FolderColor; count: number }) {
  const id = useId()
  const url = (name: string) => `url(#${id}${name})`
  const back = <rect className="folder-back" x="40" y="17" width="696" height="560" rx="46" />
  return (
    <svg className="folder-art" data-folder={color} viewBox="0 -14 780 640" aria-hidden="true">
      <defs>
        <clipPath id={`${id}front`}><path d={front} /></clipPath>
        <clipPath id={`${id}back`}><rect x="40" y="17" width="696" height="560" rx="46" /></clipPath>
        <filter id={`${id}blur`} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="13" />
        </filter>
        <filter id={`${id}glow`}><feGaussianBlur stdDeviation="9" /></filter>
        <linearGradient id={`${id}sheen`} x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".34" />
          <stop offset=".55" stopColor="#fff" stopOpacity=".08" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}rim`} x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".85" />
          <stop offset="1" stopColor="#fff" stopOpacity=".3" />
        </linearGradient>
      </defs>

      {back}
      <g clipPath={url('back')}>
        <rect x="40" y="17" width="696" height="560" rx="46" fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="12" filter={url('glow')} />
      </g>
      <Contents count={count} />

      <g clipPath={url('front')}>
        <path className="folder-back" d={front} />
        <g filter={url('blur')}>
          {back}
          <Contents count={count} />
        </g>
        <path className="folder-glass" d={front} />
        <path d={front} fill={url('sheen')} />
        <path d={front} fill="none" stroke="#fff" strokeOpacity=".45" strokeWidth="14" filter={url('glow')} />
        <path d={front} fill="none" stroke={url('rim')} strokeWidth="5" />
      </g>
    </svg>
  )
}
