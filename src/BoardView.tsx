import {
  useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type DragEvent,
} from 'react'
import {
  ConnectionMode, ReactFlow, ReactFlowProvider, useReactFlow, useViewport,
  type OnConnectEnd, type OnNodesChange,
} from '@xyflow/react'
import { AudioDialog, storeAudio } from './audio'
import { BackToNotes, Finder } from './Finder'
import {
  AudioIcon, BackIcon, FitIcon, ImageIcon, InsertIcon, PlusIcon, RedoIcon, SearchIcon, TableIcon, UndoIcon,
} from './icons'
import { historyReducer, start } from './history'
import { storeImage } from './images'
import { LinkEdge, PendingLink, type LinkEdgeType } from './LinkEdge'
import {
  addAudio, addImages, addLink, addNote, crowd, emptyTable, moveNotes, newLoose, newNote, NOTE_HEIGHT as HEIGHT,
  NOTE_WIDTH as WIDTH, remove, removeAudio, removeImage, setBox, setImageSize, setLink, setLook, setTable, setTags, setText,
  knownTags, type Board, type Folder, type Link, type Note, type NoteAudio, type Tag,
} from './model'
import { NoteActions, NoteNode, type NoteNodeType } from './NoteNode'
import { PinGradients } from './Pin'
import { KnownTags } from './Tags'
import { onExternalChange } from './storage'
import { isTouch, openKeyboard } from './touch'

const nodeTypes = { note: NoteNode }
const edgeTypes = { link: LinkEdge }
const LINE_GAP = 36
/** Espaço para o cabeçalho e para as barras de baixo; no telemóvel são duas. */
const fitPadding = () =>
  ({ x: '32px', top: '88px', bottom: isTouch() ? '250px' : '190px' }) as const

// O quadro (com histórico) é a fonte de verdade. O React Flow tem a sua cópia,
// que guarda também o que é passageiro: seleção, medidas e arrasto em curso.
interface Editing {
  id: string
  cell?: [number, number]
}

function toNodes(board: Board, editing: Editing | null, previous: NoteNodeType[]): NoteNodeType[] {
  const old = new Map(previous.map((n) => [n.id, n]))
  return board.notes.map((note) => {
    const isEditing = note.id === editing?.id
    return {
      ...old.get(note.id),
      selected: isEditing || old.get(note.id)?.selected,
      id: note.id,
      type: 'note',
      position: { x: note.x, y: note.y },
      data: { note, editing: isEditing, cell: isEditing ? editing.cell : undefined },
      initialWidth: note.width ?? WIDTH,
      initialHeight: note.height ?? HEIGHT,
    }
  })
}

function toEdges(board: Board, previous: LinkEdgeType[]): LinkEdgeType[] {
  const old = new Map(previous.map((e) => [e.id, e]))
  return board.links.map((l) => ({
    ...old.get(l.id), id: l.id, type: 'link', source: l.a, target: l.b,
    data: { color: l.color, line: l.line },
  }))
}

const isLoose = (board: Board, id: string) => board.notes.some((n) => n.id === id && n.loose)

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement

const fileName = (file: File) => file.name.replace(/\.[^.]+$/, '') || 'Áudio'

/** A célula em que se carregou, se a nota tiver tabela. */
function cellAt(target: EventTarget): [number, number] | undefined {
  const at = (target as Element).closest('[data-cell]')?.getAttribute('data-cell')?.split(',').map(Number)
  return at && [at[0], at[1]]
}

/** Papel pautado, que acompanha o movimento e o zoom do quadro. */
function Paper() {
  const { y, zoom } = useViewport()
  // Ao afastar, salta linhas para não virar uma mancha cinzenta.
  const gap = LINE_GAP * zoom * 2 ** Math.max(0, Math.ceil(Math.log2(0.6 / zoom)))
  return <div className="paper" style={{ backgroundSize: `100% ${gap}px`, backgroundPositionY: y }} />
}

interface Props {
  folder: Folder
  onChange: (id: string, board: Board) => void
  onNotice: (message: string) => void
}

