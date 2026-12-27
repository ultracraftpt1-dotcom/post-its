export const COLORS = ['orange', 'blue', 'purple', 'yellow', 'pink', 'green'] as const
export type Color = (typeof COLORS)[number]

export const SHAPES = ['cloud', 'folded', 'pebble', 'torn'] as const
export type Shape = (typeof SHAPES)[number]

export interface Note {
  id: string
  color: Color
  shape: Shape
  text: string
  x: number
  y: number
  createdAt: number
  updatedAt: number
}

/** Ligação sem direção: a-b e b-a são a mesma. */
export interface Link {
  id: string
  a: string
  b: string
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
  return { id: crypto.randomUUID(), ...lookFor(index), text: '', x, y, createdAt: now, updatedAt: now }
}

// As operações devolvem o mesmo objeto quando nada muda,
// para não criarem passos vazios no histórico.

export function addNote(board: Board, note: Note): Board {
  return { ...board, notes: [...board.notes, note] }
}

export function setText(board: Board, id: string, text: string): Board {
  if (!board.notes.some((n) => n.id === id && n.text !== text)) return board
  return {
    ...board,
    notes: board.notes.map((n) => (n.id === id ? { ...n, text, updatedAt: Date.now() } : n)),
  }
}

export function setLook(
  board: Board, id: string, look: Partial<Pick<Note, 'color' | 'shape'>>,
): Board {
  const note = board.notes.find((n) => n.id === id)
  if (!note) return board
  const next = { ...note, ...look }
  if (next.color === note.color && next.shape === note.shape) return board
  return { ...board, notes: board.notes.map((n) => (n.id === id ? next : n)) }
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

/** Confirma que os dados são um quadro válido e completa o que faltar em notas antigas. */
export function readBoard(data: any): Board {
  const str = (v: unknown) => typeof v === 'string'
  const num = (v: unknown) => Number.isFinite(v)
  const validNote = (n: any) =>
    n && str(n.id) && str(n.text) && num(n.x) && num(n.y) && num(n.createdAt) && num(n.updatedAt)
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
    // As notas gravadas antes de haver cores e formas recebem as suas.
    notes: notes.map((n: Note, i: number) => ({
      ...n,
      color: COLORS.includes(n.color) ? n.color : lookFor(i).color,
      shape: SHAPES.includes(n.shape) ? n.shape : lookFor(i).shape,
    })),
    links,
  }
}

export function newFolder(name: string, color: FolderColor, board = emptyBoard): Folder {
  return { id: crypto.randomUUID(), name, color, board }
}

export function exportFolders(folders: Folder[]): string {
  const data = folders.map(({ name, color, board }) => ({ name, color, ...board }))
  return JSON.stringify({ format: FORMAT, version: 2, folders: data }, null, 2)
}

/** Lê uma cópia exportada, como pastas novas. Lança um erro se não for válida. */
export function importFolders(json: string): Folder[] {
  let data
  try {
    data = JSON.parse(json)
  } catch {
    throw new Error('O ficheiro não é um JSON válido.')
  }
  if (data?.format !== FORMAT) throw new Error('O ficheiro não foi exportado por esta app.')
  // A versão 1 é de antes das pastas: um só quadro.
  if (data.version === 1) return [newFolder('Importada', 'blue', readBoard(data))]
  if (data.version !== 2) throw new Error('Versão do ficheiro não suportada.')
  if (!Array.isArray(data.folders)) throw damaged()
  return data.folders.map((f: any) => {
    if (typeof f?.name !== 'string' || !FOLDER_COLORS.includes(f.color)) throw damaged()
    return newFolder(f.name, f.color, readBoard(f))
  })
}
