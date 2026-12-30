import { describe, expect, it } from 'vitest'
import { historyReducer, start } from './history'
import { difference, segments, setMark, shiftMarks, type Mark } from './marks'
import {
  addAudio, addImages, addLink, addNote, crowd, defaultCorners, emptyBoard, newLoose, readBoard, knownTags, lineUpTag, search, setBox, setTags, setLink, setLook, setTable, moveNotes, exportFolders, importFolders, newFolder, newNote, remove, setText,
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
    const { color: _c, shape: _s, images: _i, audios: _a, ...old } = a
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

describe('estilos do texto', () => {
  const type = (marks: Mark[], before: string, after: string, caret: number) =>
    shiftMarks(marks, difference(before, after, caret))
  const bold: Mark[] = [{ type: 'b', start: 2, end: 4 }]

  it('liga, junta e desliga a meio', () => {
    const joined = setMark(bold, 'b', 4, 6, true)
    expect(joined).toEqual([{ type: 'b', start: 2, end: 6 }])
    expect(setMark(joined, 'b', 3, 5, false)).toEqual([
      { type: 'b', start: 2, end: 3 }, { type: 'b', start: 5, end: 6 },
    ])
  })
  it('acompanha a escrita antes, dentro, no fim e depois', () => {
    expect(type(bold, 'abcdef', 'xabcdef', 1)).toEqual([{ type: 'b', start: 3, end: 5 }])
    expect(type(bold, 'abcdef', 'abcxdef', 4)).toEqual([{ type: 'b', start: 2, end: 5 }])
    expect(type(bold, 'abcdef', 'abcdxef', 5)).toEqual([{ type: 'b', start: 2, end: 5 }])
    expect(type(bold, 'abcdef', 'abcdefx', 7)).toEqual(bold)
  })
  it('percebe letras repetidas pela posição do cursor', () => {
    expect(difference('aaa', 'aaaa', 2)).toEqual({ at: 1, removed: 0, inserted: 1 })
  })
  it('apagar o troço apaga o estilo', () => {
    expect(type(bold, 'abcdef', 'abef', 2)).toEqual([])
    expect(type(bold, 'abcdef', 'abdef', 2)).toEqual([{ type: 'b', start: 2, end: 3 }])
  })
  it('parte o texto sem perder letras', () => {
    const marks = setMark(bold, 'i', 3, 99, true)
    const parts = segments('abcdef', marks)
    expect(parts.map((p) => p.text).join('')).toBe('abcdef')
    expect(parts.map((p) => p.types.join(''))).toEqual(['', 'b', 'bi', 'i'])
  })
})

describe('elementos novos', () => {
  const rich = [
    (x: typeof two) => setBox(x, a.id, { width: 300, height: 260 }),
    (x: typeof two) => setLook(x, a.id, { corners: defaultCorners }),
    (x: typeof two) => setText(x, a.id, 'Olá', { title: [{ type: 'u', start: 0, end: 3 }], body: [] }),
    (x: typeof two) => setTable(x, b.id, [['a', 'b'], ['1', '2']]),
    (x: typeof two) => setTags(x, a.id, [{ id: 't', text: 'Urgente', color: 'pink' }, { id: 'v', text: 'Casa', color: 'blue', at: { x: 0.2, y: 0.9 } }]),
    (x: typeof two) => addAudio(x, b.id, { id: 's', name: 'Voz', duration: 3 }),
    (x: typeof two) => addNote(x, newLoose(0, 0, { images: [{ id: 'i', width: 4, height: 3 }] })),
    (x: typeof two) => setLink(x, x.links[0].id, { color: 'pink', line: 'solid' }),
  ].reduce((board, change) => change(board), linked)

  it('vão e voltam na cópia exportada', () => {
    const audios = { s: 'data:audio/mp4;base64,AA' }
    const read = importFolders(exportFolders([newFolder('Tudo', 'blue', rich)], {}, audios))
    expect(read.folders[0].board).toEqual(rich)
    expect(read.audios).toEqual(audios)
  })
  it('estragados, não deitam fora a nota', () => {
    const note = { ...a, table: [['a'], ['b', 'c']], corners: 'x', width: 'y', loose: true, marks: { title: [{}] } }
    const { notes: [read] } = readBoard({ notes: [note], links: [] })
    expect(read).toMatchObject({ id: a.id, table: undefined, corners: undefined, width: undefined, loose: undefined })
  })
  it('a tabela solta alarga com as colunas', () => {
    const table = newLoose(0, 0, { table: [['a', 'b']] })
    expect(setTable(addNote(emptyBoard, table), table.id, [['a', 'b', 'c']]).notes[0].width).toBe(570)
  })
})

describe('encontrar', () => {
  const at = (x: number, text: string) => ({ ...newNote(x, 0), text })
  const notes = [at(0, 'Férias\nLisboa'), at(9000, 'Compras'), at(9200, 'Lisboa'), at(9400, 'Pão')]
  const board = { notes, links: [] }
  it('ignora acentos e põe os títulos primeiro', () => {
    expect(search(board, 'ferias')).toEqual([notes[0]])
    expect(search(board, 'lisboa')).toEqual([notes[2], notes[0]])
  })
  it('procura também nas etiquetas, e só as sugere uma vez', () => {
    const tag = (text: string, color: 'pink' | 'blue') => [{ id: text, text, color }]
    const tagged = setTags(setTags(board, notes[1].id, tag('Urgente', 'pink')), notes[3].id, tag('urgente', 'blue'))
    expect(search(tagged, 'urg').map((n) => n.id)).toEqual([notes[3].id, notes[1].id])
    expect(knownTags(tagged)).toEqual(tag('urgente', 'blue'))
  })
  it('alinha etiquetas num canto pela ordem pedida', () => {
    const tag = (id: string) => ({ id, text: id, color: 'pink' as const })
    const tags = [tag('a'), tag('b'), { ...tag('c'), at: { x: 0, y: 0 } }]
    expect(lineUpTag(tags, 'c', 1, 'b')).toEqual([tag('a'), { ...tag('c'), corner: 1 }, tag('b')])
    expect(lineUpTag(tags, 'a', 3).at(-1)).toEqual({ ...tag('a'), corner: 3 })
  })
  it('acha a zona com mais notas', () => {
    expect(crowd(board)).toEqual(notes.slice(1).map((n) => n.id))
    expect(crowd(emptyBoard)).toEqual([])
  })
})
