import { MARKS, type Mark } from './marks'

export const COLORS = ['orange', 'blue', 'purple', 'yellow', 'pink', 'green'] as const
export type Color = (typeof COLORS)[number]

export const SHAPES = ['cloud', 'folded', 'pebble', 'torn'] as const
export type Shape = (typeof SHAPES)[number]

/** Referência a uma imagem; o conteúdo é guardado à parte. */
export interface NoteImage {
  id: string
  width: number
  height: number
  /** Parte da largura da nota que ocupa, de 0 a 1. */
  size?: number
}

/** Referência a um áudio; o conteúdo é guardado à parte. */
export interface NoteAudio {
  id: string
  name: string
  /** Em segundos; 0 se não se souber. */
  duration: number
}

/** Papelinho colado na nota. */
export interface Tag {
  id: string
  text: string
  color: Color
  /** Canto onde se alinha, pela ordem de `Corners`; sem nada, em cima à direita. */
  corner?: number
  /** Sítio escolhido à mão: o meio da etiqueta, de 0 a 1 na largura e na altura da nota. */
  at?: { x: number; y: number }
}

export const TAG_CORNER = 1

export const CORNER_STYLES = ['square', 'round', 'fold', 'cut'] as const
export type CornerStyle = (typeof CORNER_STYLES)[number]
export interface Corner {
  style: CornerStyle
  size: number
}
/** Cima à esquerda, cima à direita, baixo à direita, baixo à esquerda. */
export type Corners = [Corner, Corner, Corner, Corner]

/** Os cantos da folha enquanto ninguém os muda. */
export const defaultCorners: Corners = [
  { style: 'round', size: 9 },
  { style: 'round', size: 9 },
  { style: 'fold', size: 38 },
  { style: 'round', size: 9 },
]

export interface TextMarks {
  title: Mark[]
  body: Mark[]
}

export const NOTE_WIDTH = 240
export const NOTE_HEIGHT = 172

export interface Note {
  id: string
  color: Color
  shape: Shape
  text: string
  marks?: TextMarks
  images: NoteImage[]
  audios: NoteAudio[]
  table?: string[][]
  tags?: Tag[]
  /** Só na forma de folha. */
  corners?: Corners
  /** Imagem, tabela ou áudio diretamente no quadro, sem papel à volta. */
  loose?: boolean
  /** Sem isto, a nota tem o tamanho de origem e cresce com o texto. */
  width?: number
  height?: number
  x: number
  y: number
  createdAt: number
  updatedAt: number
}

export const LINES = ['dashed', 'solid', 'dotted'] as const
export type Line = (typeof LINES)[number]

/** Ligação sem direção: a-b e b-a são a mesma. */
export interface Link {
  id: string
  a: string
  b: string
  /** Sem cor é cinzenta; sem traço é tracejada. */
  color?: Color
  line?: Line
}

export interface Board {
  notes: Note[]
  links: Link[]
}

export const emptyBoard: Board = { notes: [], links: [] }

export const FOLDER_COLORS = [
  'pink', 'graphite', 'blue', 'purple', 'green', 'yellow', 'orange',
] as const
export type FolderColor = (typeof FOLDER_COLORS)[number]

export interface FolderInfo {
  id: string
  name: string
  color: FolderColor
}

export interface Folder extends FolderInfo {
  board: Board
}

/** As notas novas vão alternando de cor e de forma. */
export const lookFor = (index: number) => ({
  color: COLORS[index % COLORS.length],
  shape: SHAPES[index % SHAPES.length],
})

export function newNote(x: number, y: number, index = 0): Note {
  const now = Date.now()
  return { id: crypto.randomUUID(), ...lookFor(index), text: '', images: [], audios: [], x, y, createdAt: now, updatedAt: now }
}

/** Imagem, tabela ou áudio solto, com o meio em (x, y). */
export function newLoose(
  x: number, y: number, content: Pick<Note, 'images'> | Pick<Note, 'audios'> | { table: string[][] },
  index = 0,
): Note {
  const image = 'images' in content ? content.images[0] : undefined
  const width = image ? clampWidth(Math.min(320, image.width)) : 'table' in content ? 380 : 280
  const height = image ? (width * image.height) / image.width : 'table' in content ? 110 : 56
  return { ...newNote(x - width / 2, y - height / 2, index), ...content, loose: true, width }
}

export const emptyTable = (): string[][] => Array.from({ length: 3 }, () => ['', '', ''])

// As operações devolvem o mesmo objeto quando nada muda,
// para não criarem passos vazios no histórico.

