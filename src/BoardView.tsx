import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import {
  ConnectionMode, ReactFlow, ReactFlowProvider, useReactFlow, useViewport,
  type Edge, type OnConnectEnd, type OnNodesChange,
} from '@xyflow/react'
import { BackIcon, FitIcon, PlusIcon, RedoIcon, UndoIcon } from './icons'
import { historyReducer, start } from './history'
import { storeImage } from './images'
import { LinkEdge, PendingLink } from './LinkEdge'
import {
  addImages, addLink, addNote, moveNotes, newNote, remove, removeImage, setLook, setText, type Board, type Folder,
} from './model'
import { NoteActions, NoteNode, type NoteNodeType } from './NoteNode'
import { PinGradients } from './Pin'
import { onExternalChange } from './storage'
import { isTouch, openKeyboard } from './touch'

const nodeTypes = { note: NoteNode }
const edgeTypes = { link: LinkEdge }
const WIDTH = 240
const HEIGHT = 172
const LINE_GAP = 36
/** Espaço para o cabeçalho e para as barras de baixo; no telemóvel são duas. */
const fitPadding = () =>
  ({ x: '32px', top: '88px', bottom: isTouch() ? '208px' : '150px' }) as const

// O quadro (com histórico) é a fonte de verdade. O React Flow tem a sua cópia,
// que guarda também o que é passageiro: seleção, medidas e arrasto em curso.
function toNodes(board: Board, editing: string | null, previous: NoteNodeType[]): NoteNodeType[] {
  const old = new Map(previous.map((n) => [n.id, n]))
  return board.notes.map((n) => ({
    ...old.get(n.id),
    selected: n.id === editing || old.get(n.id)?.selected,
    id: n.id,
    type: 'note',
    position: { x: n.x, y: n.y },
    data: { text: n.text, color: n.color, shape: n.shape, images: n.images, editing: n.id === editing },
    initialWidth: WIDTH,
    initialHeight: HEIGHT,
  }))
}

function toEdges(board: Board, previous: Edge[]): Edge[] {
  const old = new Map(previous.map((e) => [e.id, e]))
  return board.links.map((l) => ({
    ...old.get(l.id), id: l.id, type: 'link', source: l.a, target: l.b,
  }))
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
  const [editing, setEditing] = useState<string | null>(null)
  const [nodes, setNodes] = useState(() => toNodes(initial, null, []))
  const [edges, setEdges] = useState(() => toEdges(initial, []))
  const imageInput = useRef<HTMLInputElement>(null)
  const imageTarget = useRef('')
  // Só há animações de entrada e saída com o quadro já aberto.
  const animated = useRef(false)
  const lastSaved = useRef(initial)
  const canvas = useRef<HTMLDivElement>(null)
  const { screenToFlowPosition, fitView, getZoom, setCenter } = useReactFlow()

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
      // Durante a escrita, Ctrl+Z é o do próprio campo de texto.
      if (!(e.ctrlKey || e.metaKey) || e.target instanceof HTMLTextAreaElement) return
      const key = e.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      e.preventDefault()
      dispatch({ type: key === 'y' || e.shiftKey ? 'redo' : 'undo' })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const actions = useMemo(
    () => ({
      animated,
      setText: (id: string, text: string) =>
        dispatch({ type: 'change', change: (b) => setText(b, id, text), key: `text:${id}` }),
      setLook: (id: string, look: Parameters<typeof setLook>[2]) =>
        dispatch({ type: 'change', change: (b) => setLook(b, id, look) }),
      remove: (id: string) =>
        dispatch({ type: 'change', change: (b) => remove(b, new Set([id]), new Set()) }),
      pickImages: (id: string) => {
        imageTarget.current = id
        imageInput.current?.click()
      },
      removeImage: (id: string, imageId: string) =>
        dispatch({ type: 'change', change: (b) => removeImage(b, id, imageId) }),
      stopEditing: (id: string) => setEditing((current) => (current === id ? null : current)),
    }),
    [],
  )

  const insertImages = async (files: File[]) => {
    const id = imageTarget.current
    try {
      const images = await Promise.all(files.map(storeImage))
      dispatch({ type: 'change', change: (b) => addImages(b, id, images) })
    } catch (e) {
      onNotice(e instanceof Error ? e.message : String(e))
    }
  }

  const startEditing = (id: string, x: number, y: number) => {
    openKeyboard()
    if (isTouch()) {
      // Põe a nota na parte de cima do ecrã, que o teclado não tapa.
      const zoom = Math.max(getZoom(), 1)
      const height = canvas.current!.clientHeight
      void setCenter(x + WIDTH / 2, y + HEIGHT / 2 + (height * 0.2) / zoom, { zoom, duration: 380 })
    }
    setEditing(id)
  }

  const createAt = (clientX: number, clientY: number, linkTo?: string) => {
    const p = screenToFlowPosition({ x: clientX, y: clientY })
    const note = newNote(p.x - WIDTH / 2, p.y - HEIGHT / 2, board.notes.length)
    dispatch({
      type: 'change',
      change: (b) => {
        const added = addNote(b, note)
        return linkTo ? addLink(added, linkTo, note.id) : added
      },
    })
    setNodes((prev) => prev.map((n) => (n.selected ? { ...n, selected: false } : n)))
    startEditing(note.id, note.x, note.y)
  }

  /** Cria a meio do ecrã, desviando-se das notas que já lá estejam. */
  const createInCenter = () => {
    const { left, top, width, height } = canvas.current!.getBoundingClientRect()
    let x = left + width / 2
    let y = top + height / 2
    const taken = () => {
      const p = screenToFlowPosition({ x, y })
      return board.notes.some(
        (n) => Math.abs(n.x + WIDTH / 2 - p.x) < 24 && Math.abs(n.y + HEIGHT / 2 - p.y) < 24,
      )
    }
    while (taken()) {
      x += 32
      y += 32
    }
    createAt(x, y)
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
          void insertImages(files)
        }}
      />
      <header className="board-head">
        <a className="back" href="#" aria-label="Voltar às pastas" title="Voltar às pastas"><BackIcon /></a>
        <h1>{folder.name}</h1>
      </header>
      <div
        className="canvas"
        ref={canvas}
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
        <NoteActions value={actions}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            connectionLineComponent={PendingLink}
            onNodesChange={onNodesChange}
            onEdgesChange={(changes) => setEdges((prev) => changes.applyTo(prev))}
            onNodeDoubleClick={(_, node) => startEditing(node.id, node.position.x, node.position.y)}
            onNodeClick={(_, node) => {
              // Com o dedo: um toque seleciona, o seguinte edita.
              if (isTouch() && node.selected && editing !== node.id) {
                startEditing(node.id, node.position.x, node.position.y)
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
        </NoteActions>
      </div>
      <div className="bar" role="toolbar" aria-label="Quadro">
        <button aria-label="Anular" title="Anular (Ctrl+Z)" disabled={!history.past.length} onClick={() => dispatch({ type: 'undo' })}><UndoIcon /></button>
        <button aria-label="Refazer" title="Refazer (Ctrl+Shift+Z)" disabled={!history.future.length} onClick={() => dispatch({ type: 'redo' })}><RedoIcon /></button>
        <button className="add" aria-label="Novo post-it" title="Novo post-it" onClick={createInCenter}><PlusIcon /></button>
        <button aria-label="Ver tudo" title="Ver tudo" disabled={!board.notes.length} onClick={() => fitView({ maxZoom: 1, padding: fitPadding(), duration: 450 })}><FitIcon /></button>
      </div>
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