function BoardCanvas({ folder, onChange, onNotice }: Props) {
  const { id: folderId } = folder
  const [initial] = useState(folder.board)
  const [history, dispatch] = useReducer(historyReducer, initial, start)
  const board = history.present
  /** O quadro mais recente, para o que acontece fora de um render. */
  const boardNow = useRef(board)
  useLayoutEffect(() => {
    boardNow.current = board
  }, [board])
  const [editing, setEditing] = useState<Editing | null>(null)
  const [nodes, setNodes] = useState(() => toNodes(initial, null, []))
  const [edges, setEdges] = useState(() => toEdges(initial, []))
  const imageInput = useRef<HTMLInputElement>(null)
  /** Nota onde pôr o que se escolher; sem nenhuma, fica solto no quadro. */
  const target = useRef<string | null>(null)
  const [audioOpen, setAudioOpen] = useState(false)
  /** Cada vez que se abre uma nota para escrever é um passo do histórico. */
  const session = useRef(0)
  const finder = useRef<HTMLDivElement>(null)
  const insertMenu = useRef<HTMLDivElement>(null)
  // Só há animações de entrada e saída com o quadro já aberto.
  const animated = useRef(false)
  const lastSaved = useRef(initial)
  const canvas = useRef<HTMLDivElement>(null)
  const { screenToFlowPosition, fitView, getZoom, setCenter, getInternalNode } = useReactFlow()

  useLayoutEffect(() => {
    const timer = setTimeout(() => (animated.current = true), 400)
    return () => {
      clearTimeout(timer)
      animated.current = false
    }
  }, [])

  useEffect(() => setNodes((prev) => toNodes(board, editing, prev)), [board, editing])
  useEffect(() => setEdges((prev) => toEdges(board, prev)), [board])

  useEffect(() => {
    if (board === lastSaved.current) return
    lastSaved.current = board
    onChange(folderId, board)
  }, [board, folderId, onChange])

  useEffect(
    () =>
      onExternalChange((change) => {
        if (change.type !== 'board' || change.id !== folderId) return
        lastSaved.current = change.board
        dispatch({ type: 'reset', board: change.board })
      }),
    [folderId],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || document.querySelector('dialog[open]')) return
      const key = e.key.toLowerCase()
      if (key === 'f') {
        e.preventDefault()
        finder.current!.showPopover()
        return
      }
      // Durante a escrita, Ctrl+Z é o do próprio campo de texto.
      if (isTyping(e.target)) return
      if (key !== 'z' && key !== 'y') return
      e.preventDefault()
      dispatch({ type: key === 'y' || e.shiftKey ? 'redo' : 'undo' })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // O iPhone põe o teclado por cima da página: a barra da nota sobe com ele.
  useEffect(() => {
    const view = window.visualViewport
    if (!view || !isTouch()) return
    const { style } = document.documentElement
    const update = () =>
      style.setProperty('--keyboard', `${Math.max(0, innerHeight - view.height - view.offsetTop)}px`)
    view.addEventListener('resize', update)
    view.addEventListener('scroll', update)
    return () => {
      view.removeEventListener('resize', update)
      view.removeEventListener('scroll', update)
      style.removeProperty('--keyboard')
    }
  }, [])

  const actions = useMemo(
    () => ({
      animated,
      setText: (id: string, text: string, marks: Note['marks'], typing: boolean) =>
        dispatch({
          type: 'change',
          change: (b) => setText(b, id, text, marks),
          key: typing ? `text:${id}:${session.current}` : undefined,
        }),
      setLook: (id: string, look: Parameters<typeof setLook>[2]) =>
        dispatch({
          type: 'change',
          change: (b) => setLook(b, id, look),
          // Arrastar o tamanho dos cantos é um só passo.
          key: look.corners && `corners:${id}`,
        }),
      setTable: (id: string, table: string[][] | undefined, typing: boolean) =>
        dispatch({
          type: 'change',
          change: (b) => setTable(b, id, table),
          key: typing ? `table:${id}:${session.current}` : undefined,
        }),
      setTags: (id: string, tags: Tag[]) =>
        dispatch({ type: 'change', change: (b) => setTags(b, id, tags) }),
      setBox: (id: string, box: Parameters<typeof setBox>[2], gesture?: string) =>
        dispatch({ type: 'change', change: (b) => setBox(b, id, box), key: gesture }),
      setImageSize: (id: string, imageId: string, size: number, gesture: string) =>
        dispatch({ type: 'change', change: (b) => setImageSize(b, id, imageId, size), key: gesture }),
      setLink: (id: string, look: Pick<Link, 'color' | 'line'>) =>
        dispatch({ type: 'change', change: (b) => setLink(b, id, look) }),
      remove: (id: string) =>
        dispatch({ type: 'change', change: (b) => remove(b, new Set([id]), new Set()) }),
      pickImages: (id: string) => {
        target.current = id
        imageInput.current?.click()
      },
      pickAudio: (id: string) => {
        target.current = id
        setAudioOpen(true)
      },
      removeImage: (id: string, imageId: string) =>
        dispatch({ type: 'change', change: (b) => removeImage(b, id, imageId) }),
      removeAudio: (id: string, audioId: string) =>
        dispatch({ type: 'change', change: (b) => removeAudio(b, id, audioId) }),
      reveal: (id: string) => {
        const note = boardNow.current.notes.find((n) => n.id === id)
        if (!note || !isTouch()) return
        const zoom = Math.max(getZoom(), 1)
        const height = canvas.current!.clientHeight
        const x = note.x + (note.width ?? WIDTH) / 2
        const y = note.y + Math.min(note.height ?? HEIGHT, 300) / 2
        void setCenter(x, y + (height * 0.2) / zoom, { zoom, duration: 380 })
      },
      startEditing: (id: string, cell?: [number, number]) => {
        session.current++
        setEditing({ id, cell })
      },
      stopEditing: (id: string) => setEditing((current) => (current?.id === id ? null : current)),
    }),
    [getZoom, setCenter],
  )

  const tags = useMemo(() => knownTags(board), [board])

  const select = (id: string) => {
    // A nota pode ainda não ter chegado ao React Flow.
    setNodes((prev) =>
      toNodes(boardNow.current, null, prev).map((n) => ({ ...n, selected: n.id === id })),
    )
    setEdges((prev) => prev.map((e) => (e.selected ? { ...e, selected: false } : e)))
  }

  /** Ponto livre a meio do ecrã, desviado do que já lá esteja. */
  const freeSpot = () => {
    const { left, top, width, height } = canvas.current!.getBoundingClientRect()
    const p = screenToFlowPosition({ x: left + width / 2, y: top + height / 2 })
    const step = 32 / getZoom()
    const taken = () =>
      boardNow.current.notes.some(
        (n) =>
          Math.abs(n.x + (n.width ?? WIDTH) / 2 - p.x) < step * 0.75 &&
          Math.abs(n.y + (n.height ?? HEIGHT) / 2 - p.y) < step * 0.75,
      )
    while (taken()) {
      p.x += step
      p.y += step
    }
    return p
  }

  const add = (note: Note, linkTo?: string) => {
    const change = (b: Board) => {
      const added = addNote(b, note)
      return linkTo ? addLink(added, linkTo, note.id) : added
    }
    boardNow.current = change(boardNow.current)
    dispatch({ type: 'change', change })
  }

  /** Põe ficheiros numa nota ou, sem nota, soltos no quadro. */
  const insertFiles = async (files: File[], id: string | null, at?: { x: number; y: number }) => {
    const images = files.filter((f) => f.type.startsWith('image/'))
    const audios = files.filter((f) => f.type.startsWith('audio/'))
    try {
      if (images.length + audios.length < files.length) {
        throw new Error('Só dá para juntar imagens e áudios.')
      }
      const stored = await Promise.all(images.map(storeImage))
      const sounds = await Promise.all(audios.map((f) => storeAudio(f, fileName(f))))
      if (id) {
        dispatch({
          type: 'change',
          change: (b) => sounds.reduce((next, a) => addAudio(next, id, a), addImages(b, id, stored)),
        })
        return
      }
      const p = at ?? freeSpot()
      let last = ''
      const place = (content: { images: typeof stored } | { audios: typeof sounds }) => {
        const note = newLoose(p.x, p.y, content, boardNow.current.notes.length)
        add(note)
        last = note.id
        p.x += 40
        p.y += 40
      }
      for (const image of stored) place({ images: [image] })
      for (const sound of sounds) place({ audios: [sound] })
      if (last) select(last)
    } catch (e) {
      onNotice(e instanceof Error ? e.message : String(e))
    }
  }

  const insertRecording = async (data: Blob, name: string, duration: number) => {
    const id = target.current
    let audio: NoteAudio
    try {
      audio = await storeAudio(data, name, duration)
    } catch (e) {
      return onNotice(e instanceof Error ? e.message : String(e))
    }
    if (id) return dispatch({ type: 'change', change: (b) => addAudio(b, id, audio) })
    const p = freeSpot()
    const note = newLoose(p.x, p.y, { audios: [audio] }, boardNow.current.notes.length)
    add(note)
    select(note.id)
  }

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])]
      if (!files.length || document.querySelector('dialog[open]')) return
      e.preventDefault()
      void insertFiles(files, editing && !isLoose(boardNow.current, editing.id) ? editing.id : null)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  })

  const onDrop = (e: DragEvent) => {
    const files = [...e.dataTransfer.files]
    if (!files.length) return
    e.preventDefault()
    const id = (e.target as Element).closest('.react-flow__node')?.getAttribute('data-id') ?? null
    const at = screenToFlowPosition({ x: e.clientX, y: e.clientY })
    void insertFiles(files, id && !isLoose(board, id) ? id : null, at)
  }

  const startEditing = (note: Note, cell?: [number, number]) => {
    // As imagens e os áudios soltos não têm nada para escrever.
    if (note.loose && !note.table) return
    openKeyboard()
    actions.reveal(note.id)
    actions.startEditing(note.id, cell)
  }

  const createAt = (clientX: number, clientY: number, linkTo?: string) => {
    const p = screenToFlowPosition({ x: clientX, y: clientY })
    create(p, linkTo)
  }

  const create = (p: { x: number; y: number }, linkTo?: string) => {
    const note = newNote(p.x - WIDTH / 2, p.y - HEIGHT / 2, board.notes.length)
    add(note, linkTo)
    setNodes((prev) => prev.map((n) => (n.selected ? { ...n, selected: false } : n)))
    startEditing(note)
  }

  const createTable = () => {
    insertMenu.current!.hidePopover()
    const p = freeSpot()
    const note = newLoose(p.x, p.y, { table: emptyTable() }, board.notes.length)
    add(note)
    setNodes((prev) => prev.map((n) => (n.selected ? { ...n, selected: false } : n)))
    startEditing(note, [0, 0])
  }

  const goTo = (note: Note) => {
    const size = getInternalNode(note.id)?.measured
    const width = size?.width ?? note.width ?? WIDTH
    const height = size?.height ?? note.height ?? HEIGHT
    const { clientWidth, clientHeight } = canvas.current!
    const zoom = Math.min(1, (clientWidth - 48) / width, (clientHeight - 300) / height)
    setEditing(null)
    select(note.id)
    // Um pouco acima do meio, para deixar lugar à barra da nota.
    void setCenter(note.x + width / 2, note.y + height / 2 + 40 / zoom, { zoom, duration: 600 })
  }

  const goToCrowd = () => {
    const nodes = crowd(board).map((id) => ({ id }))
    if (nodes.length) void fitView({ nodes, maxZoom: 1, padding: fitPadding(), duration: 600 })
  }

  const onNodesChange = useCallback<OnNodesChange<NoteNodeType>>((changes) => {
    setNodes((prev) => changes.applyTo(prev))
    // Só o fim do arrasto (ou uma seta do teclado) entra no histórico.
    const moved = new Map<string, { x: number; y: number }>()
    for (const c of changes) {
      if (c.type === 'position' && c.position && !c.dragging) moved.set(c.id, c.position)
    }
    if (moved.size) dispatch({ type: 'change', change: (b) => moveNotes(b, moved) })
  }, [])

  const onConnectEnd: OnConnectEnd = (event, connection) => {
    const from = connection.fromNode?.id
    if (!from) return
    const point = 'changedTouches' in event ? event.changedTouches[0] : event
    const element = document.elementFromPoint(point.clientX, point.clientY)
    // Aceita largar em qualquer parte da nota, não só nos pontos de ligação.
    const to =
      element?.closest('.react-flow__node')?.getAttribute('data-id') ?? connection.toNode?.id
    if (to) dispatch({ type: 'change', change: (b) => addLink(b, from, to) })
    else if (element?.closest('.react-flow__renderer')) {
      createAt(point.clientX, point.clientY, from)
    }
  }

  return (
    <main className="app board">
      <PinGradients />
      <input
        ref={imageInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          void insertFiles(files, target.current)
        }}
      />
      {audioOpen && (
        <AudioDialog
          onClose={() => setAudioOpen(false)}
          onFiles={(files) => void insertFiles(files, target.current)}
          onRecorded={(data, name, duration) => void insertRecording(data, name, duration)}
        />
      )}
      <header className="board-head">
        <a className="back" href="#" aria-label="Voltar às pastas" title="Voltar às pastas"><BackIcon /></a>
        <h1>{folder.name}</h1>
      </header>
      <div
        className="canvas"
        ref={canvas}
        onDragOver={(e) => e.dataTransfer.types.includes('Files') && e.preventDefault()}
        onDrop={onDrop}
        onDoubleClick={(e) => {
          if ((e.target as Element).classList.contains('react-flow__pane')) {
            createAt(e.clientX, e.clientY)
          }
        }}
      >
        <Paper />
        {!board.notes.length && (
          <p className="hint">{isTouch() ? 'Toca no + para criar um post-it' : 'Faz duplo clique em qualquer sítio para criar um post-it'}</p>
        )}
        <datalist id="known-tags">{tags.map((t) => <option key={t.id} value={t.text} />)}</datalist>
        <KnownTags value={tags}>
        <NoteActions value={actions}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            connectionLineComponent={PendingLink}
            onNodesChange={onNodesChange}
            onEdgesChange={(changes) => setEdges((prev) => changes.applyTo(prev))}
            onNodeDoubleClick={(e, node) => startEditing(node.data.note, cellAt(e.target))}
            onNodeClick={(e, node) => {
              // Com o dedo: um toque seleciona, o seguinte edita.
              if (isTouch() && node.selected && editing?.id !== node.id) {
                startEditing(node.data.note, cellAt(e.target))
              }
            }}
            onConnectEnd={onConnectEnd}
            onDelete={({ nodes, edges }) =>
              dispatch({
                type: 'change',
                change: (b) =>
                  remove(b, new Set(nodes.map((n) => n.id)), new Set(edges.map((e) => e.id))),
              })
            }
            deleteKeyCode={['Delete', 'Backspace']}
            connectionMode={ConnectionMode.Loose}
            connectOnClick={false}
            elevateEdgesOnSelect={false}
            zoomOnDoubleClick={false}
            minZoom={0.1}
            // Num quadro vazio, o ajuste ficaria à espera da primeira nota e a vista saltava.
            fitView={initial.notes.length > 0}
            fitViewOptions={{ maxZoom: 1, padding: fitPadding() }}
          />
          <BackToNotes board={board} onClick={goToCrowd} />
        </NoteActions>
        </KnownTags>
      </div>
      <div className="bar" role="toolbar" aria-label="Quadro">
        <button aria-label="Anular" title="Anular (Ctrl+Z)" disabled={!history.past.length} onClick={() => dispatch({ type: 'undo' })}><UndoIcon /></button>
        <button aria-label="Refazer" title="Refazer (Ctrl+Shift+Z)" disabled={!history.future.length} onClick={() => dispatch({ type: 'redo' })}><RedoIcon /></button>
        <button className="add" aria-label="Novo post-it" title="Novo post-it" onClick={() => create(freeSpot())}><PlusIcon /></button>
        <button aria-label="Juntar" title="Imagem, tabela ou áudio" popoverTarget="insert"><InsertIcon /></button>
        <button aria-label="Encontrar post-it" title="Encontrar post-it (Ctrl+F)" disabled={!board.notes.length} popoverTarget="finder"><SearchIcon /></button>
        <button aria-label="Ver tudo" title="Ver tudo" disabled={!board.notes.length} onClick={() => fitView({ maxZoom: 1, padding: fitPadding(), duration: 450 })}><FitIcon /></button>
      </div>
      <div id="insert" popover="auto" className="menu" ref={insertMenu}>
        <button
          onClick={() => {
            insertMenu.current!.hidePopover()
            target.current = null
            imageInput.current?.click()
          }}
        >
          <ImageIcon /> Imagem
        </button>
        <button onClick={createTable}><TableIcon /> Tabela</button>
        <button
          onClick={() => {
            insertMenu.current!.hidePopover()
            target.current = null
            setAudioOpen(true)
          }}
        >
          <AudioIcon /> Áudio
        </button>
      </div>
      <Finder board={board} panel={finder} onGo={goTo} onCrowd={goToCrowd} />
    </main>
  )
}

export function BoardView(props: Props) {
  return (
    <ReactFlowProvider>
      <BoardCanvas {...props} />
    </ReactFlowProvider>
  )
}
