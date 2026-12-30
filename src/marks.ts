/** Negrito, itálico, sublinhado, sublinhado tracejado e riscado. */
export const MARKS = ['b', 'i', 'u', 'd', 's'] as const
export type MarkType = (typeof MARKS)[number]

/** Um estilo aplicado aos caracteres de `start` até `end` (exclusive). */
export interface Mark {
  type: MarkType
  start: number
  end: number
}

export function covers(marks: Mark[], type: MarkType, start: number, end: number): boolean {
  return start < end && marks.some((m) => m.type === type && m.start <= start && m.end >= end)
}

/** Liga ou desliga um estilo num intervalo. Troços encostados ficam um só. */
export function setMark(
  marks: Mark[], type: MarkType, start: number, end: number, on: boolean,
): Mark[] {
  if (start >= end) return marks
  const others = marks.filter((m) => m.type !== type)
  const same = marks.filter((m) => m.type === type)
  if (!on) {
    const cut = same.flatMap((m) => [
      { ...m, end: Math.min(m.end, start) },
      { ...m, start: Math.max(m.start, end) },
    ])
    return [...others, ...cut.filter((m) => m.start < m.end)]
  }
  const touching = same.filter((m) => m.start <= end && m.end >= start)
  const apart = same.filter((m) => !touching.includes(m))
  return [...others, ...apart, {
    type,
    start: Math.min(start, ...touching.map((m) => m.start)),
    end: Math.max(end, ...touching.map((m) => m.end)),
  }]
}

/** O que mudou entre dois textos, sabendo onde ficou o cursor. */
export function difference(before: string, after: string, caret: number) {
  let tail = after.length - caret
  // Ao anular, o cursor pode não estar no fim do que mudou.
  if (tail > before.length || !before.endsWith(after.slice(caret))) {
    tail = 0
    const most = Math.min(before.length, after.length)
    while (tail < most && before.at(-1 - tail) === after.at(-1 - tail)) tail++
  }
  const most = Math.min(before.length, after.length) - tail
  let at = 0
  while (at < most && before[at] === after[at]) at++
  return { at, removed: before.length - tail - at, inserted: after.length - tail - at }
}

/** Mantém os estilos no sítio quando se escreve ou apaga. */
export function shiftMarks(
  marks: Mark[], { at, removed, inserted }: ReturnType<typeof difference>,
): Mark[] {
  const after = at + removed
  return marks
    .map((m) => ({
      ...m,
      start: m.start >= after ? m.start - removed + inserted : m.start > at ? at + inserted : m.start,
      // Escrever no fim de um troço continua o mesmo estilo.
      end: m.end >= after ? m.end - removed + inserted : m.end > at ? at : m.end,
    }))
    .filter((m) => m.start < m.end)
}

/** Parte o texto em bocados com os mesmos estilos. */
export function segments(text: string, marks: Mark[]): { text: string; types: MarkType[] }[] {
  const edges = new Set([0, text.length])
  for (const m of marks) {
    if (m.start < text.length) edges.add(m.start)
    if (m.end < text.length) edges.add(m.end)
  }
  const sorted = [...edges].sort((a, b) => a - b)
  return sorted.slice(1).map((end, i) => ({
    text: text.slice(sorted[i], end),
    types: MARKS.filter((type) => covers(marks, type, sorted[i], end)),
  }))
}