export function addNote(board: Board, note: Note): Board {
  return { ...board, notes: [...board.notes, note] }
}

function edit(board: Board, id: string, change: (note: Note) => Note): Board {
  let changed = false
  const notes = board.notes.map((n) => {
    if (n.id !== id) return n
    const next = change(n)
    changed ||= next !== n
    return next
  })
  return changed ? { ...board, notes } : board
}

export function setText(board: Board, id: string, text: string, marks?: TextMarks): Board {
  return edit(board, id, (n) =>
    n.text === text && n.marks === marks ? n : { ...n, text, marks, updatedAt: Date.now() },
  )
}

/** Uma tabela solta alarga ao ganhar colunas, para as outras não encolherem. */
export function setTable(board: Board, id: string, table: string[][] | undefined): Board {
  return edit(board, id, (n) => {
    if (n.table === table) return n
    const next = { ...n, table, updatedAt: Date.now() }
    const [before, after] = [n.table?.[0].length ?? 0, table?.[0].length ?? 0]
    if (n.loose && n.width && before && after) next.width = clampWidth((n.width * after) / before)
    return next
  })
}

export const clampWidth = (width: number) => Math.round(Math.min(1600, Math.max(130, width)))
export const clampHeight = (height: number) => Math.round(Math.min(1600, Math.max(90, height)))

export type Box = Pick<Note, 'x' | 'y' | 'width' | 'height'>
export function setBox(board: Board, id: string, box: Partial<Box>): Board {
  return edit(board, id, (n) => ({ ...n, ...box }))
}

export function setImageSize(board: Board, id: string, imageId: string, size: number): Board {
  return edit(board, id, (n) => ({
    ...n,
    images: n.images.map((i) => (i.id === imageId ? { ...i, size } : i)),
  }))
}

export function addAudio(board: Board, id: string, audio: NoteAudio): Board {
  return edit(board, id, (n) => ({ ...n, audios: [...n.audios, audio] }))
}

export function removeAudio(board: Board, id: string, audioId: string): Board {
  return edit(board, id, (n) => ({ ...n, audios: n.audios.filter((a) => a.id !== audioId) }))
}

export function setTags(board: Board, id: string, tags: Tag[]): Board {
  return edit(board, id, (n) => ({ ...n, tags: tags.length ? tags : undefined }))
}

/** Alinha uma etiqueta num canto, antes de outra ou no fim. */
export function lineUpTag(tags: Tag[], id: string, corner: number, before?: string): Tag[] {
  const { at: _, ...tag } = tags.find((t) => t.id === id)!
  const others = tags.filter((t) => t.id !== id)
  const index = before ? others.findIndex((t) => t.id === before) : others.length
  return others.toSpliced(index, 0, { ...tag, corner })
}

export function setLink(board: Board, id: string, look: Pick<Link, 'color' | 'line'>): Board {
  return { ...board, links: board.links.map((l) => (l.id === id ? { ...l, ...look } : l)) }
}

export type Look = Partial<Pick<Note, 'color' | 'shape' | 'corners'>>
export function setLook(board: Board, id: string, look: Look): Board {
  return edit(board, id, (n) =>
    (Object.keys(look) as (keyof Look)[]).every((k) => n[k] === look[k]) ? n : { ...n, ...look },
  )
}

export function addImages(board: Board, id: string, images: NoteImage[]): Board {
  if (!images.length) return board
  return edit(board, id, (n) => ({ ...n, images: [...n.images, ...images] }))
}

export function removeImage(board: Board, id: string, imageId: string): Board {
  return edit(board, id, (n) => ({ ...n, images: n.images.filter((i) => i.id !== imageId) }))
}

export const imageIds = (board: Board) => board.notes.flatMap((n) => n.images.map((i) => i.id))
export const audioIds = (board: Board) => board.notes.flatMap((n) => n.audios.map((a) => a.id))

/** O nome por que se encontra uma nota ou um elemento solto. */
export function titleOf(note: Note): string {
  const cell = note.table?.flat().find((c) => c.trim())
  const line = note.text.split('\n').find((l) => l.trim())
  if (line || cell) return (line ?? cell)!.trim()
  if (note.audios.length) return note.audios[0].name
  if (note.images.length) return 'Imagem'
  return note.table ? 'Tabela' : 'Post-it vazio'
}

const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export const sameTag = (a: string, b: string) => plain(a.trim()) === plain(b.trim())

