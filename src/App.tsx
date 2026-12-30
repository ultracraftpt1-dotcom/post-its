import { useCallback, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { BoardView } from './BoardView'
import { Home } from './Home'
import { importFolders, type Board, type Folder } from './model'
import { saveAudios } from './audio'
import { transition } from './motion'
import { deleteFolder, loadFolders, onExternalChange, saveBoard, saveFolder, saveImages } from './storage'

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** O quadro cresce a partir da pasta tocada, ou do centro se ela não estiver à vista. */
function zoomFrom(id: string) {
  const rect = document
    .querySelector(`.folders a[href="#${CSS.escape(id)}"] .folder-art`)
    ?.getBoundingClientRect()
  const { style } = document.documentElement
  style.setProperty('--ox', rect ? `${rect.x + rect.width / 2}px` : '50%')
  style.setProperty('--oy', rect ? `${rect.y + rect.height / 2}px` : '50%')
}

/** A pasta aberta está no endereço, para o botão Voltar do navegador funcionar. */
function useOpenId(): string {
  const [id, setId] = useState(() => location.hash.slice(1))
  useEffect(() => {
    let homeScroll = 0
    let alreadyAnimated = false
    // Ao voltar com o gesto do iPhone, o próprio sistema já animou.
    const onPop = (e: PopStateEvent) => {
      alreadyAnimated = (e as { hasUAVisualTransition?: boolean }).hasUAVisualTransition ?? false
    }
    const onHash = (e: HashChangeEvent) => {
      const next = location.hash.slice(1)
      if (next) {
        homeScroll = scrollY
        zoomFrom(next)
      }
      const update = () => {
        flushSync(() => setId(next))
        if (next) return
        // Só agora, com as pastas desenhadas, se sabe para onde encolher.
        scrollTo(0, homeScroll)
        zoomFrom(new URL(e.oldURL).hash.slice(1))
      }
      if (alreadyAnimated) update()
      else transition(next ? 'open' : 'close', update)
      alreadyAnimated = false
    }
    window.addEventListener('popstate', onPop)
    window.addEventListener('hashchange', onHash)
    return () => {
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('hashchange', onHash)
    }
  }, [])
  return id
}

interface Props {
  initial: Folder[]
  loadError?: string
}

export function App({ initial, loadError }: Props) {
  const [folders, setFolders] = useState(initial)
  const [saveFailed, setSaveFailed] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const openId = useOpenId()
  const open = folders.find((f) => f.id === openId)

  const track = useCallback((saving: Promise<void>) => {
    saving.then(() => setSaveFailed(false), () => setSaveFailed(true))
  }, [])

  const setBoard = useCallback((id: string, board: Board) => {
    setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, board } : f)))
  }, [])

  const changeBoard = useCallback(
    (id: string, board: Board) => {
      setBoard(id, board)
      track(saveBoard(id, board))
    },
    [setBoard, track],
  )

  useEffect(
    () =>
      onExternalChange((change) => {
        if (loadError) return
        if (change.type === 'board') setBoard(change.id, change.board)
        else loadFolders().then(setFolders, () => {})
      }),
    [loadError, setBoard],
  )

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    document.title = open?.name ?? 'Post-its'
  }, [open?.name])

  const save = (folder: Folder) => {
    const isNew = !folders.some((f) => f.id === folder.id)
    setFolders((prev) =>
      isNew ? [...prev, folder] : prev.map((f) => (f.id === folder.id ? folder : f)),
    )
    track(saveFolder(folder, isNew))
  }

  const remove = (id: string) => {
    transition('list', () =>
      flushSync(() => setFolders((prev) => prev.filter((f) => f.id !== id))),
    )
    track(deleteFolder(id))
  }

  const importFile = async (file: File) => {
    try {
      const { folders: imported, images, audios } = importFolders(await file.text())
      await saveImages(images)
      await saveAudios(audios)
      transition('list', () => flushSync(() => setFolders((prev) => [...prev, ...imported])))
      track(
        (async () => {
          for (const folder of imported) await saveFolder(folder, true)
        })(),
      )
    } catch (e) {
      setNotice(message(e))
    }
  }

  const warning =
    loadError ??
    (saveFailed
      ? 'Não foi possível guardar as últimas alterações. Exporta uma cópia para não as perderes.'
      : notice)

  return (
    <>
      {warning && <p className="alert" role="alert">{warning}</p>}
      {open ? (
        <BoardView key={open.id} folder={open} onChange={changeBoard} onNotice={setNotice} />
      ) : (
        <Home folders={folders} onSave={save} onRemove={remove} onImport={importFile} onNotice={setNotice} />
      )}
    </>
  )
}
