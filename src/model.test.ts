import { describe, expect, it } from 'vitest'
import { historyReducer, start } from './history'
import {
  addImages, addLink, addNote, emptyBoard, moveNotes, exportFolders, importFolders, newFolder, newNote, remove, setText,
} from './model'

const a = newNote(0, 0)
const b = newNote(10, 10)
const two = addNote(addNote(emptyBoard, a), b)
const linked = addLink(two, a.id, b.id)

describe('ligações', () => {
  it('liga duas notas', () => expect(linked.links).toHaveLength(1))
  it('recusa duplicadas, nos dois sentidos', () => {
    expect(addLink(linked, a.id, b.id)).toBe(linked)
    expect(addLink(linked, b.id, a.id)).toBe(linked)
  })
  it('recusa ligar uma nota a si própria ou a uma inexistente', () => {
    expect(addLink(two, a.id, a.id)).toBe(two)
    expect(addLink(two, a.id, 'x')).toBe(two)
  })
  it('apagar uma nota apaga as suas ligações', () => {
    expect(remove(linked, new Set([a.id]), new Set())).toEqual({ notes: [b], links: [] })
  })
})

describe('histórico', () => {
  it('anula e refaz', () => {
    let h = historyReducer(start(two), { type: 'change', change: () => linked })
    h = historyReducer(h, { type: 'undo' })
    expect(h.present).toBe(two)
    expect(historyReducer(h, { type: 'redo' }).present).toBe(linked)
  })
  it('junta a escrita seguida num só passo', () => {
    let h = start(two)
    for (const text of ['o', 'ol', 'olá']) {
      h = historyReducer(h, { type: 'change', change: (x) => setText(x, a.id, text), key: 't' })
    }
    expect(h.present.notes[0].text).toBe('olá')
    expect(historyReducer(h, { type: 'undo' }).present).toBe(two)
  })
  it('ignora alterações sem efeito', () => {
    const h = start(two)
    const change = (x: typeof two) => moveNotes(x, new Map([[a.id, { x: 0, y: 0 }]]))
    expect(historyReducer(h, { type: 'change', change })).toBe(h)
  })
})

describe('ficheiro', () => {
  const v1 = (board: object) => JSON.stringify({ format: 'post-its', version: 1, ...board })

  it('exporta e volta a ler as mesmas pastas, com identificadores novos', () => {
    const folder = newFolder('Ideias', 'graphite', linked)
    const { folders: [read] } = importFolders(exportFolders([folder], {}))
    expect(read).toEqual({ ...folder, id: read.id })
    expect(read.id).not.toBe(folder.id)
  })
  it('lê ficheiros de antes das pastas, das cores e das formas', () => {
    const { color: _c, shape: _s, images: _i, ...old } = a
    const { folders: [folder] } = importFolders(v1({ notes: [old], links: [] }))
    expect(folder.board.notes[0]).toEqual({ ...a, color: 'orange', shape: 'cloud' })
  })
  it('leva as imagens na cópia', () => {
    const board = addImages(two, a.id, [{ id: 'i', width: 4, height: 3 }])
    const images = { i: 'data:image/jpeg;base64,AA' }
    const read = importFolders(exportFolders([newFolder('Fotos', 'blue', board)], images))
    expect(read.images).toEqual(images)
    expect(read.folders[0].board).toEqual(board)
  })
  it('recusa ficheiros inválidos', () => {
    for (const bad of [
      'olá', 'null', '{"notes":[],"links":[]}',
      v1({ notes: [a], links: linked.links }), v1({ notes: [a, a], links: [] }),
      '{"format":"post-its","version":2,"folders":[],"images":{"i":"http://x"}}',
      '{"format":"post-its","version":2,"folders":[{"name":"x","color":"xadrez"}]}',
    ]) {
      expect(() => importFolders(bad)).toThrow()
    }
  })
})
