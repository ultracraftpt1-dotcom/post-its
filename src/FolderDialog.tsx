import { useEffect, useRef, useState } from 'react'
import { FolderArt } from './FolderArt'
import { reducedMotion } from './motion'
import { FOLDER_COLORS, type Folder, type FolderColor } from './model'

const colorNames: Record<FolderColor, string> = {
  pink: 'Rosa', graphite: 'Preto', blue: 'Azul', purple: 'Roxo',
  green: 'Verde', yellow: 'Amarelo', orange: 'Laranja',
}

interface Props {
  folder: Folder
  isNew: boolean
  onClose: () => void
  onSave: (folder: Folder) => void
  onRemove: (id: string) => void
}

export function FolderDialog({ folder, isNew, onClose, onSave, onRemove }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(folder.name)
  const [color, setColor] = useState(folder.color)
  const [confirming, setConfirming] = useState(false)
  const count = folder.board.notes.length

  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])

  /** Deixa a janela sair antes de a retirar. */
  const leave = (then?: () => void) => {
    const el = dialog.current!
    if ('closing' in el.dataset) return
    el.dataset.closing = ''
    setTimeout(() => {
      onClose()
      then?.()
    }, reducedMotion() ? 0 : 150)
  }

  const submit = () => {
    const finalName = name.trim() || 'Sem nome'
    onSave({ ...folder, name: finalName, color })
    leave(() => {
      if (isNew) location.hash = folder.id
    })
  }

  const remove = () => {
    if (count && !confirming) return setConfirming(true)
    leave(() => onRemove(folder.id))
  }

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-label={isNew ? 'Nova pasta' : 'Editar pasta'}
      onCancel={(e) => {
        e.preventDefault()
        leave()
      }}
      onMouseDown={(e) => e.target === e.currentTarget && leave()}
    >
      {confirming ? (
        <div key="confirm" className="dialog-body">
          <h2>Apagar “{folder.name}”?</h2>
          <p>
            {count === 1 ? 'O post-it que está' : `Os ${count} post-its que estão`} lá dentro também
            {count === 1 ? ' desaparece' : ' desaparecem'}. Não dá para anular.
          </p>
          <div className="dialog-actions">
            <button className="secondary" autoFocus onClick={() => setConfirming(false)}>Cancelar</button>
            <button className="primary danger" onClick={remove}>Apagar pasta</button>
          </div>
        </div>
      ) : (
        <form
          key="form"
          className="dialog-body"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <FolderArt color={color} count={isNew ? 3 : count} />
          <input
            className="name-input" aria-label="Nome da pasta" placeholder="Nome da pasta"
            autoFocus maxLength={60} value={name} onChange={(e) => setName(e.target.value)}
          />
          <div className="folder-colors" role="group" aria-label="Cor">
            {FOLDER_COLORS.map((c) => (
              <button
                key={c} type="button" className="swatch" data-folder={c}
                aria-label={colorNames[c]} title={colorNames[c]} aria-pressed={c === color}
                onClick={() => setColor(c)}
              />
            ))}
          </div>
          <div className="dialog-actions">
            {!isNew && <button type="button" className="secondary delete" onClick={remove}>Apagar</button>}
            <button type="button" className="secondary" onClick={() => leave()}>Cancelar</button>
            <button className="primary">{isNew ? 'Criar pasta' : 'Guardar'}</button>
          </div>
        </form>
      )}
    </dialog>
  )
}
