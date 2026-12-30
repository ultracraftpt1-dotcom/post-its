import { useEffect, useRef, useState } from 'react'
import { CloseIcon, PauseIcon, PlayIcon } from './icons'
import type { NoteAudio } from './model'
import { reducedMotion } from './motion'
import { loadAudio, saveAudio } from './storage'

/** Um áudio maior do que isto tornava a cópia exportada demasiado pesada. */
const MAX_BYTES = 40 * 1024 * 1024

const cache = new Map<string, Blob>()

async function getAudio(id: string): Promise<Blob | undefined> {
  const data = cache.get(id) ?? (await loadAudio(id))
  if (data) cache.set(id, data)
  return data
}

function readDuration(data: Blob): Promise<number> {
  return new Promise((resolve, reject) => {
    const audio = new Audio()
    const url = URL.createObjectURL(data)
    const finish = (done: () => void) => () => {
      URL.revokeObjectURL(url)
      done()
    }
    audio.preload = 'metadata'
    audio.onloadedmetadata = finish(() => resolve(Number.isFinite(audio.duration) ? audio.duration : 0))
    audio.onerror = finish(() => reject(new Error('Não foi possível abrir este áudio.')))
    audio.src = url
  })
}

/** Guarda o áudio; na nota fica só a referência. */
export async function storeAudio(data: Blob, name: string, duration?: number): Promise<NoteAudio> {
  if (data.size > MAX_BYTES) throw new Error('O áudio é demasiado grande: o máximo são 40 MB.')
  const length = duration ?? (await readDuration(data))
  const id = crypto.randomUUID()
  // Um File pode depender do ficheiro original; assim fica uma cópia.
  const copy = new Blob([await data.arrayBuffer()], { type: data.type || 'audio/mpeg' })
  await saveAudio(id, copy).catch(() => {
    throw new Error('Não foi possível guardar o áudio. O aparelho pode estar sem espaço.')
  })
  cache.set(id, copy)
  return { id, name, duration: length }
}

/** Conteúdo como data URL, para a cópia exportada. */
export async function audioData(id: string): Promise<string | undefined> {
  const data = await getAudio(id)
  if (!data) return
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(data)
  })
}

export async function saveAudios(audios: Record<string, string>): Promise<void> {
  for (const [id, data] of Object.entries(audios)) {
    await saveAudio(id, await (await fetch(data)).blob())
  }
}