/** Uma de cada, com a cor em que foi usada pela última vez. */
export function knownTags(board: Board): Tag[] {
  const known = new Map<string, Tag>()
  for (const note of board.notes) for (const tag of note.tags ?? []) known.set(plain(tag.text), tag)
  return [...known.values()]
}

/** Procura sem ligar a acentos; os títulos vêm antes do resto do texto. */
export function search(board: Board, query: string): Note[] {
  const words = plain(query).split(/\s+/).filter(Boolean)
  const has = (text: string) => words.every((w) => plain(text).includes(w))
  const recent = [...board.notes].reverse()
  const byTitle = recent.filter((n) => has(titleOf(n)))
  const all = (n: Note) =>
    [n.text, ...(n.table?.flat() ?? []), ...n.audios.map((a) => a.name), ...(n.tags ?? []).map((t) => t.text)].join(' ')
  return [...byTitle, ...recent.filter((n) => !byTitle.includes(n) && has(all(n)))]
}

const NEAR = 700
/** As notas da zona do quadro onde há mais notas juntas. */
export function crowd(board: Board): string[] {
  const middle = (n: Note) => ({
    x: n.x + (n.width ?? NOTE_WIDTH) / 2,
    y: n.y + (n.height ?? NOTE_HEIGHT) / 2,
  })
  const points = board.notes.map((n) => ({ id: n.id, ...middle(n) }))
  const distance = (a: (typeof points)[0], b: (typeof points)[0]) => Math.hypot(a.x - b.x, a.y - b.y)
  let best: string[] = []
  let bestScore = 0
  for (const p of points) {
    const near = points.filter((q) => distance(p, q) < NEAR)
    // Entre zonas com as mesmas notas, conta a que as tem mais perto.
    const score = near.reduce((sum, q) => sum + 2 - distance(p, q) / NEAR, 0)
    if (score > bestScore) [best, bestScore] = [near.map((q) => q.id), score]
  }
  return best
}

export function moveNotes(board: Board, positions: Map<string, { x: number; y: number }>): Board {
  let changed = false
  const notes = board.notes.map((n) => {
    const p = positions.get(n.id)
    if (!p || (p.x === n.x && p.y === n.y)) return n
    changed = true
    return { ...n, x: p.x, y: p.y }
  })
  return changed ? { ...board, notes } : board
}

export function addLink(board: Board, a: string, b: string): Board {
  const exists = (id: string) => board.notes.some((n) => n.id === id)
  const linked = board.links.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))
  if (a === b || linked || !exists(a) || !exists(b)) return board
  return { ...board, links: [...board.links, { id: crypto.randomUUID(), a, b }] }
}

export function remove(board: Board, noteIds: Set<string>, linkIds: Set<string>): Board {
  const notes = board.notes.filter((n) => !noteIds.has(n.id))
  const links = board.links.filter(
    (l) => !linkIds.has(l.id) && !noteIds.has(l.a) && !noteIds.has(l.b),
  )
  if (notes.length === board.notes.length && links.length === board.links.length) return board
  return { notes, links }
}

const FORMAT = 'post-its'
const damaged = () => new Error('O ficheiro está danificado.')

// O que veio depois da primeira versão é opcional: se vier estragado, ignora-se
// só essa parte, em vez de recusar a nota inteira.
function readExtras(n: any): Partial<Note> {
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
  const marks = (list: unknown): Mark[] =>
    Array.isArray(list)
      ? list.filter((m) => m && MARKS.includes(m.type) && num(m.start) && num(m.end) && m.start >= 0 && m.start < m.end)
      : []
  const rows: unknown = n.table
  const isTable =
    Array.isArray(rows) && rows.length > 0 && Array.isArray(rows[0]) && rows[0].length > 0 &&
    rows.every((r) => Array.isArray(r) && r.length === rows[0].length && r.every((c) => typeof c === 'string'))
  const isCorners =
    Array.isArray(n.corners) && n.corners.length === 4 &&
    n.corners.every((c: any) => c && CORNER_STYLES.includes(c.style) && num(c.size))
  const audios = Array.isArray(n.audios)
    ? n.audios.filter((a: any) => a && typeof a.id === 'string' && typeof a.name === 'string' && num(a.duration))
    : []
  const tags = Array.isArray(n.tags)
    ? n.tags.filter((t: any) => t && typeof t.id === 'string' && typeof t.text === 'string' && t.text && COLORS.includes(t.color))
      .map((t: any): Tag => ({
        id: t.id,
        text: t.text,
        color: t.color,
        corner: [0, 1, 2, 3].includes(t.corner) ? t.corner : undefined,
        at: num(t.at?.x) && num(t.at?.y) ? { x: t.at.x, y: t.at.y } : undefined,
      }))
    : []
  const table = isTable ? (rows as string[][]) : undefined
  return {
    marks: n.marks ? { title: marks(n.marks.title), body: marks(n.marks.body) } : undefined,
    table,
    audios,
    tags: tags.length ? tags : undefined,
    corners: isCorners ? n.corners : undefined,
    width: num(n.width) ? clampWidth(n.width) : undefined,
    height: num(n.height) ? clampHeight(n.height) : undefined,
    loose: n.loose === true && Boolean(table || audios.length || n.images?.length) ? true : undefined,
  }
}

