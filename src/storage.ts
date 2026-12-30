import { createStore, del, delMany, get, keys, set, setMany, update } from 'idb-keyval'
import {
  audioIds, emptyBoard, imageIds, newFolder, readBoard, type Board, type Folder, type FolderInfo,
  type MediaData,
} from './model'

// Único sítio que sabe onde os dados ficam guardados. A lista de pastas e cada
// quadro têm a sua chave, para dois separadores não gravarem por cima um do outro.
const FOLDERS = 'folders'
const boardKey = (id: string) => `board:${id}`
// As imagens ficam à parte, para não serem regravadas a cada letra que se escreve.
const IMAGE = 'image:'
const AUDIO = 'audio:'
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

export async function loadImage(id: string): Promise<string | undefined> {
  return get<string>(IMAGE + id, db())
}

export async function saveImage(id: string, data: string): Promise<void> {
  if (readable) await set(IMAGE + id, data, db())
}

export async function saveImages(images: MediaData): Promise<void> {
  if (!readable) return
  await setMany(Object.entries(images).map(([id, data]) => [IMAGE + id, data]), db())
}

export async function loadAudio(id: string): Promise<Blob | undefined> {
  return get<Blob>(AUDIO + id, db())
}

export async function saveAudio(id: string, data: Blob): Promise<void> {
  if (readable) await set(AUDIO + id, data, db())
}

/**
 * Apaga as imagens e os áudios que já nenhuma nota usa. Só corre ao abrir a
 * app, porque até lá ainda se pode anular e têm de voltar.
 */
export async function cleanMedia(folders: Folder[]): Promise<void> {
  if (!readable) return
  const boards = folders.map((f) => f.board)
  const used = new Set([
    ...boards.flatMap(imageIds).map((id) => IMAGE + id),
    ...boards.flatMap(audioIds).map((id) => AUDIO + id),
  ])
  const stored = await keys<string>(db())
  const isMedia = (k: string) => k.startsWith(IMAGE) || k.startsWith(AUDIO)
  await delMany(stored.filter((k) => isMedia(k) && !used.has(k)), db())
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
