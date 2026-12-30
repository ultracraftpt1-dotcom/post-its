import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import type { TextMarks } from './model'
import {
  covers, difference, MARKS, segments, setMark, shiftMarks, type Mark, type MarkType,
} from './marks'

/** A primeira linha é o título; o resto é o texto. */
export function split(text: string): { title: string; body: string } {
  const i = text.indexOf('\n')
  return i < 0 ? { title: text, body: '' } : { title: text.slice(0, i), body: text.slice(i + 1) }
}
const join = (title: string, body: string) => (body ? `${title}\n${body}` : title)

export function RichText({ text, marks = [] }: { text: string; marks?: Mark[] }) {
  if (!marks.length) return text
  return segments(text, marks).map((part, i) =>
    // Um elemento por estilo, para o sublinhado e o riscado poderem coexistir.
    part.types.reduce<ReactNode>(
      (inside, type) => <span key={i} className={`mark-${type}`}>{inside}</span>,
      part.text,
    ),
  )
}

/** Estilos comuns a tudo o que está escrito, para os botões da barra. */
export function wholeMarks(text: string, marks?: TextMarks): MarkType[] {
  const { title, body } = split(text)
  if (!title && !body) return []
  return MARKS.filter(
    (type) =>
      (!title || covers(marks?.title ?? [], type, 0, title.length)) &&
      (!body || covers(marks?.body ?? [], type, 0, body.length)),
  )
}

/** Liga ou desliga um estilo em toda a nota. */
export function toggleWhole(text: string, marks: TextMarks | undefined, type: MarkType): TextMarks {
  const { title, body } = split(text)
  const on = !wholeMarks(text, marks).includes(type)
  return {
    title: setMark(marks?.title ?? [], type, 0, title.length, on),
    body: setMark(marks?.body ?? [], type, 0, body.length, on),
  }
}

export function caretTo(el: HTMLTextAreaElement, at: number) {
  // O quadro já se move para mostrar a nota; o Safari não deve saltar também.
  el.focus({ preventScroll: true })
  el.setSelectionRange(at, at)
}

const shortcuts: Record<string, MarkType> = { b: 'b', i: 'i', u: 'u' }

interface Props {
  text: string
  marks?: TextMarks
  focus: boolean
  onChange: (text: string, marks: TextMarks, typing: boolean) => void
  /** Estilos no sítio do cursor. */
  onActive: (types: MarkType[]) => void
  /** Fica com a função que a barra usa para aplicar estilos à seleção. */
  format: RefObject<((type: MarkType) => void) | null>
}

/**
 * Os campos são textareas com o texto transparente: o que se vê é a cópia por
 * trás, com os estilos. Por isso nenhum estilo pode mudar a largura das letras.
 */
export function NoteEditor({ text, marks, focus, onChange, onActive, format }: Props) {
  // Rascunho local: o texto do quadro chega um render mais tarde e, se fosse
  // ele a controlar os campos, perdiam-se letras ao escrever depressa.
  const [draft, setDraft] = useState(() => ({
    ...split(text),
    marks: marks ?? { title: [], body: [] },
  }))
  const latest = useRef(draft)
  const inputs = { title: useRef<HTMLTextAreaElement>(null), body: useRef<HTMLTextAreaElement>(null) }
  /** Estilos escolhidos sem nada selecionado: valem para o que se escrever a seguir. */
  const pending = useRef(new Map<MarkType, boolean>())

  const commit = (next: typeof draft, typing = true) => {
    latest.current = next
    setDraft(next)
    onChange(join(next.title, next.body), next.marks, typing)
  }

  const report = (field: 'title' | 'body') => {
    const { selectionStart: start, selectionEnd: end } = inputs[field].current!
    const list = latest.current.marks[field]
    onActive(
      MARKS.filter((type) =>
        start < end
          ? covers(list, type, start, end)
          : pending.current.get(type) ?? (start > 0 && covers(list, type, start - 1, start)),
      ),
    )
  }

  const apply = (type: MarkType) => {
    const field = document.activeElement === inputs.title.current ? 'title' : 'body'
    const { selectionStart: start, selectionEnd: end } = inputs[field].current!
    const list = latest.current.marks[field]
    if (start === end) {
      const now = pending.current.get(type) ?? (start > 0 && covers(list, type, start - 1, start))
      pending.current.set(type, !now)
    } else {
      const on = !covers(list, type, start, end)
      const next = setMark(list, type, start, end, on)
      commit({ ...latest.current, marks: { ...latest.current.marks, [field]: next } }, false)
    }
    report(field)
  }

  useEffect(() => {
    format.current = apply
    return () => {
      format.current = null
    }
  })

  useEffect(() => {
    if (!focus) return
    const el = inputs.body.current!.value ? inputs.body.current! : inputs.title.current!
    caretTo(el, el.value.length)
    // Só ao abrir o editor.
  }, [])

  const type = (field: 'title' | 'body', el: HTMLTextAreaElement) => {
    const { value, selectionStart } = el
    const { marks } = latest.current
    const change = difference(latest.current[field], value, selectionStart)
    let list = shiftMarks(marks[field], change)
    for (const [style, on] of pending.current) {
      list = setMark(list, style, change.at, change.at + change.inserted, on)
    }
    pending.current.clear()
    if (field === 'body') {
      return commit({ ...latest.current, body: value, marks: { ...marks, body: list } })
    }
    // Colar várias linhas no título passa as seguintes para o texto.
    const { title, body: extra } = split(value)
    if (title === value) return commit({ ...latest.current, title, marks: { ...marks, title: list } })
    const { body } = latest.current
    const added = body ? `${extra}\n` : extra
    commit({
      title,
      body: added + body,
      marks: {
        title: setMark(list, 'b', 0, 0, false).filter((m) => m.start < title.length),
        body: shiftMarks(marks.body, { at: 0, removed: 0, inserted: added.length }),
      },
    })
  }

  const onKeyDown = (field: 'title' | 'body') => (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const style = shortcuts[e.key.toLowerCase()]
    if ((e.ctrlKey || e.metaKey) && !e.altKey && style) {
      e.preventDefault()
      apply(style)
    } else if (field === 'title' && e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      caretTo(inputs.body.current!, 0)
    } else if (field === 'body' && e.key === 'Backspace' && !e.currentTarget.value) {
      e.preventDefault()
      caretTo(inputs.title.current!, latest.current.title.length)
    } else if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') {
      pending.current.clear()
    }
  }

  const input = (field: 'title' | 'body', label: string, placeholder: string) => (
    <div className={`note-${field} field`}>
      <div className="mirror" aria-hidden="true">
        <RichText text={draft[field]} marks={draft.marks[field]} />{' '}
      </div>
      <textarea
        ref={inputs[field]}
        rows={1}
        aria-label={label}
        placeholder={placeholder}
        value={draft[field]}
        onChange={(e) => type(field, e.target)}
        onKeyDown={onKeyDown(field)}
        onPointerDown={() => pending.current.clear()}
        onSelect={() => report(field)}
      />
    </div>
  )

  return (
    <div className="note-fields nodrag nopan">
      {input('title', 'Título', 'Título')}
      {input('body', 'Texto', 'Desenvolve a ideia')}
    </div>
  )
}
