/** Luz e sombra comuns a todos os pioneses; a cor vem do CSS de cada nota. */
export function PinGradients() {
  return (
    <svg className="defs" width="0" height="0" aria-hidden="true">
      <linearGradient id="pin-side" x1="0" x2="1">
        <stop offset="0" stopColor="#000" stopOpacity=".22" />
        <stop offset=".3" stopColor="#fff" stopOpacity=".3" />
        <stop offset=".6" stopColor="#fff" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity=".3" />
      </linearGradient>
      <radialGradient id="pin-top" cx=".4" cy=".3" r=".8">
        <stop offset="0" stopColor="#fff" stopOpacity=".6" />
        <stop offset="1" stopColor="#fff" stopOpacity=".12" />
      </radialGradient>
    </svg>
  )
}

const base = 'M4 28v4c0 4.4 6.3 8 14 8s14-3.6 14-8v-4Z'
const neck = 'M11 12h14l1.5 15c0 2.2-3.8 4-8.5 4s-8.5-1.8-8.5-4Z'
const knob = 'M7 9v5c0 3.3 4.9 6 11 6s11-2.7 11-6V9Z'

export function Pin() {
  return (
    <svg className="pin" width="36" height="42" viewBox="0 0 36 42" aria-hidden="true">
      <path className="pin-dark" d={base} />
      <path fill="url(#pin-side)" d={base} />
      <ellipse className="pin-color" cx="18" cy="28" rx="14" ry="7.5" />
      <path className="pin-dark" d={neck} />
      <path fill="url(#pin-side)" d={neck} />
      <path className="pin-color" d={knob} />
      <path fill="url(#pin-side)" d={knob} />
      <ellipse className="pin-color" cx="18" cy="9" rx="11" ry="6.5" />
      <ellipse fill="url(#pin-top)" cx="18" cy="9" rx="11" ry="6.5" />
    </svg>
  )
}