const clock = (seconds: number) => {
  const s = Math.floor(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Só toca um de cada vez. */
let playing: HTMLAudioElement | null = null

export function Player({ audio, onRemove }: { audio: NoteAudio; onRemove?: () => void }) {
  const [url, setUrl] = useState<string>()
  const [missing, setMissing] = useState(false)
  const [active, setActive] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(audio.duration)
  const element = useRef<HTMLAudioElement>(null)

  useEffect(() => {
    let current: string | undefined
    let gone = false
    getAudio(audio.id).then(
      (data) => {
        if (gone) return
        if (!data) return setMissing(true)
        current = URL.createObjectURL(data)
        setUrl(current)
      },
      () => setMissing(true),
    )
    return () => {
      gone = true
      if (current) URL.revokeObjectURL(current)
    }
  }, [audio.id])

  const toggle = () => {
    const el = element.current!
    if (!el.paused) return el.pause()
    playing?.pause()
    playing = el
    el.play().catch(() => setMissing(true))
  }

  return (
    <div className="player nodrag nopan" onDoubleClick={(e) => e.stopPropagation()}>
      <audio
        ref={element}
        src={url}
        preload="metadata"
        onPlay={() => setActive(true)}
        onPause={() => setActive(false)}
        onEnded={() => setTime(0)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        // As gravações do navegador podem não dizer quanto duram.
        onLoadedMetadata={(e) =>
          Number.isFinite(e.currentTarget.duration) && setDuration(e.currentTarget.duration)
        }
      />
      <button
        className="play"
        aria-label={`${active ? 'Parar' : 'Ouvir'} ${audio.name}`}
        disabled={!url || missing}
        onClick={toggle}
      >
        {active ? <PauseIcon /> : <PlayIcon />}
      </button>
      <div className="player-main">
        <span className="player-name" title={audio.name}>{missing ? 'Áudio indisponível' : audio.name}</span>
        <input
          type="range"
          aria-label="Posição"
          min={0}
          max={duration || 1}
          step={0.1}
          value={Math.min(time, duration || 1)}
          disabled={!url}
          style={{ '--done': `${(100 * time) / (duration || 1)}%` } as React.CSSProperties}
          onChange={(e) => {
            const to = Number(e.target.value)
            element.current!.currentTime = to
            setTime(to)
          }}
        />
      </div>
      <span className="player-time">{clock(active || time ? time : duration)}</span>
      {onRemove && (
        <button className="player-remove" aria-label="Retirar áudio" title="Retirar áudio" onClick={onRemove}>
          <CloseIcon />
        </button>
      )}
    </div>
  )
}

// O mp4 ouve-se em todo o lado; o webm nem sempre se ouve no iPhone.
const FORMATS = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus']

const recordingName = () =>
  `Gravação ${new Date().toLocaleString('pt-PT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`

/** Janela para gravar com o microfone ou escolher ficheiros. */
export function AudioDialog({ onClose, onRecorded, onFiles }: {
  onClose: () => void
  onRecorded: (data: Blob, name: string, duration: number) => void
  onFiles: (files: File[]) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const recorder = useRef<MediaRecorder>(null)
  const [state, setState] = useState<'idle' | 'asking' | 'recording'>('idle')
  const [seconds, setSeconds] = useState(0)
  const [problem, setProblem] = useState('')
  const closed = useRef(false)

  const release = () => recorder.current?.stream.getTracks().forEach((t) => t.stop())

  useEffect(() => {
    closed.current = false
    dialog.current!.showModal()
    return () => {
      closed.current = true
      release()
    }
  }, [])

  useEffect(() => {
    if (state !== 'recording') return
    const start = performance.now()
    const timer = setInterval(() => setSeconds((performance.now() - start) / 1000), 200)
    return () => clearInterval(timer)
  }, [state])

  const leave = (then?: () => void) => {
    const el = dialog.current!
    if ('closing' in el.dataset) return
    el.dataset.closing = ''
    setTimeout(() => {
      onClose()
      then?.()
    }, reducedMotion() ? 0 : 150)
  }

  const record = async () => {
    setProblem('')
    setState('asking')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (closed.current) return stream.getTracks().forEach((t) => t.stop())
      const mimeType = FORMATS.find((f) => MediaRecorder.isTypeSupported(f))
      const rec = new MediaRecorder(stream, { mimeType })
      recorder.current = rec
      const parts: Blob[] = []
      let begin = 0
      rec.onstart = () => (begin = performance.now())
      rec.ondataavailable = (e) => parts.push(e.data)
      rec.onstop = () => {
        release()
        // Fechar a janela a meio deita a gravação fora.
        if (closed.current) return
        const duration = (performance.now() - begin) / 1000
        const data = new Blob(parts, { type: rec.mimeType.split(';')[0] })
        leave(() => onRecorded(data, recordingName(), duration))
      }
      rec.start()
      setSeconds(0)
      setState('recording')
    } catch (e) {
      release()
      setState('idle')
      const denied = e instanceof DOMException && e.name === 'NotAllowedError'
      setProblem(
        denied
          ? 'A app não tem autorização para usar o microfone.'
          : 'Não foi possível usar o microfone. Confirma que está ligado.',
      )
    }
  }

  const recording = state === 'recording'
  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-label="Juntar áudio"
      onCancel={(e) => {
        e.preventDefault()
        leave()
      }}
      // Um clique ao lado não pode deitar fora uma gravação.
      onClick={(e) => e.target === e.currentTarget && !recording && leave()}
    >
      <div className="dialog-body audio-dialog">
        <h2>{recording ? 'A gravar…' : 'Juntar áudio'}</h2>
        <button
          className="record"
          data-recording={recording}
          disabled={state === 'asking'}
          aria-label={recording ? 'Terminar gravação' : 'Gravar'}
          onClick={() => (recording ? recorder.current!.stop() : void record())}
        >
          <span />
        </button>
        <p role="status">
          {recording ? clock(seconds) : problem || (state === 'asking' ? 'À espera do microfone…' : 'Carrega para gravar')}
        </p>
        <div className="dialog-actions">
          <button className="secondary" onClick={() => leave()}>Cancelar</button>
          {!recording && (
            <label className="primary">
              Escolher ficheiro
              <input
                type="file"
                accept="audio/*"
                multiple
                onChange={(e) => {
                  const files = [...(e.target.files ?? [])]
                  if (files.length) leave(() => onFiles(files))
                }}
              />
            </label>
          )}
        </div>
      </div>
    </dialog>
  )
}