/** Confirma que os dados são um quadro válido e completa o que faltar em notas antigas. */
export function readBoard(data: any): Board {
  const str = (v: unknown) => typeof v === 'string'
  const num = (v: unknown) => Number.isFinite(v)
  const validImage = (i: any) => i && str(i.id) && num(i.width) && num(i.height)
  const validNote = (n: any) =>
    n && (n.images === undefined || (Array.isArray(n.images) && n.images.every(validImage))) &&
    str(n.id) && str(n.text) && num(n.x) && num(n.y) && num(n.createdAt) && num(n.updatedAt)
  const validLink = (l: any) => l && str(l.id) && str(l.a) && str(l.b)

  const notes = data?.notes
  const links = data?.links
  if (
    !Array.isArray(notes) || !Array.isArray(links) ||
    !notes.every(validNote) || !links.every(validLink)
  ) {
    throw damaged()
  }
  const ids = new Set(notes.map((n: Note) => n.id))
  const linkIds = new Set(links.map((l: Link) => l.id))
  if (
    ids.size !== notes.length || linkIds.size !== links.length ||
    !links.every((l: Link) => ids.has(l.a) && ids.has(l.b) && l.a !== l.b)
  ) {
    throw damaged()
  }
  return {
    // As notas antigas podem não ter cor, forma ou imagens.
    notes: notes.map((n: Note, i: number) => ({
      ...n,
      ...readExtras(n),
      images: n.images ?? [],
      color: COLORS.includes(n.color) ? n.color : lookFor(i).color,
      shape: SHAPES.includes(n.shape) ? n.shape : lookFor(i).shape,
    })),
    links: links.map((l: Link) => ({
      ...l,
      color: COLORS.includes(l.color!) ? l.color : undefined,
      line: LINES.includes(l.line!) ? l.line : undefined,
    })),
  }
}

export function newFolder(name: string, color: FolderColor, board = emptyBoard): Folder {
  return { id: crypto.randomUUID(), name, color, board }
}

/** Conteúdo das imagens ou dos áudios (data URL), por identificador. */
export type MediaData = Record<string, string>

export function exportFolders(folders: Folder[], images: MediaData, audios: MediaData = {}): string {
  const data = folders.map(({ name, color, board }) => ({ name, color, ...board }))
  return JSON.stringify({ format: FORMAT, version: 2, folders: data, images, audios })
}

/** Lê uma cópia exportada, como pastas novas. Lança um erro se não for válida. */
export function importFolders(json: string): { folders: Folder[]; images: MediaData; audios: MediaData } {
  let data
  try {
    data = JSON.parse(json)
  } catch {
    throw new Error('O ficheiro não é um JSON válido.')
  }
  if (data?.format !== FORMAT) throw new Error('O ficheiro não foi exportado por esta app.')
  // A versão 1 é de antes das pastas: um só quadro.
  if (data.version === 1) {
    return { folders: [newFolder('Importada', 'blue', readBoard(data))], images: {}, audios: {} }
  }
  if (data.version !== 2) throw new Error('Versão do ficheiro não suportada.')
  if (!Array.isArray(data.folders)) throw damaged()
  const media = (value: any, kind: string): MediaData => {
    const valid = (d: unknown) => typeof d === 'string' && d.startsWith(`data:${kind}/`)
    if (value === undefined) return {}
    if (!value || typeof value !== 'object' || !Object.values(value).every(valid)) throw damaged()
    return value
  }
  const images = media(data.images, 'image')
  const audios = media(data.audios, 'audio')
  const folders = data.folders.map((f: any) => {
    if (typeof f?.name !== 'string' || !FOLDER_COLORS.includes(f.color)) throw damaged()
    return newFolder(f.name, f.color, readBoard(f))
  })
  return { folders, images, audios }
}
