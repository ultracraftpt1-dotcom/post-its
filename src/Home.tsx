import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { audioData } from './audio'
import { FolderArt } from './FolderArt'
import { FolderDialog } from './FolderDialog'
import { ExportIcon, ImportIcon, MoreIcon, PlusIcon } from './icons'
import { getImage } from './images'
import { audioIds, exportFolders, FOLDER_COLORS, imageIds, newFolder, type Board, type Folder } from './model'
import { isTouch } from './touch'

interface Props {
  folders: Folder[]
  onSave: (folder: Folder) => void
  onRemove: (id: string) => void
  onImport: (file: File) => void
  onNotice: (message: string) => void
}

function countLabel({ notes }: Board): string {
  if (!notes.length) return 'Vazia'
  const count = notes.filter((n) => !n.loose).length
  if (!count) return notes.length === 1 ? '1 elemento' : `${notes.length} elementos`
  return count === 1 ? '1 post-it' : `${count} post-its`
}

async function exportCopy(folders: Folder[]) {
  const images: Record<string, string> = {}
  for (const id of folders.flatMap((f) => imageIds(f.board))) {
    const data = await getImage(id)
    if (data) images[id] = data
  }
  const audios: Record<string, string> = {}
  for (const id of folders.flatMap((f) => audioIds(f.board))) {
    const data = await audioData(id)
    if (data) audios[id] = data
  }
  const name = `post-its-${new Date().toLocaleDateString('sv')}.json`
  const file = new File([exportFolders(folders, images, audios)], name, { type: 'application/json' })
  // No telemóvel, a folha de partilha deixa guardar em Ficheiros ou enviar.
  if (isTouch() && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// As pastas só entram uma a uma ao abrir a app, não sempre que se volta atrás.
let introduced = false

export function Home({ folders, onSave, onRemove, onImport, onNotice }: Props) {
  const [editing, setEditing] = useState<Folder | null>(null)
  const [intro] = useState(!introduced)
  useEffect(() => {
    introduced = true
  }, [])
  const menu = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const isNew = !folders.some((f) => f.id === editing?.id)
  // Cada pasta nova começa com a cor a seguir.
  const create = () => setEditing(newFolder('', FOLDER_COLORS[folders.length % FOLDER_COLORS.length]))

  return (
    <main className="home">
      <h1>Pastas</h1>
      {folders.length ? (
        <ul className={`folders${intro ? ' intro' : ''}`}>
          {folders.map((folder, i) => (
            <li key={folder.id} style={{ '--i': i, '--vt': `f-${folder.id}` } as CSSProperties}>
              <a href={`#${folder.id}`}>
                <FolderArt color={folder.color} count={folder.board.notes.length} />
                <span className="folder-name">{folder.name}</span>
                <span className="folder-count">{countLabel(folder.board)}</span>
              </a>
              <button
                aria-label={`Editar pasta ${folder.name}`}
                title="Editar pasta"
                onClick={() => setEditing(folder)}
              >
                <MoreIcon />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="no-folders">
          <FolderArt color="pink" count={3} />
          <p>Cria uma pasta para cada tema e junta lá dentro os post-its com as tuas ideias.</p>
          <button className="primary" onClick={create}>Criar a primeira pasta</button>
        </div>
      )}

      <div className="bar" role="toolbar" aria-label="Pastas">
        <button className="add" aria-label="Nova pasta" title="Nova pasta" onClick={create}><PlusIcon /></button>
        <button aria-label="Mais opções" title="Mais opções" popoverTarget="menu"><MoreIcon /></button>
      </div>
      <div id="menu" className="menu" popover="auto" ref={menu} onClick={() => menu.current?.hidePopover()}>
        <button disabled={!folders.length} onClick={() => exportCopy(folders).catch(() => onNotice('Não foi possível exportar a cópia.'))}><ExportIcon /> Exportar cópia de tudo</button>
        <button onClick={() => fileInput.current?.click()}><ImportIcon /> Importar cópia</button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) onImport(file)
        }}
      />

      {editing && (
        <FolderDialog
          key={editing.id}
          folder={editing}
          isNew={isNew}
          onClose={() => setEditing(null)}
          onSave={onSave}
          onRemove={onRemove}
        />
      )}
    </main>
  )
}
