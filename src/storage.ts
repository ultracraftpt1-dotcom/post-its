import { createStore, del, get, set, update } from 'idb-keyval'
import { emptyBoard, newFolder, readBoard, type Board, type Folder, type FolderInfo } from './model'

// Único sítio que sabe onde os dados ficam guardados. A lista de pastas e cada
// quadro têm a sua chave, para dois separadores não gravarem por cima um do outro.
const FOLDERS = 'folders'
const boardKey = (id: string) => `board:${id}`
/** Quadro único de antes de haver pastas. Fica guardado, por segurança. */
const OLD_BOARD = 'board'

let store: ReturnType<typeof createStore> | undefined
const db = () => (store ??= createStore('post-its', 'boards'))

export type ExternalChange = { type: 'board'; id: string; board: Board } | { type: 'folders' }
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('post-its') : null
const announce = (change: ExternalChange) => channel?.postMessage(change)

// Se a leitura falhar não se grava nada, para não destruir o que lá esteja.
let readable = false

export async function loadFolders(): Promise<Folder[]> {
  let infos = await get<FolderInfo[]>(FOLDERS, db())
  if (!infos) {
    const old = await get<string>(OLD_BOARD, db())
    const board = old === undefined ? emptyBoard : readBoard(JSON.parse(old))
    infos = []
    if (board.notes.length) {
      const { board: _, ...info } = newFolder('As minhas ideias', 'pink')
      await set(boardKey(info.id), board, db())
      infos = [info]
    }
    await set(FOLDERS, infos, db())
  }
  const folders = await Promise.all(
    infos.map(async (info) => {
      const board = await get<Board>(boardKey(info.id), db())
      return { ...info, board: board ? readBoard(board) : emptyBoard }
    }),
  )
  readable = true
  return folders
}

export async function saveBoard(id: string, board: Board): Promise<void> {
  if (!readable) return
  await set(boardKey(id), board, db())
  announce({ type: 'board', id, board })
}

async function updateFolders(change: (infos: FolderInfo[]) => FolderInfo[]): Promise<void> {
  await update<FolderInfo[]>(FOLDERS, (infos) => change(infos ?? []), db())
  announce({ type: 'folders' })
}

export async function saveFolder({ board, ...info }: Folder, isNew: boolean): Promise<void> {
  if (!readable) return
  if (isNew) await set(boardKey(info.id), board, db())
  await updateFolders((infos) =>
    isNew ? [...infos, info] : infos.map((f) => (f.id === info.id ? info : f)),
  )
}

export async function deleteFolder(id: string): Promise<void> {
  if (!readable) return
  await updateFolders((infos) => infos.filter((f) => f.id !== id))
  await del(boardKey(id), db())
}

/** Avisa quando outro separador muda alguma coisa. */
export function onExternalChange(listener: (change: ExternalChange) => void): () => void {
  const handler = (e: MessageEvent<ExternalChange>) => listener(e.data)
  channel?.addEventListener('message', handler)
  return () => channel?.removeEventListener('message', handler)
}
